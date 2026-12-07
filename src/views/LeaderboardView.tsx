import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Columns2,
  Cpu,
  FileText,
  Keyboard,
  Sliders,
  Sparkles,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
  LayoutMetrics,
  WeightProfile,
} from '../engine/types';
import { analyzeLayout, DEFAULT_WEIGHTS } from '../engine/analyzer';
import {
  FamilyPill,
  GlassSearchField,
  GlassSegmented,
  GradeBadge,
  PageHeader,
  RingGauge,
} from '../components/FathomUI';
import { ParetoScatter } from '../components/ParetoScatter';
import { LeaderboardCharts } from '../components/LeaderboardCharts';

type SortKey =
  | 'overallScore'
  | 'sfb'
  | 'fspeed'
  | 'sfs'
  | 'altSfs'
  | 'totalScissors'
  | 'lsb'
  | 'inwardRolls'
  | 'redirects'
  | 'badRedirects'
  | 'alternation'
  | 'sameHand4Plus'
  | 'homeRow'
  | 'travelPerKey'
  | 'keyEffort'
  | 'pinkyOffHome'
  | 'shortcutScore';

const LOWER_IS_BETTER = new Set<SortKey>([
  'sfb',
  'fspeed',
  'sfs',
  'altSfs',
  'totalScissors',
  'lsb',
  'redirects',
  'badRedirects',
  'sameHand4Plus',
  'travelPerKey',
  'keyEffort',
  'pinkyOffHome',
]);

interface LeaderboardViewProps {
  layouts: KeyboardLayout[];
  metricsById: Map<string, LayoutMetrics>;
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  weightProfiles: WeightProfile[];
  activeWeightProfileId: string;
  compareIds: string[];
  onToggleCompareId: (layoutId: string) => void;
  onOpenCompareTray: () => void;
  onOpenTrainer: (layoutId: string) => void;
  onSelectWeightProfile: (profile: WeightProfile) => void;
  onOpenObjectiveStudio: () => void;
  onInspect: (layoutId: string) => void;
  onCompare: (aId: string, bId: string) => void;
  onOpenForge: () => void;
  onOpenImport: () => void;
  customCorpusText: string;
  onApplyCustomCorpus: (text: string) => void;
}

