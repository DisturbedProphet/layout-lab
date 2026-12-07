import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
  MetricWeights,
  WeightProfile,
} from '../engine/types';
import { analyzeLayout, computeCompositeScore, DEFAULT_WEIGHTS } from '../engine/analyzer';
import { IDEAL_FINGER_LOAD } from '../engine/geometry';
import { GradeBadge } from './FathomUI';

interface ObjectiveModalProps {
  profiles: WeightProfile[];
  activeProfileId: string;
  activeWeights: MetricWeights;
  layouts: KeyboardLayout[];
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  onSelectProfile: (profile: WeightProfile) => void;
  onApplyLiveWeights: (weights: MetricWeights, profileId?: string) => void;
  onSaveCustomProfile: (profile: WeightProfile) => void;
  onDeleteCustomProfile: (id: string) => void;
  onClose: () => void;
}

const SLIDER_GROUPS: {
  title: string;
  color: string;
  items: { key: keyof MetricWeights; label: string; min: number; max: number; step: number }[];
}[] = [
  {
    title: 'Keystroke Friction Penalties',
    color: '#C97A82',
    items: [
      { key: 'sfb', label: 'SFB Penalty', min: 0, max: 10, step: 0.25 },
      { key: 'sfs', label: 'Skipgram (SFS-1) Penalty', min: 0, max: 4, step: 0.1 },
      { key: 'fullScissors', label: 'Full Scissors', min: 0, max: 10, step: 0.25 },
      { key: 'halfScissors', label: 'Half Scissors', min: 0, max: 4, step: 0.1 },
      { key: 'lsb', label: 'Lateral Stretch (LSB)', min: 0, max: 5, step: 0.1 },
      { key: 'badRedirects', label: 'Bad Redirects (Non-Index)', min: 0, max: 10, step: 0.25 },
      { key: 'redirects', label: 'Total Redirects', min: 0, max: 3, step: 0.05 },
    ],
  },
  {
    title: 'Flow & Rhythm Rewards',
    color: '#6BA8B2',
    items: [
      { key: 'inwardRolls', label: 'Inward Roll Reward', min: 0, max: 1.5, step: 0.05 },
      { key: 'outwardRolls', label: 'Outward Roll Reward', min: 0, max: 0.8, step: 0.02 },
      { key: 'alternation', label: 'Hand Alternation Reward', min: 0, max: 1.2, step: 0.05 },
      { key: 'homeRow', label: 'Home Row Residency Reward', min: 0, max: 1.0, step: 0.02 },
    ],
  },
  {
    title: 'Biomechanics & Practicality',
    color: '#D2A86E',
    items: [
      { key: 'pinkyOffHome', label: 'Pinky Off-Home Shield', min: 0, max: 5, step: 0.1 },
      { key: 'travel', label: 'Finger Travel Penalty', min: 0, max: 20, step: 0.5 },
      { key: 'keyEffort', label: 'Carpalx Key Effort', min: 0, max: 25, step: 0.5 },
      { key: 'handImbalance', label: 'Hand Imbalance Penalty', min: 0, max: 2.5, step: 0.05 },
      { key: 'fingerBalance', label: 'Finger Load Balance', min: 0, max: 4.5, step: 0.1 },
      { key: 'shortcuts', label: 'ZXCV Shortcut Priority', min: 0, max: 0.35, step: 0.01 },
    ],
  },
];

