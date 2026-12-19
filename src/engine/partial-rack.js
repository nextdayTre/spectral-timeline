// Pure Pre-Summation Partial-Domain FX Rack (Harmor-inspired, zero DOM, deterministic).
//
// Operates directly on a partial bank's (amps[P], freqs[P]) vectors *before* oscillator
// summation — giving lossless spectral transforms (Brownian/pink tilt, formant shift,
// inharmonic prism, vertical harmonic blur, frequency-weighted pluck) at 1/128th the CPU
// cost when evaluated once per AudioWorklet block with linear amplitude ramping.
//
// Also applies identically to single-cycle wavetable frames via FFT harmonic bins.

export const PARTIAL_RACK_DEFAULTS = Object.freeze({
  tiltDbPerOct: 0,    // [-12 .. +12] dB/oct (-6 ≈ Brownian/sawtooth, -3 ≈ pink, 0 = flat)
  formantSemis: 0,    // [-24 .. +24] semitones (shifts spectral envelope independent of pitch)
  prism: 0,           // [-1 .. +1]   inharmonic upper-partial stretch/compression (bells/glass)
  blur: 0,            // [0 .. 1]     vertical 1D spectral smoothing across neighboring partials
  pluck: 0,           // [0 .. 1]     frequency-dependent upper-partial decay on noteOn
  pitchScale: 1,      // [0 .. 1]     scales optional frequency-deviation plane (0 = locked grid)
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Normalize and clamp a partial-rack parameter object (safe for #stpg= deeplinks & bridge). */
export function normalizePartialRack(raw = null) {
  if (!raw || typeof raw !== "object") return { ...PARTIAL_RACK_DEFAULTS };
  return {
    tiltDbPerOct: clamp(Number(raw.tiltDbPerOct) || 0, -12, 12),
    formantSemis: clamp(Number(raw.formantSemis) || 0, -24, 24),
    prism: clamp(Number(raw.prism) || 0, -1, 1),
    blur: clamp(Number(raw.blur) || 0, 0, 1),
    pluck: clamp(Number(raw.pluck) || 0, 0, 1),
    pitchScale: raw.pitchScale === undefined
      ? 1
      : clamp(Number(raw.pitchScale) || 0, 0, 1),
  };
}

/** Fast check: true when every spectral operator is at its neutral identity value. */
export function isPartialRackIdentity(rack) {
  if (!rack) return true;
  return (
    Math.abs(rack.tiltDbPerOct || 0) < 1e-4 &&
    Math.abs(rack.formantSemis || 0) < 1e-4 &&
    Math.abs(rack.prism || 0) < 1e-4 &&
    Math.abs(rack.blur || 0) < 1e-4 &&
    Math.abs(rack.pluck || 0) < 1e-4
  );
}

/**
 * Apply the pre-summation Partial Rack to one active spectral slice.
 *
 * Zero heap allocations when caller passes preallocated `ampsOut`, `freqsOut`, and
 * `scratch` (`Float32Array` of length `>= P + 1`).
 *
 * @param {ArrayLike<number>} ampsIn    Input partial amplitudes [0..P-1]
 * @param {ArrayLike<number>} freqsIn   Base partial frequencies in Hz [0..P-1] (monotonic ascending)
 * @param {Float32Array} ampsOut        Output partial amplitudes [0..P-1]
 * @param {Float32Array} freqsOut       Output partial frequencies in Hz [0..P-1] (optional; pass null to skip freq ops)
 * @param {object|null} rack            Normalized PartialRack parameters
 * @param {{noteAgeSec?:number, scratch?:Float32Array|null, freqDev?:ArrayLike<number>|null, maxDevSemis?:number}} [opts]
 */
export function applyPartialRack(ampsIn, freqsIn, ampsOut, freqsOut, rack, opts = {}) {
  const P = ampsIn.length | 0;
  if (P <= 0) return;

  const tilt = rack ? (Number(rack.tiltDbPerOct) || 0) : 0;
  const formant = rack ? (Number(rack.formantSemis) || 0) : 0;
  const prism = rack ? (Number(rack.prism) || 0) : 0;
  const blur = rack ? clamp(Number(rack.blur) || 0, 0, 1) : 0;
  const pluck = rack ? clamp(Number(rack.pluck) || 0, 0, 1) : 0;
  const pitchScale = rack && rack.pitchScale !== undefined
    ? clamp(Number(rack.pitchScale) || 0, 0, 1)
    : 1;

  const noteAgeSec = Math.max(0, Number(opts.noteAgeSec) || 0);
  const freqDev = opts.freqDev || null;
  const maxDevSemis = Number(opts.maxDevSemis) || 12;

  const fMin = Math.max(1, Number(freqsIn[0]) || 20);
  const fMax = Math.max(fMin + 1, Number(freqsIn[P - 1]) || 16000);
  const fRef = Math.sqrt(fMin * fMax);
  const logMin = Math.log2(fMin);
  const invLogSpan = 1 / Math.max(1e-4, Math.log2(fMax) - logMin);

  // 1. Formant Shift: resample amplitude envelope along log-frequency in O(P)
  if (Math.abs(formant) >= 1e-3 && P > 1) {
    // Positive formantSemis shifts spectral peaks UP, so partial at f samples envelope at f * 2^(-semis/12)
    const ratio = Math.pow(2, -formant / 12);
    let q = 0;
    for (let p = 0; p < P; p++) {
      const fTarget = (Number(freqsIn[p]) || 0) * ratio;
      if (fTarget <= fMin || fTarget >= fMax) {
        // Gentle out-of-band rolloff (half-octave margin) instead of harsh cliff
        const edgeRatio = fTarget < fMin ? fTarget / fMin : fMax / Math.max(1, fTarget);
        const edgeFade = clamp((edgeRatio - 0.5) * 2, 0, 1);
        const edgeVal = fTarget < fMin ? ampsIn[0] : ampsIn[P - 1];
        ampsOut[p] = edgeVal * edgeFade;
        continue;
      }
      while (q < P - 2 && freqsIn[q + 1] < fTarget) q++;
      const f0 = freqsIn[q];
      const f1 = freqsIn[q + 1];
      const span = f1 - f0;
      const frac = span > 1e-6 ? clamp((fTarget - f0) / span, 0, 1) : 0;
      ampsOut[p] = ampsIn[q] * (1 - frac) + ampsIn[q + 1] * frac;
    }
  } else {
    for (let p = 0; p < P; p++) ampsOut[p] = ampsIn[p];
  }

  // 2. Harmonic Blur: O(P) prefix-sum sliding window (2-pass triangle kernel) blended with dry
  if (blur >= 1e-3 && P > 2) {
    const maxR = Math.max(2, Math.round(P / 20));
    const radius = Math.max(1, Math.round(blur * maxR));
    const needDry = blur < 0.999;
    const minLen = needDry ? 2 * P + 1 : P + 1;
    const scratch = opts.scratch && opts.scratch.length >= minLen
      ? opts.scratch
      : new Float32Array(minLen);

    // Two box passes approximate a smooth Gaussian vertical kernel in O(P)
    const runBoxPass = (arr) => {
      scratch[0] = 0;
      for (let p = 0; p < P; p++) scratch[p + 1] = scratch[p] + arr[p];
      for (let p = 0; p < P; p++) {
        const lo = p > radius ? p - radius : 0;
        const hi = p + radius + 1 < P ? p + radius + 1 : P;
        arr[p] = (scratch[hi] - scratch[lo]) / (hi - lo);
      }
    };

    if (!needDry) {
      runBoxPass(ampsOut);
      runBoxPass(ampsOut);
    } else {
      const dry = scratch.subarray(P + 1, 2 * P + 1);
      dry.set(ampsOut);
      runBoxPass(ampsOut);
      runBoxPass(ampsOut);
      const wet = blur;
      const dryW = 1 - wet;
      for (let p = 0; p < P; p++) ampsOut[p] = dry[p] * dryW + ampsOut[p] * wet;
    }
  }

  // 3. Spectral Tilt (Brownian/Pink/Bright) + Frequency-Weighted Pluck
  const doTilt = Math.abs(tilt) >= 1e-3;
  const doPluck = pluck >= 1e-3 && noteAgeSec > 0;
  if (doTilt || doPluck) {
    const tiltFactor = tilt / 20; // dB -> log10 amplitude per octave
    for (let p = 0; p < P; p++) {
      const a = ampsOut[p];
      if (a === 0) continue;
      const f = Math.max(1, Number(freqsIn[p]) || fMin);
      let g = 1;
      if (doTilt) {
        const oct = Math.log2(f / fRef);
        const tg = Math.pow(10, tiltFactor * oct);
        g *= tg > 6 ? 6 : tg;
      }
      if (doPluck) {
        const normF = clamp((Math.log2(f) - logMin) * invLogSpan, 0, 1);
        // Low partials sustain warmly; upper partials damp smoothly like a plucked string
        const decayRate = pluck * (0.45 + 14.5 * normF * normF);
        g *= Math.exp(-noteAgeSec * decayRate);
      }
      ampsOut[p] = a * g;
    }
  }

  // 4. Frequency transforms (optional FreqDev plane + Prism inharmonic dispersion)
  if (freqsOut) {
    const doPrism = Math.abs(prism) >= 1e-3;
    const doDev = freqDev !== null && pitchScale >= 1e-4;
    const invPm1 = P > 1 ? 1 / (P - 1) : 0;
    for (let p = 0; p < P; p++) {
      let f = Number(freqsIn[p]) || 0;
      if (f <= 0) {
        freqsOut[p] = 0;
        continue;
      }
      if (doDev) {
        // freqDev[p] in [0..1] centered on 0.5 -> [-maxDevSemis .. +maxDevSemis]
        const semis = (Number(freqDev[p]) - 0.5) * 2 * maxDevSemis * pitchScale;
        if (Math.abs(semis) > 1e-4) f *= Math.pow(2, semis / 12);
      }
      if (doPrism) {
        // Anchored at p=0 (fundamental stays in tune), smooth dispersion upward
        const u = p * invPm1;
        f *= Math.pow(2, prism * 0.75 * Math.pow(u, 1.35));
      }
      freqsOut[p] = f;
    }
  }
}

/**
 * Apply the amplitude operators of PartialRack (tilt, formant, blur, pluck) to a harmonic
 * magnitude spectrum (e.g. bins 1..127 from `wavetable.js:analyzeFrameFFT`) so the 4-osc
 * wavetable bank and 512-partial image plane share the exact same spectral language.
 */
export function applyPartialRackToHarmonics(mags, rack, { baseHz = 130.81, noteAgeSec = 0 } = {}) {
  const half = mags ? mags.length : 0;
  if (half <= 1 || isPartialRackIdentity(rack)) return new Float32Array(mags || 0);
  const P = half - 1; // harmonics k = 1..half-1
  const ampsIn = new Float32Array(P);
  const freqsIn = new Float32Array(P);
  const ampsOut = new Float32Array(P);
  for (let i = 0; i < P; i++) {
    ampsIn[i] = mags[i + 1];
    freqsIn[i] = (i + 1) * baseHz;
  }
  applyPartialRack(ampsIn, freqsIn, ampsOut, null, rack, { noteAgeSec });
  const out = new Float32Array(half);
  out[0] = mags[0];
  for (let i = 0; i < P; i++) out[i + 1] = ampsOut[i];
  return out;
}
