import React from 'react';
import { Search, X } from 'lucide-react';
import { LayoutMetrics } from '../engine/types';

/* ============================================================================
   Static Matte Greyish-Blue Backdrop (Zero continuous GPU cost)
   ============================================================================ */

export const AnimatedBackdrop: React.FC<{ animate?: boolean }> = () => (
  <div className="fathom-backdrop" aria-hidden="true" />
);

/* ============================================================================
   IconBadge (Subtle matte slate-blue icon tile)
   ============================================================================ */

export const IconBadge: React.FC<{
  icon: React.ReactNode;
  colors?: [string, string];
  size?: number;
}> = ({ icon, colors = ['#486487', '#324863'], size = 34 }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.28),
      background: `linear-gradient(180deg, ${colors[0]} 0%, ${colors[1]} 100%)`,
      border: '1px solid rgba(200, 220, 245, 0.20)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 3px 10px rgba(6,10,18,0.32)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#EEF3FA',
      flexShrink: 0,
    }}
  >
    {icon}
  </div>
);

/* ============================================================================
   RingGauge (Clean matte score ring, zero SVG Gaussian blur filter overhead)
   ============================================================================ */

export const RingGauge: React.FC<{
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  colors?: [string, string, string?];
}> = ({
  value,
  size = 160,
  strokeWidth = 14,
  label,
  sublabel,
  colors = ['#7399C6', '#6BA8B2', '#6EB59A'],
}) => {
  const id = React.useId();
  const clamped = Math.max(0, Math.min(100, value));
  const r = (size - strokeWidth - 6) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={`ring-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors[0]} />
            <stop offset="55%" stopColor={colors[1]} />
            <stop offset="100%" stopColor={colors[2] ?? colors[1]} />
          </linearGradient>
        </defs>

        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="rgba(186, 206, 232, 0.10)"
          strokeWidth={strokeWidth}
        />

        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`url(#ring-${id})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ transition: 'stroke-dashoffset 0.35s ease' }}
        />
      </svg>

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        <div
          className="display-title mono-num"
          style={{ fontSize: Math.round(size * 0.225), lineHeight: 1, fontWeight: 700 }}
        >
          {label ?? clamped.toFixed(1)}
        </div>
        {sublabel && (
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, fontWeight: 500 }}>
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   GlassSegmented
   ============================================================================ */

export function GlassSegmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="glass-segmented" role="tablist">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={`glass-seg-btn ${value === opt.value ? 'active' : ''}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon}
          <span>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ============================================================================
   GlassSearchField
   ============================================================================ */

export const GlassSearchField: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = 'Search layouts…' }) => (
  <label className="glass-search">
    <Search size={13} style={{ color: value ? 'var(--accent-strong)' : 'var(--text-tertiary)', flexShrink: 0 }} />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        style={{
          border: 0,
          background: 'transparent',
          color: 'var(--text-secondary)',
          cursor: 'pointer',
          padding: 0,
          display: 'inline-flex',
        }}
        aria-label="Clear search"
      >
        <X size={13} />
      </button>
    )}
  </label>
);

/* ============================================================================
   PageHeader
   ============================================================================ */

export const PageHeader: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  colors?: [string, string];
  trailing?: React.ReactNode;
}> = ({ title, subtitle, icon, colors = ['#486487', '#324863'], trailing }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
      <IconBadge icon={icon} colors={colors} size={42} />
      <div>
        <h1 className="display-title" style={{ fontSize: 22, lineHeight: 1.2 }}>
          {title}
        </h1>
        <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>{subtitle}</p>
      </div>
    </div>
    {trailing && <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>{trailing}</div>}
  </div>
);

/* ============================================================================
   GradeBadge & FamilyPill (Subtle Matte Slate Tokens)
   ============================================================================ */

export const GradeBadge: React.FC<{ grade: LayoutMetrics['grade'] }> = ({ grade }) => {
  const palette: Record<LayoutMetrics['grade'], { bg: string; color: string; border: string }> = {
    'S+': { bg: 'rgba(110, 181, 154, 0.22)', color: '#9AD4BD', border: 'rgba(110, 181, 154, 0.42)' },
    S: { bg: 'rgba(107, 168, 178, 0.22)', color: '#9CCCD4', border: 'rgba(107, 168, 178, 0.40)' },
    'A+': { bg: 'rgba(115, 153, 198, 0.22)', color: '#A9C5E6', border: 'rgba(115, 153, 198, 0.40)' },
    A: { bg: 'rgba(141, 148, 199, 0.20)', color: '#BDC2E6', border: 'rgba(141, 148, 199, 0.36)' },
    'B+': { bg: 'rgba(140, 162, 189, 0.16)', color: '#C2D1E3', border: 'rgba(140, 162, 189, 0.28)' },
    B: { bg: 'rgba(210, 168, 110, 0.18)', color: '#DFC092', border: 'rgba(210, 168, 110, 0.34)' },
    C: { bg: 'rgba(205, 148, 108, 0.18)', color: '#DBB092', border: 'rgba(205, 148, 108, 0.34)' },
    D: { bg: 'rgba(201, 122, 130, 0.18)', color: '#DCA0A6', border: 'rgba(201, 122, 130, 0.34)' },
    F: { bg: 'rgba(201, 122, 130, 0.24)', color: '#E3ADB3', border: 'rgba(201, 122, 130, 0.42)' },
  };
  const style = palette[grade];
  return (
    <span className="grade-pill" style={{ background: style.bg, color: style.color, borderColor: style.border }}>
      {grade}
    </span>
  );
};

export const FamilyPill: React.FC<{ family: string }> = ({ family }) => {
  const colors: Record<string, { bg: string; color: string }> = {
    'Modern Roll': { bg: 'rgba(110, 181, 154, 0.14)', color: '#9AD4BD' },
    Alternation: { bg: 'rgba(107, 168, 178, 0.15)', color: '#9CCCD4' },
    Transitional: { bg: 'rgba(141, 148, 199, 0.15)', color: '#BDC2E6' },
    Historic: { bg: 'rgba(201, 122, 130, 0.15)', color: '#DCA0A6' },
    Generated: { bg: 'rgba(115, 153, 198, 0.16)', color: '#A9C5E6' },
    Personalized: { bg: 'rgba(210, 168, 110, 0.16)', color: '#DFC092' },
  };
  const style = colors[family] ?? { bg: 'rgba(186,206,232,0.1)', color: 'var(--text-secondary)' };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 500,
        background: style.bg,
        border: '1px solid rgba(186, 206, 232, 0.10)',
        color: style.color,
      }}
    >
      {family}
    </span>
  );
};
