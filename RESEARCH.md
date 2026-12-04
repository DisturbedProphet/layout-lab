# Keyboard Layout Science & Ergonomic Research

This document synthesizes the biomechanical, linguistic, and algorithmic literature behind **Layout Lab**, drawing from the Alternative Keyboard Layouts (AKL) community, Martin Krzywinski's *Carpalx* effort model, Pascal Getreuer's *Guide to Alt Keyboard Layouts*, Oxey's *Oxeylyzer*, Cyanophage's *Layout Playground*, Alan Reiser's *Hands Down* research, and HCI keystroke-dynamics / Fitts's Law studies.

---

## 1. Why QWERTY Fails Biomechanically

QWERTY (Christopher Latham Sholes, 1873) was engineered to prevent mechanical typebar collisions on early Remington typewriters—not for human hands. On standard English prose:

- **Low home-row residency (~32%)**: Over two-thirds of keystrokes force fingers off the neutral resting plane.
- **High Same-Finger Bigram (SFB) rate (~6.5–7.2%)**: Common English pairs like `ed`, `de`, `ec`, `ce`, `rt`, `tr`, `un`, `nu`, `lo`, `ol`, `my`, `gr`, `sw` hammer a single finger consecutively.
- **Severe left-hand overload (~56–58%)**: Despite most people being right-hand dominant, QWERTY puts heavy-frequency letters (`e`, `t`, `a`, `r`, `s`, `d`, `c`, `w`) on the left hand.
- **High top-row extension (~52%)**: Constantly extending fingers upward increases extensor digitorum tension.
- **Frequent scissors & awkward reaches**: Pairs like `cr`, `br`, `my`, `nu`, `ex`, `ve` force adjacent fingers to flex and extend simultaneously in opposite vertical directions.

---

## 2. Core Ergonomic & Flow Metrics (25+ Dimensions)

Modern layout science evaluates layouts across **five orthogonal pillars** rather than any single metric (which can be gamed—for example, minimizing travel alone produces terrible SFBs or redirects):

### 2.1 Single-Key Biomechanics
1. **Home / Top / Bottom Row Usage (%)**: Neutral resting plane (`row 1`) minimizes extensor/flexor activation. Modern layouts achieve **68–76%** home-row residency (vs ~32% on QWERTY).
2. **Base Key Effort (Carpalx-inspired)**: Every of the 30 physical key slots has a calibrated ergonomic penalty combining travel distance, row penalty (top > home, bottom > top on ANSI stagger), lateral reach penalty (center columns), and finger dexterity weight (index ≈ middle < ring ≪ pinky).
3. **Finger Workload Distribution**: Ideal finger load mirrors anatomical strength & independence:
   - Index fingers: ~17–19% each
   - Middle fingers: ~14–16% each
   - Ring fingers: ~10–12% each
   - Pinky fingers: ~6–8% each (and **Pinky Off-Home** strictly minimized, ideally `< 2.5%`)
4. **Center Column Usage (%)**: Inner index columns (`T G B Y H N` on QWERTY) require lateral ulnar/radial abduction. Keeping center column usage below ~12% reduces index strain.
5. **Travel Distance (key-units / stroke)**: Cumulative Euclidean distance from each finger's home position (adjusted for exact physical geometry).
6. **Hand Balance (L% / R%)**: Balanced distribution near 48/52 to 52/48 prevents unilateral fatigue.

