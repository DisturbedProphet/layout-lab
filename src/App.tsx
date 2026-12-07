import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Columns2,
  Cpu,
  Database,
  Fingerprint,
  Keyboard,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  CompiledCorpus,
  CorpusId,
  HardwareGeometryId,
  KeyboardLayout,
  LayoutMetrics,
  MetricWeights,
  WeightProfile,
} from './engine/types';
import { BUILTIN_LAYOUTS } from './engine/layouts';
import { GEOMETRIES, GEOMETRY_LIST } from './engine/geometry';
import {
  BUILTIN_CORPUS_TEXTS,
  compileCorpus,
  CORPUS_CATALOG,
  getBuiltinCorpus,
  loadCatalogCorpus,
} from './engine/corpora';
import { analyzeLayout, DEFAULT_WEIGHTS, WEIGHT_PROFILES } from './engine/analyzer';
import { AnimatedBackdrop, GlassSegmented, IconBadge } from './components/FathomUI';
import { ImportModal } from './components/ImportModal';
import { ExportModal } from './components/ExportModal';
import { CorpusModal } from './components/CorpusModal';
import { ObjectiveModal } from './components/ObjectiveModal';
import { LeaderboardView } from './views/LeaderboardView';
import { InspectorView } from './views/InspectorView';
import { CompareView } from './views/CompareView';
import { OptimizerHubView } from './views/OptimizerHubView';
import { StyleProfilerView } from './views/StyleProfilerView';
import { TrainerView } from './views/TrainerView';
import { ResearchView } from './views/ResearchView';

type PageId = 'rankings' | 'inspector' | 'compare' | 'optimize' | 'style' | 'trainer' | 'research';

const STORAGE_KEY_CUSTOM_LAYOUTS = 'layout-lab.custom-layouts.v1';
const STORAGE_KEY_CUSTOM_OBJECTIVES = 'layout-lab.custom-objectives.v1';

function loadSavedLayouts(): KeyboardLayout[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_LAYOUTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((l) => l && Array.isArray(l.keys) && l.keys.length === 30);
  } catch {
    return [];
  }
}

function loadSavedObjectives(): WeightProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_OBJECTIVES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.weights)
      .map((p) => ({ ...p, isCustom: true }));
  } catch {
    return [];
  }
}

