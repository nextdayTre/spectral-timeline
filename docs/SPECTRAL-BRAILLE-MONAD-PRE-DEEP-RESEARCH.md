# Spectral Braille & The Harmonic Cell Monad — Pre-Deep-Research Answers

*Anchor companion to [SPECTRAL-BRAILLE-MONAD.md](./SPECTRAL-BRAILLE-MONAD.md). Prepared 2026-12-19, before any external literature search. This is the context anchor for the deep research session: start here, treat labelled results as working facts to check, and replace [OPEN] entries with sourced answers.*

> **Scope.** This file answers the §7 questions only as far as definitions, arithmetic and small deterministic numeric checks allow. It is not a literature review; the standard references named below are starting points to verify, not the product of a prior-art survey.

## Evidence Labels

| Label | Meaning |
|---|---|
| **[DERIVED]** | Follows from the definitions or elementary Fourier/Gabor mathematics; no empirical assumption. |
| **[NUMERIC]** | From a small deterministic check in this session; parameters are given so it can be reproduced. Not an auditory experiment. |
| **[STANDARD]** | A textbook result used as a starting point; confirm the exact citation in deep research. |
| **[PROVISIONAL]** | Our judgement or design guess. Test it; do not cite as fact. |
| **[OPEN]** | Cannot be answered before the deep research. |

## Answers at a Glance

| §7 question | Pre-deep answer | Label |
|---|---|---|
| **1a — prior art** | No survey done. Candidate basins are listed in §1.1. | OPEN |
| **1b — taper** | Raised-cosine/Gaussian edges cut the first sidelobe from −13.3 dB (rectangle) to −31.5 dB (Hann) or −43.3 dB (Gaussian σ = 0.2 L), at the cost of ENBW 1.00 → 1.45–1.50 bins. A very short 10% taper barely helps. | DERIVED + NUMERIC |
| **2a — dot and gap** | With a Hann STFT of length $T_w$: gap ≥ $T_w$ reads fully dark; gap 0.5 $T_w$ gives ≈15 dB contrast; gap 0.25 $T_w$ only ≈6 dB. Dots shorter than ≈0.75 $T_w$ read dimmed. Set both dot and gap near $T_w$. | NUMERIC |
| **2b — vertical tuning** | Compare each interval with ERB: at C4 a fifth is 2.47 ERB and a major third 1.28 ERB (both clear the band for pure-sine dots); at C2 a major third is 0.54 ERB (inside one band); a semitone is 0.12–0.50 ERB across C2–C7. Multi-harmonic sub-planes add upper-overtone beats (Sethares). | PROVISIONAL |
| **2c — 512-bit comparison** | 64 eight-dot cells = 512 bits exactly; 155 decimal digits ≈ 514.8 bits. Raw capacity is essentially a tie; SNR and pleasantness are not settled by counting. | DERIVED |
| **3a — comb count** | No defensible numerical answer before experiments. Disjoint partials ≠ separate percepts; co-onset harmonic comb tones are expected to fuse. Plan provisionally for ≈2–4 streams at best. | OPEN + PROVISIONAL |
| **3b — I/Q** | One I/Q pair in one bin is one sinusoid, not two audible layers; phase-only separation is for a coherent receiver. Independent AM/FM (common fate) is a plausible cue and changes the spectrum. | DERIVED + PROVISIONAL |
| **4 — aperture** | Both generate AM sidebands when time-varying: $G(u,p)$ is 2D per-partial & speed-coupled (zero sidebands when frozen, scales with $|du/dt|$); $g(t)s(t)$ is 1D broadband wall-clock gating. Feather temporal edges over ≈$T_w$; use the §1.2 table. | DERIVED + NUMERIC |
| **5 — coupling** | Use dimensionless $v=|du/dt|\,T_\text{ref}$ and chain-rule spectral flux $dA/dt=(\partial A/\partial u)\cdot(du/dt)$ (so constant-speed sweeps across glyph edges still fire Grain/Brake). Unit RMS + disjoint supports makes $\sum w^2=1$ a power rule; with overlap it is a measured target. Literature = OPEN. | DERIVED + PROVISIONAL |
| **6a — piano roll** | A semitone lane at root $f$ needs $T_w\gtrsim 1/[f(2^{1/12}-1)]$: 0.257 s at C2, 0.064 s at C4, 0.016 s at C6. On a 512-row / 16 kHz linear example (Δf = 31.25 Hz) a semitone is 0.5 bin at C4, 1 bin at C5, 2 bins at C6—no comfortable 12-lane roll over the register; use constant-Q or a register-varying window. | DERIVED + NUMERIC |
| **6b — keyboard prior** | Plausible (familiar 7-white/5-black grouping) but no evidence yet. | OPEN |

