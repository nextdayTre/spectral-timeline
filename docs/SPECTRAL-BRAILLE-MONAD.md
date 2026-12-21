# Spectral Braille & The Harmonic Cell Monad

**Open Conjecture & Deep Research Brief: Multi-Cell Time-Agnostic Planes, Vertical Piano-Roll Frequency Geometry, Negative-Space Amplitude Sculpting, Harmonic Calligraphy, and Shared-Bank Superposition**

*Standalone companion to [docs/SUITE-CAUSALITY.md](./SUITE-CAUSALITY.md) (§2.5), [docs/FOURIER-SPEC.md](./FOURIER-SPEC.md) (§1–§3), [src/engine/additive-core.js](../src/engine/additive-core.js), [src/engine/partial-rack.js](../src/engine/partial-rack.js), and [src/engine/adaptive-adsr.js](../src/engine/adaptive-adsr.js).*

*Pre-deep-research answers (evidence-labelled working answers to the §7 questions, for the deep research session): [SPECTRAL-BRAILLE-MONAD-PRE-DEEP-RESEARCH.md](./SPECTRAL-BRAILLE-MONAD-PRE-DEEP-RESEARCH.md).*

> **Philosophical Compass:** Mathematical expressions and visual planes are one lens on physical reality, never the sole vector of truth or possibility. In music and sound, symbols are *qualitative*. The beauty of image-to-audio synthesis is that it offers a compassionate reminder of how hard-edged visual definitions can feel—and invites us to design symbols, negative space, and synthesis planes whose geometry is simultaneously **visually legible** and **musically alive**.

> **Revision note.** This revision separates what is established in code from what is conjectured (§0), attaches conditions to the shared-bank claim (§1), adds the vertical piano-roll frequency geometry (§2), shifts the later sections by one, fixes the aperture coordinate convention used in §§3–4, narrows the I/Q and energy statements, adds a first-test programme (§6), corrects the decimal-digit count, and renumbers the open questions (§7). The conjecture has not been tested here; where a sentence is a design hope rather than a consequence, it now says so.

---

## 0. How to Read This Document: Claim Status

This is a conjecture package, not a results paper. Its statements fall into four classes:

| Status | Meaning | Examples in this document |
|---|---|---|
| **Established in code** | Observable in the current engine, cited to source | the shared per-partial oscillator bank; the zero-amplitude skip in `renderField`; one shared `WT POS` driver |
| **Mathematical consequence** | Follows from linear superposition once its conditions hold | shared-bank superposition with disjoint partial supports (C1–C4, §1) |
| **Design hypothesis** | Plausible, musically motivated, deliberately untested here | harmonic calligraphy; harmonic Braille; coupling-bar articulation |
| **Metaphor / compass** | Qualitative framing; no theorem asserted | “monad”, “railroad coupling bar”, “negative space sculpts decay” |

Two conventions hold throughout:

1. **Aperture coordinates.** A cell’s aperture $G_m$ is defined on its own sub-plane coordinates $(u,y)$ unless it is explicitly called a *time-domain gate*. Apertures and sub-planes are not mixed across coordinate systems (§3).
2. **Shared bank.** “One shared bank” means one $P$-partial additive voice with one phase accumulator per partial ($P$ fixed carrier frequencies), not $M$ independently phased voices summed after synthesis.
3. **Pitch geometry.** For cell and font geometry the vertical axis is a **pitch-lane axis** (a vertical piano roll): lanes are ordered pitches—12-TET semitone lanes by default, a just-intonation lane map allowed—repeating every octave. Linear-Hz rows remain a valid analysis axis and special case; §2 sets out the advantages and the Gabor-budget costs. In the equations $y$ is read as a pitch lane in this geometry; $p$ remains the bank’s partial index.

---

## 1. The Core Conjecture: The Display Plane as a Lattice of Sub-Planes

