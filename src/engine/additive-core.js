// AdditiveCore — the single, deterministic synthesis kernel.
//
// One implementation is used by:
//   • the AudioWorklet (real-time, browser audio thread)
//   • the offline renderer (export, and the reference for conformance tests)
//
// Determinism rules, which is what makes "live == export" true rather than aspirational:
//   1. every output sample is a pure function of its absolute sample index;
//   2. phase is an unsigned 32-bit integer accumulator (exact, so block-splitting cannot drift);
//   3. segments never straddle a slot boundary, and a segment's starting phase is recomputed
//      exactly from its offset inside the slot;
//   4. accumulation order per output sample is always p = 0..P-1.
//
// Consequence: rendering N samples in one call, in 128-sample blocks, or in any other split
// produces bit-identical Float32 output.
//
// v2 adds per-slot gain (the level-model trim stage) and a shared soft-knee output limiter.

import { applyPartialRack, isPartialRackIdentity } from "./partial-rack.js";

const TABLE_BITS = 12;
const TABLE_SIZE = 1 << TABLE_BITS;
const SIN = new Float32Array(TABLE_SIZE);
for (let i = 0; i < TABLE_SIZE; i++) SIN[i] = Math.sin((2 * Math.PI * i) / TABLE_SIZE);

const U32 = 4294967296;
const QUARTER_TURN = 0x40000000; // pi/2 in uint32 phase space (cos(theta) = sin(theta + pi/2))
const FIELD_BLOCK = 128;

export const CORE_VERSION = 2;
export const WT_DRIVE_MODES = Object.freeze(["sync", "free", "pingpong", "lfo"]);

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Audio-rate dimensionless coordinate driver u(t) in [0, 1].
 *
 * Unifies the Serum-style WT POS knob and Harmor-style time-agnostic image plane:
 *   - "sync"     : advances linearly with the timeline clock (classic AllWave)
 *   - "free"     : holds/scrubs directly at manual `targetU` (infinite artifact-free freeze)
 *   - "pingpong" : smooth triangle oscillation across [uStart, uEnd] at `rateHz`
 *   - "lfo"      : periodic modulation around `targetU` with `depth` and `rateHz`
 *
 * Supports Gol's two jump-smoothing behaviors:
 *   - "always"    : continuous 1-pole exponential slew (`smoothMs`)
 *   - "threshold" : instant snap when |rawU - u| > `jumpThresh` (crisp onsets), smooth otherwise
 */
export class WtPositionDriver {
  constructor(opts = {}) {
    this.mode = WT_DRIVE_MODES.includes(opts.mode) ? opts.mode : "sync";
    this.u = clamp01(Number(opts.u) || 0);
    this.rawU = this.u;
    this.targetU = clamp01(opts.targetU !== undefined ? Number(opts.targetU) : this.u);
    this.uStart = clamp01(Number(opts.uStart) || 0);
    this.uEnd = clamp01(opts.uEnd !== undefined ? Number(opts.uEnd) : 1);
    if (this.uEnd < this.uStart) { const t = this.uStart; this.uStart = this.uEnd; this.uEnd = t; }
    this.rateHz = Math.max(0.02, Math.min(16, Number(opts.rateHz) || 0.35));
    this.depth = Math.max(0, Math.min(0.5, Number(opts.depth) ?? 0.25));
    this.lfoShape = opts.lfoShape === "tri" || opts.lfoShape === "saw" ? opts.lfoShape : "sine";
    this.smoothMode = opts.smoothMode === "threshold" ? "threshold" : "always";
    this.smoothMs = Math.max(0, Math.min(500, Number(opts.smoothMs ?? 28)));
    this.jumpThresh = Math.max(0.005, Math.min(0.5, Number(opts.jumpThresh) || 0.08));
    this.phase = 0;
  }