---

## 1. Psychoacoustic & Harmonic Typography

### 1.1 Prior art — not surveyed here [OPEN]

We have not done a literature search. Do not cite this section as a prior-art finding. The candidate search basins are:

- spectrogram text art, audio steganography and acoustic barcodes (including image-in-spectrum storage);
- slow-scan television (SSTV) as the classic image-through-spectrum precedent;
- historical graphical & optical pitch-lane additive synthesizers: **ANS Synthesizer** (Evgeny Murzin, 1958 — 720-partial, 72-tone/octave logarithmic optical mask on black glass) and **UPIC** (Iannis Xenakis, 1977);
- classic image-to-spectrum composition tools (MetaSynth, Coagula, AudioPaint — names need verification);
- spectral music / “instrumental synthesis”, just-intonation scale design, and spectrum-to-scale consonance theory (William Sethares, *Tuning, Timbre, Spectrum, Scale*);
- Constant-Q and Variable-Q spectral analysis (Brown 1991; Schörkhuber & Klapuri 2010);
- visual-to-audio sensory-substitution displays (e.g. the vOICe) as an adjacent readability literature;
- the literal phrase “harmonic typography”.

Suggested search strings: “spectrogram font”, “spectrogram text art”, “audio steganography spectrogram image”, “ANS synthesizer Murzin optical mask”, “Xenakis UPIC graphical synthesis”, “Sethares tuning timbre spectrum scale dissonance curve”, “Variable-Q transform Schörkhuber Klapuri”, “instrumental synthesis spectral music”, “sensory substitution visual-to-audio reading”, “tonal consonance critical bandwidth”.

### 1.2 Tapered stroke ends and leakage — quantified [DERIVED + NUMERIC]

Model a horizontal stroke as one partial at $f_0$ gated for a length $L$ by an envelope $e(t)$. Its spectrum around the carrier is $E(f-f_0)$. The numbers below are the normalised DTFT of $e[n]$ for $N=4096$ samples; width is in bins of $1/L$; ENBW is the equivalent noise bandwidth in bins. No extra STFT window is applied — $e$ is the gate itself.

| Envelope | First sidelobe | −3 dB full width (bins) | ENBW (bins) |
|---|---:|---:|---:|
| Hard rectangle | −13.3 dB | 0.89 | 1.00 |
| Tukey α = 0.1 (5% taper each edge) | −13.3 dB | 0.94 | 1.04 |
| Tukey α = 0.5 | −15.1 dB | 1.16 | 1.22 |
| Hann (full raised cosine) | −31.5 dB | 1.45 | 1.50 |
| Gaussian, σ = 0.2 L | −43.3 dB | 1.38 | 1.45 |

The first row is the classical rectangle-window result; the Hann row is the standard window-table result [STANDARD, see Harris 1978 in §8]. Two practical readings:

1. **A short serif is not enough.** A 10% raised-cosine edge leaves the first sidelobe at −13.3 dB. To get Hann-class suppression the envelope must be smooth over most of the stroke (or Gaussian over the whole length).
2. **The cost is resolution.** ENBW rises from 1.00 to about 1.45–1.50 bins; the −3 dB main lobe likewise broadens from 0.89 to 1.45 bins. So the pixel-rate law $R\times C_s\le B$ is unchanged in scaling, but its constant worsens by ≈45–50% (about half a bin of width) when the taper is real. This is the fixed-pixel-budget answer: you buy 18–30 dB of sidelobe suppression with about half a pixel of main-lobe width.

