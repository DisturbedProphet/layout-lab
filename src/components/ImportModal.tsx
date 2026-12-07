import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  FileUp,
  Globe,
  Grid3X3,
  Heart,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
  LayoutFamily,
  MetricWeights,
} from '../engine/types';
import { BUILTIN_LAYOUTS, formatLayoutGrid, QWERTY_KEYS, swapKeys, validateLayoutKeys } from '../engine/layouts';
import {
  buildImportedKeyboardLayout,
  DetectedImportFormat,
  parseCustomLayoutInput,
} from '../engine/layoutParser';
import { analyzeLayout } from '../engine/analyzer';
import { GlassSegmented, GradeBadge } from './FathomUI';
import { KeyboardVisualizer } from './KeyboardVisualizer';

export function parseImportedLayoutText(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '')
    .split('');
}

interface ArchiveEntry {
  id: string;
  name: string;
  keys: string;
  author: string;
  year: number;
  family: LayoutFamily;
  likes: number;
  link?: string;
  sources: string[];
  inBuiltin: boolean;
}

interface ArchivePayload {
  version: number;
  totalCount: number;
  sources: string[];
  layouts: ArchiveEntry[];
}

let cachedArchive: ArchivePayload | null = null;

const FORMAT_LABELS: Record<DetectedImportFormat, string> = {
  grid: '3×10 Grid',
  'cmini-json': 'cmini JSON',
  'oxey-json': 'Oxey JSON',
  'dof-json': 'DOF JSON',
  'layout-lab-json': 'Layout Lab JSON',
  'keycraft-klf': 'Keycraft .klf',
  genkey: 'Genkey Layout',
  kanata: 'Kanata (deflayer)',
  qmk: 'QMK Keymap',
  zmk: 'ZMK Keymap',
  'batch-json': 'Batch JSON',
  unknown: 'Unrecognized',
};

function toRawGitHubUrl(input: string): string {
  const trimmed = input.trim();
  const blobMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (blobMatch) {
    return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
  }
  return trimmed;
}