  configure(patch = {}) {
    const prevMode = this.mode;
    if (patch.mode !== undefined && WT_DRIVE_MODES.includes(patch.mode)) {
      this.mode = patch.mode;
    }
    if (patch.uStart !== undefined || patch.uEnd !== undefined) {
      const a = clamp01(patch.uStart !== undefined ? Number(patch.uStart) : this.uStart);
      const b = clamp01(patch.uEnd !== undefined ? Number(patch.uEnd) : this.uEnd);
      this.uStart = Math.min(a, b);
      this.uEnd = Math.max(a, b);
    }
    if (patch.targetU !== undefined) this.targetU = clamp01(Number(patch.targetU) || 0);
    if (patch.u !== undefined) {
      this.u = clamp01(Number(patch.u) || 0);
      this.rawU = this.u;
    }
    if (patch.rateHz !== undefined) this.rateHz = Math.max(0.02, Math.min(16, Number(patch.rateHz) || 0.35));
    if (patch.depth !== undefined) this.depth = Math.max(0, Math.min(0.5, Number(patch.depth) || 0));
    if (patch.lfoShape === "sine" || patch.lfoShape === "tri" || patch.lfoShape === "saw") {
      this.lfoShape = patch.lfoShape;
    }
    if (patch.smoothMode === "always" || patch.smoothMode === "threshold") {
      this.smoothMode = patch.smoothMode;
    }
    if (patch.smoothMs !== undefined) this.smoothMs = Math.max(0, Math.min(500, Number(patch.smoothMs) || 0));
    if (patch.jumpThresh !== undefined) {
      this.jumpThresh = Math.max(0.005, Math.min(0.5, Number(patch.jumpThresh) || 0.08));
    }
    // Seamless phase alignment when entering oscillation modes so WT POS glides from where it sits
    if (this.mode !== prevMode) {
      if (this.mode === "pingpong") {
        const span = Math.max(1e-6, this.uEnd - this.uStart);
        const norm = clamp01((this.u - this.uStart) / span);
        this.phase = norm * 0.5;
      } else if (this.mode === "lfo") {
        this.phase = 0;
      } else if (this.mode === "free" && patch.targetU === undefined) {
        this.targetU = this.u;
      }
    }
    return this;
  }

  setTarget(u, { snap = false } = {}) {
    this.targetU = clamp01(Number(u) || 0);
    if (snap) {
      this.u = this.targetU;
      this.rawU = this.targetU;
    }
  }

  step(nSamples, sr, timelineDurSec = 1, speed = 1) {
    const dt = Math.max(0, nSamples / Math.max(1, sr));
    const span = Math.max(0, this.uEnd - this.uStart);

    if (this.mode === "sync") {
      const dur = Math.max(1e-4, Number(timelineDurSec) || 1);
      const du = (dt * Math.max(0.01, Number(speed) || 1)) / dur;
      if (span <= 1e-6) {
        this.rawU = this.uStart;
      } else {
        let next = this.rawU + du;
        if (next > this.uEnd || next < this.uStart) {
          next = this.uStart + ((((next - this.uStart) % span) + span) % span);
        }
        this.rawU = next;
      }
      this.u = this.rawU;
      return this.u;
    }

    if (this.mode === "free") {
      this.rawU = this.targetU;
    } else if (this.mode === "pingpong") {
      this.phase = (this.phase + dt * this.rateHz) % 1;
      const tri = this.phase < 0.5 ? this.phase * 2 : 2 - this.phase * 2;
      this.rawU = this.uStart + tri * span;
    } else if (this.mode === "lfo") {
      this.phase = (this.phase + dt * this.rateHz) % 1;
      let wave = 0;
      if (this.lfoShape === "tri") {
        wave = this.phase < 0.5 ? (this.phase * 4 - 1) : (3 - this.phase * 4);
      } else if (this.lfoShape === "saw") {
        wave = this.phase * 2 - 1;
      } else {
        wave = Math.sin(this.phase * Math.PI * 2);
      }
      this.rawU = Math.max(this.uStart, Math.min(this.uEnd, this.targetU + this.depth * wave));
    }

    if (this.smoothMode === "threshold" && Math.abs(this.rawU - this.u) > this.jumpThresh) {
      this.u = this.rawU;
    } else if (this.smoothMs <= 0.2 || dt <= 0) {
      this.u = this.rawU;
    } else {
      const alpha = 1 - Math.exp(-dt / (this.smoothMs * 0.001));
      this.u += (this.rawU - this.u) * alpha;
    }
    return this.u;
  }

  snapshot() {
    return {
      mode: this.mode,
      u: this.u,
      targetU: this.targetU,
      uStart: this.uStart,
      uEnd: this.uEnd,
      rateHz: this.rateHz,
      depth: this.depth,
      lfoShape: this.lfoShape,
      smoothMode: this.smoothMode,
      smoothMs: this.smoothMs,
      jumpThresh: this.jumpThresh,
    };
  }
}