Gaussian σ = 0.2 L was the best of the sample (lowest sidelobes at ENBW 1.45). If compact support is required, use a full Hann. The same envelope spectrum applies along the frequency direction when the frequency feather is a smooth band rather than a hard row cut.

### 1.3 What to verify in deep research

- Compare the table with Harris (1978) for the window definitions you choose (Tukey α parameterisation varies).
- Whether “raised-cosine serif” should mean a taper over the whole stroke or only its endpoints; our numbers show the difference is large.
- Find prior art for type specifically, beyond generic windows.

---

## 2. Braille Geometry vs. Gabor Tiling & Consonance

Let $T_w$ be the analysis-window duration. With a Hann-window STFT of length $T_w$ (480 samples in the check below), the local magnitude at a carrier follows the windowed average of the partial's envelope.

### 2.1 Dot duration and inter-dot gap [NUMERIC]

Binary dot train: dot = $T_w$, gap varied; contrast = $20\log_{10}(\text{max estimate}/\text{min estimate})$ over one cycle.

| Gap / $T_w$ | Contrast (dB) |
|---:|---:|
| 0.25 | 5.6 |
| 0.50 | 14.9 |
| 0.75 | 32.2 |
| ≥ 1.0 | null (in the ideal test, ∞) |

Dot-brightness check with gap = $T_w$: a dot of 0.25 $T_w$ reaches 48% of full amplitude; 0.50 $T_w$ → 82%; 0.75 $T_w$ → 98%; ≥1 → 100%.

**Rule of thumb:** set dot duration and gap each to roughly the analysis-window length $T_w$ (at least ≈0.75 $T_w$ for a full-bright dot; ≥$T_w$ for a fully dark gap). Then use the Gabor relation $\Delta f\approx 1/T_w$ to choose the vertical spacing: the same $T_w$ that makes dots readable sets the frequency resolution and the usable column rate $C_s\lesssim 1/T_w$. Reverb was not simulated; a real room argues for gaps longer than the dry minimum.

### 2.2 Vertical frequency-ratio tuning [PROVISIONAL]

Use ERB as a formula-friendly modern proxy for the critical band: $\mathrm{ERB}(f)=24.7\,(4.37\,f/1000+1)$ Hz (Glasberg & Moore 1990; the same formula in the MathWorks hz2erb documentation). Compare the interval width in Hz with ERB at the root:

| root | $f_0$ Hz | ERB Hz | semitone Δ (ERB) | major third Δ (ERB) | fifth Δ (ERB) |
|---|---:|---:|---:|---:|---:|
| C2 | 65.4 | 31.8 | 3.9 (0.12) | 17.0 (0.54) | 32.7 (1.03) |
| C3 | 130.8 | 38.8 | 7.8 (0.20) | 33.9 (0.88) | 65.4 (1.68) |
| C4 | 261.6 | 52.9 | 15.6 (0.29) | 67.8 (1.28) | 130.8 (2.47) |
| C5 | 523.3 | 81.2 | 31.1 (0.38) | 135.5 (1.68) | 261.6 (3.22) |
| C6 | 1046.5 | 137.7 | 62.2 (0.45) | 271.0 (1.98) | 523.3 (3.80) |
| C7 | 2093 | 250.6 | 124.5 (0.50) | 542.0 (2.17) | 1046.5 (4.18) |

Reading: a semitone pair stays inside one critical band across this range (0.12–0.50 ERB) and is therefore a roughness candidate, not a “clean” interval. The major third is sub-band at C2/C3 but clears ERB from about C4. The fifth clears ERB from about C2 (borderline) and is comfortably above it from C3. So a consonant stack should use fifth/octave lanes (or wider spans) in the low register; triads with a major third want a higher register.

