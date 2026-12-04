import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Upload, X } from 'lucide-react';
import { GeometrySpec, KeyboardLayout } from '../engine/types';
import { validateLayoutKeys } from '../engine/layouts';
import { KeyboardVisualizer } from './KeyboardVisualizer';

export function parseImportedLayoutText(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '')
    .split('');
}

interface ImportModalProps {
  geometry: GeometrySpec;
  onClose: () => void;
  onImport: (layout: KeyboardLayout) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ geometry, onClose, onImport }) => {
  const [name, setName] = useState('My Imported Layout');
  const [author, setAuthor] = useState('Custom Import');
  const [rawGrid, setRawGrid] = useState(
    `b l d w z  ' f o u j\nn r t s g  y h a e i\nq x m c v  k p , . /`
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const parsedKeys = useMemo(() => parseImportedLayoutText(rawGrid), [rawGrid]);
  const validation = useMemo(() => validateLayoutKeys(parsedKeys), [parsedKeys]);

  const handleSubmit = () => {
    if (!validation.valid) return;
    const layout: KeyboardLayout = {
      id: `imported-${Date.now()}`,
      name: name.trim() || 'Imported Layout',
      keys: parsedKeys,
      author: author.trim() || 'Custom Import',
      year: new Date().getFullYear(),
      family: 'Generated',
      tagline: 'Imported custom 30-key layout',
      description: 'Imported directly into Layout Lab for benchmarking, inspection, and comparison.',
      isCustom: true,
      createdAt: Date.now(),
    };
    onImport(layout);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(8, 12, 20, 0.76)',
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
          maxWidth: 620,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Upload size={18} style={{ color: '#7399C6' }} />
            <h2 className="display-title" style={{ fontSize: 19 }}>Import 30-Key Layout</h2>
          </div>
          <button type="button" className="glass-btn compact" onClick={onClose} aria-label="Close modal">
            <X size={14} />
          </button>
        </div>

        <div className="grid-2">
          <div>
            <div className="section-label" style={{ marginBottom: 5 }}>Layout Name</div>
            <input className="glass-input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <div className="section-label" style={{ marginBottom: 5 }}>Author / Source</div>
            <input className="glass-input" value={author} onChange={(e) => setAuthor(e.target.value)} />
          </div>
        </div>

        <div>
          <div className="section-label" style={{ marginBottom: 5 }}>
            3 × 10 Key Matrix (all 26 letters a–z + 4 punctuation keys)
          </div>
          <textarea
            className="glass-textarea mono-num"
            rows={3}
            value={rawGrid}
            onChange={(e) => setRawGrid(e.target.value)}
            style={{ fontSize: 15, letterSpacing: '0.08em' }}
          />
        </div>

        {validation.valid ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6EB59A' }}>
            <CheckCircle2 size={14} />
            <span>Valid 30-key bijection — ready to benchmark!</span>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: '#C97A82' }}>
            {validation.errors.slice(0, 3).join(' • ')}
          </div>
        )}

        {parsedKeys.length === 30 && (
          <KeyboardVisualizer keys={parsedKeys} geometry={geometry} compact />
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="glass-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="glow-btn fresh" disabled={!validation.valid} onClick={handleSubmit}>
            <Plus size={14} />
            <span>Add & Inspect Layout</span>
          </button>
        </div>
      </div>
    </div>
  );
};