export class AdditiveCore {
  /**
   * @param {{P:number, C:number, sr:number, slotDur:number, freqs:ArrayLike<number>,
   *          gain?:number, fadeMs?:number, slotGain?:Float32Array|null,
   *          quadratureMode?:"off"|"pulse"|"iq", cosPlanes?:Array<Float32Array>|null,
   *          speed?:number}} cfg
   */
  constructor(cfg) {
    this.P = cfg.P | 0;
    this.C = cfg.C | 0;
    this.sr = cfg.sr || 48000;
    this.slotDur = cfg.slotDur;
    this.speed = Math.max(0.125, Math.min(8, Number(cfg.speed) || 1));
    this.gain = cfg.gain ?? 0.25;
    this.fadeMs = cfg.fadeMs ?? 4;
    this.slotGain = cfg.slotGain || null;
    this.quadratureMode = cfg.quadratureMode === "pulse" || cfg.quadratureMode === "iq"
      ? cfg.quadratureMode
      : "off";
    this.cosPlanes = cfg.cosPlanes || null;
    this.freqPlanes = cfg.freqPlanes || null;
    this.maxDevSemis = Number(cfg.maxDevSemis) || 12;

    this._updateTiming();

    const P = this.P;
    this.dphase = new Uint32Array(P);
    this.phase0 = new Uint32Array(P);
    this.phase = new Uint32Array(P);
    this.livePhase = new Uint32Array(P);
    this.baseFreqs = new Float32Array(P);
    for (let p = 0; p < P; p++) {
      const f = Number(cfg.freqs[p]) || 0;
      this.baseFreqs[p] = f;
      this.dphase[p] = Math.round((f / this.sr) * U32) >>> 0;
      // Schroeder minimum-crest phase law, same as the existing offline path.
      const phi = (Math.PI * p * (p - 1)) / Math.max(1, P);
      this.phase0[p] = Math.round((phi / (2 * Math.PI)) * U32) >>> 0;
      this.livePhase[p] = this.phase0[p];
    }
    this.planes = [];

    // Reusable zero-GC scratch buffers for time-agnostic `renderField()`
    this._colSin = new Float32Array(P);
    this._colCos = new Float32Array(P);
    this._colFreqDev = new Float32Array(P);
    this._prevSin = new Float32Array(P);
    this._prevCos = new Float32Array(P);
    this._rackSin = new Float32Array(P);
    this._rackCos = new Float32Array(P);
    this._rackFreqs = new Float32Array(P);
    this._rackScratch = new Float32Array(2 * P + 1);
    this._fieldPrimed = false;
  }

  /** Reset continuous live-play oscillator phases back to Schroeder minimum-crest start. */
  resetLivePhase() {
    this.livePhase.set(this.phase0);
    this._fieldPrimed = false;
  }

  /** Attach optional Harmor-style frequency-deviation planes ([0..1], 0.5 = neutral grid). */
  setFreqPlanes(freqPlanes, maxDevSemis = undefined) {
    this.freqPlanes = freqPlanes || null;
    if (maxDevSemis !== undefined) this.maxDevSemis = Number(maxDevSemis) || 12;
  }

  _updateTiming() {
    const effDur = this.slotDur / this.speed;
    this.slotLen = Math.max(1, Math.round(effDur * this.sr));
    this.fadeN = Math.max(0, Math.floor((this.sr * this.fadeMs) / 1000));
    if (this.fadeN * 2 >= this.slotLen) this.fadeN = 0;
    this._colScale = this.C / this.slotLen;
  }

  /** Pitch-invariant scan speed change: scales horizontal column dwell without changing freqs. */
  setSpeed(speed) {
    this.speed = Math.max(0.125, Math.min(8, Number(speed) || 1));
    this._updateTiming();
  }

  setPlanes(planes, cosPlanes = undefined) {
    this.planes = planes;
    if (cosPlanes !== undefined) this.cosPlanes = cosPlanes;
    this._colScale = this.C / this.slotLen;
  }

  get totalSamples() {
    return this.planes.length * this.slotLen;
  }