**Pure-sine dots vs. multi-harmonic sub-planes [PROVISIONAL]:** The table above governs **single-partial (pure-sine) glyphs** directly, because no overtones are present. When a green cell instead carries a **rich harmonic sub-plane** (overtones $2f, 3f, 4f\dots$), roughness is dominated by beating between upper partials (e.g. on a 12-TET major third, $5f_1$ beats ~14 cents against $4f_2$ even when the roots clear ERB). Deep research should separate tuning rules for pure-sine Braille dots from multi-harmonic sub-plane cells (cf. Sethares’ spectrum-dependent dissonance curves in §8).

This is a design criterion, not a theorem: Plomp & Levelt's critical-band account of tonal consonance is the starting point, and ERB is an approximation to their critical band. Check the original and modern roughness models before treating these numbers as perceptual predictions. Reverb and inharmonic partials will modify the picture.

### 2.3 512 bits: 64 eight-dot cells vs. 155 decimal digits [DERIVED]

- 8-dot Braille cell: $2^8=256$ patterns = 8 bits. 64 cells = 512 bits exactly.
- 6-dot cell: $2^6=64$ patterns = 6 bits. 512 bits would need $\lceil 512/6\rceil=86$ cells (85.33 carry 6-bit slots).
- 155 decimal digits: $155\log_2 10=514.8$ bits. (154 digits = 511.6 bits, short of the full range — hence 155.)
- So the symbol count is a near-exact tie in raw bits. Neither representation gains “capacity” by its number of glyphs; Shannon–Hartley capacity is set by bandwidth, SNR and the Gabor pixel-rate bound, not by symbol names. Whether Braille's sparse dot fill yields higher per-pixel SNR (the outline argument) or more pleasure is empirical — and the fill must stay in the sparse range to inherit that gain.

Priority: the meaningful research question is not “which has more bits” (a tie); it is “which is more reliably discriminable and more pleasant at equal bandwidth, time and power”.

---

## 3. Harmonic-Comb Multiplexing & Auditory Stream Segregation

### 3.1 How many disjoint combs before fusion? [OPEN + PROVISIONAL]

There is no defensible numeric answer before experiments. The safe statements:

- Disjoint partial supports give **linear** separability, not perceptual separability.
- A single harmonic series is a strong grouping cue; co-onset steady harmonic comb tones are expected to fuse into one timbre rather than be heard as separate voices.
- Stream segregation depends on differences in frequency, onset, amplitude, timbre and spatial location (Bregman 1990). “Disjoint comb” alone is one weak cue.
- **Provisional planning budget:** design for two, maybe three, simultaneous streams under favourable cues; treat more than about four as a target needing strong differences. This is a guess for testing, not a finding.

Deep research should bring in Bregman and stream-segregation results, critical-band masking and harmonic-fusion studies. Our ERB table (§2.2) is the first-order masking screen: partials from different cells falling inside one critical band compete.

### 3.2 Can I/Q or micro-modulation segregate overlapping cells? [DERIVED + PROVISIONAL]

- **I/Q at the same bin is one sinusoid.** $a\cos\omega t+b\sin\omega t=\sqrt{a^2+b^2}\cos(\omega t-\phi)$. A coherent receiver can demodulate the two channels; the ear receives one frequency with one amplitude and phase. For the ordinary magnitude spectrogram, one blob.
- **Phase alone is not an audible label.** A cochlear/energy analysis cannot report “this energy came from the I cell, that from the Q cell”.
- **Independent time-varying envelopes are different.** Different onsets, AM rates, FM or glide (“common fate”) can provide grouping/segregation cues; that is micro-modulation, not phase separation, and it creates sidebands. Whether it overcomes harmonic fusion is an open research question.
- Stereo routing (L = I, R = Q) is a separate, genuinely spatial case; it is not the mono case to which the conjecture refers.

---

## 4. Aperture Synthesis & Sideband Physics — Pre-Deep Answer

Two operations that are often written as the same thing differ in **dimensionality and speed coupling**, though **both** generate AM sidebands whenever they vary in time:

