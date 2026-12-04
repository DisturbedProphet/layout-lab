import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, X } from 'lucide-react';
import { KeyboardLayout } from '../engine/types';
import {
  exportJSON,
  exportKanata,
  exportMacOSKeylayout,
  exportQMK,
  exportZMK,
} from '../engine/exporters';
import { GlassSegmented } from './FathomUI';

type ExportFormat = 'kanata' | 'macos' | 'qmk' | 'zmk' | 'json';

const FORMAT_META: Record<ExportFormat, { label: string; ext: string; note: string }> = {
  kanata: {
    label: 'Kanata (.kbd)',
    ext: 'kbd',
    note: 'Works directly on macOS, Linux, and Windows laptops without flashing hardware. Run: kanata -c <file>.kbd',
  },
  macos: {
    label: 'macOS (.keylayout)',
    ext: 'keylayout',
    note: 'Drop into ~/Library/Keyboard Layouts/, log out & back in, then enable in System Settings → Keyboard → Input Sources.',
  },
  qmk: {
    label: 'QMK (keymap.c)',
    ext: 'c',
    note: '30-key split alpha layer block ready for QMK firmware keymaps (Corne, Planck, Ferris, Voyager, etc.).',
  },
  zmk: {
    label: 'ZMK (.keymap)',
    ext: 'keymap',
    note: 'Devicetree bindings block for wireless split keyboards running ZMK firmware.',
  },
  json: {
    label: 'JSON',
    ext: 'json',
    note: 'Clean portable JSON keymap representation for sharing or scripting.',
  },
};

export const ExportModal: React.FC<{
  layout: KeyboardLayout;
  onClose: () => void;
  onToast: (msg: string) => void;
}> = ({ layout, onClose, onToast }) => {
  const [format, setFormat] = useState<ExportFormat>('kanata');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const output = useMemo(() => {
    switch (format) {
      case 'kanata': return exportKanata(layout);
      case 'macos': return exportMacOSKeylayout(layout);
      case 'qmk': return exportQMK(layout);
      case 'zmk': return exportZMK(layout);
      case 'json': return exportJSON(layout);
    }
  }, [layout, format]);

  const meta = FORMAT_META[format];

  const copyTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    setCopied(false);
  }, [format, layout.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) {
      onToast('Clipboard access is unavailable in this browser context — use Download instead');
      return;
    }
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      onToast(`Copied ${layout.name} (${meta.label}) to clipboard`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      onToast('Failed to copy to clipboard — check browser permissions or use Download');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${layout.id}.${meta.ext}`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${layout.id}.${meta.ext}`);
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
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass glass-hero"
        style={{
          width: '100%',
          maxWidth: 720,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileCode2 size={18} style={{ color: '#7399C6' }} />
            <div>
              <h2 className="display-title" style={{ fontSize: 19 }}>Export {layout.name}</h2>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Deploy to macOS, Kanata, QMK, or ZMK firmware
              </div>
            </div>
          </div>
          <button type="button" className="glass-btn compact" onClick={onClose} aria-label="Close export modal">
            <X size={14} />
          </button>
        </div>

        <GlassSegmented
          value={format}
          onChange={setFormat}
          options={[
            { value: 'kanata', label: 'Kanata' },
            { value: 'macos', label: 'macOS XML' },
            { value: 'qmk', label: 'QMK' },
            { value: 'zmk', label: 'ZMK' },
            { value: 'json', label: 'JSON' },
          ]}
        />

        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{meta.note}</div>

        <pre
          style={{
            margin: 0,
            padding: '14px 16px',
            borderRadius: 12,
            background: 'var(--bg-well)',
            border: '1px solid var(--stroke-strong)',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            lineHeight: 1.55,
            color: 'var(--text-primary)',
            maxHeight: 320,
            overflow: 'auto',
          }}
        >
          {output}
        </pre>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="glass-btn" onClick={handleCopy}>
            {copied ? <Check size={14} style={{ color: '#6EB59A' }} /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy Code'}</span>
          </button>
          <button type="button" className="glow-btn fresh" onClick={handleDownload}>
            <Download size={14} />
            <span>Download .{meta.ext}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