  /**
   * Accumulate `n` samples into `out` starting at absolute sample `startSample`.
   * `out` is added to, not zeroed (so callers can mix). `out` must be at least `n` long.
   */
  render(out, startSample, n) {
    const {
      P, C, phase, phase0, dphase, planes, cosPlanes, quadratureMode,
      slotLen, fadeN, gain, slotGain, _colScale: colScale,
    } = this;
    let i = 0;
    while (i < n) {
      const g = startSample + i;
      const slot = Math.floor(g / slotLen);
      if (slot >= planes.length) return; // past the end: leave the tail silent
      const slotStart = slot * slotLen;
      const off = g - slotStart;
      const segLen = Math.min(n - i, slotLen - off);
      const plane = planes[slot];
      const cosPlane = cosPlanes && cosPlanes[slot] ? cosPlanes[slot] : null;
      const sg = slotGain ? slotGain[slot] : 1;

      // Exact starting phase for this segment: phase0 + slotPhaseShift + off*dphase (mod 2^32).
      // In "pulse" mode, step phase by +pi/2 per slot (sin -> cos -> -sin -> -cos).
      const pulseShift = quadratureMode === "pulse" ? (((slot & 3) * QUARTER_TURN) >>> 0) : 0;
      for (let p = 0; p < P; p++) {
        phase[p] = (phase0[p] + pulseShift + (off * dphase[p]) % U32) >>> 0;
      }

      const useIQ = cosPlane !== null;

      for (let k = 0; k < segLen; k++) {
        const pos = off + k;
        const cf = pos * colScale;
        let c0 = cf | 0;
        if (c0 > C - 1) c0 = C - 1;
        const c1 = c0 < C - 1 ? c0 + 1 : C - 1;
        const frac = cf - c0;
        const w0 = 1 - frac;
        const w1 = frac;

        let acc = 0;
        if (useIQ) {
          for (let p = 0; p < P; p++) {
            const row = p * C;
            const ampSin = plane[row + c0] * w0 + plane[row + c1] * w1;
            const ampCos = cosPlane[row + c0] * w0 + cosPlane[row + c1] * w1;
            const ph = phase[p];
            acc += ampCos * SIN[((ph + QUARTER_TURN) >>> 0) >>> 20] + ampSin * SIN[ph >>> 20];
            phase[p] = (ph + dphase[p]) >>> 0;
          }
        } else {
          for (let p = 0; p < P; p++) {
            const row = p * C;
            const amp = plane[row + c0] * w0 + plane[row + c1] * w1;
            acc += amp * SIN[phase[p] >>> 20];
            phase[p] = (phase[p] + dphase[p]) >>> 0;
          }
        }

        // Raised-cosine boundary fade (anti-click, clean slot divider in the spectrum).
        let f = 1;
        if (fadeN > 0) {
          if (pos < fadeN) f = 0.5 * (1 - Math.cos((Math.PI * pos) / fadeN));
          else if (pos >= slotLen - fadeN) {
            const j = slotLen - 1 - pos;
            f = 0.5 * (1 - Math.cos((Math.PI * j) / fadeN));
          }
        }
        out[i + k] += acc * f * gain * sg;
      }
      i += segLen;
    }
  }

