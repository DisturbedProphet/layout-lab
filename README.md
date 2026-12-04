<img src="public/favicon.svg" width="64" height="64" alt="Layout Lab">

# Layout Lab — Keyboard Ergonomics, in Depth

A fast, matte slate-blue keyboard layout analysis workbench, multi-algorithm layout optimizer, zero-install emulated trainer, and biometric typing-style synthesizer built with native macOS **SF Pro / SF Pro Rounded** typography.

## Features

- **30+ Ergonomic & Linguistic Metrics** across **4 hardware geometries** (`Column-Stagger Split`, `ANSI Row-Stagger`, `ANSI Angle-Mod`, `Ortholinear Grid`) and **7 corpora** (`English Prose`, `Monkeytype 1k`, `Casual Chat`, `TypeScript & React`, `Python & Systems`, `Scientific & Technical`, plus custom pasted text):
  - **Bigram & Skipgram Depth**: Same-Finger Bigrams (`SFB`), SFB Distance, Oxeylyzer-style Weighted Finger Speed (`fspeed`), Skip-1 & Skip-2 Skipgrams (`SFS-1`, `SFS-2`), Alternating Pinball Skipgrams (`Alt-SFS`), Lateral Stretch Bigrams & Skipgrams (`LSB`, `LSS`), Full & Half Scissors (`FSB`, `HSB`), Scissor Skipgrams, and Repeat / Weak-Finger Repeat Rates.
  - **Trigram Flow & Streaks**: Inward & Outward Rolls, In:Out Roll Ratio, Hand Alternation, Total & Bad/Weak Redirects (non-index), Same-Finger Trigrams (`SFT`), Avg Same-Hand Streak, Same-Hand 4+ Word Rate, and Longest Single-Hand Word.
  - **Biomechanics & Practicality**: Home/Top/Bottom Row Residency, Carpalx-calibrated Key Effort, Euclidean Travel Distance, 8-Finger Workload Chart, **8×8 Finger-to-Finger Transition Matrix**, Pinky Off-Home Load, Center Column Load, ZXCV + One-Handed Dev Shortcut Scores, and QWERTY Transition Similarity.
- **Ergonomic Rankings & Pareto Frontier Explorer**: Benchmark **44 canonical layouts** (Graphite, Gallium v2, Recurva, Noctum, Pine v4, Dhorf, Whorf, Maya, Focal, Nerps, APTv3, Sturdy, Stronk, Crest, Rain, Wreath, Sertain, CTGAP, ISRT, Boo, Hands Down Neu & Ref, Semimak, Canary, Colemak, Colemak-DH, Colemak-QI, Soul, NiRo, Middlemak-NH, Minimak 12, BEAKL 15 & 19, Carpalx QGMLWY, Halmak, Capewell-Dvorak, Engram 2.0, MTGAP, Asset, Workman, Dvorak, Norman, AZERTY, QWERTY) plus custom/forged/personalized layouts across 6 objective profiles.
- **Deep Layout Inspector & Sandbox**:
  - Responsive SVG keyboard visualizer with 4 heatmap overlays (`Frequency`, `Effort`, `Fingers`, `SFB Arcs`), live click-to-swap editing with undo/delta feedback, and 6-axis Radar Chart.
  - **Smart Swap Advisor**: Exhaustively tests all 435 single 2-key swaps to surface the top ergonomic upgrades with one-click apply.
  - **Word Difficulty Profiler**: Lists the hardest and smoothest-flowing real corpus words on any layout.
  - **Firmware & Thumb Key What-If Lab**: Quantifies exact gains from a dedicated **Repeat Key**, **Adaptive Magic Key** (top 6 SFBs), or **Thumb Alpha** (`E/T/R/N/H/S`).
  - **Cross-Board & Cross-Corpus Resilience**: Scores the active layout simultaneously across all 4 board geometries and all 6 built-in workloads.
  - **Real-World Export Center**: Copy or download ready-to-use **Kanata (`.kbd`)**, **macOS `.keylayout` XML**, **QMK (`keymap.c`)**, **ZMK (`.keymap`)**, and **JSON**.
- **Try & Train Sandbox (Zero-Install Emulation)**: Physically type on *any* layout right on your QWERTY keyboard via `event.code` remapping, with guided next-key & finger highlighting, optional QWERTY sub-legends, Home Row Mastery / Flow / Stress / Code drills, and live WPM / Rolls / SFB tracking.
- **Head-to-Head Compare**: Side-by-side 2- or 3-layout comparison with overlaid 6-axis radar, compact heatmaps, 26-metric delta matrix, and live phrase showdown.
- **Algorithmic Layout Forge (Web Worker)**: Off-thread optimization via **Simulated Annealing**, **Memetic Genetic Algorithm (CX + local polish)**, or **Tabu-Guided Iterated Local Search** with key locking, custom weight sliders, and live convergence curves.
- **Super Search Meta-Optimizer (UI + Long-Horizon CLI)**: Multi-island UCB1 hyper-heuristic that adapts *how* it searches across **6 competing methods** (*Parallel Tempering*, *Adaptive SA (ALNS)*, *Memetic Genetic*, *Tabu ILS*, *Late Acceptance HC*, and *Path Relinking + 3-Opt*) and **5 adaptive move operators**, maintaining a diverse Hall-of-Fame archive (Hamming distance ≥ 6) over runs from 30 seconds to unlimited duration.
- **Exact Branch-and-Bound Solver (UI + CLI)**: 3-stage deterministic solver collapsing $30!$ by 25 orders of magnitude via exact 8-column B&B partitioning, separable $35 \times (4! + 4!)$ hand-split roll/redirect optimization, and exact 2-opt/3-opt completion.
- **My Style Biometric Profiler**: Sub-millisecond `keydown`/`keyup` dwell, flight latency (IKI), rollover overlap, and per-finger speed/error capture (plus 3 instant simulated personas) to synthesize a bespoke layout tailored to your hands and personal writing.

## Running Locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # Typecheck + production bundle
npm test         # Run Vitest suite

# Long-horizon native CLI Super Search (~95k+ evals/sec, saves JSON checkpoint to results/)
npm run super-search -- --minutes 10 --geometry colstag --corpus mt-quotes-xl --profile balanced

# Deterministic Exhaustive Core-16 Exact Branch-and-Bound Solver
npm run exact-solve -- --corpus mt-quotes-xl --geometry colstag --profile balanced
```