interface ImportModalProps {
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  weights: MetricWeights;
  existingLayouts: KeyboardLayout[];
  initialTab?: 'import' | 'builder' | 'archive';
  onClose: () => void;
  onImport: (layout: KeyboardLayout, closeAfter?: boolean) => void;
  onImportBatch: (layouts: KeyboardLayout[]) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  geometry,
  corpus,
  weights,
  existingLayouts,
  initialTab = 'import',
  onClose,
  onImport,
  onImportBatch,
}) => {
  const [tab, setTab] = useState<'import' | 'builder' | 'archive'>(initialTab);

  // Tab 1: Multi-format Paste / File / URL state
  const [name, setName] = useState('My Custom Layout');
  const [author, setAuthor] = useState('Custom Import');
  const [family, setFamily] = useState<LayoutFamily>('Generated');
  const [rawInput, setRawInput] = useState(
    `b l d w z  ' f o u j\nn r t s g  y h a e i\nq x m c v  k p , . /`
  );
  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [batchQueued, setBatchQueued] = useState<KeyboardLayout[] | null>(null);

  // Tab 2: Visual Builder state
  const [builderKeys, setBuilderKeys] = useState<string[]>(() => [...QWERTY_KEYS]);
  const [builderName, setBuilderName] = useState('My Visual Layout');
  const [builderAuthor, setBuilderAuthor] = useState('You');
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  // Tab 3: Community Archive (1,835+ layouts) state
  const [archive, setArchive] = useState<ArchivePayload | null>(() => cachedArchive);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'liked' | 'extra' | 'linked'>('all');
  const [archiveVisible, setArchiveVisible] = useState(40);
  const [selectedArchive, setSelectedArchive] = useState<ArchiveEntry | null>(null);
  const [addedArchiveIds, setAddedArchiveIds] = useState<Set<string>>(() => new Set());

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // Lazy-load the 1,835-layout Community Archive JSON when Archive tab opens
  useEffect(() => {
    if (tab !== 'archive' || archive || archiveLoading) return;
    setArchiveLoading(true);
    setArchiveError(null);
    const base = import.meta.env.BASE_URL || '/';
    fetch(`${base}layouts/community-archive.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ArchivePayload>;
      })
      .then((data) => {
        if (!mountedRef.current) return;
        cachedArchive = data;
        setArchive(data);
        if (data.layouts.length > 0) setSelectedArchive(data.layouts[0]);
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setArchiveError(`Could not load community archive: ${err instanceof Error ? err.message : String(err)}`);
      })
      .finally(() => {
        if (mountedRef.current) setArchiveLoading(false);
      });
  }, [tab, archive, archiveLoading]);

  // Parse Paste / File / URL input using universal multi-format parser
  const parseResult = useMemo(() => parseCustomLayoutInput(rawInput), [rawInput]);
  const primaryCandidate = parseResult.candidates[0] ?? null;
  const validCandidates = useMemo(
    () => parseResult.candidates.filter((c) => c.valid),
    [parseResult.candidates]
  );

  // Sync detected metadata when user pastes JSON/DOF/Genkey with a real name/author
  useEffect(() => {
    if (!primaryCandidate) return;
    if (primaryCandidate.name && primaryCandidate.format !== 'grid') {
      setName(primaryCandidate.name);
    }
    if (primaryCandidate.author && primaryCandidate.format !== 'grid') {
      setAuthor(primaryCandidate.author);
    }
  }, [primaryCandidate?.name, primaryCandidate?.author, primaryCandidate?.format]);

  const previewMetrics = useMemo(() => {
    if (!primaryCandidate || !primaryCandidate.valid) return null;
    return analyzeLayout(
      {
        id: 'import-preview',
        name: name || 'Preview',
        keys: primaryCandidate.keys,
        author: author || 'Custom',
        year: new Date().getFullYear(),
        family,
        tagline: '',
        description: '',
      },
      geometry,
      corpus,
      weights
    );
  }, [primaryCandidate, name, author, family, geometry, corpus, weights]);

  const builderMetrics = useMemo(
    () =>
      analyzeLayout(
        {
          id: 'builder-preview',
          name: builderName || 'Visual Layout',
          keys: builderKeys,
          author: builderAuthor || 'You',
          year: new Date().getFullYear(),
          family,
          tagline: '',
          description: '',
        },
        geometry,
        corpus,
        weights
      ),
    [builderKeys, builderName, builderAuthor, family, geometry, corpus, weights]
  );

  const selectedArchiveMetrics = useMemo(() => {
    if (!selectedArchive) return null;
    const keys = [...selectedArchive.keys];
    if (!validateLayoutKeys(keys).valid) return null;
    return analyzeLayout(
      {
        id: selectedArchive.id,
        name: selectedArchive.name,
        keys,
        author: selectedArchive.author,
        year: selectedArchive.year,
        family: selectedArchive.family,
        tagline: '',
        description: '',
      },
      geometry,
      corpus,
      weights
    );
  }, [selectedArchive, geometry, corpus, weights]);

  const existingGridSigs = useMemo(
    () => new Set(existingLayouts.map((l) => l.keys.join(''))),
    [existingLayouts]
  );

  const filteredArchive = useMemo(() => {
    if (!archive) return [];
    const q = archiveQuery.trim().toLowerCase();
    return archive.layouts.filter((entry) => {
      if (archiveFilter === 'liked' && entry.likes <= 0) return false;
      if (archiveFilter === 'extra' && (entry.inBuiltin || existingGridSigs.has(entry.keys))) return false;
      if (archiveFilter === 'linked' && !entry.link) return false;
      if (!q) return true;
      const homeRow = entry.keys.slice(10, 20);
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.author.toLowerCase().includes(q) ||
        homeRow.includes(q) ||
        entry.sources.some((s) => s.includes(q))
      );
    });
  }, [archive, archiveQuery, archiveFilter, existingGridSigs]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    if (files.length === 1) {
      const text = await files[0].text();
      setBatchQueued(null);
      setRawInput(text);
      const baseName = files[0].name.replace(/\.(json|dof|klf|txt|kbd|c|keymap|toml)$/i, '');
      const parsed = parseCustomLayoutInput(text);
      if (parsed.candidates.length === 1 && !parsed.candidates[0].name) {
        setName(baseName);
      }
      return;
    }

    // Multi-file batch import!
    const imported: KeyboardLayout[] = [];
    for (const file of files) {
      const text = await file.text();
      const res = parseCustomLayoutInput(text);
      const baseName = file.name.replace(/\.(json|dof|klf|txt|kbd|c|keymap|toml)$/i, '');
      for (const cand of res.candidates) {
        if (!cand.valid) continue;
        imported.push(buildImportedKeyboardLayout(cand, { name: cand.name ?? baseName }));
      }
    }
    if (imported.length > 0) {
      setBatchQueued(imported);
      setRawInput(formatLayoutGrid(imported[0].keys));
      setName(imported[0].name);
    } else {
      setUrlError(`None of the ${files.length} selected files contained a valid 30-key layout.`);
    }
  };

  const handleFetchUrl = async () => {
    const rawUrl = toRawGitHubUrl(urlInput);
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      setUrlError('Enter a valid https:// URL (e.g. a GitHub raw JSON / .klf / .dof link).');
      return;
    }
    setFetchingUrl(true);
    setUrlError(null);
    setBatchQueued(null);
    try {
      const res = await fetch(rawUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!mountedRef.current) return;
      setRawInput(text);
      const parsed = parseCustomLayoutInput(text);
      if (parsed.candidates.length === 0 || !parsed.candidates.some((c) => c.valid)) {
        setUrlError('Fetched file, but no valid 30-key layout was detected inside it.');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setUrlError(`Failed to fetch URL (check CORS or use raw.githubusercontent.com): ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (mountedRef.current) setFetchingUrl(false);
    }
  };

  const handleSubmitImport = () => {
    if (batchQueued && batchQueued.length > 0) {
      onImportBatch(batchQueued);
      onClose();
      return;
    }
    if (validCandidates.length > 1) {
      const layouts = validCandidates.map((c) => buildImportedKeyboardLayout(c, { family }));
      onImportBatch(layouts);
      onClose();
      return;
    }
    if (!primaryCandidate || !primaryCandidate.valid) return;
    const layout = buildImportedKeyboardLayout(primaryCandidate, {
      name: name.trim() || primaryCandidate.name || 'Imported Layout',
      author: author.trim() || primaryCandidate.author || 'Custom Import',
      family,
    });
    onImport(layout, true);
    onClose();
  };

  const handleBuilderKeyClick = (slotIdx: number) => {
    if (selectedSlot === null) {
      setSelectedSlot(slotIdx);
      return;
    }
    if (selectedSlot === slotIdx) {
      setSelectedSlot(null);
      return;
    }
    setBuilderKeys((prev) => swapKeys(prev, selectedSlot, slotIdx));
    setSelectedSlot(null);
  };

  const handleSubmitBuilder = () => {
    const check = validateLayoutKeys(builderKeys);
    if (!check.valid) return;
    const layout: KeyboardLayout = {
      id: `builder-${Date.now()}`,
      name: builderName.trim() || 'Visual Custom Layout',
      keys: [...builderKeys],
      author: builderAuthor.trim() || 'You (Visual Builder)',
      year: new Date().getFullYear(),
      family,
      tagline: 'Designed interactively in Layout Lab Visual Builder',
      description: 'Custom 30-key layout constructed slot-by-slot in the Visual Layout Builder.',
      isCustom: true,
      createdAt: Date.now(),
    };
    onImport(layout, true);
    onClose();
  };

  const handleAddArchiveEntry = (entry: ArchiveEntry, inspectImmediately: boolean) => {
    const layout: KeyboardLayout = {
      id: `arch-${entry.id}-${Date.now()}`,
      name: entry.name,
      keys: [...entry.keys],
      author: entry.author,
      year: entry.year,
      family: entry.family,
      tagline: `${entry.keys.slice(10, 15).toUpperCase()} ${entry.keys.slice(15, 20).toUpperCase()} · ${entry.sources.join(' · ')}${entry.likes > 0 ? ` · ${entry.likes} AKL likes` : ''}`,
      description: entry.link
        ? `Imported from the Layout Lab AKL Community Archive. Reference: ${entry.link}`
        : `Imported from the Layout Lab AKL Community Archive (${entry.sources.join(', ')}).`,
      isCustom: true,
      createdAt: Date.now(),
    };
    setAddedArchiveIds((prev) => new Set(prev).add(entry.id));
    onImport(layout, inspectImmediately);
    if (inspectImmediately) onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(8, 12, 20, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
      onClick={onClose}
    >
      <div
        className="glass glass-hero"
        style={{
          width: '100%',
          maxWidth: 880,
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Upload size={18} style={{ color: '#7399C6' }} />
            <div>
              <h2 className="display-title" style={{ fontSize: 19 }}>
                Import Custom Layouts &amp; Community Archive
              </h2>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Paste any format (cmini, Oxey, DOF, Keycraft, Genkey, Kanata, QMK, ZMK), build visually, or browse 1,835+ AKL layouts
              </div>
            </div>
          </div>
          <button type="button" className="glass-btn compact" onClick={onClose} aria-label="Close modal">
            <X size={14} />
          </button>
        </div>

        {/* Mode Switcher */}
        <GlassSegmented
          value={tab}
          onChange={(t) => {
            setTab(t);
            setUrlError(null);
          }}
          options={[
            { value: 'import', label: 'Paste / File / URL', icon: <Upload size={12} /> },
            { value: 'builder', label: 'Visual Builder', icon: <Grid3X3 size={12} /> },
            { value: 'archive', label: '1,835+ AKL Archive', icon: <Database size={12} /> },
          ]}
        />

        {/* TAB 1: Multi-Format Paste / File / URL Import */}
        {tab === 'import' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* URL Fetch + Multi-file upload bar */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: 220, display: 'flex', gap: 6 }}>
                <input
                  className="glass-input"
                  style={{ padding: '6px 10px', fontSize: 12.5 }}
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleFetchUrl();
                  }}
                  placeholder="Fetch GitHub raw URL (cmini .json, Oxey .json, Keycraft .klf)…"
                />
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={fetchingUrl || !urlInput.trim()}
                  onClick={handleFetchUrl}
                >
                  <Globe size={12} />
                  <span>{fetchingUrl ? 'Fetching…' : 'Fetch URL'}</span>
                </button>
              </div>

              <label className="glass-btn compact" style={{ cursor: 'pointer' }}>
                <FileUp size={12} />
                <span>Upload File(s)</span>
                <input
                  type="file"
                  multiple
                  accept=".json,.dof,.klf,.txt,.kbd,.c,.keymap,.toml"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            {urlError && (
              <div style={{ fontSize: 12, color: '#E8A5AC' }}>{urlError}</div>
            )}

            <div className="grid-3">
              <div>
                <div className="section-label" style={{ marginBottom: 4 }}>Layout Name</div>
                <input className="glass-input" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <div className="section-label" style={{ marginBottom: 4 }}>Author / Source</div>
                <input className="glass-input" value={author} onChange={(e) => setAuthor(e.target.value)} />
              </div>
              <div>
                <div className="section-label" style={{ marginBottom: 4 }}>Family</div>
                <select
                  className="glass-select"
                  style={{ width: '100%' }}
                  value={family}
                  onChange={(e) => setFamily(e.target.value as LayoutFamily)}
                >
                  <option value="Generated">Custom / Generated</option>
                  <option value="Modern Roll">Modern Roll</option>
                  <option value="Alternation">Alternation</option>
                  <option value="Transitional">Transitional</option>
                  <option value="Experimental">Experimental</option>
                </select>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5, gap: 8, flexWrap: 'wrap' }}>
                <span className="section-label">
                  Paste 3×10 Grid, cmini/Oxey/DOF JSON, Keycraft .klf, Genkey, Kanata, QMK, or ZMK
                </span>
                <span
                  className="mono-num"
                  style={{
                    fontSize: 10.5,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background: 'rgba(115, 153, 198, 0.16)',
                    color: '#87ABD6',
                    fontWeight: 600,
                  }}
                >
                  Detected: {batchQueued ? `Batch (${batchQueued.length} files)` : FORMAT_LABELS[parseResult.format]}
                </span>
              </div>
              <textarea
                className="glass-textarea mono-num"
                rows={4}
                value={rawInput}
                onChange={(e) => {
                  setBatchQueued(null);
                  setRawInput(e.target.value);
                }}
                style={{ fontSize: 13.5, letterSpacing: '0.04em' }}
              />
            </div>

            {batchQueued ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6EB59A' }}>
                <CheckCircle2 size={14} />
                <span>
                  Ready to batch-import <strong>{batchQueued.length}</strong> valid 30-key layouts ({batchQueued.slice(0, 4).map((l) => l.name).join(', ')}{batchQueued.length > 4 ? '…' : ''})!
                </span>
              </div>
            ) : validCandidates.length > 1 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6EB59A' }}>
                <CheckCircle2 size={14} />
                <span>
                  Detected <strong>{validCandidates.length}</strong> valid 30-key layouts in batch JSON — ready to import all!
                </span>
              </div>
            ) : primaryCandidate?.valid ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6EB59A' }}>
                  <CheckCircle2 size={14} />
                  <span>Valid 30-key bijection — ready to benchmark!</span>
                </div>
                {previewMetrics && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }} className="mono-num">
                    <GradeBadge grade={previewMetrics.grade} />
                    <span>Score: <strong style={{ color: '#6EB59A' }}>{previewMetrics.overallScore.toFixed(1)}</strong></span>
                    <span>SFB: <strong>{previewMetrics.sfb.toFixed(2)}%</strong></span>
                    <span>Rolls: <strong>{previewMetrics.inwardRolls.toFixed(1)}%</strong></span>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#C97A82' }}>
                {primaryCandidate?.errors.slice(0, 3).join(' • ') || 'Paste a valid 30-key layout in any supported format.'}
              </div>
            )}

            {primaryCandidate && primaryCandidate.keys.length === 30 && (
              <KeyboardVisualizer keys={primaryCandidate.keys} geometry={geometry} metrics={previewMetrics ?? undefined} compact />
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="glass-btn" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="glow-btn fresh"
                disabled={!batchQueued && validCandidates.length === 0}
                onClick={handleSubmitImport}
              >
                <Plus size={14} />
                <span>
                  {batchQueued
                    ? `Import ${batchQueued.length} Layouts`
                    : validCandidates.length > 1
                    ? `Import ${validCandidates.length} Layouts`
                    : 'Add & Inspect Layout'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Interactive Visual Key-Swap Builder */}
        {tab === 'builder' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Start from:</span>
                {['qwerty', 'graphite', 'colemak-dh', 'gallium', 'dvorak'].map((id) => {
                  const found = BUILTIN_LAYOUTS.find((l) => l.id === id);
                  if (!found) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="glass-btn compact"
                      onClick={() => {
                        setBuilderKeys([...found.keys]);
                        setSelectedSlot(null);
                      }}
                    >
                      {found.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="glass-btn compact"
                  onClick={() => {
                    const shuffled = [...builderKeys];
                    for (let i = shuffled.length - 1; i > 0; i--) {
                      const j = Math.floor(Math.random() * (i + 1));
                      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
                    }
                    setBuilderKeys(shuffled);
                    setSelectedSlot(null);
                  }}
                >
                  <Shuffle size={12} />
                  <span>Shuffle</span>
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }} className="mono-num">
                <GradeBadge grade={builderMetrics.grade} />
                <span>Score: <strong style={{ color: '#6EB59A' }}>{builderMetrics.overallScore.toFixed(1)}</strong></span>
                <span>SFB: <strong>{builderMetrics.sfb.toFixed(2)}%</strong></span>
                <span>Rolls: <strong>{builderMetrics.inwardRolls.toFixed(1)}%</strong></span>
              </div>
            </div>

            <div className="grid-2">
              <div>
                <div className="section-label" style={{ marginBottom: 4 }}>Layout Name</div>
                <input className="glass-input" value={builderName} onChange={(e) => setBuilderName(e.target.value)} />
              </div>
              <div>
                <div className="section-label" style={{ marginBottom: 4 }}>Author</div>
                <input className="glass-input" value={builderAuthor} onChange={(e) => setBuilderAuthor(e.target.value)} />
              </div>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
              {selectedSlot !== null
                ? `Selected "${builderKeys[selectedSlot].toUpperCase()}" (slot #${selectedSlot + 1}) — click any second key to swap!`
                : 'Click any two keys below to swap them interactively while watching live ergonomic metrics update.'}
            </div>

            <KeyboardVisualizer
              keys={builderKeys}
              geometry={geometry}
              metrics={builderMetrics}
              heatmapMode="frequency"
              interactionMode="swap"
              selectedSlot={selectedSlot}
              onKeyClick={handleBuilderKeyClick}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="glass-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="glow-btn fresh" onClick={handleSubmitBuilder}>
                <Plus size={14} />
                <span>Save &amp; Inspect Custom Layout</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: Full 1,835+ Community Layout Archive Browser */}
        {tab === 'archive' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  className="glass-input"
                  style={{ paddingLeft: 32, fontSize: 13 }}
                  value={archiveQuery}
                  onChange={(e) => {
                    setArchiveQuery(e.target.value);
                    setArchiveVisible(40);
                  }}
                  placeholder="Search 1,835+ layouts by name, author, or home row (e.g. haei, rtna, oxey, beakl)…"
                />
              </div>

              <GlassSegmented
                value={archiveFilter}
                onChange={(v) => {
                  setArchiveFilter(v);
                  setArchiveVisible(40);
                }}
                options={[
                  { value: 'all', label: `All${archive ? ` (${archive.totalCount})` : ''}` },
                  { value: 'liked', label: 'AKL Liked' },
                  { value: 'extra', label: 'Not in Rankings' },
                  { value: 'linked', label: 'Has Link' },
                ]}
              />
            </div>

            {archiveLoading && (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                Loading 1,835+ verified layouts from the AKL Community Archive…
              </div>
            )}

            {archiveError && (
              <div style={{ fontSize: 12.5, color: '#E8A5AC' }}>{archiveError}</div>
            )}

            {archive && !archiveLoading && (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 0.95fr) minmax(300px, 1.25fr)', gap: 12 }}>
                {/* Left scrollable list */}
                <div
                  style={{
                    maxHeight: 370,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    paddingRight: 4,
                  }}
                >
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '0 4px 2px' }}>
                    Showing {Math.min(archiveVisible, filteredArchive.length)} of {filteredArchive.length.toLocaleString()} matching layouts
                  </div>

                  {filteredArchive.slice(0, archiveVisible).map((entry) => {
                    const isSel = selectedArchive?.id === entry.id;
                    const alreadyPresent = entry.inBuiltin || existingGridSigs.has(entry.keys) || addedArchiveIds.has(entry.id);
                    return (
                      <div
                        key={entry.id}
                        onClick={() => setSelectedArchive(entry)}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 10,
                          cursor: 'pointer',
                          background: isSel ? 'rgba(115, 153, 198, 0.18)' : 'var(--bg-well)',
                          border: isSel ? '1px solid rgba(115, 153, 198, 0.48)' : '1px solid var(--stroke)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 650, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {entry.name}
                            </span>
                            {alreadyPresent && (
                              <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 99, background: 'rgba(110, 181, 154, 0.16)', color: '#6EB59A' }}>
                                In Lab
                              </span>
                            )}
                          </div>
                          <div className="mono-num" style={{ fontSize: 10.5, color: 'var(--text-tertiary)', letterSpacing: '0.05em' }}>
                            {entry.keys.slice(10, 15).toUpperCase()} {entry.keys.slice(15, 20).toUpperCase()} · {entry.author}
                          </div>
                        </div>

                        {entry.likes > 0 && (
                          <span className="mono-num" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10.5, color: '#D2A86E', flexShrink: 0 }}>
                            <Heart size={10} />
                            {entry.likes}
                          </span>
                        )}
                      </div>
                    );
                  })}

                  {archiveVisible < filteredArchive.length && (
                    <button
                      type="button"
                      className="glass-btn compact"
                      style={{ marginTop: 4, justifyContent: 'center' }}
                      onClick={() => setArchiveVisible((v) => v + 60)}
                    >
                      Load 60 More ({filteredArchive.length - archiveVisible} remaining)
                    </button>
                  )}
                </div>

                {/* Right live preview + instant metrics */}
                <div
                  style={{
                    padding: 13,
                    borderRadius: 14,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 11,
                  }}
                >
                  {selectedArchive ? (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <h3 className="display-title" style={{ fontSize: 17 }}>{selectedArchive.name}</h3>
                            {selectedArchiveMetrics && <GradeBadge grade={selectedArchiveMetrics.grade} />}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                            by <strong>{selectedArchive.author}</strong> ({selectedArchive.year}) · {selectedArchive.family} · Sources: {selectedArchive.sources.join(', ')}
                          </div>
                        </div>

                        {selectedArchive.link && (
                          <a
                            href={selectedArchive.link}
                            target="_blank"
                            rel="noreferrer"
                            className="glass-btn compact"
                            style={{ textDecoration: 'none', fontSize: 11 }}
                          >
                            <ExternalLink size={11} />
                            <span>Docs</span>
                          </a>
                        )}
                      </div>

                      <KeyboardVisualizer
                        keys={[...selectedArchive.keys]}
                        geometry={geometry}
                        metrics={selectedArchiveMetrics ?? undefined}
                        compact
                      />

                      {selectedArchiveMetrics && (
                        <div className="grid-4">
                          {[
                            { label: 'Score', val: selectedArchiveMetrics.overallScore.toFixed(1), color: '#6EB59A' },
                            { label: 'SFB', val: `${selectedArchiveMetrics.sfb.toFixed(2)}%`, color: selectedArchiveMetrics.sfb < 1.2 ? '#6EB59A' : '#C97A82' },
                            { label: 'In-Rolls', val: `${selectedArchiveMetrics.inwardRolls.toFixed(1)}%`, color: '#6BA8B2' },
                            { label: 'Alt', val: `${selectedArchiveMetrics.alternation.toFixed(1)}%`, color: '#7399C6' },
                          ].map((stat) => (
                            <div
                              key={stat.label}
                              style={{
                                padding: '6px 8px',
                                borderRadius: 9,
                                background: 'rgba(255,255,255,0.03)',
                                border: '1px solid var(--stroke)',
                              }}
                            >
                              <div style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{stat.label}</div>
                              <div className="mono-num" style={{ fontSize: 13.5, fontWeight: 700, color: stat.color }}>
                                {stat.val}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 'auto', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="glass-btn compact"
                          onClick={() => handleAddArchiveEntry(selectedArchive, false)}
                        >
                          <Plus size={12} />
                          <span>Add to Library</span>
                        </button>
                        <button
                          type="button"
                          className="glow-btn fresh"
                          style={{ padding: '6px 13px', fontSize: 12 }}
                          onClick={() => handleAddArchiveEntry(selectedArchive, true)}
                        >
                          <Sparkles size={13} />
                          <span>Add &amp; Inspect</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div style={{ padding: 20, color: 'var(--text-tertiary)', fontSize: 12.5 }}>
                      Select a layout on the left to inspect its keyboard map and live biomechanical scores.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
