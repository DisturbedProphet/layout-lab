import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Columns2,
  Cpu,
  Download,
  Flame,
  Hand,
  Keyboard,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Undo2,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
  LayoutMetrics,
  MetricWeights,
} from '../engine/types';
import {
  analyzeFirmwareAugments,
  analyzeLayout,
  analyzePhrase,
  findTopSwaps,
} from '../engine/analyzer';
import { swapKeys } from '../engine/layouts';
import {
  FamilyPill,
  GlassSegmented,
  GradeBadge,
  PageHeader,
  RingGauge,
} from '../components/FathomUI';
import { HeatmapMode, KeyboardVisualizer } from '../components/KeyboardVisualizer';
import { RadarChart } from '../components/RadarChart';
import { FingerChart } from '../components/FingerChart';
import { FingerMatrix } from '../components/FingerMatrix';
import { InspectorCharts } from '../components/InspectorCharts';
import { GEOMETRY_LIST } from '../engine/geometry';
import { BUILTIN_CORPUS_TEXTS, getBuiltinCorpus } from '../engine/corpora';

interface InspectorViewProps {
  layouts: KeyboardLayout[];
  selectedLayoutId: string;
  compareIds: string[];
  onToggleCompareId: (layoutId: string) => void;
  onSelectLayout: (id: string) => void;
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  weights: MetricWeights;
  onSaveCustomLayout: (layout: KeyboardLayout) => void;
  onCompare: (aId: string, bId: string) => void;
  onOpenExport: (layout: KeyboardLayout) => void;
  onOpenTrainer: (layoutId: string) => void;
  onToast: (msg: string) => void;
}

const PIN_COLORS = ['#7399C6', '#D2A86E', '#6EB59A'];