  /**
   * Continuous-phase real-time keyboard renderer with smooth portamento pitch glide,
   * click-free attack/release envelope, and automatic Nyquist anti-aliasing.
   * Leaves deterministic offline `render()` 100% untouched.
   *
   * @param {Float32Array} out
   * @param {number} startSample
   * @param {number} n
   * @param {{pitch:number, targetPitch:number, glideAlpha:number, env:number, targetEnv:number, envAlpha:number, loop?:boolean}} live
   */
  renderLive(out, startSample, n, live) {
    const {
      P, C, sr, livePhase, dphase, baseFreqs, planes, cosPlanes,
      slotLen, fadeN, gain, slotGain, _colScale: colScale,
    } = this;
    const total = this.totalSamples;
    if (!total || !planes.length) return;
    const nyqLimit = sr * 0.485;
    const doLoop = live.loop !== false;
    let pitch = live.pitch || 1;
    const targetPitch = live.targetPitch || 1;
    const glideAlpha = live.glideAlpha ?? 1;
    let env = live.env ?? 1;
    const targetEnv = live.targetEnv ?? 1;
    const envAlpha = live.envAlpha ?? 1;

    for (let k = 0; k < n; k++) {
      // Smooth 1-pole pitch portamento & click-free envelope per sample
      pitch += (targetPitch - pitch) * glideAlpha;
      env += (targetEnv - env) * envAlpha;

      let g = startSample + k;
      if (doLoop) {
        g = g % total;
        if (g < 0) g += total;
      } else if (g >= total) {
        break;
      }

      const slot = Math.floor(g / slotLen);
      if (slot >= planes.length) break;
      const off = g - slot * slotLen;
      const plane = planes[slot];
      const cosPlane = cosPlanes && cosPlanes[slot] ? cosPlanes[slot] : null;
      const sg = slotGain ? slotGain[slot] : 1;

      const cf = off * colScale;
      let c0 = cf | 0;
      if (c0 > C - 1) c0 = C - 1;
      const c1 = c0 < C - 1 ? c0 + 1 : C - 1;
      const frac = cf - c0;
      const w0 = 1 - frac;
      const w1 = frac;

      let acc = 0;
      if (cosPlane) {
        for (let p = 0; p < P; p++) {
          const fScaled = baseFreqs[p] * pitch;
          if (fScaled <= 0 || fScaled >= nyqLimit) continue;
          const row = p * C;
          const ampSin = plane[row + c0] * w0 + plane[row + c1] * w1;
          const ampCos = cosPlane[row + c0] * w0 + cosPlane[row + c1] * w1;
          const ph = livePhase[p];
          if (ampSin !== 0 || ampCos !== 0) {
            acc += ampCos * SIN[((ph + QUARTER_TURN) >>> 0) >>> 20] + ampSin * SIN[ph >>> 20];
          }
          livePhase[p] = (ph + ((dphase[p] * pitch) >>> 0)) >>> 0;
        }
      } else {
        for (let p = 0; p < P; p++) {
          const fScaled = baseFreqs[p] * pitch;
          if (fScaled <= 0 || fScaled >= nyqLimit) continue;
          const row = p * C;
          const amp = plane[row + c0] * w0 + plane[row + c1] * w1;
          const ph = livePhase[p];
          if (amp !== 0) {
            acc += amp * SIN[ph >>> 20];
          }
          livePhase[p] = (ph + ((dphase[p] * pitch) >>> 0)) >>> 0;
        }
      }

      let f = 1;
      if (fadeN > 0) {
        if (off < fadeN) f = 0.5 * (1 - Math.cos((Math.PI * off) / fadeN));
        else if (off >= slotLen - fadeN) {
          const j = slotLen - 1 - off;
          f = 0.5 * (1 - Math.cos((Math.PI * j) / fadeN));
        }
      }
      out[k] += acc * f * gain * sg * env;
    }

    live.pitch = pitch;
    live.env = env;
  }