1. **2D speed-coupled sub-plane aperture** — $\tilde A_m(u,p)=G_m(u,p)A_m(u,p)$. This is a pointwise per-partial mask in $(u,p)$. At fixed $u$ ($du_m/dt=0$) it is a static spectrum with **zero** modulation sidebands. Once $u_m(t)$ sweeps, however, partial $p$ is multiplied by the time-varying envelope $e_p(t)=G_m(u_m(t),p)A_m(u_m(t),p)$ and therefore generates per-partial AM sidebands $E_p(f-f_p)$ whose bandwidth scales proportionally with $|du_m/dt|$.
2. **1D broadband output-time gate** — $s_\text{out}(t)=g(t)s(t)$. This multiplies every partial simultaneously by one wall-clock envelope regardless of $u_m(t)$, yielding $S_\text{out}=G*S$ with Gabor broadening of order $1/\tau$ for a gate duration $\tau$. It cannot selectively notch individual frequency rows.

**Feather recommendation:** the §1.2 envelope table gives the quantitative answer for either temporal modulation path. A full Hann or Gaussian (σ≈0.2 L) temporal edge gives −31 to −43 dB first sidelobe versus −13 dB for a hard gate, at ENBW ≈1.45–1.5 bins. Use a feather of ≈$T_w$ — which is about one column at the maximum column rate $C_s=1/T_w$ (e.g. 480 samples at 48 kHz is 10 ms). In the frequency direction feather over at least ≈1 bin (≈1/$T_w$) or one lane, whichever is larger; at low register the ERB/lane interval criterion of §2.2 dominates.

No single “optimal” width exists independently of the analysis window. Because the STFT window already smears anything sharper than its own resolution, a feather narrower than $T_w$ buys little; far wider than $T_w$ costs glyph sharpness for no further spectral benefit. Test edge widths of roughly 0.5, 1 and 2 $T_w$ against both the visual mask and the measured sidebands.

---

## 5. Coupled Constant-Power Gain Dynamics — Pre-Deep Answer

Formal results we can carry into the design:

- Make velocity dimensionless: $v_m=|du_m/dt|\,T_\text{ref}$ (e.g. $T_\text{ref}=$ slot duration). Raw $|du/dt|$ has units $s^{-1}$.
- If each voice is normalised to unit short-time RMS and the voices have disjoint partial support, then $\sum_i w_i^2=1$ gives unit short-time total power (cross terms vanish). With overlapping supports — as the four Klein voices actually have — the energy has cross terms; treat $\sum w_i^2=1$ as a **target to enforce by measuring short-time RMS**, not an identity. “Constant-power crossfade” is the honest phrase, not “conservation law”.
- A gain driven only by $|du/dt|$ gives a static mix for a constant-speed ramp (constant speed → constant weights), and adding playhead acceleration $|d^2u/dt^2|$ alone still stays zero during a steady `SYNC` sweep across a Braille dot or Plasma Orb edge. The physically complete articulation driver is the **chain-rule spectral flux**:
  $$\frac{dA}{dt} = \frac{\partial A}{\partial u}\cdot\frac{du}{dt}$$
  (optionally combined with an acceleration term $\kappa |d^2u/dt^2|T_\text{ref}^2$ for hand-scrub flicks). Notice how cleanly this behaves: frozen playhead ($du/dt=0$) → $dA/dt=0$ (pure Sustain); sweeping across a flat horizontal bar ($\partial A/\partial u=0$) → $dA/dt=0$ (pure Sustain); steady `SYNC` sweep across a vertical glyph edge ($\partial A/\partial u\ne 0$) → positive flux fires **Grain** on entry, negative flux fires **Edge-Brake** on exit, scaled proportionally by speed. *(This matches the column-to-column `Δ` already used by `src/engine/adaptive-adsr.js`.)*
- A simple start for the four voices: non-negative bump functions $a_i(v)=\exp[-(v-v_i)^2/(2\sigma_i^2)]$, then $w_i=a_i/\sqrt{\sum_j a_j^2}$; add bias trims. This satisfies the normalisation by construction; measure the actual RMS.

**Precedent survey [OPEN]**: not done. Starting terms: constant-power pan law; vector synthesis (Prophet VS / Wavestation); wavetable position morphs; granular/transient–sustain decomposition; bowed-string stick–slip velocity curves; IRCAM transient/sustain splitting. Treat the physics analogies as heuristics until cited.

