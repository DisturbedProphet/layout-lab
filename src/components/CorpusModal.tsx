import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Database,
  FileUp,
  Layers,
  Shuffle,
  X,
} from 'lucide-react';
import { CompiledCorpus, CorpusCategory, CorpusId } from '../engine/types';
import {
  blendCorpusTexts,
  compileCorpus,
  CORPUS_CATALOG,
  loadCatalogCorpus,
} from '../engine/corpora';
import { GlassSegmented } from './FathomUI';

type ModalTab = 'library' | 'upload' | 'blend';

const CATEGORIES: CorpusCategory[] = ['English', 'Programming', 'Languages', 'Quick Built-In'];

export const CorpusModal: React.FC<{
  activeCorpusId: CorpusId;
  activeCorpusName: string;
  onSelectCatalogCorpus: (id: Exclude<CorpusId, 'custom'>) => void;
  onApplyCustomCorpus: (corpus: CompiledCorpus, rawText: string) => void;
  onClose: () => void;
}> = ({
  activeCorpusId,
  activeCorpusName,
  onSelectCatalogCorpus,
  onApplyCustomCorpus,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('library');
  const [category, setCategory] = useState<CorpusCategory | 'All'>('All');

  // Upload / Paste state
  const [customName, setCustomName] = useState('Custom Uploaded Corpus');
  const [customText, setCustomText] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Blender state
  const [blendA, setBlendA] = useState<Exclude<CorpusId, 'custom'>>('mt-quotes-xl');
  const [blendB, setBlendB] = useState<Exclude<CorpusId, 'custom'>>('code-ts-js');
  const [ratioA, setRatioA] = useState<number>(60);
  const [blending, setBlending] = useState(false);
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

  const visibleCatalog =
    category === 'All'
      ? CORPUS_CATALOG
      : CORPUS_CATALOG.filter((c) => c.category === category);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const names: string[] = [];
    const chunks: string[] = [];
    for (const file of Array.from(files)) {
      const txt = await file.text();
      chunks.push(txt);
      names.push(`${file.name} (${(txt.length / 1000).toFixed(1)}k)`);
    }
    if (!mountedRef.current) return;
    setCustomText((prev) => (prev ? `${prev}\n\n${chunks.join('\n\n')}` : chunks.join('\n\n')));
    setUploadedFiles((prev) => [...prev, ...names]);
    if (files.length === 1 && customName === 'Custom Uploaded Corpus') {
      setCustomName(files[0].name.replace(/\.[^.]+$/, ''));
    }
  };

  const applyUploaded = () => {
    if (customText.trim().length < 40) return;
    const compiled = compileCorpus(
      'custom',
      customName.trim() || 'Custom Corpus',
      uploadedFiles.length > 0
        ? `Loaded from ${uploadedFiles.length} local file(s)`
        : 'User-pasted custom corpus',
      customText
    );
    onApplyCustomCorpus(compiled, customText);
    onClose();
  };

  const applyBlend = async () => {
    setBlending(true);
    try {
      const [a, b] = await Promise.all([loadCatalogCorpus(blendA), loadCatalogCorpus(blendB)]);
      if (!mountedRef.current) return;
      const blended = blendCorpusTexts(a.rawText, b.rawText, ratioA / 100, a.corpus.name, b.corpus.name);
      onApplyCustomCorpus(blended.corpus, blended.rawText);
      onClose();
    } catch {
      // ignore failed network fetch if modal dismissed
    } finally {
      if (mountedRef.current) setBlending(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 85,
        background: 'rgba(8, 12, 20, 0.80)',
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
          maxWidth: 820,
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Database size={18} style={{ color: '#7399C6' }} />
            <div>
              <h2 className="display-title" style={{ fontSize: 19 }}>Corpus Library &amp; Blender</h2>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Active: <strong style={{ color: 'var(--text-primary)' }}>{activeCorpusName}</strong> · 19 built-in corpora up to 450k+ chars, file upload, &amp; multi-corpus blending
              </div>
            </div>
          </div>
          <button type="button" className="glass-btn compact" onClick={onClose} aria-label="Close corpus studio">
            <X size={14} />
          </button>
        </div>

        <GlassSegmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'library', label: `Library (${CORPUS_CATALOG.length})`, icon: <BookOpen size={12} /> },
            { value: 'upload', label: 'Upload / Paste Files', icon: <FileUp size={12} /> },
            { value: 'blend', label: 'Multi-Corpus Blender', icon: <Shuffle size={12} /> },
          ]}
        />

        {/* TAB 1: 19 Built-In Large Corpora */}
        {tab === 'library' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, flex: 1 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['All', ...CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={category === cat ? 'glow-btn' : 'glass-btn compact'}
                  style={category === cat ? { padding: '5px 12px', fontSize: 12 } : undefined}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 10,
                overflowY: 'auto',
                paddingRight: 4,
              }}
            >
              {visibleCatalog.map((item) => {
                const isActive = activeCorpusId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectCatalogCorpus(item.id);
                      onClose();
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: 12,
                      background: isActive ? 'rgba(115, 153, 198, 0.18)' : 'var(--bg-well)',
                      border: isActive ? '1px solid rgba(135, 171, 214, 0.5)' : '1px solid var(--stroke)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      color: 'var(--text-primary)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {item.name}
                        {isActive && <Check size={13} style={{ color: '#6EB59A' }} />}
                      </span>
                      <span
                        className="mono-num"
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '2px 7px',
                          borderRadius: 6,
                          background: item.file ? 'rgba(110, 181, 154, 0.16)' : 'rgba(186, 206, 232, 0.08)',
                          color: item.file ? '#9AD4BD' : 'var(--text-secondary)',
                        }}
                      >
                        {item.approxChars}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {item.description}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>{item.category}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: Local File Upload (multi-MB books, codebases, markdown) */}
        {tab === 'upload' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFiles(e.dataTransfer.files);
              }}
              style={{
                padding: '22px 18px',
                borderRadius: 12,
                border: '1.5px dashed rgba(135, 171, 214, 0.38)',
                background: 'var(--bg-well)',
                textAlign: 'center',
                cursor: 'pointer',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".txt,.md,.ts,.tsx,.js,.jsx,.py,.rs,.c,.cpp,.h,.go,.java,.swift,.json,.csv,.log"
                style={{ display: 'none' }}
                onChange={(e) => handleFiles(e.target.files)}
              />
              <FileUp size={22} style={{ color: '#7399C6', marginBottom: 6 }} />
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                Drop one or multiple text/code files here, or click to browse
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                Supports full books, essays, chat exports, or source files (.txt, .md, .ts, .py, .rs, .swift, etc.) — processed 100% locally in your browser.
              </div>
            </div>

            {uploadedFiles.length > 0 && (
              <div style={{ fontSize: 12, color: '#6EB59A' }}>
                Loaded: {uploadedFiles.join(' · ')}
              </div>
            )}

            <div className="grid-2">
              <div>
                <div className="section-label" style={{ marginBottom: 4 }}>Corpus Name</div>
                <input className="glass-input" value={customName} onChange={(e) => setCustomName(e.target.value)} />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
                <span className="mono-num" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {customText.length.toLocaleString()} chars loaded
                </span>
              </div>
            </div>

            <textarea
              className="glass-textarea"
              rows={5}
              placeholder="Or paste any long text / book chapters / source code directly here…"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="glass-btn"
                onClick={() => {
                  setCustomText('');
                  setUploadedFiles([]);
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="glow-btn fresh"
                disabled={customText.trim().length < 40}
                onClick={applyUploaded}
              >
                Compile &amp; Activate Corpus
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: Multi-Corpus Blender (e.g., 60% English + 40% TypeScript, or Bilingual 50/50!) */}
        {tab === 'blend' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Create a custom-weighted hybrid corpus (e.g., <strong>60% English Prose + 40% TypeScript</strong> for software engineers, or <strong>50% English + 50% French/German</strong> for bilingual typists).
            </div>

            <div className="grid-2">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="section-label">Primary Corpus ({ratioA}%)</div>
                <select
                  className="glass-select"
                  value={blendA}
                  onChange={(e) => setBlendA(e.target.value as Exclude<CorpusId, 'custom'>)}
                >
                  {CORPUS_CATALOG.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.approxChars})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="section-label">Secondary Corpus ({100 - ratioA}%)</div>
                <select
                  className="glass-select"
                  value={blendB}
                  onChange={(e) => setBlendB(e.target.value as Exclude<CorpusId, 'custom'>)}
                >
                  {CORPUS_CATALOG.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.approxChars})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }} className="mono-num">
                <span style={{ color: '#7399C6' }}>{ratioA}% Primary</span>
                <span style={{ color: '#6EB59A' }}>{100 - ratioA}% Secondary</span>
              </div>
              <input
                type="range"
                className="fathom-slider"
                min={10}
                max={90}
                step={5}
                value={ratioA}
                onChange={(e) => setRatioA(Number(e.target.value))}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="glow-btn" disabled={blending} onClick={applyBlend}>
                <Layers size={14} />
                <span>{blending ? 'Blending Corpora…' : 'Compile Blended Corpus (140k chars)'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