### 2.2 Bigram Dynamics (2-Key Transitions)
7. **SFB — Same-Finger Bigram (%)**: Consecutive *distinct* characters typed by the same finger (e.g. `e → d` on QWERTY). The single strongest predictor of typing bottlenecks and finger cramping. Elite modern layouts (Graphite, Gallium, Sturdy, Canary, Hands Down) push SFB below **0.8–1.2%** (compared to **~6.6%** on QWERTY).
8. **SFB Distance (u / 100 bigrams)**: Not all SFBs are equal: a 2-row jump (`2u`, e.g., `c → e`) hurts exponentially more than a 1-row hop (`1u`) or an adjacent center-column slide.
9. **SFS / DSFB — Same-Finger Skipgram (%)**: Pairs separated by 1 intervening key (`A _ B`) where `A` and `B` use the same finger (`A ≠ B`). High SFS causes hidden rhythmic stutters (e.g., `r-e-t` or `t-h-e` if `t` and `e` share a finger). Modern layouts target `< 5.5–6.5%`.
10. **LSB — Lateral Stretch Bigram (%)**: Same-hand bigrams where the index finger stretches horizontally into the center column alongside a neighboring middle or ring finger (horizontal span `≥ 2u` across adjacent fingers, e.g., `b → e` or `t → c` on QWERTY). Causes interosseous muscle strain.
11. **Full Scissors (FSB %)**: Adjacent fingers on the same hand crossing **2 rows** (top row ↔ bottom row, e.g. `c → r` or `m → u`). Because adjacent fingers share *juncturae tendinum* (inter-tendinous connections), full opposition creates acute joint resistance.
12. **Half Scissors (HSB %)**: Adjacent fingers crossing **1 row** in an anatomically opposing configuration—specifically when a *shorter* finger reaches up (pinky above ring, or ring above middle, or index above middle) while the *longer* neighbor curls down.
13. **Repeat Key Rate (%) & Weak-Finger Repeats**: Consecutive identical characters (`ee`, `ll`, `tt`, `ss`). Double-taps on index/middle are benign; frequent repeats on the pinky/ring cause fatigue.

### 2.3 Trigram Flow & Rhythm (3-Key Sequences)
Modern AKL analysis proved that **bigram metrics alone miss typing feel**—trigrams determine whether a layout feels like playing piano or tripping over your own fingers:
14. **Hand Alternation (%)**: Trigrams of form `L-R-L` or `R-L-R`. Creates crisp metronomic rhythm (Dvorak & Engram excel here, ~35–42%).
15. **Inward Rolls (%)**: Same-hand 2-key or 3-key cascades moving from outer fingers inward toward the index (`Pinky → Ring → Middle → Index`). Matches natural finger-curling anatomy (like drumming fingers on a desk) and is the fastest, most effortless motion in human typing.
16. **Outward Rolls (%)**: Same-hand cascades moving outward toward the pinky. Still fluid, though ~15–25% slower than inward rolls.
17. **Inward : Outward Roll Ratio**: Layouts like Colemak-DH, Canary, Gallium, Graphite, and Hands Down achieve **> 1.8:1 to 2.5:1** inward-to-outward ratios.
18. **Redirects (%)**: Same-hand trigrams that reverse horizontal direction (e.g., `Middle → Index → Ring`, or `Ring → Pinky → Middle`). Forces wrist micro-twists and breaks momentum.
19. **Bad / Weak Redirects (%)**: Redirects using **only non-index fingers** (pinky, ring, middle). Because the index finger cannot act as a stable pivot, weak redirects feel severely clunky. Elite layouts hold bad redirects below **0.5–1.0%**.
20. **SFT — Same-Finger Trigram (%)**: Three consecutive distinct keys on one finger. Virtually eliminated (`< 0.05%`) in top layouts.

### 2.4 Speed & Practicality Metrics
21. **Finger Speed / Max Finger Strain**: Combines per-finger stroke distance, SFB/SFS penalties, and anatomical finger velocity multipliers to identify the bottleneck digit.
22. **Shortcut Ergonomics (ZXCV Score)**: Measures whether `Z`, `X`, `C`, `V` remain accessible on the left hand (ideally bottom row) for `Ctrl/Cmd + Z/X/C/V` workflows.
23. **QWERTY Transition Similarity (%)**: Measures how many keys preserve their QWERTY slot or finger, predicting retraining time.

---

## 3. Hardware Geometry Effects

Physical keyboard geometry fundamentally changes ergonomic truth:

