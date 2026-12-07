import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Columns2,
  GitCompare,
  Keyboard,
  Plus,
  Sliders,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
  LayoutMetrics,
  MetricWeights,
  WeightProfile,
} from '../engine/types';
import { analyzeLayout, analyzePhrase } from '../engine/analyzer';
import {
  GlassSegmented,
  GradeBadge,
  PageHeader,
} from '../components/FathomUI';
import { HeatmapMode, KeyboardVisualizer } from '../components/KeyboardVisualizer';
import { RadarChart } from '../components/RadarChart';
import { CompareCharts } from '../components/CompareCharts';

interface CompareViewProps {
  layouts: KeyboardLayout[];
  compareIds: string[];
  onChangeCompareIds: (ids: string[]) => void;
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  weights: MetricWeights;
  weightProfiles: WeightProfile[];
  activeWeightProfileId: string;
  onSelectWeightProfile: (profile: WeightProfile) => void;
  onOpenObjectiveStudio: () => void;
  onInspect: (layoutId: string) => void;
  onOpenTrainer: (layoutId: string) => void;
}

const SERIES_COLORS = ['#7399C6', '#D2A86E', '#6EB59A'];

type MetricFilter = 'all' | 'deltas' | 'flow' | 'comfort' | 'biomech';

export const CompareView: React.FC<CompareViewProps> = ({
  layouts,
  compareIds,
  onChangeCompareIds,
  geometry,
  corpus,
  weights,
  weightProfiles,
  activeWeightProfileId,
  onSelectWeightProfile,
  onOpenObjectiveStudio,
  onInspect,
  onOpenTrainer,
}) => {
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('frequency');
  const [showKeyDiff, setShowKeyDiff] = useState<boolean>(true);
  const [metricFilter, setMetricFilter] = useState<MetricFilter>('all');
  const [phrase, setPhrase] = useState(
    'minimum effort requires smooth inward rolls without awkward same-finger jumps'
  );

  const selected = useMemo(() => {
    const uniqueIds = Array.from(new Set(compareIds));
    const list = uniqueIds
      .map((id) => layouts.find((l) => l.id === id))
      .filter((l): l is KeyboardLayout => Boolean(l));
    if (list.length >= 2) return list;
    if (list.length === 1) {
      const partner = layouts.find((l) => l.id !== list[0].id && (l.id === 'graphite' || l.id === 'qwerty')) ?? layouts[0];
      return partner && partner.id !== list[0].id ? [list[0], partner] : list;
    }
    return [layouts[4] ?? layouts[0], layouts[0]].filter(Boolean);
  }, [compareIds, layouts]);

  const metricsList: LayoutMetrics[] = useMemo(
    () => selected.map((l) => analyzeLayout(l, geometry, corpus, weights)),
    [selected, geometry, corpus, weights]
  );

  // Cross-Objective Sensitivity Matrix: score all compared layouts across EVERY built-in & custom objective profile!
  const crossObjectiveRows = useMemo(() => {
    return weightProfiles.map((prof) => {
      const scores = selected.map((l) => analyzeLayout(l, geometry, corpus, prof.weights));
      const bestScore = Math.max(...scores.map((s) => s.overallScore));
      const winnerIndices = scores
        .map((m, idx) => (Math.abs(m.overallScore - bestScore) < 0.05 ? idx : -1))
        .filter((idx) => idx >= 0);
      const isTie = winnerIndices.length > 1;
      const sorted = [...scores].sort((a, b) => b.overallScore - a.overallScore);
      const margin = sorted.length >= 2 ? sorted[0].overallScore - sorted[1].overallScore : 0;
      return { profile: prof, scores, winnerIdx: winnerIndices[0] ?? 0, isTie, bestScore, margin };
    });
  }, [weightProfiles, selected, geometry, corpus]);

  const profileWinCounts = useMemo(() => {
    const counts = selected.map(() => 0);
    for (const r of crossObjectiveRows) {
      if (!r.isTie) counts[r.winnerIdx]++;
    }
    return counts;
  }, [crossObjectiveRows, selected]);

  // Key position differences relative to Layout A (index 0)
  const diffSlotsByLayout = useMemo(() => {
    const base = selected[0]?.keys ?? [];
    return selected.map((l, idx) => {
      if (idx === 0) return [];
      const diff: number[] = [];
      for (let s = 0; s < 30; s++) {
        if (l.keys[s] !== base[s]) diff.push(s);
      }
      return diff;
    });
  }, [selected]);

  const phraseResults = useMemo(
    () => selected.map((l) => analyzePhrase(phrase, l, geometry)),
    [selected, phrase, geometry]
  );

  const setSlotLayout = (slotIdx: number, id: string) => {
    const next = [...selected.map((l) => l.id)];
    const existingIdx = next.indexOf(id);
    if (existingIdx >= 0 && existingIdx !== slotIdx) {
      // Swap slots instead of creating a duplicate entry!
      next[existingIdx] = next[slotIdx];
      next[slotIdx] = id;
    } else {
      next[slotIdx] = id;
    }
    onChangeCompareIds(next);
  };

  const swapAB = () => {
    if (selected.length < 2) return;
    const next = [...selected.map((l) => l.id)];
    [next[0], next[1]] = [next[1], next[0]];
    onChangeCompareIds(next);
  };

  const addThird = () => {
    if (selected.length >= 3) return;
    const unused = layouts.find((l) => !selected.some((s) => s.id === l.id));
    if (unused) onChangeCompareIds([...selected.map((l) => l.id), unused.id]);
  };

  const removeSlot = (idx: number) => {
    if (selected.length <= 2) return;
    onChangeCompareIds(selected.filter((_, i) => i !== idx).map((l) => l.id));
  };

  const allRows: {
    label: string;
    category: 'flow' | 'comfort' | 'biomech';
    higherIsBetter: boolean;
    sigDelta: number;
    get: (m: LayoutMetrics) => number;
    fmt: (v: number) => string;
  }[] = [
    { label: 'Overall Ergonomic Score', category: 'comfort', higherIsBetter: true, sigDelta: 0.5, get: (m) => m.overallScore, fmt: (v) => v.toFixed(1) },
    { label: 'Same-Finger Bigrams (SFB)', category: 'comfort', higherIsBetter: false, sigDelta: 0.15, get: (m) => m.sfb, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Weighted Finger Speed (fspeed)', category: 'comfort', higherIsBetter: false, sigDelta: 0.4, get: (m) => m.fspeed, fmt: (v) => v.toFixed(2) },
    { label: 'Skip-1 Same-Finger (SFS-1)', category: 'comfort', higherIsBetter: false, sigDelta: 0.35, get: (m) => m.sfs, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Skip-2 Same-Finger (SFS-2)', category: 'comfort', higherIsBetter: false, sigDelta: 0.35, get: (m) => m.sfs2, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Alternating Skipgrams (Alt-SFS)', category: 'comfort', higherIsBetter: false, sigDelta: 0.25, get: (m) => m.altSfs, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Full Scissors (FSB)', category: 'comfort', higherIsBetter: false, sigDelta: 0.12, get: (m) => m.fullScissors, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Half Scissors (HSB)', category: 'comfort', higherIsBetter: false, sigDelta: 0.3, get: (m) => m.halfScissors, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Lateral Stretch Bigrams (LSB)', category: 'comfort', higherIsBetter: false, sigDelta: 0.25, get: (m) => m.lsb, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Lateral Stretch Skipgrams (LSS)', category: 'comfort', higherIsBetter: false, sigDelta: 0.25, get: (m) => m.lss, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Inward Rolls', category: 'flow', higherIsBetter: true, sigDelta: 1.5, get: (m) => m.inwardRolls, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'Outward Rolls', category: 'flow', higherIsBetter: true, sigDelta: 1.5, get: (m) => m.outwardRolls, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'In : Out Roll Ratio', category: 'flow', higherIsBetter: true, sigDelta: 0.2, get: (m) => m.rollRatio, fmt: (v) => `${v.toFixed(2)}:1` },
    { label: 'Hand Alternation', category: 'flow', higherIsBetter: true, sigDelta: 1.5, get: (m) => m.alternation, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'Total Redirects', category: 'flow', higherIsBetter: false, sigDelta: 0.5, get: (m) => m.redirects, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Bad Redirects (Non-Index)', category: 'flow', higherIsBetter: false, sigDelta: 0.12, get: (m) => m.badRedirects, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Avg Same-Hand Streak', category: 'flow', higherIsBetter: false, sigDelta: 0.08, get: (m) => m.avgSameHandStreak, fmt: (v) => v.toFixed(2) },
    { label: 'Words w/ 4+ Same-Hand Run', category: 'flow', higherIsBetter: false, sigDelta: 1.2, get: (m) => m.sameHand4Plus, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'Home Row Residency', category: 'biomech', higherIsBetter: true, sigDelta: 1.5, get: (m) => m.homeRow, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'Travel Distance / Key', category: 'biomech', higherIsBetter: false, sigDelta: 0.04, get: (m) => m.travelPerKey, fmt: (v) => `${v.toFixed(2)}u` },
    { label: 'Carpalx Key Effort', category: 'biomech', higherIsBetter: false, sigDelta: 0.04, get: (m) => m.keyEffort, fmt: (v) => v.toFixed(2) },
    { label: 'Pinky Off-Home Usage', category: 'biomech', higherIsBetter: false, sigDelta: 0.35, get: (m) => m.pinkyOffHome, fmt: (v) => `${v.toFixed(2)}%` },
    { label: 'Hand Imbalance Δ', category: 'biomech', higherIsBetter: false, sigDelta: 1.5, get: (m) => m.handImbalance, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'Center Column Load', category: 'biomech', higherIsBetter: false, sigDelta: 1.0, get: (m) => m.centerCol, fmt: (v) => `${v.toFixed(1)}%` },
    { label: 'ZXCV Shortcut Score', category: 'biomech', higherIsBetter: true, sigDelta: 10, get: (m) => m.shortcutScore, fmt: (v) => `${v.toFixed(0)}/100` },
    { label: 'QWERTY Transition Similarity', category: 'biomech', higherIsBetter: true, sigDelta: 5, get: (m) => m.qwertySimilarity, fmt: (v) => `${v.toFixed(0)}%` },
  ];

  const visibleRows = useMemo(() => {
    if (metricFilter === 'all') return allRows;
    if (metricFilter === 'deltas') {
      return allRows.filter((row) => {
        const vals = metricsList.map((m) => row.get(m));
        const spread = Math.max(...vals) - Math.min(...vals);
        return spread >= row.sigDelta;
      });
    }
    return allRows.filter((row) => row.category === metricFilter);
  }, [metricFilter, metricsList]);

  return (
    <>
      <PageHeader
        title="Head-to-Head Compare"
        subtitle={`Side-by-side biomechanical & cross-objective showdown across ${geometry.name} on ${corpus.name}.`}
        icon={<Columns2 size={22} />}
        colors={['#565D82', '#3D4361']}
        trailing={
          <>
            <GlassSegmented
              value={heatmapMode}
              onChange={setHeatmapMode}
              options={[
                { value: 'frequency', label: 'Frequency' },
                { value: 'effort', label: 'Effort' },
                { value: 'fingers', label: 'Fingers' },
                { value: 'sfb', label: 'SFB Arcs' },
              ]}
            />
            <button
              type="button"
              className={showKeyDiff ? 'glow-btn fresh' : 'glass-btn compact'}
              style={showKeyDiff ? { padding: '6px 11px', fontSize: 12 } : undefined}
              onClick={() => setShowKeyDiff((v) => !v)}
              title="Highlight keys positioned differently from Layout A"
            >
              <GitCompare size={13} />
              <span>Key Diffs</span>
            </button>
            <button type="button" className="glass-btn compact" onClick={swapAB} title="Swap Layout A & B">
              <ArrowLeftRight size={13} />
              <span>Swap A↔B</span>
            </button>
            <button
              type="button"
              className="glow-btn"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => onOpenTrainer(selected[0].id)}
              title="Jump into Try & Train with all compared layouts loaded for A/B feel testing"
            >
              <Keyboard size={13} />
              <span>A/B Feel Test</span>
            </button>
            {selected.length < 3 && (
              <button type="button" className="glass-btn compact" onClick={addThird}>
                <Plus size={13} />
                <span>Add 3rd</span>
              </button>
            )}
          </>
        }
      />

      {/* Side-by-Side Keyboards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${selected.length}, minmax(0, 1fr))`,
          gap: 14,
        }}
      >
        {selected.map((layout, idx) => {
          const m = metricsList[idx];
          const color = SERIES_COLORS[idx];
          const diffSlots = showKeyDiff ? diffSlotsByLayout[idx] : [];
          return (
            <div key={`${layout.id}-${idx}`} className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span
                    className="mono-num"
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      background: `${color}28`,
                      border: `1px solid ${color}77`,
                      color,
                      fontSize: 11,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {['A', 'B', 'C'][idx]}
                  </span>
                  <select
                    className="glass-select"
                    value={layout.id}
                    onChange={(e) => setSlotLayout(idx, e.target.value)}
                  >
                    {layouts.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className="mono-num display-title" style={{ fontSize: 18, color }}>
                    {m.overallScore.toFixed(1)}
                  </span>
                  <GradeBadge grade={m.grade} />
                  {selected.length > 2 && (
                    <button
                      type="button"
                      className="glass-btn compact"
                      style={{ padding: '4px 6px' }}
                      onClick={() => removeSlot(idx)}
                      aria-label="Remove layout"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              <KeyboardVisualizer
                keys={layout.keys}
                geometry={geometry}
                metrics={m}
                heatmapMode={heatmapMode}
                highlightedSlots={diffSlots}
                compact
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                <span>
                  {idx === 0 ? (
                    <>
                      Wins <strong className="mono-num" style={{ color: '#6EB59A' }}>{profileWinCounts[0]}/{weightProfiles.length}</strong> profiles
                    </>
                  ) : (
                    <>
                      <strong className="mono-num" style={{ color: '#6EB59A' }}>{diffSlotsByLayout[idx].length}</strong> keys differ from A · Wins{' '}
                      <strong className="mono-num" style={{ color: '#fff' }}>{profileWinCounts[idx]}/{weightProfiles.length}</strong>
                    </>
                  )}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="glass-btn compact" onClick={() => onOpenTrainer(layout.id)}>
                    <Keyboard size={11} />
                    <span>Type</span>
                  </button>
                  <button type="button" className="glass-btn compact" onClick={() => onInspect(layout.id)}>
                    Inspect →
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Cross-Objective Profile Sensitivity Matrix */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={15} style={{ color: '#6EB59A' }} />
            <div>
              <div className="section-label">Cross-Objective Profile Matrix</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                See which layout wins under every built-in &amp; custom objective — click any profile row to activate it live.
              </div>
            </div>
          </div>
          <button type="button" className="glass-btn compact" onClick={onOpenObjectiveStudio}>
            <Sliders size={12} />
            <span>Create / Tune Custom Profile</span>
          </button>
        </div>

        <div className="fathom-table-wrap">
          <table className="fathom-table">
            <thead>
              <tr>
                <th>Objective Profile</th>
                {selected.map((l, idx) => (
                  <th key={l.id} style={{ color: SERIES_COLORS[idx] }}>
                    {l.name}
                  </th>
                ))}
                <th>Winner &amp; Margin</th>
              </tr>
            </thead>
            <tbody>
              {crossObjectiveRows.map(({ profile, scores, winnerIdx, isTie, bestScore, margin }) => {
                const isActive = profile.id === activeWeightProfileId;
                return (
                  <tr
                    key={profile.id}
                    onClick={() => onSelectWeightProfile(profile)}
                    style={{
                      background: isActive ? 'rgba(115, 153, 198, 0.14)' : undefined,
                      cursor: 'pointer',
                    }}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {isActive && <span style={{ width: 7, height: 7, borderRadius: 99, background: '#6EB59A' }} />}
                        <span style={{ fontWeight: isActive ? 700 : 500, color: '#fff' }}>
                          {profile.isCustom ? '★ ' : ''}
                          {profile.name}
                        </span>
                      </div>
                    </td>
                    {scores.map((m, idx) => {
                      const isWin = Math.abs(m.overallScore - bestScore) < 0.05;
                      return (
                        <td
                          key={idx}
                          className="mono-num"
                          style={{
                            fontWeight: isWin ? 700 : 500,
                            color: isWin ? '#6EB59A' : 'var(--text-secondary)',
                          }}
                        >
                          {m.overallScore.toFixed(1)}{' '}
                          <span style={{ fontSize: 10.5, opacity: 0.75 }}>({m.grade})</span>
                        </td>
                      );
                    })}
                    <td className="mono-num" style={{ fontSize: 12 }}>
                      {isTie ? (
                        <span style={{ color: 'var(--text-tertiary)', fontWeight: 600 }}>Tie</span>
                      ) : (
                        <>
                          <strong style={{ color: SERIES_COLORS[winnerIdx] }}>{selected[winnerIdx].name}</strong>
                          <span style={{ color: 'var(--text-tertiary)', marginLeft: 6 }}>+{margin.toFixed(1)}</span>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Diverging A-vs-B Tug-of-War & 8-Finger Comparative Charts */}
      <CompareCharts layouts={selected} metricsList={metricsList} />

      {/* Radar Overlay + Filtered Delta Table */}
      <div className="grid-inspector">
        {/* Metric Delta Matrix */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div className="section-label">26-Dimension Metric Showdown</div>
            <GlassSegmented
              value={metricFilter}
              onChange={setMetricFilter}
              options={[
                { value: 'all', label: 'All (26)' },
                { value: 'deltas', label: 'Key Deltas' },
                { value: 'comfort', label: 'Comfort' },
                { value: 'flow', label: 'Flow' },
                { value: 'biomech', label: 'Biomech' },
              ]}
            />
          </div>

          <div className="fathom-table-wrap">
            <table className="fathom-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  {selected.map((l, idx) => (
                    <th key={idx} style={{ color: SERIES_COLORS[idx] }}>
                      {l.name}
                    </th>
                  ))}
                  {selected.length === 2 && <th>Delta (A vs B)</th>}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const vals = metricsList.map((m) => row.get(m));
                  const bestVal = row.higherIsBetter ? Math.max(...vals) : Math.min(...vals);
                  const diff = vals[0] - vals[1];
                  const aBetter = row.higherIsBetter ? diff > 0.005 : diff < -0.005;
                  const tie = Math.abs(diff) <= 0.005;

                  return (
                    <tr key={row.label} style={{ cursor: 'default' }}>
                      <td style={{ color: 'rgba(255,255,255,0.88)', fontWeight: 500 }}>{row.label}</td>
                      {vals.map((v, idx) => {
                        const isWinner = Math.abs(v - bestVal) <= 0.005 && vals.some((o) => Math.abs(o - v) > 0.005);
                        return (
                          <td
                            key={idx}
                            className="mono-num"
                            style={{
                              fontWeight: isWinner ? 700 : 500,
                              color: isWinner ? '#6EB59A' : 'rgba(255,255,255,0.8)',
                            }}
                          >
                            {row.fmt(v)}
                          </td>
                        );
                      })}
                      {selected.length === 2 && (
                        <td
                          className="mono-num"
                          style={{
                            fontWeight: 700,
                            color: tie ? 'var(--text-tertiary)' : aBetter ? '#6EB59A' : '#7399C6',
                          }}
                        >
                          {tie ? 'Tie' : `${diff > 0 ? '+' : ''}${row.fmt(diff)}`}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Radar & Live Sentence Compare */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%' }}>
              <div className="section-label">Overlaid 6-Axis Radar</div>
            </div>
            <RadarChart
              size={268}
              series={selected.map((l, idx) => ({
                label: l.name,
                scores: metricsList[idx].radar,
                color: SERIES_COLORS[idx],
              }))}
            />
          </div>

          <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Sparkles size={14} style={{ color: '#6BA8B2' }} />
              <span className="section-label">Phrase Showdown</span>
            </div>
            <input
              className="glass-input"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder="Enter any phrase to compare…"
            />
            {selected.map((l, idx) => {
              const res = phraseResults[idx];
              return (
                <div
                  key={l.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 14,
                    background: 'var(--bg-well)',
                    border: `1px solid ${SERIES_COLORS[idx]}44`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <strong style={{ color: SERIES_COLORS[idx] }}>{l.name}</strong>
                    <div style={{ display: 'flex', gap: 10 }} className="mono-num">
                      <span style={{ color: '#C97A82' }}>{res.sfbCount} SFB</span>
                      <span style={{ color: '#6BA8B2' }}>{res.inRollCount} rolls</span>
                      <span style={{ color: '#6EB59A' }}>{res.altCount} alt</span>
                      <span style={{ color: 'var(--text-secondary)' }}>{res.totalTravel.toFixed(1)}u</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>
                    {res.steps.map((st, sIdx) => (
                      <span
                        key={sIdx}
                        style={{
                          padding: st.char === ' ' ? '0 3px' : '0 2px',
                          borderRadius: 4,
                          background:
                            st.event === 'sfb'
                              ? 'rgba(201, 122, 130, 0.30)'
                              : st.event === 'scissor'
                              ? 'rgba(210, 168, 110, 0.25)'
                              : st.event === 'in-roll'
                              ? 'rgba(107, 168, 178, 0.22)'
                              : 'transparent',
                        }}
                      >
                        {st.char === ' ' ? '\u00A0' : st.char}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};