export const ObjectiveModal: React.FC<ObjectiveModalProps> = ({
  profiles,
  activeProfileId,
  activeWeights,
  layouts,
  geometry,
  corpus,
  onSelectProfile,
  onApplyLiveWeights,
  onSaveCustomProfile,
  onDeleteCustomProfile,
  onClose,
}) => {
  const [draftWeights, setDraftWeights] = useState<MetricWeights>({ ...activeWeights });
  const [selectedId, setSelectedId] = useState<string>(activeProfileId);
  const [customName, setCustomName] = useState<string>(() => {
    const active = profiles.find((p) => p.id === activeProfileId);
    return active?.isCustom ? active.name : 'My Custom Objective';
  });
  const [customDesc, setCustomDesc] = useState<string>(() => {
    const active = profiles.find((p) => p.id === activeProfileId);
    return active?.isCustom ? active.description : 'Custom tuned objective weights';
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Precompute geometry/corpus metrics ONCE per (layouts, geometry, corpus) so dragging sliders
  // re-evaluates only computeCompositeScore (~0.1ms across 300+ layouts instead of 400ms!).
  const precomputedLayouts = useMemo(() => {
    return layouts.map((layout) => {
      const base = analyzeLayout(layout, geometry, corpus, DEFAULT_WEIGHTS);
      let fingerBalanceError = 0;
      for (let f = 0; f < 8; f++) {
        const excess = Math.abs(base.fingerUsage[f] - IDEAL_FINGER_LOAD[f]);
        fingerBalanceError += excess * (f === 0 || f === 7 ? 1.5 : 1.0) * 0.25;
      }
      return {
        layout,
        base,
        scoreInputs: {
          sfb: base.sfb,
          sfs: base.sfs,
          fullScissors: base.fullScissors,
          halfScissors: base.halfScissors,
          lsb: base.lsb,
          redirects: base.redirects,
          badRedirects: base.badRedirects,
          inwardRolls: base.inwardRolls,
          outwardRolls: base.outwardRolls,
          alternation: base.alternation,
          travelPerKey: base.travelPerKey,
          keyEffort: base.keyEffort,
          homeRow: base.homeRow,
          pinkyOffHome: base.pinkyOffHome,
          handImbalance: base.handImbalance,
          fingerBalanceError,
          shortcutScore: base.shortcutScore,
        },
      };
    });
  }, [layouts, geometry, corpus]);

  // Baseline Balanced ranking so users immediately see who climbs/drops as they drag sliders!
  const balancedRankMap = useMemo(() => {
    const scored = [...precomputedLayouts]
      .sort((a, b) => (b.base.overallScore - a.base.overallScore) || (b.base.rawScore - a.base.rawScore));
    const map = new Map<string, number>();
    scored.forEach((s, idx) => map.set(s.layout.id, idx + 1));
    return map;
  }, [precomputedLayouts]);

  const liveTop6 = useMemo(() => {
    return precomputedLayouts
      .map(({ layout, base, scoreInputs }) => {
        const overallScore = computeCompositeScore(scoreInputs, draftWeights, true);
        const rawScore = computeCompositeScore(scoreInputs, draftWeights, false);
        const grade: typeof base.grade =
          overallScore >= 90 ? 'S+' :
          overallScore >= 85 ? 'S' :
          overallScore >= 80 ? 'A+' :
          overallScore >= 74 ? 'A' :
          overallScore >= 68 ? 'B+' :
          overallScore >= 60 ? 'B' :
          overallScore >= 52 ? 'C' :
          overallScore >= 42 ? 'D' : 'F';
        return {
          layout,
          metrics: { ...base, overallScore, rawScore, grade },
        };
      })
      .sort((a, b) => (b.metrics.overallScore - a.metrics.overallScore) || (b.metrics.rawScore - a.metrics.rawScore))
      .slice(0, 6);
  }, [precomputedLayouts, draftWeights]);

  const selectedProfile = profiles.find((p) => p.id === selectedId);

  const loadProfileIntoDraft = (p: WeightProfile) => {
    setSelectedId(p.id);
    setDraftWeights({ ...p.weights });
    if (p.isCustom) {
      setCustomName(p.name);
      setCustomDesc(p.description);
    } else {
      setCustomName(`${p.name} (Custom)`);
      setCustomDesc(`Tuned from ${p.name}`);
    }
    onSelectProfile(p);
  };

  const handleSlider = (key: keyof MetricWeights, val: number) => {
    const next = { ...draftWeights, [key]: val };
    setDraftWeights(next);
    // Always mark active global profile as 'custom' on unsaved slider edits so Compare never confuses draft with saved weights!
    onApplyLiveWeights(next, 'custom');
  };

  const makeZeroWeights = (): MetricWeights => ({
    sfb: 0,
    sfs: 0,
    fullScissors: 0,
    halfScissors: 0,
    lsb: 0,
    redirects: 0,
    badRedirects: 0,
    inwardRolls: 0,
    outwardRolls: 0,
    alternation: 0,
    travel: 0,
    keyEffort: 0,
    homeRow: 0,
    pinkyOffHome: 0,
    handImbalance: 0,
    fingerBalance: 0,
    shortcuts: 0,
  });

  const handleSoloMetric = (key: keyof MetricWeights, maxVal: number, label: string) => {
    const next: MetricWeights = { ...makeZeroWeights(), [key]: maxVal };
    setDraftWeights(next);
    setCustomName(`Solo: ${label}`);
    setCustomDesc(`100% focused on ${label} (all other 16 weights = 0)`);
    onApplyLiveWeights(next, 'custom');
  };

  const handleSaveAsNew = () => {
    const cleanName = customName.trim() || `Custom Profile ${profiles.filter((p) => p.isCustom).length + 1}`;
    const newProf: WeightProfile = {
      id: `custom-obj-${Date.now()}`,
      name: cleanName,
      description: customDesc.trim() || 'User-defined custom scoring weights',
      weights: { ...draftWeights },
      isCustom: true,
    };
    onSaveCustomProfile(newProf);
    setSelectedId(newProf.id);
  };

  const handleUpdateSelected = () => {
    if (!selectedProfile?.isCustom) {
      handleSaveAsNew();
      return;
    }
    const updated: WeightProfile = {
      ...selectedProfile,
      name: customName.trim() || selectedProfile.name,
      description: customDesc.trim() || selectedProfile.description,
      weights: { ...draftWeights },
      isCustom: true,
    };
    onSaveCustomProfile(updated);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(8, 12, 20, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass glass-hero"
        style={{
          width: '100%',
          maxWidth: 960,
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sliders size={18} style={{ color: '#7399C6' }} />
            <div>
              <h2 className="display-title" style={{ fontSize: 19 }}>
                Custom Objective Profile Studio
              </h2>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Create &amp; switch saved scoring philosophies — synced globally across Rankings, Compare, Inspector &amp; Optimizer.
              </div>
            </div>
          </div>
          <button type="button" className="glass-btn compact" onClick={onClose} aria-label="Close modal">
            <X size={14} />
          </button>
        </div>

        {/* Profile Selector Strip (Built-in + Saved Custom) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="section-label">Built-In &amp; Saved Profiles</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {profiles.map((p) => {
              const isAct = selectedId === p.id;
              return (
                <div key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  <button
                    type="button"
                    className={isAct ? 'glow-btn' : 'glass-btn compact'}
                    style={isAct ? { padding: '5px 12px', fontSize: 12 } : undefined}
                    onClick={() => loadProfileIntoDraft(p)}
                  >
                    {p.isCustom && <span style={{ color: isAct ? '#fff' : '#6EB59A', marginRight: 2 }}>★</span>}
                    <span>{p.name}</span>
                  </button>
                  {p.isCustom && (
                    <button
                      type="button"
                      className="glass-btn compact"
                      style={{ padding: '4px 6px', color: 'var(--text-tertiary)' }}
                      title={`Delete ${p.name}`}
                      onClick={() => {
                        onDeleteCustomProfile(p.id);
                        if (selectedId === p.id) {
                          setSelectedId(profiles[0].id);
                          setDraftWeights({ ...profiles[0].weights });
                        }
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Main Two-Column Grid: Sliders + Live Top-6 Preview & Save Box */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(260px, 0.85fr)', gap: 16 }}>
          {/* Left: 17 Grouped Sliders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {SLIDER_GROUPS.map((group) => (
              <div
                key={group.title}
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--bg-well)',
                  border: '1px solid var(--stroke)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                }}
              >
                <div className="section-label" style={{ color: group.color }}>
                  {group.title}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px 16px' }}>
                  {group.items.map((s) => {
                    const val = Number(draftWeights[s.key] ?? 0);
                    return (
                      <div key={s.key} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, gap: 6 }}>
                          <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => handleSoloMetric(s.key, s.max, s.label)}
                              title={`Solo ${s.label}: set to ${s.max} and zero all other 16 weights`}
                              style={{
                                border: '1px solid var(--stroke)',
                                background: 'rgba(115, 153, 198, 0.10)',
                                color: 'var(--text-secondary)',
                                fontSize: 9.5,
                                fontWeight: 600,
                                padding: '1px 6px',
                                borderRadius: 99,
                                cursor: 'pointer',
                              }}
                            >
                              Solo
                            </button>
                            <span className="mono-num" style={{ color: '#87ABD6', fontWeight: 600, minWidth: 34, textAlign: 'right' }}>
                              {val.toFixed(s.step < 0.05 ? 2 : s.step < 0.5 ? 2 : 1)}
                            </span>
                          </div>
                        </div>
                        <input
                          type="range"
                          className="fathom-slider"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={val}
                          onChange={(e) => handleSlider(s.key, Number(e.target.value))}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Right: Real-Time Top-6 Impact Preview + Save Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--bg-well)',
                border: '1px solid var(--stroke)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Trophy size={13} style={{ color: '#6EB59A' }} />
                  <span className="section-label">Live Top-6 Impact</span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>vs Balanced</span>
              </div>

              {liveTop6.map(({ layout, metrics }, idx) => {
                const rank = idx + 1;
                const baseRank = balancedRankMap.get(layout.id) ?? rank;
                const delta = baseRank - rank;
                return (
                  <div
                    key={layout.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 9px',
                      borderRadius: 9,
                      background: idx === 0 ? 'rgba(110, 181, 154, 0.12)' : 'rgba(255,255,255,0.02)',
                      border: idx === 0 ? '1px solid rgba(110, 181, 154, 0.32)' : '1px solid var(--stroke)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="mono-num" style={{ fontSize: 11.5, fontWeight: 700, color: idx === 0 ? '#6EB59A' : 'var(--text-tertiary)', width: 20 }}>
                        #{rank}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {layout.name}
                        </div>
                        <div className="mono-num" style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>
                          SFB {metrics.sfb.toFixed(2)}% · Roll {metrics.inwardRolls.toFixed(0)}%
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {delta !== 0 && (
                        <span
                          className="mono-num"
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: delta > 0 ? '#6EB59A' : '#C97A82',
                          }}
                        >
                          {delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`}
                        </span>
                      )}
                      <span className="mono-num" style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>
                        {metrics.overallScore.toFixed(1)}
                      </span>
                      <GradeBadge grade={metrics.grade} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Save Custom Profile Box */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--bg-well)',
                border: '1px solid var(--stroke)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div className="section-label">Save Custom Objective</div>
              <input
                className="glass-input"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Profile name (e.g. Zero-SFB Pinky Safe)"
              />
              <input
                className="glass-input"
                style={{ fontSize: 12 }}
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder="Short description…"
              />
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 2 }}>
                {selectedProfile?.isCustom && (
                  <button type="button" className="glow-btn fresh" style={{ flex: 1, justifyContent: 'center' }} onClick={handleUpdateSelected}>
                    <Save size={13} />
                    <span>Update "{selectedProfile.name}"</span>
                  </button>
                )}
                <button
                  type="button"
                  className={selectedProfile?.isCustom ? 'glass-btn' : 'glow-btn fresh'}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={handleSaveAsNew}
                >
                  <Plus size={13} />
                  <span>Save as New</span>
                </button>
              </div>
              <div style={{ display: 'flex', gap: 7, justifyContent: 'space-between', marginTop: 2 }}>
                <button
                  type="button"
                  className="glass-btn compact"
                  onClick={() => {
                    setDraftWeights({ ...DEFAULT_WEIGHTS });
                    setSelectedId('balanced');
                    onApplyLiveWeights({ ...DEFAULT_WEIGHTS }, 'balanced');
                  }}
                >
                  <RotateCcw size={12} />
                  <span>Reset Defaults</span>
                </button>
                <button type="button" className="glow-btn" style={{ padding: '6px 14px', fontSize: 12 }} onClick={onClose}>
                  <Check size={13} />
                  <span>Done</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