export function App() {
  const [page, setPage] = useState<PageId>('rankings');
  const [geometryId, setGeometryId] = useState<HardwareGeometryId>('colstag');
  const [corpusId, setCorpusId] = useState<CorpusId>('mt-quotes-xl');
  const [activeCorpus, setActiveCorpus] = useState<CompiledCorpus>(() => getBuiltinCorpus('prose'));
  const [activeCorpusRawText, setActiveCorpusRawText] = useState<string>(() => BUILTIN_CORPUS_TEXTS.prose.text);
  const [loadingCorpus, setLoadingCorpus] = useState<boolean>(false);
  const [customCorpusText, setCustomCorpusText] = useState<string>('');
  const [customProfiles, setCustomProfiles] = useState<WeightProfile[]>(() => loadSavedObjectives());
  const [weightProfileId, setWeightProfileId] = useState<string>('balanced');
  const [weights, setWeights] = useState<MetricWeights>({ ...DEFAULT_WEIGHTS });

  const [customLayouts, setCustomLayouts] = useState<KeyboardLayout[]>(() => loadSavedLayouts());
  const [selectedLayoutId, setSelectedLayoutId] = useState<string>('graphite');
  const [compareIds, setCompareIds] = useState<string[]>(['graphite', 'recurva']);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [importModalTab, setImportModalTab] = useState<'import' | 'builder' | 'archive'>('import');
  const [showCorpusModal, setShowCorpusModal] = useState<boolean>(false);
  const [showObjectiveModal, setShowObjectiveModal] = useState<boolean>(false);
  const [exportLayout, setExportLayout] = useState<KeyboardLayout | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Load large static corpora smoothly on demand (cached in memory after first load)
  useEffect(() => {
    if (corpusId === 'custom') return;
    let cancelled = false;
    setLoadingCorpus(true);
    loadCatalogCorpus(corpusId)
      .then(({ corpus, rawText }) => {
        if (cancelled) return;
        setActiveCorpus(corpus);
        setActiveCorpusRawText(rawText);
      })
      .catch(() => {
        if (cancelled) return;
        setActiveCorpus(getBuiltinCorpus('prose'));
        setActiveCorpusRawText(BUILTIN_CORPUS_TEXTS.prose.text);
      })
      .finally(() => {
        if (!cancelled) setLoadingCorpus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [corpusId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_LAYOUTS, JSON.stringify(customLayouts));
    } catch {
      // ignore quota errors
    }
  }, [customLayouts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_OBJECTIVES, JSON.stringify(customProfiles));
    } catch {
      // ignore quota errors
    }
  }, [customProfiles]);

  const allWeightProfiles = useMemo(
    () => [...WEIGHT_PROFILES, ...customProfiles],
    [customProfiles]
  );

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const allLayouts = useMemo(() => [...BUILTIN_LAYOUTS, ...customLayouts], [customLayouts]);
  const geometry = GEOMETRIES[geometryId];
  const corpus = activeCorpus;
  const corpusRawText = activeCorpusRawText;

  const metricsById = useMemo(() => {
    const map = new Map<string, LayoutMetrics>();
    for (const layout of allLayouts) {
      map.set(layout.id, analyzeLayout(layout, geometry, corpus, weights));
    }
    return map;
  }, [allLayouts, geometry, corpus, weights]);

  const handleSaveCustomLayout = (layout: KeyboardLayout) => {
    setCustomLayouts((prev) => {
      const exists = prev.some((l) => l.id === layout.id);
      if (exists) return prev.map((l) => (l.id === layout.id ? layout : l));
      return [layout, ...prev];
    });
  };

  const handleSaveCustomLayoutsBatch = (incoming: KeyboardLayout[]) => {
    if (incoming.length === 0) return;
    setCustomLayouts((prev) => {
      const existingIds = new Set(prev.map((l) => l.id));
      const fresh = incoming.filter((l) => !existingIds.has(l.id));
      return [...fresh, ...prev];
    });
  };

  const handleDeleteCustomLayout = (id: string) => {
    setCustomLayouts((prev) => prev.filter((l) => l.id !== id));
    if (selectedLayoutId === id) setSelectedLayoutId('graphite');
    setCompareIds((prev) => Array.from(new Set(prev.map((c) => (c === id ? 'graphite' : c)))));
    showToast('Removed custom layout');
  };

  const handleInspect = (layoutId: string) => {
    setSelectedLayoutId(layoutId);
    setPage('inspector');
  };

  const handleCompare = (aId: string, bId: string) => {
    setCompareIds([aId, bId]);
    setPage('compare');
  };

  const handleToggleCompareId = (layoutId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(layoutId)) {
        return prev.filter((id) => id !== layoutId);
      }
      if (prev.length >= 3) {
        return [prev[0], prev[1], layoutId];
      }
      return [...prev, layoutId];
    });
  };

  const handleSelectWeightProfile = (profile: WeightProfile) => {
    setWeightProfileId(profile.id);
    setWeights({ ...profile.weights });
  };

  const handleApplyLiveWeights = (nextWeights: MetricWeights, nextId = 'custom') => {
    setWeightProfileId(nextId);
    setWeights({ ...nextWeights });
  };

  const handleSaveCustomProfile = (profile: WeightProfile) => {
    setCustomProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      if (exists) return prev.map((p) => (p.id === profile.id ? profile : p));
      return [...prev, profile];
    });
    setWeightProfileId(profile.id);
    setWeights({ ...profile.weights });
    showToast(`Saved objective profile "${profile.name}"`);
  };

  const handleDeleteCustomProfile = (id: string) => {
    setCustomProfiles((prev) => prev.filter((p) => p.id !== id));
    if (weightProfileId === id) {
      setWeightProfileId('balanced');
      setWeights({ ...DEFAULT_WEIGHTS });
    }
    showToast('Deleted custom objective profile');
  };

  const handleApplyCustomCorpus = (text: string) => {
    const compiled = compileCorpus('custom', 'Custom Pasted Text', 'User-supplied custom writing sample', text);
    setLoadingCorpus(false);
    setCustomCorpusText(text);
    setActiveCorpus(compiled);
    setActiveCorpusRawText(text);
    setCorpusId('custom');
    showToast(`Applied custom corpus (${compiled.charCount.toLocaleString()} chars)`);
  };

  const handleApplyCompiledCustom = (compiled: CompiledCorpus, rawText: string) => {
    setLoadingCorpus(false);
    setCustomCorpusText(rawText);
    setActiveCorpus(compiled);
    setActiveCorpusRawText(rawText);
    setCorpusId('custom');
    showToast(`Activated "${compiled.name}" (${compiled.charCount.toLocaleString()} chars)`);
  };

  const topLayout = useMemo(() => {
    let best = allLayouts[0];
    let bestScore = -1;
    for (const l of allLayouts) {
      const sc = metricsById.get(l.id)?.overallScore ?? 0;
      if (sc > bestScore) {
        bestScore = sc;
        best = l;
      }
    }
    return { layout: best, score: bestScore };
  }, [allLayouts, metricsById]);

  return (
    <>
      <AnimatedBackdrop />

      <div className="app-shell">
        {/* Matte Slate-Blue Sidebar */}
        <aside className="fathom-sidebar">
          <div className="sidebar-header">
            <IconBadge icon={<Keyboard size={18} />} colors={['#4E6D91', '#354C68']} size={36} />
            <div>
              <div className="sidebar-brand-title">Layout Lab</div>
              <div className="sidebar-brand-sub">Ergonomics, in depth</div>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div className="sidebar-group" style={{ paddingTop: 4 }}>Analyze</div>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'rankings' ? 'active' : ''}`}
              onClick={() => setPage('rankings')}
            >
              <Trophy size={15} style={{ color: page === 'rankings' ? '#87ABD6' : undefined }} />
              <span>Rankings</span>
              <span className="sidebar-badge">{allLayouts.length}</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'inspector' ? 'active' : ''}`}
              onClick={() => setPage('inspector')}
            >
              <Sliders size={15} style={{ color: page === 'inspector' ? '#6BA8B2' : undefined }} />
              <span>Inspector</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'compare' ? 'active' : ''}`}
              onClick={() => setPage('compare')}
            >
              <Columns2 size={15} style={{ color: page === 'compare' ? '#8D94C7' : undefined }} />
              <span>Compare</span>
              {compareIds.length > 0 && <span className="sidebar-badge">{compareIds.length}</span>}
            </button>

            <div className="sidebar-group">Synthesize</div>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'optimize' ? 'active' : ''}`}
              onClick={() => setPage('optimize')}
            >
              <Cpu size={15} style={{ color: page === 'optimize' ? '#6EB59A' : undefined }} />
              <span>Optimizer</span>
              <span className="sidebar-badge">3</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'style' ? 'active' : ''}`}
              onClick={() => setPage('style')}
            >
              <Fingerprint size={15} style={{ color: page === 'style' ? '#6EB59A' : undefined }} />
              <span>My Style</span>
              <span className="sidebar-badge">Bio</span>
            </button>

            <div className="sidebar-group">Practice &amp; Learn</div>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'trainer' ? 'active' : ''}`}
              onClick={() => setPage('trainer')}
            >
              <Keyboard size={15} style={{ color: page === 'trainer' ? '#6EB59A' : undefined }} />
              <span>Try &amp; Train</span>
              <span className="sidebar-badge">Live</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${page === 'research' ? 'active' : ''}`}
              onClick={() => setPage('research')}
            >
              <BookOpen size={15} style={{ color: page === 'research' ? '#7399C6' : undefined }} />
              <span>Research Atlas</span>
            </button>

            <div className="sidebar-group">Library</div>

            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setImportModalTab('import');
                setShowImportModal(true);
              }}
            >
              <Upload size={15} style={{ color: '#6BA8B2' }} />
              <span>Import Layout</span>
            </button>

            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setImportModalTab('archive');
                setShowImportModal(true);
              }}
            >
              <Database size={15} style={{ color: '#D2A86E' }} />
              <span>AKL Archive</span>
              <span className="sidebar-badge">1.8k</span>
            </button>

            {/* Saved Custom / Forged / Personalized Layouts */}
            {customLayouts.length > 0 && (
              <>
                <div className="sidebar-group">Saved Layouts</div>
                {customLayouts.map((cl) => (
                  <div
                    key={cl.id}
                    className={`sidebar-nav-item ${page === 'inspector' && selectedLayoutId === cl.id ? 'active' : ''}`}
                    style={{ paddingRight: 6 }}
                    onClick={() => handleInspect(cl.id)}
                  >
                    <Sparkles size={13} style={{ color: cl.isPersonalized ? '#6EB59A' : '#7399C6', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {cl.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCustomLayout(cl.id);
                      }}
                      title="Delete saved layout"
                      style={{
                        border: 0,
                        background: 'transparent',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 4,
                        display: 'inline-flex',
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>

          {/* Bottom Benchmark Status Card */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 10 }}>
            <div
              className="glass glass-compact"
              style={{
                padding: '11px 13px',
                borderRadius: 12,
                cursor: 'pointer',
              }}
              onClick={() => handleInspect(topLayout.layout.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                  Current #1
                </span>
                <span className="mono-num" style={{ fontSize: 12, fontWeight: 700, color: '#6EB59A' }}>
                  {topLayout.score.toFixed(1)}
                </span>
              </div>
              <div className="display-title" style={{ fontSize: 14, marginTop: 2 }}>
                {topLayout.layout.name}
              </div>
              <div style={{ height: 5, borderRadius: 99, background: 'rgba(186,206,232,0.10)', overflow: 'hidden', marginTop: 7 }}>
                <div
                  style={{
                    width: `${Math.min(100, topLayout.score)}%`,
                    height: '100%',
                    borderRadius: 99,
                    background: 'linear-gradient(90deg, #5B7FA8, #6BA8B2, #6EB59A)',
                  }}
                />
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 6 }}>
                {geometry.shortName} · {corpus.name}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace Pane */}
        <main className="main-pane">
          {/* Global Context Topbar: Geometry + Corpus */}
          <header className="main-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="section-label" style={{ marginRight: 2 }}>Board</span>
              <GlassSegmented
                value={geometryId}
                onChange={setGeometryId}
                options={GEOMETRY_LIST.map((g) => ({
                  value: g.id,
                  label: g.shortName,
                }))}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
              <span className="section-label">Objective</span>
              <select
                className="glass-select"
                value={weightProfileId}
                onChange={(e) => {
                  const found = allWeightProfiles.find((p) => p.id === e.target.value);
                  if (found) handleSelectWeightProfile(found);
                }}
                aria-label="Select global objective profile"
              >
                <optgroup label="Built-In Profiles">
                  {WEIGHT_PROFILES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
                {customProfiles.length > 0 && (
                  <optgroup label="Saved Custom">
                    {customProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        ★ {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {weightProfileId === 'custom' && <option value="custom">Custom (Unsaved)</option>}
              </select>
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => setShowObjectiveModal(true)}
                title="Create, edit, or compare custom objective weight profiles"
              >
                <Sliders size={12} />
                <span>Tune</span>
              </button>

              <span className="section-label" style={{ marginLeft: 4 }}>Corpus</span>
              <select
                className="glass-select"
                value={corpusId}
                onChange={(e) => setCorpusId(e.target.value as CorpusId)}
                aria-label="Select text corpus"
              >
                <optgroup label="English (Long)">
                  {CORPUS_CATALOG.filter((c) => c.category === 'English').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.approxChars})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Programming">
                  {CORPUS_CATALOG.filter((c) => c.category === 'Programming').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.approxChars})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="World Languages">
                  {CORPUS_CATALOG.filter((c) => c.category === 'Languages').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.approxChars})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Quick Inline">
                  {CORPUS_CATALOG.filter((c) => c.category === 'Quick Built-In').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.approxChars})
                    </option>
                  ))}
                </optgroup>
                {corpusId === 'custom' && (
                  <option value="custom">{corpus.name}</option>
                )}
              </select>
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => setShowCorpusModal(true)}
              >
                <Database size={12} />
                <span>Studio</span>
              </button>
              <span className="mono-num" style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                {loadingCorpus ? 'Loading…' : `${corpus.charCount.toLocaleString()} chars`}
              </span>
            </div>
          </header>

          {/* Active Page Content */}
          <div className="main-scroll">
            <div className="main-inner">
              {page === 'rankings' && (
                <LeaderboardView
                  layouts={allLayouts}
                  metricsById={metricsById}
                  geometry={geometry}
                  corpus={corpus}
                  weightProfiles={allWeightProfiles}
                  activeWeightProfileId={weightProfileId}
                  compareIds={compareIds}
                  onToggleCompareId={handleToggleCompareId}
                  onOpenCompareTray={() => setPage('compare')}
                  onOpenTrainer={(layoutId) => {
                    setSelectedLayoutId(layoutId);
                    setPage('trainer');
                  }}
                  onSelectWeightProfile={handleSelectWeightProfile}
                  onOpenObjectiveStudio={() => setShowObjectiveModal(true)}
                  onInspect={handleInspect}
                  onCompare={handleCompare}
                  onOpenForge={() => setPage('optimize')}
                  onOpenImport={() => {
                    setImportModalTab('import');
                    setShowImportModal(true);
                  }}
                  customCorpusText={customCorpusText}
                  onApplyCustomCorpus={handleApplyCustomCorpus}
                />
              )}

              {page === 'inspector' && (
                <InspectorView
                  layouts={allLayouts}
                  selectedLayoutId={selectedLayoutId}
                  compareIds={compareIds}
                  onToggleCompareId={handleToggleCompareId}
                  onSelectLayout={setSelectedLayoutId}
                  geometry={geometry}
                  corpus={corpus}
                  weights={weights}
                  onSaveCustomLayout={handleSaveCustomLayout}
                  onCompare={handleCompare}
                  onOpenExport={(layout) => setExportLayout(layout)}
                  onOpenTrainer={(layoutId) => {
                    setSelectedLayoutId(layoutId);
                    setPage('trainer');
                  }}
                  onToast={showToast}
                />
              )}

              {page === 'compare' && (
                <CompareView
                  layouts={allLayouts}
                  compareIds={compareIds}
                  onChangeCompareIds={setCompareIds}
                  geometry={geometry}
                  corpus={corpus}
                  weights={weights}
                  weightProfiles={allWeightProfiles}
                  activeWeightProfileId={weightProfileId}
                  onSelectWeightProfile={handleSelectWeightProfile}
                  onOpenObjectiveStudio={() => setShowObjectiveModal(true)}
                  onInspect={handleInspect}
                  onOpenTrainer={(layoutId) => {
                    setSelectedLayoutId(layoutId);
                    setPage('trainer');
                  }}
                />
              )}

              {page === 'optimize' && (
                <OptimizerHubView
                  layouts={allLayouts}
                  geometry={geometry}
                  corpus={corpus}
                  corpusRawText={corpusRawText}
                  weightProfiles={allWeightProfiles}
                  activeWeightProfileId={weightProfileId}
                  weights={weights}
                  onSelectWeightProfile={handleSelectWeightProfile}
                  onUpdateWeights={handleApplyLiveWeights}
                  onOpenObjectiveStudio={() => setShowObjectiveModal(true)}
                  onSaveLayout={handleSaveCustomLayout}
                  onInspect={handleInspect}
                  onCompare={handleCompare}
                  onOpenTrainer={(layoutId) => {
                    setSelectedLayoutId(layoutId);
                    setPage('trainer');
                  }}
                  onOpenExport={(layout) => setExportLayout(layout)}
                  onToast={showToast}
                />
              )}

              {page === 'style' && (
                <StyleProfilerView
                  layouts={allLayouts}
                  geometry={geometry}
                  corpus={corpus}
                  corpusRawText={corpusRawText}
                  onSavePersonalizedLayout={handleSaveCustomLayout}
                  onSaveObjectiveProfile={handleSaveCustomProfile}
                  onCompare={handleCompare}
                  onInspect={handleInspect}
                  onOpenExport={(layout) => setExportLayout(layout)}
                  onToast={showToast}
                />
              )}

              {page === 'trainer' && (
                <TrainerView
                  layouts={allLayouts}
                  selectedLayoutId={selectedLayoutId}
                  compareIds={compareIds}
                  onSelectLayout={setSelectedLayoutId}
                  onOpenCompare={() => setPage('compare')}
                  geometry={geometry}
                  corpus={corpus}
                  corpusRawText={corpusRawText}
                />
              )}

              {page === 'research' && <ResearchView />}
            </div>
          </div>
        </main>
      </div>

      {showObjectiveModal && (
        <ObjectiveModal
          profiles={allWeightProfiles}
          activeProfileId={weightProfileId}
          activeWeights={weights}
          layouts={allLayouts}
          geometry={geometry}
          corpus={corpus}
          onSelectProfile={handleSelectWeightProfile}
          onApplyLiveWeights={handleApplyLiveWeights}
          onSaveCustomProfile={handleSaveCustomProfile}
          onDeleteCustomProfile={handleDeleteCustomProfile}
          onClose={() => setShowObjectiveModal(false)}
        />
      )}

      {showImportModal && (
        <ImportModal
          geometry={geometry}
          corpus={corpus}
          weights={weights}
          existingLayouts={allLayouts}
          initialTab={importModalTab}
          onClose={() => setShowImportModal(false)}
          onImport={(layout, inspectAfter = true) => {
            handleSaveCustomLayout(layout);
            if (inspectAfter) handleInspect(layout.id);
            showToast(`Imported "${layout.name}" into your library`);
          }}
          onImportBatch={(batch) => {
            handleSaveCustomLayoutsBatch(batch);
            if (batch[0]) handleInspect(batch[0].id);
            showToast(`Batch-imported ${batch.length} custom layouts into your library`);
          }}
        />
      )}

      {exportLayout && (
        <ExportModal
          layout={exportLayout}
          onClose={() => setExportLayout(null)}
          onToast={showToast}
        />
      )}

      {showCorpusModal && (
        <CorpusModal
          activeCorpusId={corpusId}
          activeCorpusName={corpus.name}
          onSelectCatalogCorpus={(id) => {
            setCorpusId(id);
            showToast(`Switched corpus to ${CORPUS_CATALOG.find((c) => c.id === id)?.name ?? id}`);
          }}
          onApplyCustomCorpus={handleApplyCompiledCustom}
          onClose={() => setShowCorpusModal(false)}
        />
      )}

      {toast && (
        <div className="fathom-toast" role="status">
          <Sparkles size={14} style={{ color: '#7399C6' }} />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}

export default App;