  /**
   * Sample the multi-slot spectral plane as a single continuous, time-agnostic 2D surface
   * indexed by dimensionless coordinate `u` in [0, 1].
   *
   * Seamlessly interpolates across slot boundaries (with per-slot gain trims baked in) when
   * `slotFade` is false, so freezing, scrubbing, or oscillating WT POS never dips at seams.
   */
  sampleFieldColumn(u, outSin, outCos = null, outFreqDev = null, { slotFade = false } = {}) {
    const { P, C, planes, cosPlanes, freqPlanes, slotGain, slotLen, fadeN } = this;
    const S = planes.length;
    if (!S || !P || !C) {
      outSin.fill(0);
      if (outCos) outCos.fill(0);
      if (outFreqDev) outFreqDev.fill(0.5);
      return false;
    }

    const totalCols = S * C;
    const gCol = clamp01(Number(u) || 0) * Math.max(0, totalCols - 1);
    const idx0 = Math.min(totalCols - 1, Math.floor(gCol));
    const idx1 = Math.min(totalCols - 1, idx0 + 1);
    const frac = gCol - idx0;
    const w0 = 1 - frac;
    const w1 = frac;

    const slot0 = Math.floor(idx0 / C);
    const c0 = idx0 - slot0 * C;
    const slot1 = Math.floor(idx1 / C);
    const c1 = idx1 - slot1 * C;

    const p0 = planes[slot0];
    const p1 = planes[slot1];
    let g0 = slotGain ? slotGain[slot0] : 1;
    let g1 = slotGain ? slotGain[slot1] : 1;

    if (slotFade && fadeN > 0 && slotLen > 0) {
      const fadeAt = (colIdx) => {
        const pos = ((colIdx + 0.5) / C) * slotLen;
        if (pos < fadeN) return 0.5 * (1 - Math.cos((Math.PI * pos) / fadeN));
        if (pos >= slotLen - fadeN) {
          const j = Math.max(0, slotLen - 1 - pos);
          return 0.5 * (1 - Math.cos((Math.PI * j) / fadeN));
        }
        return 1;
      };
      g0 *= fadeAt(c0);
      g1 *= fadeAt(c1);
    }

    const gw0 = g0 * w0;
    const gw1 = g1 * w1;
    for (let p = 0; p < P; p++) {
      const row = p * C;
      outSin[p] = p0[row + c0] * gw0 + p1[row + c1] * gw1;
    }

    let hasCos = false;
    if (outCos && cosPlanes && (cosPlanes[slot0] || cosPlanes[slot1])) {
      const cp0 = cosPlanes[slot0];
      const cp1 = cosPlanes[slot1];
      hasCos = true;
      for (let p = 0; p < P; p++) {
        const row = p * C;
        const a0 = cp0 ? cp0[row + c0] * gw0 : 0;
        const a1 = cp1 ? cp1[row + c1] * gw1 : 0;
        outCos[p] = a0 + a1;
      }
    } else if (outCos) {
      outCos.fill(0);
    }

    if (outFreqDev) {
      if (freqPlanes && (freqPlanes[slot0] || freqPlanes[slot1])) {
        const fp0 = freqPlanes[slot0];
        const fp1 = freqPlanes[slot1];
        for (let p = 0; p < P; p++) {
          const row = p * C;
          const d0 = fp0 ? fp0[row + c0] : 0.5;
          const d1 = fp1 ? fp1[row + c1] : 0.5;
          outFreqDev[p] = d0 * w0 + d1 * w1;
        }
      } else {
        outFreqDev.fill(0.5);
      }
    }

    return hasCos;
  }