---

## 6. Piano-Roll Pitch Geometry & Register Scaling

### 6.1 The Gabor cost by register [DERIVED + NUMERIC]

For a semitone lane at root frequency $f$: $\Delta f=f(2^{1/12}-1)$. Using the Gabor rule $T_w\gtrsim 1/\Delta f$:

| root | semitone Δ Hz | $T_w\gtrsim$ s | max $C_s\approx 1/T_w$ |
|---|---:|---:|---:|
| C2 | 3.9 | 0.257 | ≈3.9 /s |
| C3 | 7.8 | 0.128 | ≈7.8 /s |
| C4 | 15.6 | 0.064 | ≈15.6 /s |
| C5 | 31.1 | 0.032 | ≈31.1 /s |
| C6 | 62.2 | 0.016 | ≈62.2 /s |
| C7 | 124.5 | 0.008 | ≈124.5 /s |

On a 512-row / 16 kHz linear grid (an illustrative example, not a FOURIER-SPEC profile), $\Delta f=31.25$ Hz. One semitone is 0.50 bin at C4, ≈0.99 bin at C5 and 1.99 bins at C6: even at C5 a lane is only about one bin, marginal for a windowed analysis, so a 512-row linear grid cannot give a comfortable 12-lane piano roll over most of the register. **A true 12-lane-per-octave piano roll across the register needs a log-frequency / constant-Q / Variable-Q (Morlet or VQT) analysis, or a register-dependent window and column rate.** *(Codebase note: `src/engine/spectrofield.js:blendMultiResBinsToColumn` already ships a dual-resolution 8192-pt / 1024-pt FFT blender as a lightweight stepping stone toward full VQT.)*

### 6.2 12-TET vs. just intonation [DERIVED]

Plain fifth 3/2 = 701.96 cents; 12-TET fifth = 700 cents. Just major third 5/4 = 386.31 cents; 12-TET = 400. Just scale cents: 0, 203.9, 386.3, 498.0, 702.0, 884.4, 1088.3, 1200 for $1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2$. Equal lane heights ⇒ 12-TET (convenient geometry, slightly impure ratios). Exact ratios ⇒ just-intonation lane map (uneven log spacing). You cannot have both equal lane heights and exact just ratios.

### 6.3 Which grammar, and does the keyboard pattern help? [OPEN + PROVISIONAL]

- No evidence yet that 12-TET beats a just-intonation lane map, or a hybrid, for reading. 12-TET has the simpler layout arithmetic (equal lanes, 12 per octave); the JI map has the exact consonance. Likely design: use the 12-lane octave block for layout positions, with tuning optionally mapped; test readability separately.
- The white-key (7 of 12) / black-key (5 of 12) grouping is a familiar binary pattern and a plausible prior for readers, but **no evidence** exists here. The cheapest test is a blind transcription pilot comparing lane maps with and without the keyboard colouring.
- Our tentative count: 12 lanes/octave, note names at lane mod 12 as in the §2 table of the main document; low-register lanes need the longer $T_w$ above.

---

## 7. Small Answers to the §6 First-Test Predictions

| §6 test | What can be said now | Status |
|---|---|---|
| 1. Shared-bank cost | Mixing is $O(M\!\cdot\!P)$ per block vs oscillator $P\cdot$chunk. With $P=512$, chunk=128, they cross near $M=128$ in operation count. | DERIVED |
| 2. Collision and I/Q | Amplitudes on one partial add to one coefficient; I/Q is one complex coefficient; magnitude shows $\sqrt{I^2+Q^2}$. | DERIVED |
| 3. Aperture-domain | See §4; static mask vs output gate differ. | DERIVED |
| 4. Blind readability | Must be measured; not answerable by argument. | OPEN |
| 5. Coupling bar | See §5: need normalisation, measure RMS, add acceleration. | DERIVED |
| 6. Piano-roll lane test | See §6 tables. | DERIVED + NUMERIC |

---