Harmor’s defining breakthrough was treating a 2D image plane $A(u, y)$ as **time-agnostic**: the additive oscillator bank runs free in continuous phase, while horizontal position $u(t) \in [0, 1]$ (`WT POS`) is simply a malleable modulator.

This conjecture takes the next structural leap:

> **Core Conjecture (Display Plane as a Lattice of Sub-Planes).** Treat the rectangular canvas not as one monolithic bitmap, but as a black carrier plane populated by $M$ discrete green cells. Each cell $m$ is *its own* time-agnostic synthesis sub-plane $A_m(u,y)$ with its own $u_m(t)\in[0,1]$, aperture $G_m(u,y)$ and timbre. The audio is a **single shared-bank superposition** of the apertured sub-planes—not the post-synthesis sum of $M$ separate synth engines.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                            BLACK CARRIER SPACE                          │
│        zero-amplitude guard space (skipped partials · cheap, not free) │
│                                                                         │
│   ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐  ┌──┐    │
│   │R1│  │R2│  │R3│  │R4│  │R5│  │R6│  │R7│  │R8│  │R9│  │..│  │RM│    │
│   └──┘  └──┘  └──┘  └──┘  └──┘  └──┘  └──┘  └──┘  └──┘  └──┘  └──┘    │
│   u1(t) u2(t) u3(t) ...  each cell: own WT POS, aperture & timbre       │
│                                                                         │
│                  ▼  block-rate sum of apertured sub-plane columns  ▼    │
│               ONE shared continuous-phase AdditiveCore bank             │
└─────────────────────────────────────────────────────────────────────────┘
```

### The Working Conjecture, Stated Precisely

Let the bank have $P$ partials at fixed frequencies $f_p$ and one shared phase accumulator $\theta_p$ per partial, clocked at sample rate $f_s$. At block rate, define the apertured sub-plane

$$\tilde A_m(u,p) = G_m(u,p)\,A_m(u,p)$$

and the composite partial amplitudes

$$a_p(t)=\sum_{m=1}^{M} w_m(v_m(t))\,\tilde A_m\!\big(u_m(t),p\big),\qquad s(t)=\sum_{p=0}^{P-1} a_p(t)\,\sin\theta_p(t),\qquad \theta_p(t+1)=\theta_p(t)+\frac{2\pi f_p}{f_s}.$$

The $v_m$ are the normalised playhead velocities defined in §4 (setting $w_m=1$ recovers a plain equal-weight collage).

The claim is conditional on four things:

- **C1 — One carrier grid.** Every cell is sampled on the same $P$ fixed partial frequencies; no cell owns a private oscillator.
- **C2 — Disjoint support for independent cells.** For cells intended to remain independent, the supports $S_m(t)=\{p:\tilde A_m(u_m(t),p)\ne 0\}$ are pairwise disjoint at each instant. Then each $a_p$ belongs to one cell, and the sum is also the sum of the cells’ energies.
- **C3 — One phase per partial.** The bank has one complex coefficient per partial per block (the optional I/Q pair supplies its real and imaginary parts). Independent pitch glides, phases or envelopes on the *same* partial are not representable; there the cells fuse.
- **C4 — Power normalisation.** With unit short-time RMS per active cell and non-negative weights satisfying $\sum_m w_m^2=1$, the composite has unit short-time power. Without those conditions $w$ is only an amplitude mixer.

**Subject to C1–C4**, the composite’s oscillator work is that of one $P$-partial AllWave voice, independent of $M$, and its spectral support is the union of the cells’ supports. This is a statement about waveform synthesis. It does not say that an arbitrary collection of planes can be recovered separately from a magnitude spectrogram.

### What Is Actually Shared — and What It Costs

1. **Shared oscillator bank — the real saving.**
   The per-sample oscillator loop is $P\cdot\text{chunk}$ multiply-accumulates whatever $M$ is. Pre-summation adds $O(M\cdot P)$ per block: with a 512-partial bank and a 128-sample block, $M=128$ cells of mixing already rivals the $512\times128$ oscillator loop. Per-cell `PartialRack` filtering adds $M$ rack applications; today the rack is applied once to the whole vector. The accurate headline is therefore: **one bank’s oscillator cost, plus an $M$-dependent mixing cost.** For modest $M$ the share is real; it is not a claim that total cost is independent of $M$.

2. **Negative space is silent, not free.**
   `AdditiveCore.renderField()` skips the per-sample loop for a partial only when both the previous and next amplitude (and their cosine partners) are exactly zero—the `s0 === 0 && s1 === 0` branches in `src/engine/additive-core.js`. The loop still visits all $P$ partials, advances their phases, and a partial leaving non-zero amplitude still ramps down for one block. The power saving is exact for exact zeros; the CPU saving is “no per-sample inner loop”, not zero. And the `+10 to +16 dB` sparse-contour advantage (`FOURIER-SPEC.md` §2) is a fixed-total-power statement: it appears when active fill stays sparse and the level is renormalised per column. A collage preserves it only if its *total* active fill stays in that range.

3. **Ways independent planes can share one bank.**
   - **Disjoint frequency supports**—separate vertical bands, or disjoint harmonic combs (chord-tone combs, odd/even partials, dyadic $2^k$ octave combs)—are the clean condition. This is ordinary frequency-division multiplexing: linear superposition is exact, and there is no extra oscillator cost because they are simply different partials of the same $P$-partial bank.
   - **Disjoint horizontal slots** are time-division sequencing (a breathing Braille strip); also ordinary.
   - **Co-located partials** add their amplitudes into one combined envelope. That is linear too, but it is one fused voice, not two recoverable ones.
   - **I/Q quadrature is not a second *visible* layer.** $a\cos\omega t+b\sin\omega t=\sqrt{a^2+b^2}\cos(\omega t-\phi)$: one tone with one magnitude and one phase at that bin. A phase-coherent receiver can demultiplex I and Q; a magnitude STFT displays their vector sum. Orthogonality also assumes a complete cycle (slowly varying envelopes) and degrades with fast envelopes. I/Q is useful for coherent detection, stereo analytic routing and the Chime’s phase ladder—not for “zero phase collision” between two glyphs sharing a bin.

4. **Where the boundary lies.**
   A $P$-partial block supplies at most $P$ complex coefficients ($2P$ real lanes with I/Q). That is a real expressive budget: it can be spent differently—bands, combs, sparse supports—but not multiplied. Where two cells occupy the same partial and phase carrier at the same instant, they merge additively into one combined envelope rather than two independently pitch-gliding voices. Co-located cells may still sound interesting; they just cannot be claimed as separately legible channels in the default magnitude view.

---

## 2. Frequency Geometry: The Vertical Piano Roll

The cell-and-font programme needs a geometry for $y$. The amendment here is to treat the frequency axis as a **vertical piano roll**—a pitch-lane axis rather than a uniform Hz ruler—and to let its pitch mathematics drive rectangle sizes, font metrics and spacing.

### What a Pitch-Lane Axis Is

A piano roll plots pitch on its vertical axis: one lane per semitone, twelve lanes per octave, with the keyboard’s black/white pattern repeating each octave. In 12-TET a lane $n$ sits at $f_n=f_\text{ref}\,2^{n/12}$ and is 100 cents tall wherever it appears. Lane distances are then intervals by construction: minor third = 3 lanes, major third = 4, perfect fifth = 7, octave = 12. A just-intonation variant replaces the 12-TET lane centres with a chosen ratio set (e.g. $1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2$); the octave still repeats, but lane spacing in log-frequency is now uneven. Both are piano-roll-like; the first is a true equal-lane piano roll.

| lane mod 12 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 12-TET name | C | C♯ | D | D♯ | E | F | F♯ | G | G♯ | A | A♯ | B |
| key | white | black | white | black | white | white | black | white | black | white | black | white |

AllWave already has a continuous log `freqAxis` option (`FOURIER-SPEC.md` §4.1). The piano-roll proposal adds two things: **quantisation to named lanes**, and the **octave block (12 lanes) as the repeating layout module**. Where §§3–4 write the sub-plane as $A_m(u,y)$, $y$ may be read as such a pitch lane; where a literal linear-Hz bin is meant, the text says “Hz bin”.

### Why It Is Attractive for Rectangles, Fonts and Spacing

- **One module for every rectangle size.** Take the lane for height and the column for width. A dot is $h$ lanes tall; dot spacing is an integer lane gap; an octave tile is exactly 12 lanes; a six-dot Braille cell is two columns × three selected lanes (e.g. offsets 0, +7, +12 for root–fifth–octave; or 0, +4, +7 for a major triad). Cell boxes, letter heights, stroke weights and guard margins all become integer multiples of a musically meaningful unit rather than arbitrary pixel counts.
- **Font metrics become intervals.** Specify baseline, x-height, cap height, stroke weight and inter-stroke gaps in lanes: for example x-height = 7 lanes (a fifth), cap height = 12 lanes (an octave), hairline = 1 lane, guard = 1 lane. Transposition is then a vertical translation by lanes, an octave repeat is a translation by 12, and changing key leaves the shape intact. A harmonic-font crossbar acquires an interval identity (a bar at the fifth is at lane +7), so consonant typography becomes a constraint over countable lane offsets.
- **The keyboard pattern is a ready-made binary design layer.** The white-key lanes (a C-major scale across octaves) and the black-key lanes (5 of every 12) offer two natural sub-lattices: white lanes for body strokes, black lanes for accents and diacritics, or vice versa. The pattern is already familiar to musicians, so a reader can infer pitch from lane position without a legend.
- **Octave self-similarity.** Every shape repeats its contour 12 lanes higher. This is the natural geometric partner of the dyadic $2^k$ combs and of the Chime’s octave ladder; a cell can be drawn once per octave block.
- **Guard rows are intervals too.** Guard bands become lane counts (“leave 2 lanes between dot rows”), so the spacing plan is simultaneously a readability budget and an interval statement—subject to the Gabor caveat below.

A specimen module to test (§6): 12-lane octave tile; six-dot Braille cells on lanes 0, +4, +7; dot height 1 lane; 2-lane guard between dot rows; x-height 7 lanes; stroke and hairline guard 1 lane; widths in columns set by the window’s Gabor resolution. These numbers are starting points for measurement, not claims.

### What It Costs — and Why the Linear Axis Remains a Valid Special Case

- **The Gabor budget is not uniform in pitch.** On a linear-Hz STFT grid $\Delta f$ is constant, so one semitone is about 3.9 Hz at C2 but about 62 Hz at C6 (roughly 16×). A window long enough to resolve adjacent semitone lanes low down (≈0.26 s for 3.9 Hz) limits the column rate to a few columns per second, while the same lane spacing is easy to resolve high up. A constant-Q / Morlet analyser, whose bandwidth scales with frequency, matches a piano-roll axis far better than a single fixed-window STFT. The lane grid is a layout grammar first: it does not create resolution. The pixel-rate law $R\times C_s\le B$ still binds, but it applies to the underlying Hz bins (or the analyser’s Q), not naively to “one row = one lane” everywhere.
- **12-TET is not just intonation.** The just fifth is 3/2 (≈702 cents); the 12-TET fifth is 700 cents. Equal lanes make triads convenient, not perfectly ratio-true. If exact ratios matter, use the just-intonation lane map (uneven log spacing).
- **It is a design coordinate, not a new synthesis resource.** The additive bank still has its $P$ frequency slots $f_p$. A lane must be mapped to one of those slots (or to the Hz range a slot occupies); C1–C4 are unchanged. The piano roll changes where you draw and how you dimension a glyph, not how many complex coefficients the bank can carry.
- **Registration becomes part of the typography.** Equal lane heights mean low lanes consume more frequency resolution per row. A font designed for one register may not be equally legible an octave lower; tests (§6) should include register sweeps.

---

## 3. Negative Space as Shape-Defined Amplitude Decay: Braille & Harmonic Calligraphy

### Where the Aperture Lives

An aperture $G_m$ in this document is a 2D mask on the cell’s **sub-plane** coordinates: $\tilde A_m(u,p)=G_m(u,p)A_m(u,p)$. At fixed $u$ ($du_m/dt=0$) it produces a static spectrum with zero AM sidebands; once $u_m(t)$ sweeps, partial $p$ is modulated by $e_p(t)=G_m(u_m(t),p)A_m(u_m(t),p)$ and therefore generates per-partial AM sidebands whose bandwidth scales with $|du_m/dt|$. A vertical zero is a spectral notch at that column; a horizontal zero is a gap along the modulator coordinate.

If instead a glyph mask gates the **output clock** (multiplying $s(t)$ by a 1D wall-clock envelope $g(t)$), it modulates every partial simultaneously regardless of $u_m(t)$: the STFT of the product is a broadband convolution $G*S$ with Gabor broadening of order $1/\tau$, and cannot selectively notch individual frequency rows. Which formulation and edge-feather width best preserves a silhouette under a real analysis window is an empirical question (Q4, §7). The 2D sub-plane aperture reading above is the one used in the rest of this brief.

### From Silhouette to Sound

When a solid green rectangle is carved by negative space into a symbol—whether a **6-dot / 8-dot Braille cell** or a line of **155 green digits encoding a 512-bit integer**—the geometry acquires a second, deeply musical layer:

- **Negative space creates legibility—visually and acoustically.**
  - Black space *between* cells acts as breath, rhythmic separation, and Gabor guard margin. That margin must be measured against the analysis window; it is not free.
  - Black cutouts *inside* a cell (the interior counter of `0` or `8`, the open jaw of `3`, the unlit dots of a Braille character) become **shape-defined amplitude shaping and spectral notches**: the silhouette is the amplitude mask, and it is an amplitude envelope for as long as $u_m$ sweeps.
- **Louis Braille’s Tactile Lattice as a Natural Spectral Code:**
  - Standard Braille is a sparse `2 × 3` dot cell (or `2 × 4` in 8-dot computer Braille): 64 and 256 possible patterns respectively—and 64 eight-dot cells carry 512 bits exactly.
  - If the three vertical dot rows are placed on a **consonant pitch set**—on the piano-roll axis, e.g. lane offsets 0, +7, +12 (root, fifth, octave) or 0, +4, +7 (major triad); in just intonation the ratios 1, 3/2, 2—every dot pattern is a subset of that set, so its pitch content is consonant *by construction*. That much is nearly tautological. Whether a given cell sounds “clean”, “breathing” or like a 2-step arpeggio depends on register, duration, envelope and roughness, and is a design hypothesis (§6). The chosen lanes must also land on available partial frequencies and leave enough guard lanes for the dots to resolve; that is a Gabor-budget constraint, not a free choice (§2).
- **Harmonic Calligraphy (Psychoacoustic Typography for Sighted Readers):**
  - Sighted reading is remarkably forgiving: human perception recognizes a numeral or letter across widely varying calligraphic proportions (“legibility” is a soft perceptual basin, not a rigid pixel template).
  - Instead of rendering standard screen fonts (Helvetica/Courier) onto a spectrogram—where arbitrary crossbar heights create harsh, dissonant inharmonic beats—we can design a **Harmonic Font / Calligraphic Spec**:
    - Horizontal strokes (bars of `E`, `F`, `2`, `3`, `5`, `7`) snap directly to **consonant pitch lanes** (§2: just-intonation ratios, pentatonic/harmonic-series lanes, or octave/fifth anchor rails).
    - Vertical ascenders, descenders and stroke widths are designed against the Gabor time–frequency trade-off of the chosen analysis window, so characters remain crisp without smearing.
    - Stroke endpoints taper with **Morlet / raised-cosine serifs** rather than hard square corners, reducing horizontal STFT ringing while feeling calligraphic and breath-like to the ear.

---

## 4. The Musical Cell Monad & Railroad Coupling Bar

In the **Ramanujan Chime**, a unified geometric state condenses into the Cross-Dimensional Harmonic Monad $\mathcal{S}_d(N) = A_d(\cos\theta_N, \sin\theta_N)$. In **BitWave**, state condenses into a discrete 4-bit hex register. (The word “monad” is used in this qualitative sense; no categorical-theoretic claim is intended.)

In **AllWave**, uniting:

1. time as a per-cell modulator $u_m(t)$,
2. sparse glyph/Braille apertures $G_m(u,y)$ in sub-plane coordinates on the vertical piano-roll lane axis (§2),
3. living Harmor sub-planes $A_m(u,y)$ shaped by a per-cell `PartialRack`, and
4. a **Railroad Coupling Bar** (`SUITE-CAUSALITY.md` §2.5)—a design target currently listed as a planned Studio pass, not shipped—where **amplitude = visual identity** and **normalised motion = time-bound resolution** across the four quartered Klein voices,

suggests a **Musical Cell Monad** over any symbolic sequence (a 512-bit integer, a Braille stanza, a Plasma Showreel). Its working form reuses the shared-bank equation of §1:

$$a_p(t)=\sum_{m=1}^{M} w_m(v_m(t))\,G_m\!\big(u_m(t),p\big)\,A_m\!\big(u_m(t),p\big),\qquad s(t)=\sum_{p=0}^{P-1} a_p(t)\,\sin\theta_p(t).$$

Here $p$ is a partial index of the cell’s sub-plane—not a global display column—and $u_m$ indexes the cell’s own plane; the lane grammar of §2 fixes which partial frequencies a glyph may occupy. $G_m\in[0,1]$ is the aperture, $A_m(u,y)$ the time-agnostic sub-plane (frozen in `FREE`, breathing in `OSC`, advancing in `SYNC`), optionally shaped by `PartialRack` (`Tilt`, `Formant`, `Prism`, `Blur`, `Pluck`). Without C1–C4 this is an amplitude recipe, not a claim that the cells stay separable.

### What the Coupling Condition Would Have to Mean

- **Normalise velocity first.** $|du/dt|$ has units of $s^{-1}$. Use a dimensionless $v_m=|du_m/dt|\,T_\text{ref}$ (for example $T_\text{ref}=$ the slot duration) before making it a gain; otherwise the mapping changes with time units and speed scale.
- **Say “short-time power normalisation”, not “conservation”.** After normalising each active cell to unit short-time RMS and assuming the supports of C2, $\sum_m w_m^2=1$ gives unit short-time total power. Normalising across the four Klein voices (`+cos Sustain`, `+sin Grain`, `I/Q Overlap`, `−cos Brake`) is a second, per-cell weighting. With overlapping supports, cross terms break the energy identity. This is a constant-power crossfade rule.
- **Speed alone is not articulation.** A constant-speed ramp has constant $|du/dt|$ and zero acceleration $|d^2u/dt^2|$, so playhead speed alone would give a static mix even while crossing sharp glyph edges. A working coupling bar needs the **chain-rule spectral flux** $dA/dt=(\partial A/\partial u)\cdot(du/dt)$ (matching `adaptive-adsr.js`’s column `Δ`), optionally paired with an acceleration term for scrub flicks: frozen playhead or flat bar → $dA/dt=0$ (Sustain), while sweeping across a vertical edge fires Grain (+flux) and Edge-Brake (−flux) scaled by speed.
- **Status.** The Railroad Coupling Bar is a proposal in `SUITE-CAUSALITY.md` §2.5; the four-voice adaptive machinery currently lives in `src/engine/adaptive-adsr.js` for the live path. This section is a design target, not a description of shipped behaviour.

Unlike arbitrary data sonification (mapping digit `6` to an unrelated MIDI note), the aim here is a **systematically decodable and compositional** mapping: the synthesis planes give consonant, playable sound while the spectrogram is designed to preserve human-readable symbols. It is a designed code, not a bijection—windowing, resolution and channel loss make it lossy. “Legible” is an empirical property to be tested (§6), and “musical” is a design goal, not a theorem.

---

## 5. Candidate AllWave Prototypes (Non-Invasive, Additive Path)

1. **Binarized Aperture / Braille Stencil Layer:** Drop a black-and-green mask on the sub-plane coordinates $(u,p)$—a Braille stencil, a 512-bit integer card, or an MS Paint cell strip—so green pixels act as multiplicative apertures ($\tilde A=G\odot A$) revealing moving slices underneath. Keep the mask in $(u,p)$; an output-time gate is a different experiment (§3).
2. **Harmonic-Comb Allocator on the 4-Osc Rack:** Give `OSC 1..4` selectable harmonic comb partitions (`Full`, `Odd`, `Even`, `Dyadic 2^k`, `Chord Comb`) feeding the single shared `AdditiveCore` bank before summation, paired with the coupling bar. Independent cells take disjoint supports (C2); shared support is fusion.
3. **Harmonic Font / Spectral Braille Generator (`keyboard-bench.js` Text Card upgrade):** Add a `Braille (Harmonic)` and `Harmonic Serif` mode to AllWave’s existing Text Card generator, snapping glyph crossbars and dot rows directly onto consonant pitch lanes (lane offsets such as +4, +7, +12; §2) with tapered Morlet endpoints.
4. **Per-Cell Modulator Layer:** One `WtPositionDriver` per cell ($u_m$), evaluated at block rate into the shared amplitude vector. The current `renderField` takes a single driver for the whole bank; this prototype is the new machinery the conjecture needs, and it is the natural place to measure the $O(M\cdot P)$ mixing cost.
5. **Piano-Roll Pitch-Axis Layer:** Let the frequency axis use a piano-roll lane map (12 lanes per octave, or a just-intonation lane map) rather than uniform Hz rows, with cell and font templates snapped to lane arithmetic. AllWave’s `freqAxis: log` is the starting point; the new parts are lane quantisation and the octave block as the layout module (§2).

---

## 6. First Tests: What Would Count as Evidence

These are small enough to run before the deep-research questions of §7.

1. **Shared-bank cost and identity.** Build the block-rate mixer for $M=1,8,64,256$; time the oscillator stage and the mixing stage separately; verify numerically that for disjoint supports it equals $M$ independent banks. Record the $M$ at which mixing rivals oscillator work.
2. **Collision and I/Q test.** Two cells on the same partial: measure the difference between the fused amplitude and two independent voices, and show the magnitude STFT for a cell in I and another in Q. Prediction: one merged coefficient per partial; the magnitude display cannot show both layers except through their vector sum.
3. **Aperture-domain test.** Compare a static $G(u,p)$ aperture with an output-time gate of the same silhouette, for frozen and swept $u$, at the real analysis window. Measure sideband level and notch width vs. window and feather width. Prediction: the static aperture preserves the mask up to window resolution; the time gate produces convolution sidebands.
4. **Blind readability and consonance.** Generate the Braille alphabet on harmonic rows; have a reader (or decoder) transcribe from the spectrogram only and record the confusion matrix. Compute roughness for the chosen pitch sets and check the “every pattern is consonant” claim empirically; listening is the final arbiter of “clean” and “breathing”.
5. **Coupling-bar test.** Implement normalised velocity and short-time-RMS weighting; measure short-time RMS flatness across sweep speeds; check that a constant-speed sweep is static (as the formula predicts) and add an onset/acceleration term if articulation is missing. Listen for pumping.
6. **Piano-roll lane test.** Lay out the same glyph twice—once on a linear-Hz row grid and once on the 12-lane piano-roll axis (plus a just-intonation lane map)—in low and high registers. Measure dot separability, the needed window length and column rate, transcription accuracy and consonance. Prediction: lane arithmetic makes spacing and intervals clean; the low register sets the window and column-rate cost, and not every font survives an octave shift unchanged.

---

## 7. Open Questions for Deep Research

Use these targeted prompts when exploring external literature, psychoacoustics, and historical DSP precedents:

*Provisional answers and evidence labels live in [SPECTRAL-BRAILLE-MONAD-PRE-DEEP-RESEARCH.md](./SPECTRAL-BRAILLE-MONAD-PRE-DEEP-RESEARCH.md); this section remains the agenda for sourced deep research.*

1. **Psychoacoustic & Harmonic Typography:**
   - What prior art exists in **spectrogram-legible font design** or **harmonic typography** (optimizing glyph stroke heights to just-intonation / harmonic-series rows on linear vs. log frequency axes so readable text sounds consonant)?
   - How do **tapered stroke ends (Gaussian / Morlet / raised-cosine serif attenuation)** quantitatively reduce STFT horizontal leakage and vertical sidelobes compared to sharp bitmap pixel fonts under fixed Gabor pixel-rate budgets ($R \times C_s \le B$)?
2. **Braille Geometry vs. Gabor Time–Frequency Tiling & Consonance:**
   - For a `2 × 3` (6-dot) or `2 × 4` (8-dot) Braille cell rendered as a spectrogram carrier, what **dot duration, inter-dot gap, and vertical frequency-ratio tuning** simultaneously maximize (a) STFT dot separability under acoustic air-gap reverb, and (b) musical consonance according to **Plomp–Levelt critical-bandwidth / roughness theory**?
   - How does encoding a 512-bit integer as 64 eight-dot Harmonic Braille cells compare in acoustic channel capacity, SNR, and perceptual pleasantness against 155 sighted decimal digits?
3. **Harmonic-Comb Multiplexing & Auditory Stream Segregation:**
   - Under **Bregman’s Auditory Scene Analysis** and critical-band masking, how many disjoint harmonic combs (or narrowband vertical sub-planes) multiplexed inside a single additive oscillator bank can a human listener perceive as distinct musical voices before they fuse into a single timbre?
   - Can **quadrature phase separation (`I cos` / `Q sin`)** or micro-modulation (`OSC` rate offsets per cell, i.e., coherent FM/AM “common fate”) segregate overlapping cells perceptually without needing separate oscillator banks? (Keep the magnitude-display caveat of §1 in view: coherent demultiplexing and perceptual separation are different claims.)
4. **Aperture Synthesis ($G_m \odot A_m$) & Sideband Physics:**
   - When a binary or soft-feathered aperture $G_m(u,y)$ shapes a time-agnostic plane $A_m(u,y)$ which is then swept by $u_m(t)$—versus when a glyph mask gates the output in display time—which formulation preserves the silhouette under a real STFT window? What edge-feathering width (in columns and partials) balances visual sharpness against audible amplitude-modulation sidebands?
5. **Coupled Constant-Power Gain Dynamics (Normalised Velocity–Driven Articulation):**
   - What physical-modeling and vector-synthesis precedents (e.g., bowed-string stick-slip velocity curves, Prophet VS / Wavestation constant-power mixing, IRCAM transient/sustain splitting) best inform a smooth, ear-first mapping from normalised playhead velocity $v=|du/dt|\,T_\text{ref}$ to constant-power weights across Sustain / Grain / Overlap / Edge-Brake voices?
6. **Piano-Roll Pitch Geometry & Register Scaling:**
   - What pitch-lane grammar (12-TET semitones, just-intonation scale lanes, or a hybrid) best serves readable harmonic typography at a fixed pixel-rate budget? Under a single analysis window, how do the smallest resolvable lane gap, dot size, guard lanes and column duration change across octaves—and must window length or column rate vary by register, as a constant-Q / Morlet analyser would allow?
   - Does the black/white-key pattern, or a scale-degree lane map, give readers a useful prior for reading glyphs from a spectrogram? How do equal-tempered lanes compare with just-intonation lane spacing in identification accuracy and roughness?