  /**
   * Time-agnostic continuous-phase renderer driven by dimensionless field coordinate `u` in [0, 1]
   * (or an attached `WtPositionDriver`). Evaluates the optional pre-summation PartialRack once per
   * 128-sample quantum and linearly ramps partial amplitudes across the block for silky, click-free
   * freezing, scrubbing, and WT POS oscillation.
   *
   * Leaves deterministic offline `render()` 100% untouched.
   */
  renderField(out, n, field = {}) {
    const {
      P, sr, livePhase, baseFreqs, planes, gain,
      _colSin, _colCos, _colFreqDev, _prevSin, _prevCos,
      _rackSin, _rackCos, _rackFreqs, _rackScratch,
    } = this;
    if (!planes.length || !P || n <= 0) return;

    const nyqLimit = sr * 0.485;
    const invSrU32 = U32 / sr;
    const timelineDur = Math.max(1e-4, (planes.length * this.slotDur));

    let pitch = field.pitch ?? 1;
    const targetPitch = field.targetPitch ?? pitch;
    const glideAlpha = field.glideAlpha ?? 1;
    let env = field.env ?? 1;
    const targetEnv = field.targetEnv ?? env;
    const envAlpha = field.envAlpha ?? 1;
    let noteAgeSec = Math.max(0, Number(field.noteAgeSec) || 0);
    const slotFade = !!field.slotFade;
    const rack = field.rack || null;
    const driver = field.driver || null;
    const useRack = !isPartialRackIdentity(rack) || !!(this.freqPlanes && (!rack || rack.pitchScale > 1e-4));

    let offset = 0;
    while (offset < n) {
      const chunk = Math.min(FIELD_BLOCK, n - offset);
      const u = driver
        ? driver.step(chunk, sr, timelineDur, this.speed)
        : clamp01(Number(field.u) || 0);
      field.u = u;

      const hasFreqDev = !!this.freqPlanes;
      const hasCos = this.sampleFieldColumn(
        u,
        _colSin,
        this.cosPlanes ? _colCos : null,
        hasFreqDev ? _colFreqDev : null,
        { slotFade }
      );

      let targetSin = _colSin;
      let targetCos = _colCos;
      let activeFreqs = baseFreqs;

      if (useRack) {
        applyPartialRack(_colSin, baseFreqs, _rackSin, _rackFreqs, rack, {
          noteAgeSec,
          scratch: _rackScratch,
          freqDev: hasFreqDev ? _colFreqDev : null,
          maxDevSemis: this.maxDevSemis,
        });
        targetSin = _rackSin;
        activeFreqs = _rackFreqs;
        if (hasCos) {
          applyPartialRack(_colCos, baseFreqs, _rackCos, null, rack, {
            noteAgeSec,
            scratch: _rackScratch,
          });
          targetCos = _rackCos;
        }
      }

      if (!this._fieldPrimed) {
        _prevSin.set(targetSin);
        if (hasCos) _prevCos.set(targetCos);
        else _prevCos.fill(0);
        this._fieldPrimed = true;
      }

      const invChunk = 1 / chunk;
      const startPitch = pitch;
      const startEnv = env;

      // Advance pitch & env smoothly across chunk while summing only active partials
      // Pre-compute chunk end pitch/env so partial loops stay super tight
      const pitchStep = glideAlpha >= 0.999 ? 0 : (targetPitch - pitch) * (1 - Math.pow(1 - glideAlpha, chunk)) * invChunk;
      const midPitch = glideAlpha >= 0.999 ? targetPitch : pitch + pitchStep * (chunk * 0.5);

      if (hasCos) {
        for (let p = 0; p < P; p++) {
          const fScaled = activeFreqs[p] * midPitch;
          if (fScaled <= 0 || fScaled >= nyqLimit) continue;
          const dph = Math.round(fScaled * invSrU32) >>> 0;
          const s0 = _prevSin[p];
          const s1 = targetSin[p];
          const c0 = _prevCos[p];
          const c1 = targetCos[p];
          if (s0 === 0 && s1 === 0 && c0 === 0 && c1 === 0) {
            livePhase[p] = (livePhase[p] + Math.imul(dph, chunk)) >>> 0;
            continue;
          }
          const ds = (s1 - s0) * invChunk;
          const dc = (c1 - c0) * invChunk;
          let aSin = s0;
          let aCos = c0;
          let ph = livePhase[p];
          let e = startEnv;
          for (let k = 0; k < chunk; k++) {
            e += (targetEnv - e) * envAlpha;
            const v = aCos * SIN[((ph + QUARTER_TURN) >>> 0) >>> 20] + aSin * SIN[ph >>> 20];
            out[offset + k] += v * gain * e;
            ph = (ph + dph) >>> 0;
            aSin += ds;
            aCos += dc;
          }
          livePhase[p] = ph;
        }
      } else {
        for (let p = 0; p < P; p++) {
          const fScaled = activeFreqs[p] * midPitch;
          if (fScaled <= 0 || fScaled >= nyqLimit) continue;
          const dph = Math.round(fScaled * invSrU32) >>> 0;
          const s0 = _prevSin[p];
          const s1 = targetSin[p];
          if (s0 === 0 && s1 === 0) {
            livePhase[p] = (livePhase[p] + Math.imul(dph, chunk)) >>> 0;
            continue;
          }
          const ds = (s1 - s0) * invChunk;
          let aSin = s0;
          let ph = livePhase[p];
          let e = startEnv;
          for (let k = 0; k < chunk; k++) {
            e += (targetEnv - e) * envAlpha;
            out[offset + k] += aSin * SIN[ph >>> 20] * gain * e;
            ph = (ph + dph) >>> 0;
            aSin += ds;
          }
          livePhase[p] = ph;
        }
      }

      // Advance shared pitch, env, and noteAgeSec accurately for the next chunk
      if (glideAlpha >= 0.999) {
        pitch = targetPitch;
      } else {
        pitch = startPitch + (targetPitch - startPitch) * (1 - Math.pow(1 - glideAlpha, chunk));
      }
      if (envAlpha >= 0.999) {
        env = targetEnv;
      } else {
        env = startEnv + (targetEnv - startEnv) * (1 - Math.pow(1 - envAlpha, chunk));
      }
      noteAgeSec += chunk / sr;

      _prevSin.set(targetSin);
      if (hasCos) _prevCos.set(targetCos);
      offset += chunk;
    }

    field.pitch = pitch;
    field.env = env;
    field.noteAgeSec = noteAgeSec;
  }