const COMPARE_SLOT_COLORS = ['#7399C6', '#D2A86E', '#6EB59A'];

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  layouts,
  metricsById,
  geometry,
  corpus,
  weightProfiles,
  activeWeightProfileId,
  compareIds,
  onToggleCompareId,
  onOpenCompareTray,
  onOpenTrainer,
  onSelectWeightProfile,
  onOpenObjectiveStudio,
  onInspect,
  onCompare,
  onOpenForge,
  onOpenImport,
  customCorpusText,
  onApplyCustomCorpus,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('overallScore');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [visibleLimit, setVisibleLimit] = useState<number>(60);
  const [showCustomCorpus, setShowCustomCorpus] = useState(false);
  const [draftCorpus, setDraftCorpus] = useState(customCorpusText);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(LOWER_IS_BETTER.has(key) ? 'asc' : 'desc');
    }
  };

  const rankedAll = useMemo(() => {
    return layouts
      .map((layout) => ({ layout, metrics: metricsById.get(layout.id)! }))
      .filter((row) => Boolean(row.metrics))
      .sort((a, b) => (b.metrics.overallScore - a.metrics.overallScore) || (b.metrics.rawScore - a.metrics.rawScore));
  }, [layouts, metricsById]);

  const topRow = rankedAll[0];
  const qwertyRow = rankedAll.find((r) => r.layout.id === 'qwerty');

  const filteredSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rankedAll
      .filter(({ layout }) => {
        if (familyFilter !== 'all' && layout.family !== familyFilter) return false;
        if (!q) return true;
        return (
          layout.name.toLowerCase().includes(q) ||
          layout.author.toLowerCase().includes(q) ||
          layout.family.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const av = a.metrics[sortKey];
        const bv = b.metrics[sortKey];
        const primary = sortDir === 'desc' ? bv - av : av - bv;
        if (primary !== 0 || sortKey !== 'overallScore') return primary;
        return sortDir === 'desc'
          ? b.metrics.rawScore - a.metrics.rawScore
          : a.metrics.rawScore - b.metrics.rawScore;
      });
  }, [rankedAll, search, familyFilter, sortKey, sortDir]);

  // Baseline AKL Balanced rank so switching to any custom objective immediately shows rank climbs/drops!
  const balancedRankById = useMemo(() => {
    if (activeWeightProfileId === 'balanced') return null;
    const baseScored = layouts
      .map((l) => ({ id: l.id, sc: analyzeLayout(l, geometry, corpus, DEFAULT_WEIGHTS).overallScore }))
      .sort((a, b) => b.sc - a.sc);
    const map = new Map<string, number>();
    baseScored.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [layouts, geometry, corpus, activeWeightProfileId]);

  const activeRankById = useMemo(() => {
    const map = new Map<string, number>();
    rankedAll.forEach((item, idx) => map.set(item.layout.id, idx + 1));
    return map;
  }, [rankedAll]);

  const activeProfile =
    weightProfiles.find((p) => p.id === activeWeightProfileId) ??
    ({
      id: 'custom',
      name: 'Custom Tuned Objective',
      description: 'Live custom weight profile — save it in Objective Studio to reuse anywhere.',
      weights: DEFAULT_WEIGHTS,
      isCustom: true,
    } satisfies WeightProfile);

  const compareTrayLayouts = useMemo(
    () =>
      compareIds
        .map((id) => layouts.find((l) => l.id === id))
        .filter((l): l is KeyboardLayout => Boolean(l)),
    [compareIds, layouts]
  );

  const columns: { key: SortKey; label: string; title: string; fmt: (m: LayoutMetrics) => string }[] = [
    { key: 'overallScore', label: 'Score', title: 'Composite weighted score (0–100)', fmt: (m) => m.overallScore.toFixed(1) },
    { key: 'sfb', label: 'SFB', title: 'Same-Finger Bigrams % (lower is better)', fmt: (m) => `${m.sfb.toFixed(2)}%` },
    { key: 'fspeed', label: 'fSpeed', title: 'Oxeylyzer-style weighted Finger Speed strain (lower = faster)', fmt: (m) => m.fspeed.toFixed(1) },
    { key: 'sfs', label: 'SFS', title: 'Same-Finger Skipgrams % (lower is better)', fmt: (m) => `${m.sfs.toFixed(2)}%` },
    { key: 'altSfs', label: 'Alt-SFS', title: 'Alternating Same-Finger Skipgrams (L-R-L same finger) %', fmt: (m) => `${m.altSfs.toFixed(2)}%` },
    { key: 'totalScissors', label: 'Scissors', title: 'Full + Half Scissor Bigrams %', fmt: (m) => `${m.totalScissors.toFixed(2)}%` },
    { key: 'lsb', label: 'LSB', title: 'Lateral Stretch Bigrams %', fmt: (m) => `${m.lsb.toFixed(2)}%` },
    { key: 'inwardRolls', label: 'In-Roll', title: 'Inward Rolls % (higher is smoother)', fmt: (m) => `${m.inwardRolls.toFixed(1)}%` },
    { key: 'badRedirects', label: 'Bad Red', title: 'Weak/Bad Redirects (non-index) %', fmt: (m) => `${m.badRedirects.toFixed(2)}%` },
    { key: 'alternation', label: 'Alt', title: 'Hand Alternation %', fmt: (m) => `${m.alternation.toFixed(1)}%` },
    { key: 'sameHand4Plus', label: '4+ Hand', title: '% of words with 4+ consecutive same-hand letters', fmt: (m) => `${m.sameHand4Plus.toFixed(1)}%` },
    { key: 'homeRow', label: 'Home', title: 'Home Row Usage %', fmt: (m) => `${m.homeRow.toFixed(1)}%` },
    { key: 'travelPerKey', label: 'Travel', title: 'Avg finger travel per keystroke (u)', fmt: (m) => `${m.travelPerKey.toFixed(2)}u` },
    { key: 'pinkyOffHome', label: 'Pinky Off', title: 'Pinky off-home-key usage %', fmt: (m) => `${m.pinkyOffHome.toFixed(2)}%` },
  ];

  return (
    <>
      <PageHeader
        title="Ergonomic Rankings"
        subtitle={`Benchmarking ${layouts.length} keyboard layouts across 25+ biomechanical & linguistic metrics on ${geometry.name} (${corpus.name}).`}
        icon={<Trophy size={22} />}
        colors={['#4E6D91', '#354C68']}
        trailing={
          <>
            <button
              type="button"
              className="glass-btn"
              onClick={onOpenImport}
            >
              <Upload size={14} />
              <span>Import Layout</span>
            </button>
            <button
              type="button"
              className="glass-btn"
              onClick={() => setShowCustomCorpus((s) => !s)}
            >
              <FileText size={14} />
              <span>{showCustomCorpus ? 'Hide Custom Text' : 'Paste Custom Corpus'}</span>
            </button>
            <button type="button" className="glow-btn" onClick={onOpenForge}>
              <Cpu size={14} />
              <span>Forge New Layout</span>
            </button>
          </>
        }
      />

      {/* Custom Corpus Drawer */}
      {showCustomCorpus && (
        <div className="glass glass-tint-cyan" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="display-title" style={{ fontSize: 15 }}>Analyze Your Own Text Corpus</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Paste essays, code, Slack logs, or notes (at least 200 characters recommended) to rank every layout on your exact vocabulary.
              </div>
            </div>
            <button
              type="button"
              className="glow-btn calm"
              disabled={draftCorpus.trim().length < 40}
              onClick={() => {
                onApplyCustomCorpus(draftCorpus);
                setShowCustomCorpus(false);
              }}
            >
              Apply Custom Corpus
            </button>
          </div>
          <textarea
            className="glass-textarea"
            rows={4}
            placeholder="Paste any prose, code, or personal writing here…"
            value={draftCorpus}
            onChange={(e) => setDraftCorpus(e.target.value)}
          />
        </div>
      )}

      {/* Hero Summary Card (Fathom OverviewView HeroCard homage) */}
      {topRow && (
        <div className="glass glass-hero" style={{ display: 'flex', alignItems: 'center', gap: 32, flexWrap: 'wrap' }}>
          <RingGauge
            value={topRow.metrics.overallScore}
            size={176}
            strokeWidth={18}
            label={topRow.metrics.overallScore.toFixed(1)}
            sublabel={`Grade ${topRow.metrics.grade} • #1`}
            colors={['#7399C6', '#6BA8B2', '#6EB59A']}
          />

          <div style={{ flex: 1, minWidth: 280, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="section-label" style={{ color: '#6EB59A' }}>
                  Top Ranked • {activeProfile.name}
                </span>
                <FamilyPill family={topRow.layout.family} />
              </div>
              <h2 className="display-title" style={{ fontSize: 30, marginTop: 4 }}>
                {topRow.layout.name} leads by{' '}
                {qwertyRow
                  ? `+${(topRow.metrics.overallScore - qwertyRow.metrics.overallScore).toFixed(1)} pts`
                  : 'the field'}
              </h2>
              <p style={{ margin: '5px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 640, lineHeight: 1.5 }}>
                {topRow.layout.description}
              </p>
            </div>

            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              {[
                { label: 'Same-Finger Bigrams', val: `${topRow.metrics.sfb.toFixed(2)}%`, dot: '#6EB59A' },
                { label: 'Inward Rolls', val: `${topRow.metrics.inwardRolls.toFixed(1)}%`, dot: '#6BA8B2' },
                { label: 'Home Row', val: `${topRow.metrics.homeRow.toFixed(1)}%`, dot: '#8D94C7' },
                { label: 'Bad Redirects', val: `${topRow.metrics.badRedirects.toFixed(2)}%`, dot: '#7399C6' },
                { label: 'Travel / Key', val: `${topRow.metrics.travelPerKey.toFixed(2)}u`, dot: '#D2A86E' },
              ].map((st) => (
                <div key={st.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 99, background: st.dot,  }} />
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{st.label}</div>
                    <div className="mono-num display-title" style={{ fontSize: 15.5, fontWeight: 700 }}>{st.val}</div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 2 }}>
              <button type="button" className="glow-btn" onClick={() => onInspect(topRow.layout.id)}>
                <Sparkles size={14} />
                <span>Inspect {topRow.layout.name}</span>
              </button>
              <button
                type="button"
                className="glass-btn"
                onClick={() => onCompare(topRow.layout.id, 'qwerty')}
              >
                <Columns2 size={14} />
                <span>Compare vs QWERTY</span>
              </button>
              <button
                type="button"
                className="glass-btn"
                onClick={() => onCompare(topRow.layout.id, rankedAll[1]?.layout.id ?? 'colemak-dh')}
              >
                <Award size={14} />
                <span>Compare vs #2 ({rankedAll[1]?.layout.name})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scoring Philosophy & Filters */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div className="section-label">Ranking Objective Profile</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{activeProfile.description}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {weightProfiles.map((p) => (
              <button
                key={p.id}
                type="button"
                className={p.id === activeWeightProfileId ? 'glow-btn' : 'glass-btn compact'}
                style={p.id === activeWeightProfileId ? { padding: '5px 12px', fontSize: 12 } : undefined}
                onClick={() => onSelectWeightProfile(p)}
              >
                {p.isCustom ? '★ ' : ''}
                {p.name}
              </button>
            ))}
            <button
              type="button"
              className={activeWeightProfileId === 'custom' ? 'glow-btn fresh' : 'glass-btn compact'}
              style={activeWeightProfileId === 'custom' ? { padding: '5px 12px', fontSize: 12 } : undefined}
              onClick={onOpenObjectiveStudio}
            >
              <Sliders size={12} />
              <span>{activeWeightProfileId === 'custom' ? 'Editing Custom…' : 'Custom / Tune'}</span>
            </button>
          </div>
        </div>

        {/* Inline Compare Tray (pin any 2-3 layouts directly from the 44-layout table!) */}
        {compareTrayLayouts.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              padding: '9px 12px',
              borderRadius: 11,
              background: 'rgba(115, 153, 198, 0.10)',
              border: '1px solid rgba(115, 153, 198, 0.28)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span className="section-label" style={{ color: '#87ABD6' }}>Compare Tray ({compareTrayLayouts.length}/3)</span>
              {compareTrayLayouts.map((cl, idx) => (
                <span
                  key={cl.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '3px 8px',
                    borderRadius: 8,
                    background: 'var(--bg-well)',
                    border: `1px solid ${COMPARE_SLOT_COLORS[idx]}66`,
                    fontSize: 12,
                  }}
                >
                  <strong className="mono-num" style={{ color: COMPARE_SLOT_COLORS[idx] }}>{['A', 'B', 'C'][idx]}</strong>
                  <span>{cl.name}</span>
                  <button
                    type="button"
                    onClick={() => onToggleCompareId(cl.id)}
                    style={{ border: 0, background: 'transparent', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                    aria-label={`Remove ${cl.name} from compare tray`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              <button
                type="button"
                className="glow-btn"
                style={{ padding: '5px 12px', fontSize: 12 }}
                disabled={compareTrayLayouts.length < 2}
                onClick={onOpenCompareTray}
              >
                <Columns2 size={13} />
                <span>Compare ({compareTrayLayouts.length})</span>
              </button>
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => onOpenTrainer(compareTrayLayouts[0].id)}
              >
                <Keyboard size={12} />
                <span>A/B Feel Test</span>
              </button>
            </div>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            paddingTop: 10,
            borderTop: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <GlassSegmented
            value={familyFilter}
            onChange={setFamilyFilter}
            options={[
              { value: 'all', label: `All (${layouts.length})` },
              { value: 'Modern Roll', label: 'Modern Roll' },
              { value: 'Alternation', label: 'Alternation' },
              { value: 'Transitional', label: 'Transitional' },
              { value: 'Experimental', label: 'Experimental' },
              { value: 'Historic', label: 'Historic' },
              { value: 'Generated', label: 'Generated' },
              { value: 'Personalized', label: 'Personalized' },
            ]}
          />
          <GlassSearchField value={search} onChange={setSearch} placeholder="Filter by layout or author…" />
        </div>

        {/* Multi-Aspect Sortable Table */}
        <div className="fathom-table-wrap">
          <table className="fathom-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Layout</th>
                <th>Family</th>
                <th>Grade</th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    title={col.title}
                    className={`sortable ${sortKey === col.key ? 'sorted' : ''}`}
                    onClick={() => handleSort(col.key)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      {col.label}
                      {sortKey === col.key && (sortDir === 'desc' ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}
                    </span>
                  </th>
                ))}
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSorted.slice(0, visibleLimit).map(({ layout, metrics }, idx) => {
                const pinIdx = compareIds.indexOf(layout.id);
                const isPinned = pinIdx >= 0;
                const activeRank = activeRankById.get(layout.id) ?? idx + 1;
                const baseRank = balancedRankById?.get(layout.id);
                const rankShift = baseRank !== undefined ? baseRank - activeRank : 0;

                return (
                  <tr key={layout.id} onClick={() => onInspect(layout.id)}>
                    <td className="mono-num" style={{ color: idx < 3 ? '#6EB59A' : 'var(--text-tertiary)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      <span>{idx + 1}</span>
                      {rankShift !== 0 && (
                        <span
                          title={`Rank shifted ${rankShift > 0 ? '+' : ''}${rankShift} vs AKL Balanced`}
                          style={{
                            marginLeft: 5,
                            fontSize: 10,
                            fontWeight: 700,
                            color: rankShift > 0 ? '#6EB59A' : '#C97A82',
                          }}
                        >
                          {rankShift > 0 ? `↑${rankShift}` : `↓${Math.abs(rankShift)}`}
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#fff' }}>{layout.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                        {layout.author} • {layout.year}
                      </div>
                    </td>
                    <td>
                      <FamilyPill family={layout.family} />
                    </td>
                    <td>
                      <GradeBadge grade={metrics.grade} />
                    </td>
                    {columns.map((col) => {
                      const isSorted = sortKey === col.key;
                      let textColor = isSorted ? '#ffffff' : 'rgba(255,255,255,0.84)';
                      if (col.key === 'overallScore') {
                        textColor = metrics.overallScore >= 82 ? '#6EB59A' : metrics.overallScore >= 70 ? '#6BA8B2' : metrics.overallScore < 50 ? '#C97A82' : '#ffffff';
                      } else if (col.key === 'sfb') {
                        textColor = metrics.sfb <= 1.2 ? '#6EB59A' : metrics.sfb >= 3.5 ? '#C97A82' : textColor;
                      }
                      return (
                        <td
                          key={col.key}
                          className="mono-num"
                          style={{ color: textColor, fontWeight: col.key === 'overallScore' || isSorted ? 700 : 500 }}
                        >
                          {col.fmt(metrics)}
                        </td>
                      );
                    })}
                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: 5 }}>
                        <button
                          type="button"
                          className="glass-btn compact"
                          style={
                            isPinned
                              ? {
                                  background: `${COMPARE_SLOT_COLORS[pinIdx]}24`,
                                  borderColor: `${COMPARE_SLOT_COLORS[pinIdx]}77`,
                                  color: COMPARE_SLOT_COLORS[pinIdx],
                                  fontWeight: 700,
                                }
                              : undefined
                          }
                          title={isPinned ? 'Remove from Compare Tray' : 'Pin to Compare Tray (up to 3)'}
                          onClick={() => onToggleCompareId(layout.id)}
                        >
                          {isPinned ? `Pinned ${['A', 'B', 'C'][pinIdx]}` : '+ Compare'}
                        </button>
                        <button
                          type="button"
                          className="glass-btn compact"
                          onClick={() => onOpenTrainer(layout.id)}
                          title={`Feel-test ${layout.name} in Try & Train`}
                        >
                          Type
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredSorted.length > visibleLimit && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              Showing top {visibleLimit} of {filteredSorted.length} matching layouts
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => setVisibleLimit((v) => v + 60)}
              >
                Show 60 More
              </button>
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => setVisibleLimit(filteredSorted.length)}
              >
                Show All ({filteredSorted.length})
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Distribution Histogram & Family Range Benchmarks */}
      <LeaderboardCharts layouts={layouts} metricsById={metricsById} onInspect={onInspect} />

      {/* Interactive Pareto Frontier Explorer */}
      <ParetoScatter layouts={layouts} metricsById={metricsById} onInspect={onInspect} />
    </>
  );
};