export const InspectorView: React.FC<InspectorViewProps> = ({
  layouts,
  selectedLayoutId,
  compareIds,
  onToggleCompareId,
  onSelectLayout,
  geometry,
  corpus,
  weights,
  onSaveCustomLayout,
  onCompare,
  onOpenExport,
  onOpenTrainer,
  onToast,
}) => {
  const baseLayout = layouts.find((l) => l.id === selectedLayoutId) ?? layouts[0];

  const [editedKeys, setEditedKeys] = useState<string[] | null>(null);
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('frequency');
  const [offenderTab, setOffenderTab] = useState<'sfb' | 'scissors' | 'lsb' | 'badRedirects'>('sfb');
  const [wordTab, setWordTab] = useState<'hardest' | 'smoothest'>('hardest');
  const [testPhrase, setTestPhrase] = useState(
    'the quick brown fox needed effortless rolling rhythm across the home row'
  );

  React.useEffect(() => {
    setEditedKeys(null);
    setUndoStack([]);
    setSelectedSlot(null);
  }, [selectedLayoutId]);

  const activeLayout: KeyboardLayout = useMemo(() => {
    if (!editedKeys) return baseLayout;
    return {
      ...baseLayout,
      id: `${baseLayout.id}-edited`,
      name: `${baseLayout.name} (Modified)`,
      keys: editedKeys,
    };
  }, [baseLayout, editedKeys]);

  const baseMetrics: LayoutMetrics = useMemo(
    () => analyzeLayout(baseLayout, geometry, corpus, weights),
    [baseLayout, geometry, corpus, weights]
  );

  const metrics: LayoutMetrics = useMemo(
    () => (editedKeys ? analyzeLayout(activeLayout, geometry, corpus, weights) : baseMetrics),
    [activeLayout, editedKeys, baseMetrics, geometry, corpus, weights]
  );

  const topSwaps = useMemo(
    () => findTopSwaps(activeLayout, geometry, corpus, weights, 5),
    [activeLayout, geometry, corpus, weights]
  );

  const firmwareReport = useMemo(
    () => analyzeFirmwareAugments(activeLayout, geometry, corpus, weights),
    [activeLayout, geometry, corpus, weights]
  );

  // Cross-Geometry & Cross-Corpus Resilience Profile
  const crossGeoScores = useMemo(
    () =>
      GEOMETRY_LIST.map((g) => ({
        geometry: g,
        metrics: analyzeLayout(activeLayout, g, corpus, weights),
      })),
    [activeLayout, corpus, weights]
  );

  const crossCorpusScores = useMemo(
    () =>
      (Object.keys(BUILTIN_CORPUS_TEXTS) as (keyof typeof BUILTIN_CORPUS_TEXTS)[]).map((cid) => {
        const c = getBuiltinCorpus(cid);
        return {
          id: cid,
          name: c.name,
          metrics: analyzeLayout(activeLayout, geometry, c, weights),
        };
      }),
    [activeLayout, geometry, weights]
  );

  const phraseAnalysis = useMemo(
    () => analyzePhrase(testPhrase, activeLayout, geometry),
    [testPhrase, activeLayout, geometry]
  );

  const applySwapPair = (a: number, b: number) => {
    const prev = editedKeys ?? baseLayout.keys;
    const next = swapKeys(prev, a, b);
    setUndoStack((s) => [...s, prev]);
    setEditedKeys(next);
    setSelectedSlot(null);
  };

  const handleKeyClick = (slotIdx: number) => {
    if (selectedSlot === null) {
      setSelectedSlot(slotIdx);
      return;
    }
    if (selectedSlot === slotIdx) {
      setSelectedSlot(null);
      return;
    }
    applySwapPair(selectedSlot, slotIdx);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    if (undoStack.length === 1) setEditedKeys(null);
    else setEditedKeys(prev);
  };

  const saveModifiedDraft = (): KeyboardLayout | null => {
    if (!editedKeys) return null;
    const custom: KeyboardLayout = {
      id: `custom-${Date.now()}`,
      name: `${baseLayout.name} Mod ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      keys: [...editedKeys],
      author: 'You (Sandbox)',
      year: new Date().getFullYear(),
      family: 'Generated',
      tagline: `Hand-tuned derivative of ${baseLayout.name}`,
      description: `Modified interactively in Layout Lab Inspector from ${baseLayout.name} (${undoStack.length} key swaps).`,
      isCustom: true,
      createdAt: Date.now(),
    };
    onSaveCustomLayout(custom);
    onSelectLayout(custom.id);
    onToast(`Saved "${custom.name}" to your layout library`);
    return custom;
  };

  const handleSaveModified = () => {
    saveModifiedDraft();
  };

  const resolveActiveLayoutId = (): string => {
    if (!editedKeys) return baseLayout.id;
    const saved = saveModifiedDraft();
    return saved ? saved.id : baseLayout.id;
  };

  const scoreDelta = editedKeys ? metrics.overallScore - baseMetrics.overallScore : 0;
  const sfbDelta = editedKeys ? metrics.sfb - baseMetrics.sfb : 0;
  const offenderList = metrics.offenders[offenderTab];
  const wordList = wordTab === 'hardest' ? metrics.hardestWords : metrics.smoothestWords;

  return (
    <>
      <PageHeader
        title="Deep Layout Inspector"
        subtitle="Inspect 30+ biomechanical metrics, discover optimal single-key swaps, simulate thumb/magic keys, and export to macOS/Kanata/QMK/ZMK."
        icon={<Sliders size={22} />}
        colors={['#466F79', '#314F58']}
        trailing={
          <>
            <select
              className="glass-select"
              value={baseLayout.id}
              onChange={(e) => onSelectLayout(e.target.value)}
              aria-label="Choose layout to inspect"
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.family})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="glass-btn"
              onClick={() => onOpenTrainer(resolveActiveLayoutId())}
            >
              <Keyboard size={14} />
              <span>{editedKeys ? 'Save & Try' : 'Try Typing'}</span>
            </button>
            <button type="button" className="glass-btn" onClick={() => onOpenExport(activeLayout)}>
              <Download size={14} />
              <span>Export</span>
            </button>
            {(() => {
              const pinIdx = compareIds.indexOf(baseLayout.id);
              const isPinned = pinIdx >= 0 && !editedKeys;
              return (
                <button
                  type="button"
                  className="glass-btn"
                  style={
                    isPinned
                      ? {
                          background: `${PIN_COLORS[pinIdx]}24`,
                          borderColor: `${PIN_COLORS[pinIdx]}77`,
                          color: PIN_COLORS[pinIdx],
                          fontWeight: 600,
                        }
                      : undefined
                  }
                  onClick={() => onToggleCompareId(resolveActiveLayoutId())}
                  title={isPinned ? 'Remove from Compare Tray' : 'Pin to Compare Tray (up to 3 layouts)'}
                >
                  <Columns2 size={14} />
                  <span>{isPinned ? `Pinned ${['A', 'B', 'C'][pinIdx]}` : '+ Compare Tray'}</span>
                </button>
              );
            })()}
            <button
              type="button"
              className="glass-btn"
              onClick={() => {
                const activeId = resolveActiveLayoutId();
                onCompare(activeId, activeId === 'qwerty' ? 'graphite' : 'qwerty');
              }}
            >
              <span>vs {baseLayout.id === 'qwerty' && !editedKeys ? 'Graphite' : 'QWERTY'}</span>
            </button>
          </>
        }
      />

      {/* Top Interactive Keyboard + Score/Radar */}
      <div className="grid-inspector">
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="display-title" style={{ fontSize: 19 }}>
                {activeLayout.name}
              </h2>
              <FamilyPill family={baseLayout.family} />
              {editedKeys && (
                <span
                  className="mono-num"
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: scoreDelta >= 0 ? 'rgba(110, 181, 154, 0.18)' : 'rgba(201, 122, 130, 0.20)',
                    color: scoreDelta >= 0 ? '#6EB59A' : '#C97A82',
                    border: '1px solid rgba(186,206,232,0.12)',
                  }}
                >
                  {scoreDelta >= 0 ? '+' : ''}
                  {scoreDelta.toFixed(2)} pts ({sfbDelta <= 0 ? '' : '+'}
                  {sfbDelta.toFixed(2)}% SFB)
                </span>
              )}
            </div>

            <GlassSegmented
              value={heatmapMode}
              onChange={setHeatmapMode}
              options={[
                { value: 'frequency', label: 'Frequency', icon: <Flame size={12} /> },
                { value: 'effort', label: 'Effort', icon: <Zap size={12} /> },
                { value: 'fingers', label: 'Fingers', icon: <Hand size={12} /> },
                { value: 'sfb', label: 'SFB Arcs', icon: <AlertTriangle size={12} /> },
              ]}
            />
          </div>

          <div style={{ padding: '4px 0' }}>
            <KeyboardVisualizer
              keys={activeLayout.keys}
              geometry={geometry}
              metrics={metrics}
              heatmapMode={heatmapMode}
              interactionMode="swap"
              selectedSlot={selectedSlot}
              onKeyClick={handleKeyClick}
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              paddingTop: 10,
              borderTop: '1px solid var(--stroke)',
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {baseLayout.tagline} — <span style={{ color: 'var(--text-tertiary)' }}>{baseLayout.author} ({baseLayout.year})</span>
            </div>
            {editedKeys && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="glass-btn compact" onClick={handleUndo}>
                  <Undo2 size={13} />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  className="glass-btn compact"
                  onClick={() => {
                    setEditedKeys(null);
                    setUndoStack([]);
                    setSelectedSlot(null);
                  }}
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
                <button type="button" className="glow-btn fresh" style={{ padding: '5px 13px', fontSize: 12 }} onClick={handleSaveModified}>
                  <Save size={13} />
                  <span>Save Layout</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Overall Ring + 6-Axis Radar */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="section-label">6-Axis Ergonomic Profile</span>
            <GradeBadge grade={metrics.grade} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
            <RingGauge
              value={metrics.overallScore}
              size={124}
              strokeWidth={12}
              label={metrics.overallScore.toFixed(1)}
              sublabel="Overall"
              colors={['#6EB59A', '#6BA8B2', '#7399C6']}
            />
            <RadarChart
              size={214}
              series={[{ label: activeLayout.name, scores: metrics.radar, color: '#6BA8B2' }]}
            />
          </div>

          <div style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {(
              [
                ['Comfort', metrics.radar.comfort, '#6EB59A'],
                ['Flow', metrics.radar.flow, '#6BA8B2'],
                ['Speed', metrics.radar.speed, '#7399C6'],
                ['Balance', metrics.radar.balance, '#8D94C7'],
                ['Alternation', metrics.radar.alternation, '#6BA8B2'],
                ['Practicality', metrics.radar.practicality, '#D2A86E'],
              ] as const
            ).map(([lbl, val, color]) => (
              <div
                key={lbl}
                style={{
                  padding: '7px 10px',
                  borderRadius: 10,
                  background: 'var(--bg-well)',
                  border: '1px solid var(--stroke)',
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>{lbl}</div>
                <div className="mono-num display-title" style={{ fontSize: 15, color, fontWeight: 700 }}>
                  {val.toFixed(0)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Expanded Metric Pillar Cards (Now with Oxeylyzer fspeed, SFS-2, Alt-SFS, LSS, Same-Hand Streaks!) */}
      <div className="grid-4">
        <MetricCard
          title="Bigram & Skipgram Strain"
          tint="pink"
          rows={[
            ['Same-Finger (SFB)', `${metrics.sfb.toFixed(2)}%`, metrics.sfb <= 1.3 ? '#6EB59A' : metrics.sfb >= 3.5 ? '#C97A82' : undefined],
            ['Finger Speed (fspeed)', metrics.fspeed.toFixed(2), metrics.fspeed <= 5.5 ? '#6EB59A' : metrics.fspeed >= 12 ? '#C97A82' : undefined],
            ['Skip-1 / Skip-2 (SFS)', `${metrics.sfs.toFixed(1)}% / ${metrics.sfs2.toFixed(1)}%`, undefined],
            ['Alt-SFS (Pinball Skip)', `${metrics.altSfs.toFixed(2)}%`, metrics.altSfs <= 2.4 ? '#6EB59A' : undefined],
            ['Full / Half Scissors', `${metrics.fullScissors.toFixed(2)}% / ${metrics.halfScissors.toFixed(1)}%`, metrics.fullScissors <= 0.8 ? '#6EB59A' : metrics.fullScissors >= 2.5 ? '#C97A82' : undefined],
            ['LSB / LSS (Skip LSB)', `${metrics.lsb.toFixed(2)}% / ${metrics.lss.toFixed(1)}%`, metrics.lsb <= 2.5 ? '#6EB59A' : undefined],
          ]}
        />
        <MetricCard
          title="Trigram Flow & Streaks"
          tint="cyan"
          rows={[
            ['Inward Rolls', `${metrics.inwardRolls.toFixed(1)}%`, '#6BA8B2'],
            ['Outward Rolls', `${metrics.outwardRolls.toFixed(1)}%`, undefined],
            ['In : Out Roll Ratio', `${metrics.rollRatio.toFixed(2)} : 1`, metrics.rollRatio >= 1.7 ? '#6EB59A' : undefined],
            ['Hand Alternation', `${metrics.alternation.toFixed(1)}%`, '#6EB59A'],
            ['Redirects / Bad Redir', `${metrics.redirects.toFixed(1)}% / ${metrics.badRedirects.toFixed(2)}%`, metrics.badRedirects <= 0.6 ? '#6EB59A' : metrics.badRedirects >= 1.5 ? '#C97A82' : undefined],
            ['Avg / 4+ Same-Hand', `${metrics.avgSameHandStreak.toFixed(2)} / ${metrics.sameHand4Plus.toFixed(1)}%`, undefined],
          ]}
        />
        <MetricCard
          title="Spatial Biomechanics"
          tint="violet"
          rows={[
            ['Home Row Residency', `${metrics.homeRow.toFixed(1)}%`, metrics.homeRow >= 64 ? '#6EB59A' : undefined],
            ['Top / Bottom Row', `${metrics.topRow.toFixed(1)}% / ${metrics.bottomRow.toFixed(1)}%`, undefined],
            ['Travel / Stroke', `${metrics.travelPerKey.toFixed(2)}u`, undefined],
            ['Carpalx Key Effort', metrics.keyEffort.toFixed(2), undefined],
            ['Pinky Load / Off-Home', `${metrics.pinkyLoad.toFixed(1)}% / ${metrics.pinkyOffHome.toFixed(2)}%`, metrics.pinkyOffHome <= 2.0 ? '#6EB59A' : undefined],
            ['Center Column', `${metrics.centerCol.toFixed(1)}%`, undefined],
          ]}
        />
        <MetricCard
          title="Balance & Practicality"
          tint="mint"
          rows={[
            ['Hand Balance (L / R)', `${metrics.leftHand.toFixed(1)}% / ${metrics.rightHand.toFixed(1)}%`, undefined],
            ['Hand Imbalance Δ', `${metrics.handImbalance.toFixed(1)}%`, metrics.handImbalance <= 5 ? '#6EB59A' : undefined],
            ['Longest 1-Hand Word', metrics.longestSameHandWord ? `${metrics.longestSameHandWord.word} (${metrics.longestSameHandWord.streak})` : '—', undefined],
            ['Repeats / Weak Rep', `${metrics.repeatRate.toFixed(2)}% / ${metrics.weakFingerRepeats.toFixed(2)}%`, undefined],
            ['ZXCV / One-Hand Shortcuts', `${metrics.shortcutScore.toFixed(0)} / ${metrics.devShortcutScore.toFixed(0)}`, metrics.shortcutScore >= 85 ? '#6EB59A' : undefined],
            ['QWERTY Similarity', `${metrics.qwertySimilarity.toFixed(0)}%`, undefined],
          ]}
        />
      </div>

      {/* Trigram Cadence Donut, Per-Finger fSpeed Bottlenecks, and Cross-Hardware/Corpus Charts */}
      <InspectorCharts
        layoutName={activeLayout.name}
        metrics={metrics}
        crossGeoScores={crossGeoScores}
        crossCorpusScores={crossCorpusScores}
      />

      {/* Smart Swap Advisor + Hardest/Smoothest Words */}
      <div className="grid-2">
        {/* Smart Swap Advisor (435 exhaustive swaps) */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Wand2 size={15} style={{ color: '#7399C6' }} />
              <div>
                <div className="section-label">Smart Swap Advisor</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
                  Exhaustively evaluated all 435 single 2-key swaps on {activeLayout.name}
                </div>
              </div>
            </div>
          </div>

          {topSwaps.length === 0 ? (
            <div style={{ padding: '22px 12px', textAlign: 'center', color: '#6EB59A', fontSize: 13 }}>
              Local optimum reached — no single 2-key swap improves {activeLayout.name} under this objective!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {topSwaps.map((sw, idx) => (
                <div
                  key={`${sw.slotA}-${sw.slotB}-${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 11px',
                    borderRadius: 10,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                  }}
                >
                  <span
                    className="mono-num"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '2px 8px',
                      borderRadius: 7,
                      background: 'rgba(115, 153, 198, 0.16)',
                      color: '#A9C5E6',
                      fontWeight: 700,
                      fontSize: 12.5,
                    }}
                  >
                    {sw.charA.toUpperCase()} <ArrowLeftRight size={11} /> {sw.charB.toUpperCase()}
                  </span>
                  <span className="mono-num" style={{ color: '#6EB59A', fontWeight: 700, fontSize: 12.5 }}>
                    +{sw.scoreDelta.toFixed(2)} pts
                  </span>
                  <span className="mono-num" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    SFB {sw.sfbDelta <= 0 ? '' : '+'}{sw.sfbDelta.toFixed(2)}% · Roll {sw.inRollDelta >= 0 ? '+' : ''}{sw.inRollDelta.toFixed(1)}%
                  </span>
                  <button
                    type="button"
                    className="glass-btn compact"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => applySwapPair(sw.slotA, sw.slotB)}
                  >
                    Apply Swap
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Hardest vs Smoothest Words */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <div className="section-label">Word Difficulty Profiler</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
                Real corpus words ranked by biomechanical effort per character
              </div>
            </div>
            <GlassSegmented
              value={wordTab}
              onChange={setWordTab}
              options={[
                { value: 'hardest', label: 'Hardest Words' },
                { value: 'smoothest', label: 'Smoothest Flow' },
              ]}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 230, overflowY: 'auto' }}>
            {wordList.slice(0, 8).map((w) => (
              <div
                key={w.word}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '7px 11px',
                  borderRadius: 10,
                  background: 'var(--bg-well)',
                  border: '1px solid var(--stroke)',
                  fontSize: 12.5,
                }}
              >
                <span className="mono-num" style={{ fontWeight: 600, color: 'var(--text-primary)', minWidth: 110 }}>
                  {w.word}
                </span>
                <span
                  className="mono-num"
                  style={{
                    fontWeight: 700,
                    color: wordTab === 'hardest' ? '#C97A82' : '#6EB59A',
                    minWidth: 56,
                  }}
                >
                  {w.effortPerChar.toFixed(2)}/ch
                </span>
                <span className="mono-num" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {w.sfbCount > 0 && `${w.sfbCount} SFB `}
                  {w.scissorCount > 0 && `${w.scissorCount} scis `}
                  {w.redirectCount > 0 && `${w.redirectCount} redir `}
                  {w.inRollCount > 0 && `${w.inRollCount} roll`}
                </span>
                <span className="mono-num" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-tertiary)' }}>
                  ×{w.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Firmware & Thumb Key What-If Lab (Repeat Key, Magic Key, Thumb Alpha) */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Cpu size={15} style={{ color: '#6BA8B2' }} />
          <div>
            <div className="section-label">Modern Firmware &amp; Thumb Key What-If Simulator</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
              Quantifies how QMK/ZMK/Kanata thumb features (Repeat Key, Adaptive Magic Key, or a Thumb Alpha letter) transform {activeLayout.name}
            </div>
          </div>
        </div>

        <div className="grid-3">
          {/* Repeat Key */}
          <div style={{ padding: 13, borderRadius: 12, background: 'var(--bg-well)', border: '1px solid var(--stroke)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Dedicated Repeat Key</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Tapping a thumb Repeat Key eliminates consecutive double-taps like <em>ee, ll, tt, ss</em>.
            </div>
            <div className="mono-num" style={{ fontSize: 12.5, color: '#6EB59A', fontWeight: 600, marginTop: 4 }}>
              -{firmwareReport.repeatKey.eliminatedRepeatsPct.toFixed(2)}% repeats · -{firmwareReport.repeatKey.weakFingerRepeatsSavedPct.toFixed(2)}% weak-finger · +{firmwareReport.repeatKey.estimatedScoreGain} pts
            </div>
          </div>

          {/* Adaptive Magic Key */}
          <div style={{ padding: 13, borderRadius: 12, background: 'var(--bg-well)', border: '1px solid var(--stroke)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Adaptive Magic Key (Top 6 SFBs)</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Context-aware thumb key resolves your worst SFB pairs:{' '}
              <span className="mono-num" style={{ color: 'var(--text-primary)' }}>
                {firmwareReport.magicKey.coveredBigrams.map((b) => b.seq.toUpperCase()).join(', ') || 'None'}
              </span>
            </div>
            <div className="mono-num" style={{ fontSize: 12.5, color: '#6BA8B2', fontWeight: 600, marginTop: 4 }}>
              SFB {metrics.sfb.toFixed(2)}% → {firmwareReport.magicKey.newSfbPct.toFixed(2)}% (+{firmwareReport.magicKey.estimatedScoreGain} pts)
            </div>
          </div>

          {/* Best Thumb Alpha Letter */}
          <div style={{ padding: 13, borderRadius: 12, background: 'var(--bg-well)', border: '1px solid var(--stroke)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Best Thumb Alpha Candidate</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 2 }}>
              {firmwareReport.thumbAlphaOptions.slice(0, 3).map((opt) => (
                <div key={opt.char} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }} className="mono-num">
                  <span>
                    Thumb <strong style={{ color: '#D2A86E' }}>{opt.char.toUpperCase()}</strong>
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    -{opt.sfbSavedPct}% SFB · -{opt.travelSavedPerKey}u
                  </span>
                  <span style={{ color: '#6EB59A', fontWeight: 700 }}>+{opt.estimatedScoreGain}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Finger Distribution + Worst Offenders */}
      <div className="grid-2">
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div className="section-label">Anatomical Finger Workload</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Comparing actual keystroke load per finger against ideal biomechanical capacity
            </div>
          </div>
          <FingerChart usage={metrics.fingerUsage} leftHand={metrics.leftHand} rightHand={metrics.rightHand} />

          <div style={{ marginTop: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 6 }}>
              <span>Top {metrics.topRow.toFixed(1)}%</span>
              <span style={{ color: '#6EB59A', fontWeight: 600 }}>Home {metrics.homeRow.toFixed(1)}%</span>
              <span>Bottom {metrics.bottomRow.toFixed(1)}%</span>
            </div>
            <div style={{ display: 'flex', height: 9, borderRadius: 99, overflow: 'hidden', background: 'var(--bg-well)' }}>
              <div style={{ width: `${metrics.topRow}%`, background: '#6F95C4' }} />
              <div style={{ width: `${metrics.homeRow}%`, background: '#6EB59A' }} />
              <div style={{ width: `${metrics.bottomRow}%`, background: '#C97A82' }} />
            </div>
          </div>
        </div>

        {/* Forensics: Worst Offending Bigrams/Trigrams */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="section-label">Ergonomic Bottleneck Forensics</div>
            <GlassSegmented
              value={offenderTab}
              onChange={setOffenderTab}
              options={[
                { value: 'sfb', label: 'SFBs' },
                { value: 'scissors', label: 'Scissors' },
                { value: 'lsb', label: 'LSBs' },
                { value: 'badRedirects', label: 'Bad Redir' },
              ]}
            />
          </div>

          {offenderList.length === 0 ? (
            <div style={{ padding: '26px 12px', textAlign: 'center', color: '#6EB59A', fontSize: 13 }}>
              Zero major offenders detected in this category!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 224, overflowY: 'auto' }}>
              {offenderList.slice(0, 8).map((item) => (
                <div
                  key={`${item.category}-${item.ngram}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '7px 11px',
                    borderRadius: 10,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                  }}
                >
                  <span
                    className="mono-num"
                    style={{
                      padding: '2px 8px',
                      borderRadius: 7,
                      fontWeight: 700,
                      fontSize: 12.5,
                      textTransform: 'uppercase',
                      background: 'rgba(201, 122, 130, 0.18)',
                      color: '#C97A82',
                      minWidth: 44,
                      textAlign: 'center',
                    }}
                  >
                    {item.ngram}
                  </span>
                  <span className="mono-num" style={{ fontSize: 12.5, fontWeight: 700, minWidth: 50 }}>
                    {item.percent.toFixed(2)}%
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.detail}</span>
                  <span
                    style={{
                      marginLeft: 'auto',
                      fontSize: 11,
                      color: 'var(--text-tertiary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: 185,
                    }}
                  >
                    {item.examples.slice(0, 3).join(', ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 8x8 Finger-to-Finger Transition Matrix + Cross-Board / Cross-Corpus Resilience */}
      <div className="grid-2">
        <div className="glass">
          <FingerMatrix matrix={metrics.fingerMatrix} />
        </div>

        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div className="section-label">Cross-Board &amp; Cross-Corpus Resilience</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
              How consistently {activeLayout.name} holds up across different physical keyboards and workloads
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)' }}>Across 4 Board Geometries ({corpus.name})</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {crossGeoScores.map(({ geometry: g, metrics: gm }) => (
                <div
                  key={g.id}
                  style={{
                    padding: '8px 11px',
                    borderRadius: 10,
                    background: 'var(--bg-well)',
                    border: g.id === geometry.id ? '1px solid rgba(115, 153, 198, 0.45)' : '1px solid var(--stroke)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 12,
                  }}
                >
                  <span style={{ color: g.id === geometry.id ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: g.id === geometry.id ? 600 : 500 }}>
                    {g.shortName}
                  </span>
                  <span className="mono-num" style={{ fontWeight: 700, color: gm.overallScore >= 80 ? '#6EB59A' : gm.overallScore >= 65 ? '#7399C6' : '#C97A82' }}>
                    {gm.overallScore.toFixed(1)} · {gm.sfb.toFixed(2)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)' }}>Across 6 Workloads ({geometry.shortName})</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {crossCorpusScores.map(({ id, name, metrics: cm }) => (
                <div
                  key={id}
                  style={{
                    padding: '8px 11px',
                    borderRadius: 10,
                    background: 'var(--bg-well)',
                    border: id === corpus.id ? '1px solid rgba(115, 153, 198, 0.45)' : '1px solid var(--stroke)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 12,
                  }}
                >
                  <span style={{ color: id === corpus.id ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: id === corpus.id ? 600 : 500 }}>
                    {name}
                  </span>
                  <span className="mono-num" style={{ fontWeight: 700, color: cm.overallScore >= 80 ? '#6EB59A' : cm.overallScore >= 65 ? '#7399C6' : '#C97A82' }}>
                    {cm.overallScore.toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Phrase Finger-Path Simulator */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={15} style={{ color: '#6BA8B2' }} />
            <span className="section-label">Live Phrase Finger-Path Simulator</span>
          </div>
          <div style={{ display: 'flex', gap: 14, fontSize: 12 }}>
            <span style={{ color: '#C97A82' }}>SFB: <strong className="mono-num">{phraseAnalysis.sfbCount}</strong></span>
            <span style={{ color: '#D2A86E' }}>Scissors: <strong className="mono-num">{phraseAnalysis.scissorCount}</strong></span>
            <span style={{ color: '#6BA8B2' }}>In-Rolls: <strong className="mono-num">{phraseAnalysis.inRollCount}</strong></span>
            <span style={{ color: '#6EB59A' }}>Alt: <strong className="mono-num">{phraseAnalysis.altCount}</strong></span>
            <span style={{ color: 'var(--text-secondary)' }}>Travel: <strong className="mono-num">{phraseAnalysis.totalTravel.toFixed(1)}u</strong></span>
          </div>
        </div>

        <input
          className="glass-input"
          value={testPhrase}
          onChange={(e) => setTestPhrase(e.target.value)}
          placeholder="Type any word, sentence, or code snippet to inspect finger transitions…"
        />

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 3,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'var(--bg-well)',
            border: '1px solid var(--stroke)',
            fontFamily: 'var(--font-mono)',
            fontSize: 14,
            lineHeight: 1.7,
          }}
        >
          {phraseAnalysis.steps.map((st, idx) => {
            const bgMap: Record<typeof st.event, string> = {
              sfb: 'rgba(201, 122, 130, 0.30)',
              scissor: 'rgba(210, 168, 110, 0.25)',
              lsb: 'rgba(141, 148, 199, 0.24)',
              'in-roll': 'rgba(107, 168, 178, 0.22)',
              'out-roll': 'rgba(115, 153, 198, 0.16)',
              alt: 'rgba(110, 181, 154, 0.15)',
              repeat: 'rgba(186, 206, 232, 0.12)',
              normal: 'transparent',
            };
            return (
              <span
                key={idx}
                title={`${st.char} • ${st.event} • travel ${st.distance.toFixed(2)}u`}
                style={{
                  padding: st.char === ' ' ? '0 4px' : '0 3px',
                  borderRadius: 5,
                  background: bgMap[st.event],
                  borderBottom: st.event === 'sfb' ? '2px solid #C97A82' : st.event === 'in-roll' ? '2px solid #6BA8B2' : 'none',
                }}
              >
                {st.char === ' ' ? '\u00A0' : st.char}
              </span>
            );
          })}
        </div>
      </div>
    </>
  );
};

const MetricCard: React.FC<{
  title: string;
  tint: 'pink' | 'cyan' | 'violet' | 'mint';
  rows: [string, string, string | undefined][];
}> = ({ title, tint, rows }) => (
  <div className={`glass glass-compact glass-tint-${tint}`} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
    <div className="section-label">{title}</div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map(([label, value, color]) => (
        <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
          <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
          <span className="mono-num" style={{ fontWeight: 600, color: color ?? 'var(--text-primary)' }}>
            {value}
          </span>
        </div>
      ))}
    </div>
  </div>
);