  /**
   * Stereo analytic signal renderer (FOURIER-SPEC.md §3.3):
   *   L = I_cos (cosine sum), R = Q_sin (sine sum).
   * If `cosPlanes` is absent, routes the plane to both cosine (L) and sine (R) as a 90° analytic pair.
   */
  renderStereo(outL, outR, startSample, n) {
    const {
      P, C, phase, phase0, dphase, planes, cosPlanes,
      slotLen, fadeN, gain, slotGain, _colScale: colScale,
    } = this;
    let i = 0;
    while (i < n) {
      const g = startSample + i;
      const slot = Math.floor(g / slotLen);
      if (slot >= planes.length) return;
      const slotStart = slot * slotLen;
      const off = g - slotStart;
      const segLen = Math.min(n - i, slotLen - off);
      const sinPlane = planes[slot];
      const cosPlane = cosPlanes && cosPlanes[slot] ? cosPlanes[slot] : sinPlane;
      const sg = slotGain ? slotGain[slot] : 1;

      for (let p = 0; p < P; p++) {
        phase[p] = (phase0[p] + (off * dphase[p]) % U32) >>> 0;
      }

      for (let k = 0; k < segLen; k++) {
        const pos = off + k;
        const cf = pos * colScale;
        let c0 = cf | 0;
        if (c0 > C - 1) c0 = C - 1;
        const c1 = c0 < C - 1 ? c0 + 1 : C - 1;
        const frac = cf - c0;
        const w0 = 1 - frac;
        const w1 = frac;

        let accL = 0, accR = 0;
        for (let p = 0; p < P; p++) {
          const row = p * C;
          const ampCos = cosPlane[row + c0] * w0 + cosPlane[row + c1] * w1;
          const ampSin = sinPlane[row + c0] * w0 + sinPlane[row + c1] * w1;
          const ph = phase[p];
          accL += ampCos * SIN[((ph + QUARTER_TURN) >>> 0) >>> 20];
          accR += ampSin * SIN[ph >>> 20];
          phase[p] = (ph + dphase[p]) >>> 0;
        }

        let f = 1;
        if (fadeN > 0) {
          if (pos < fadeN) f = 0.5 * (1 - Math.cos((Math.PI * pos) / fadeN));
          else if (pos >= slotLen - fadeN) {
            const j = slotLen - 1 - pos;
            f = 0.5 * (1 - Math.cos((Math.PI * j) / fadeN));
          }
        }
        const scale = f * gain * sg;
        outL[i + k] += accL * scale;
        outR[i + k] += accR * scale;
      }
      i += segLen;
    }
  }
}

/**
 * Memoryless soft-knee limiter, shared by every engine so live and export stay identical.
 * Unity slope up to `threshold`, then a tanh shoulder approaching `ceiling`.
 */
export function applySoftKnee(buf, n, threshold = 0.7, ceiling = 1.0) {
  const t = Math.max(0.05, Math.min(0.999, threshold)) * ceiling;
  const range = Math.max(1e-6, ceiling - t);
  for (let i = 0; i < n; i++) {
    const x = buf[i];
    const a = x < 0 ? -x : x;
    if (a <= t) continue;
    const y = t + range * Math.tanh((a - t) / range);
    buf[i] = x < 0 ? -y : y;
  }
}

/** Render a whole timeline through the exact same path as the live engine. */
export function renderTimeline(timeline, opts = {}) {
  const { sampleRate = 48000, gain = 1, kneeThreshold = 0.7, ceiling = 1, limiter = true } = opts;
  const core = new AdditiveCore({
    ...timeline,
    sr: sampleRate,
    gain,
    slotGain: timeline.slotGain || null,
    cosPlanes: timeline.cosPlanes || null,
    quadratureMode: timeline.quadratureMode || "off",
    speed: opts.speed ?? timeline.speed ?? 1,
  });
  core.setPlanes(timeline.planes, timeline.cosPlanes || null);
  const total = core.totalSamples;
  const out = new Float32Array(total);
  core.render(out, 0, total);
  if (limiter) applySoftKnee(out, total, kneeThreshold, ceiling);
  return out;
}