| Geometry | Horizontal Stagger | Vertical Stagger | Ergonomic Implications |
| :--- | :--- | :--- | :--- |
| **ANSI Row-Stagger** | Top `-0.25u`, Home `0`, Bottom `+0.50u` | Flat | Left bottom row (`Z X C V B`) shifts right, making `C`/`V` awkward for standard fingering (`X`/`C` scissor). |
| **ANSI Angle-Mod** | Same ANSI board, left bottom shifted left by 1 finger | Flat | Restores ergonomic wrist neutrality on standard laptops; transforms Colemak-DH & Graphite on row-stagger. |
| **Ortholinear Matrix** | None (`0u`) | None (`0u`) | Clean vertical columns eliminate diagonal skew; reduces travel ~8–12%. |
| **Column-Stagger Split** | None (`0u`) + split gap | Pinky `-0.5u`, Ring `-0.15u`, Middle `+0.15u`, Index `0u` | Matches natural finger lengths; drastically reduces pinky extension and eliminates ulnar deviation. |

---

## 4. Layout Design Philosophy Spectrum

There is no single mathematically unique "best" layout because **Alternation** and **Rolls** trade off against each other (putting vowels on one hand and common consonants on the other increases alternation, while clustering compatible consonant-vowel cascades increases inward rolls):

- **Alternation-Forward**: *Dvorak, Engram, MTGAP* — crisp left-right bounce, very low redirects.
- **High-Roll Balanced (Post-2022 State of the Art)**: *Graphite, Gallium, Canary, Sturdy, Hands Down Neu, Focal, Nerps, Semimak, APTv3* — sub-1% SFB, rich inward rolls, low bad redirects, carefully protected pinkies, and `H` often placed on the vowel hand to eliminate `TH`/`HE`/`SH`/`CH` SFBs while boosting rolls!
- **Low-Friction Transitional**: *Colemak, Colemak-DH, Workman, Norman, Asset* — preserve left-hand `ZXCV` shortcuts and varying degrees of QWERTY familiarity.

---

## 5. Optimization Algorithms in Layout Lab

Searching $30! \approx 2.65 \times 10^{32}$ key permutations requires metaheuristics with fast incremental/compiled evaluation:

1. **Simulated Annealing (SA) with Adaptive Reheating**:
   - Moves: 2-key swap (70%), 3-key cyclic rotation (18%), column-pair swap (8%), hand-mirror perturbation (4%).
   - Exponential cooling schedule $T(t) = T_0 \cdot \alpha^t$ with Metropolis acceptance $P = \exp(-\Delta E / T)$ and stagnation reheating to escape deep local minima.
2. **Memetic Genetic Algorithm (GA + Local Polish)**:
   - Maintains a diverse population of layouts evolved via tournament selection, **Cycle Crossover (CX)** (which guarantees valid bijective permutations without duplicate keys while inheriting absolute slot assignments from parents), adaptive swap mutation, and steepest-descent local polish on top elites.
3. **Tabu-Guided Iterated Local Search (ILS)**:
   - Evaluates candidate 2-opt neighborhoods, greedily takes the best non-tabu swap (with aspiration criterion if it beats global best), maintains a short-term tabu tenure on recently moved key pairs to prevent cycling, and applies double-bridge perturbations upon convergence.

---

## 6. Personalized Biometric Optimization ("My Style")

Standard analyzers assume an "average" pair of hands and an "average" English corpus. In reality, keystroke-dynamics research shows large individual variation:

- **Per-Finger Latency & Error Asymmetry**: Some typists have a slow/error-prone right pinky or left ring finger; measuring real per-finger dwell time, flight time (IKI), and backspace/error rate generates personalized finger-penalty weights.
- **Natural Roll vs. Alternation Speed**: Comparing a user's actual median IKI on *inward rolls* vs *hand alternations* reveals their natural motor preference—automatically tuning the optimizer's roll vs. alternation weights.
- **Hand Dominance & Overlap Ratio**: Measuring keystroke overlap (next key pressed before previous key released) detects fluid chorded rollers vs staccato typists.
- **Personal Corpus N-Grams**: Blending the user's own prose/code/chat writing samples ensures their exact vocabulary (`async`, `const`, domain terms, frequent names) is optimized directly.