## 8. Standard References to Verify

These are starting citations found by a light lookup, not a survey:

- Plomp, R. & Levelt, W. J. M. (1965). *Tonal Consonance and Critical Bandwidth.* JASA 38(4), 548–560. DOI: 10.1121/1.1909741 — [AIP page](https://pubs.aip.org/asa/jasa/article-abstract/38/4/548/615274/Tonal-Consonance-and-Critical-Bandwidth).
- Glasberg, B. R. & Moore, B. C. J. (1990). *Derivation of auditory filter shapes from notched-noise data.* Hearing Research 47, 103–138. DOI: 10.1016/0378-5955(90)90170-T — [PubMed 2228789](https://pubmed.ncbi.nlm.nih.gov/2228789/).
- ERB formula $\mathrm{ERB}=24.7(4.37 f/1000+1)$: [MathWorks hz2erb documentation](https://kr.mathworks.com/help/releases/R2021b/audio/ref/hz2erb.html).
- Harris, F. J. (1978). *On the use of windows for harmonic analysis with the discrete Fourier transform.* Proc. IEEE 66(1), 51–83. DOI: 10.1109/PROC.1978.10837.
- Bregman, A. S. (1990). *Auditory Scene Analysis.* MIT Press. (To verify; not searched.)
- Gabor, D. (1946). *Theory of communication.* J. IEE 93, 429–457. (Classic; already the basis of FOURIER-SPEC §1.3.)
- Brown, J. C. (1991). *Calculation of a constant Q spectral transform.* JASA 89(1), 425–434. (To verify; Constant-Q baseline for §6.)
- Schörkhuber, C. & Klapuri, A. (2010). *Constant-Q transform toolbox for music processing.* SMC 2010. (To verify; Variable-Q / VQT extension for register-scaled piano-roll analysis.)
- Sethares, W. A. (1998 / 2005). *Tuning, Timbre, Spectrum, Scale.* Springer. (To verify; spectrum-dependent dissonance curves linking partial structure to optimal lane tuning.)
- Murzin, E. (1958) *ANS Synthesizer* (720-partial 72-tone/octave logarithmic optical mask) & Xenakis, I. (1977) *UPIC* — historical optical/graphical pitch-lane additive synthesis precedents to verify in §1.1.

## 9. What the Deep Research Session Still Must Do

1. Replace [OPEN] items with sourced answers; correct this file where our numbers or guesses fail.
2. Survey prior art for spectrogram type, harmonic typography, and optical/graphical pitch-lane synthesis including ANS and UPIC (Q1a).
3. Check the window-leakage numbers against Harris and choose the taper definition (§1.2).
4. Check Plomp–Levelt / ERB / Sethares roughness predictions separately for **pure-sine Braille dots** vs. **multi-harmonic Harmor sub-plane cells** (§2.2).
5. Find evidence on stream segregation for disjoint harmonic combs and modulation cues (§3).
6. Survey coupling-bar precedents and velocity / spectral-flux articulation curves (§5).
7. Survey Constant-Q / Variable-Q (Brown; Schörkhuber & Klapuri) trade-offs for piano-roll typography, and design the blind pilot test for whether a keyboard lane grammar aids reading (§6.3).

## 10. Repro Notes

- Window table: DTFT of $e[n]$, $N=4096$; width in bins of $1/L$; ENBW $=N\sum e_n^2/(\sum e_n)^2$; Gaussian σ = 0.2 L; Tukey α is the tapered fraction of total length. Decimal values rounded.
- Gap test: Hann window of $T_w=480$ samples; binary dot train; contrast in dB over one cycle; dot duration = $T_w$ except the brightness check.
- ERB: $\mathrm{ERB}(f)=24.7(4.37 f/1000+1)$ Hz; interval Δ from 12-TET $2^{k/12}$ and 3/2,5/4.
- Semitone window: $T_w\gtrsim1/\Delta f$; 512-row, 16 kHz linear grid gives $\Delta f=31.25$ Hz.
- These numeric checks are single deterministic calculations, not Monte Carlo estimates or human listening tests.
