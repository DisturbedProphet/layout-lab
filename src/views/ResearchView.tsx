import React from 'react';
import { BookOpen, Compass, Cpu, ExternalLink, Fingerprint, Globe, Hand, Layers } from 'lucide-react';
import { PageHeader } from '../components/FathomUI';

export const ResearchView: React.FC = () => {
  return (
    <>
      <PageHeader
        title="Ergonomic Research Atlas"
        subtitle="The biomechanics, corpus linguistics, hardware geometry, and metaheuristic science powering Layout Lab."
        icon={<BookOpen size={22} />}
        colors={['#4B688A', '#354A66']}
      />

      {/* Core Pillars */}
      <div className="grid-3">
        <div className="glass glass-tint-pink" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#7399C6' }}>
            <Hand size={17} />
            <span className="section-label" style={{ color: '#7399C6' }}>1 · Biomechanics</span>
          </div>
          <h3 className="display-title" style={{ fontSize: 17 }}>Why QWERTY Hurts</h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Invented in 1873 to stop brass typebars jamming, QWERTY places just ~33% of keystrokes on the home row, overloads the left hand (~57%), and triggers ~6.4% Same-Finger Bigrams (SFBs) across common English words like <em>needed, decided, minimum, follow,</em> and <em>number</em>.
          </p>
        </div>

        <div className="glass glass-tint-cyan" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#6BA8B2' }}>
            <Compass size={17} />
            <span className="section-label" style={{ color: '#6BA8B2' }}>2 · Flow vs. Alternation</span>
          </div>
          <h3 className="display-title" style={{ fontSize: 17 }}>The Fundamental Trade-Off</h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            You cannot maximize both <strong>Hand Alternation</strong> and <strong>Inward Rolls</strong> at the same time. Dvorak &amp; Engram lean into metronomic left-right alternation (~41–44%), while post-2022 benchmarks like Graphite, Gallium, Canary, Sturdy, and Hands Down balance crisp alternation with effortless inward rolls (&gt;2:1 inward-to-outward ratio).
          </p>
        </div>

        <div className="glass glass-tint-mint" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#6EB59A' }}>
            <Fingerprint size={17} />
            <span className="section-label" style={{ color: '#6EB59A' }}>3 · Individual Hands</span>
          </div>
          <h3 className="display-title" style={{ fontSize: 17 }}>Beyond One-Size-Fits-All</h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Keystroke-dynamics HCI studies show typists differ dramatically in per-finger speed, overlap/rollover style, hand dominance, and vocabulary. Conditioning optimization on real millisecond Inter-Key Intervals (IKI) creates layouts uniquely matched to your motor system.
          </p>
        </div>
      </div>

      {/* Complete Metrics Taxonomy Table */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Layers size={16} style={{ color: '#8D94C7' }} />
          <span className="section-label">Metrics Reference &amp; Elite Targets (AKL / Oxeylyzer / Carpalx Standard)</span>
        </div>

        <div className="fathom-table-wrap">
          <table className="fathom-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>Definition</th>
                <th>Goal</th>
                <th>QWERTY</th>
                <th>Modern Elite</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['SFB (Same-Finger Bigram)', 'Two consecutive distinct keys pressed by the same finger (e.g. e→d, u→n).', 'Minimize', '~6.4%', '< 1.2%'],
                ['Finger Speed (fspeed)', 'Oxeylyzer distance- & strength-weighted strain combining SFB + SFS-1 + SFS-2.', 'Minimize', '~19+', '< 5.5'],
                ['SFS-1 / SFS-2 (Skipgrams)', 'Same finger reused after 1 or 2 intervening keys (A_B or A__B).', 'Minimize', '~13.0%', '< 6.0%'],
                ['Alt-SFS (Pinball Skip)', 'Alternating L-R-L / R-L-R trigram where the 1st and 3rd key hit the same finger.', 'Minimize', '~5.5%', '< 2.4%'],
                ['Full Scissors (FSB)', 'Adjacent same-hand fingers opposing across 2 rows (top ↔ bottom).', 'Minimize', '~6.7%', '< 0.8%'],
                ['Half Scissors (HSB)', 'Shorter outer finger reaching above a curled longer neighbor across 1 row.', 'Minimize', '~0.5–1.5%', '< 1.0%'],
                ['LSB / LSS (Lateral Stretch)', 'Index finger stretching sideways to center column (consecutive or skip-1).', 'Minimize', '~13.0%', '< 2.5%'],
                ['Inward Rolls', 'Same-hand cascade moving radially from pinky/ring toward index finger.', 'Maximize', '~22.9%', '25–36%'],
                ['Redirects / Bad Redirects', 'Same-hand trigram reversing sweep direction; Bad = non-index fingers only.', 'Minimize', '14.9% / 1.2%', '< 4.5% / < 0.5%'],
                ['Same-Hand 4+ Streaks', 'Share of corpus words forcing 4+ consecutive letters on a single hand.', 'Minimize', '~36%', '< 14%'],
                ['Hand Alternation', 'L-R-L or R-L-R trigrams alternating cleanly between hands.', 'Balance', '~26.9%', '34–44%'],
                ['Home Row Residency', 'Percentage of all keystrokes landing on the neutral middle resting row.', 'Maximize', '~33.2%', '65–74%'],
                ['Pinky Off-Home', 'Strokes forcing the weakest pinky digits off their home anchor.', 'Minimize', '~2.1–4.5%', '< 1.8%'],
                ['Carpalx Key Effort', 'Weighted composite of finger travel, row penalty, lateral reach & digit strength.', 'Minimize', '~1.62', '< 1.22'],
              ].map(([name, def, goal, q, elite]) => (
                <tr key={name} style={{ cursor: 'default' }}>
                  <td style={{ fontWeight: 600, color: '#fff' }}>{name}</td>
                  <td style={{ color: 'var(--text-secondary)', whiteSpace: 'normal', minWidth: 260 }}>{def}</td>
                  <td>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 99,
                        fontSize: 11,
                        fontWeight: 600,
                        background: goal === 'Maximize' ? 'rgba(110, 181, 154, 0.16)' : goal === 'Balance' ? 'rgba(107, 168, 178, 0.16)' : 'rgba(201, 122, 130, 0.16)',
                        color: goal === 'Maximize' ? '#6EB59A' : goal === 'Balance' ? '#6BA8B2' : '#7399C6',
                      }}
                    >
                      {goal}
                    </span>
                  </td>
                  <td className="mono-num" style={{ color: '#C97A82' }}>{q}</td>
                  <td className="mono-num" style={{ color: '#6EB59A', fontWeight: 700 }}>{elite}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ecosystem Comparison Matrix: Weighing Ideas from Existing Tools */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="section-label">How Layout Lab Weighs Ideas from Leading Analyzers</div>
        <div className="fathom-table-wrap">
          <table className="fathom-table">
            <thead>
              <tr>
                <th>Tool / Framework</th>
                <th>Key Ideas Borrowed</th>
                <th>Limitation We Addressed</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Oxeylyzer 2 / Keysolve', 'Distance-weighted Finger Speed (fspeed), SFS-1/SFS-2 depth, Alt-SFS, LSS, Same-Hand Streaks, and multi-geometry effort maps.', 'CLI-heavy workflow with no built-in typing emulation or personal biometric adaptation.'],
                ['Cyanophage Playground', 'Interactive live key-swapping, Word Difficulty (hardest words), Thumb Alpha & Repeat/Magic Key analysis, and visual SFB arcs.', 'Single-layout focused without multi-algorithm optimization, Pareto frontier plots, or biometric keystroke profiling.'],
                ['Carpalx', 'Tri-pillar effort modeling (base distance + row/finger penalties + stroke path) and Simulated Annealing optimization.', 'Pre-dates modern AKL trigram science (bad redirects, half-scissors, inward roll ratio) and column-staggered split boards.'],
                ['Keymap Drawer / Kanata', 'Clean deployment directly to Kanata (.kbd), macOS .keylayout XML, QMK, and ZMK so discoveries become usable immediately.', 'Usually separate tooling disconnected from ergonomic benchmarking and live layout training.'],
              ].map(([tool, borrowed, gap]) => (
                <tr key={tool} style={{ cursor: 'default' }}>
                  <td style={{ fontWeight: 600, color: '#E7EDF6' }}>{tool}</td>
                  <td style={{ color: 'var(--text-secondary)', whiteSpace: 'normal', minWidth: 260 }}>{borrowed}</td>
                  <td style={{ color: 'var(--text-secondary)', whiteSpace: 'normal', minWidth: 260 }}>{gap}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Hardware Geometry & Optimization Algorithms */}
      <div className="grid-2">
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-label">Physical Hardware Geometry Models</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <div>
              <strong style={{ color: '#fff' }}>ANSI Row-Stagger:</strong> Standard laptops &amp; mechanical keyboards skew top row -0.25u and bottom row +0.50u, forcing left-hand diagonal reaches on Z/X/C/V/B.
            </div>
            <div>
              <strong style={{ color: '#fff' }}>ANSI Angle-Mod:</strong> Curls the left ring, middle, and index fingers naturally along the ANSI stagger on the bottom row—eliminating left wrist pronation without buying new hardware.
            </div>
            <div>
              <strong style={{ color: '#fff' }}>Ortholinear Grid:</strong> Straight vertical columns remove diagonal skew entirely (Planck, Preonic), cutting average travel ~10%.
            </div>
            <div>
              <strong style={{ color: '#fff' }}>Column-Stagger Split:</strong> Separate left/right halves with vertical column offsets matched to anatomical finger lengths (Corne, Voyager, Ferris, Glove80)—minimal pinky strain and zero ulnar deviation.
            </div>
          </div>
        </div>

        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cpu size={15} style={{ color: '#D2A86E' }} />
            <span className="section-label">Combinatorial Search Algorithms in Layout Forge</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <div>
              <strong style={{ color: '#7399C6' }}>Simulated Annealing (SA):</strong> Explores 2-key swaps, 3-key cycles, and full column swaps with Metropolis probabilistic uphill acceptance, exponential cooling, adaptive stagnation reheating, and deterministic 2-opt local polish.
            </div>
            <div>
              <strong style={{ color: '#6BA8B2' }}>Memetic Genetic Algorithm (GA):</strong> Evolves a population of 48 layouts via tournament selection, permutation-preserving Cycle Crossover (CX), multi-swap mutations, and periodic local hill-climbing on elite solutions.
            </div>
            <div>
              <strong style={{ color: '#6EB59A' }}>Tabu-Guided Iterated Local Search (ILS):</strong> Evaluates steepest-ascent 2-opt neighborhoods while remembering recently swapped slot pairs in a tabu tenure matrix (with aspiration overrides) and applying double-bridge kicks to escape local basins.
            </div>
          </div>
        </div>
      </div>

      {/* AKL Community Ecosystem & Reference Directory */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Globe size={16} style={{ color: '#6BA8B2' }} />
          <div>
            <div className="section-label">AKL Community Resources, Analyzers &amp; Layout Databases</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Layout Lab&apos;s 289 built-in curated layouts and 1,835-layout searchable Community Archive are verified against these open-source AKL databases.
            </div>
          </div>
        </div>

        <div className="grid-3">
          {[
            {
              group: 'Guides & Theory',
              color: '#6EB59A',
              links: [
                { name: 'Keyboard Layout Wiki', url: 'https://layouts.wiki/guides/start/intro/', desc: 'Getting started & layout fundamentals' },
                { name: 'Keyboard Layouts Doc', url: 'https://docs.google.com/document/d/1W0jhfqJI2ueJ2FNseR4YAFpNfsUM-_FlREHbpNGmC2o', desc: 'In-depth typing & layout theory' },
                { name: 'Pascal Getreuer’s Alt Guide', url: 'https://getreuer.info/posts/keyboards/alt-layouts/', desc: 'Clear intro to modern alt layouts' },
                { name: 'DreymaR’s Big Bag', url: 'https://dreymar.colemak.org/', desc: 'Angle-mod, Wide-mod, Extend & Colemak mods' },
                { name: 'Emulayout', url: 'https://emulayout.github.io/', desc: 'Try cmini & magic layouts in browser' },
                { name: 'Monkeytype Fingermap', url: 'https://fingermap.monkeytype.com/', desc: 'Inspect bigrams & finger patterns' },
              ],
            },
            {
              group: 'Analyzers & Databases',
              color: '#7399C6',
              links: [
                { name: 'Apsu / cmini (Database)', url: 'https://github.com/Apsu/cmini', desc: 'AKL Discord analyzer & 4,000+ layout repo' },
                { name: 'Cmini Browser', url: 'https://cminibrowser.com/', desc: 'Browse cmini layouts on the web' },
                { name: 'Oxeylyzer & Playground', url: 'https://o-x-e-y.github.io/layouts/playground', desc: 'Rust analyzer & curated layout playground' },
                { name: 'Cyanophage', url: 'https://cyanophage.github.io/', desc: 'Visual layout database & effort graphs' },
                { name: 'Keycraft (Split Ergo)', url: 'https://github.com/rbscholtus/keycraft/', desc: 'Split-keyboard analyzer & .klf collection' },
                { name: 'Keysolve & Genkey', url: 'https://semilin.github.io/genkey', desc: 'Classic Go generator & web analyzer' },
              ],
            },
            {
              group: 'Generators, Battles & Tools',
              color: '#D2A86E',
              links: [
                { name: 'Keyboard Layout Battles', url: 'https://keyboard-layout-battles.fly.dev/', desc: 'Elo-based crowd-sourced layout evaluator' },
                { name: 'Mana (Magic Key CLI)', url: 'https://github.com/Zakkkk/mana', desc: 'Analyzer for adaptive magic-key layouts' },
                { name: 'Algae (Low-SFB CLI)', url: 'https://github.com/ExternalTime/algae', desc: 'Generator focused on minimizing SFBs' },
                { name: 'Keyrita (Desktop GUI)', url: 'https://github.com/youngbrycecode/Keyrita', desc: 'Desktop layout analyzer GUI' },
                { name: 'gfruit’s Words Filter', url: 'https://gfruit.github.io/typing/words-filter.html', desc: 'Find words matching specific bigrams/fingers' },
                { name: 'Shai’s Cleaned iWeb Corpus', url: 'https://colemak.com/pub/corpus/iweb-corpus-samples-cleaned.txt.xz', desc: '90M-word standard English corpus' },
              ],
            },
          ].map((col) => (
            <div
              key={col.group}
              style={{
                padding: '12px 13px',
                borderRadius: 13,
                background: 'var(--bg-well)',
                border: '1px solid var(--stroke)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div className="section-label" style={{ color: col.color }}>{col.group}</div>
              {col.links.map((item) => (
                <a
                  key={item.name}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1,
                    padding: '6px 8px',
                    borderRadius: 8,
                    textDecoration: 'none',
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid transparent',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                    <span>{item.name}</span>
                    <ExternalLink size={11} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{item.desc}</div>
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
