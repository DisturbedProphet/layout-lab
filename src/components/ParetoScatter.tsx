import React, { memo, useMemo, useState } from 'react';
import { KeyboardLayout, LayoutMetrics } from '../engine/types';

type AxisKey = 'sfb' | 'inwardRolls' | 'alternation' | 'homeRow' | 'travelPerKey' | 'badRedirects' | 'keyEffort' | 'overallScore';

const AXES: Record<AxisKey, { label: string; unit: string; lowerIsBetter: boolean }> = {
  sfb: { label: 'Same-Finger Bigrams', unit: '%', lowerIsBetter: true },
  inwardRolls: { label: 'Inward Rolls', unit: '%', lowerIsBetter: false },
  alternation: { label: 'Hand Alternation', unit: '%', lowerIsBetter: false },
  homeRow: { label: 'Home Row Usage', unit: '%', lowerIsBetter: false },
  travelPerKey: { label: 'Travel / Key', unit: 'u', lowerIsBetter: true },
  badRedirects: { label: 'Bad Redirects', unit: '%', lowerIsBetter: true },
  keyEffort: { label: 'Carpalx Effort', unit: '', lowerIsBetter: true },
  overallScore: { label: 'Overall Score', unit: '', lowerIsBetter: false },
};

const FAMILY_COLORS: Record<string, string> = {
  'Modern Roll': '#6EB59A',
  Alternation: '#6BA8B2',
  Transitional: '#8D94C7',
  Historic: '#C97A82',
  Experimental: '#B889C4',
  Generated: '#7399C6',
  Personalized: '#D2A86E',
};

const ParetoScatterInner: React.FC<{
  layouts: KeyboardLayout[];
  metricsById: Map<string, LayoutMetrics>;
  onInspect: (id: string) => void;
}> = ({ layouts, metricsById, onInspect }) => {
  const [xAxis, setXAxis] = useState<AxisKey>('sfb');
  const [yAxis, setYAxis] = useState<AxisKey>('inwardRolls');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const width = 680;
  const height = 270;
  const padL = 52;
  const padR = 32;
  const padT = 20;
  const padB = 36;

  const points = useMemo(() => {
    return layouts
      .map((l) => {
        const m = metricsById.get(l.id);
        if (!m) return null;
        return { layout: l, metrics: m, x: m[xAxis], y: m[yAxis] };
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [layouts, metricsById, xAxis, yAxis]);

  const bounds = useMemo(() => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const padXVal = Math.max(0.15, (maxX - minX) * 0.12);
    const padYVal = Math.max(0.15, (maxY - minY) * 0.14);
    return {
      minX: minX - padXVal,
      maxX: maxX + padXVal,
      minY: minY - padYVal,
      maxY: maxY + padYVal,
    };
  }, [points]);

  const sx = (v: number) =>
    padL + ((v - bounds.minX) / Math.max(0.001, bounds.maxX - bounds.minX)) * (width - padL - padR);
  const sy = (v: number) =>
    padT + (1 - (v - bounds.minY) / Math.max(0.001, bounds.maxY - bounds.minY)) * (height - padT - padB);

  const paretoIds = useMemo(() => {
    const xLower = AXES[xAxis].lowerIsBetter;
    const yLower = AXES[yAxis].lowerIsBetter;
    const optimal = new Set<string>();
    for (const a of points) {
      let dominated = false;
      for (const b of points) {
        if (a.layout.id === b.layout.id) continue;
        const bBetterEqX = xLower ? b.x <= a.x : b.x >= a.x;
        const bBetterEqY = yLower ? b.y <= a.y : b.y >= a.y;
        const bStrict = (xLower ? b.x < a.x : b.x > a.x) || (yLower ? b.y < a.y : b.y > a.y);
        if (bBetterEqX && bBetterEqY && bStrict) {
          dominated = true;
          break;
        }
      }
      if (!dominated) optimal.add(a.layout.id);
    }
    return optimal;
  }, [points, xAxis, yAxis]);

  const paretoLine = useMemo(() => {
    return points
      .filter((p) => paretoIds.has(p.layout.id))
      .sort((a, b) => a.x - b.x)
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
      .join(' ');
  }, [points, paretoIds, bounds]);

  const hovered = points.find((p) => p.layout.id === hoveredId) ?? null;

  return (
    <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="section-label">Pareto Trade-Off Explorer</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            Ringed points lie on the Pareto-optimal frontier (no layout beats them on both axes simultaneously). Click any point to inspect.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {[
            { label: 'SFB vs Rolls', x: 'sfb' as AxisKey, y: 'inwardRolls' as AxisKey },
            { label: 'Alt vs Bad Redir', x: 'badRedirects' as AxisKey, y: 'alternation' as AxisKey },
            { label: 'Effort vs Home', x: 'keyEffort' as AxisKey, y: 'homeRow' as AxisKey },
            { label: 'Travel vs Score', x: 'travelPerKey' as AxisKey, y: 'overallScore' as AxisKey },
          ].map((pr) => {
            const active = xAxis === pr.x && yAxis === pr.y;
            return (
              <button
                key={pr.label}
                type="button"
                className={active ? 'glow-btn' : 'glass-btn compact'}
                style={active ? { padding: '4px 9px', fontSize: 11 } : { fontSize: 11 }}
                onClick={() => {
                  setXAxis(pr.x);
                  setYAxis(pr.y);
                }}
              >
                {pr.label}
              </button>
            );
          })}
          <span style={{ fontSize: 11, color: 'var(--text-tertiary)', marginLeft: 4 }}>X:</span>
          <select className="glass-select" value={xAxis} onChange={(e) => setXAxis(e.target.value as AxisKey)}>
            {(Object.keys(AXES) as AxisKey[]).map((k) => (
              <option key={k} value={k}>{AXES[k].label}</option>
            ))}
          </select>
          <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Y:</span>
          <select className="glass-select" value={yAxis} onChange={(e) => setYAxis(e.target.value as AxisKey)}>
            {(Object.keys(AXES) as AxisKey[]).map((k) => (
              <option key={k} value={k}>{AXES[k].label}</option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', maxHeight: 280, display: 'block' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + t * (height - padT - padB);
            const yVal = bounds.maxY - t * (bounds.maxY - bounds.minY);
            const x = padL + t * (width - padL - padR);
            const xVal = bounds.minX + t * (bounds.maxX - bounds.minX);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="rgba(186,206,232,0.08)" strokeDasharray="3 3" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
                  {yVal.toFixed(1)}{AXES[yAxis].unit}
                </text>
                <line x1={x} y1={padT} x2={x} y2={height - padB} stroke="rgba(186,206,232,0.06)" strokeDasharray="3 3" />
                <text x={x} y={height - padB + 15} textAnchor="middle" fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
                  {xVal.toFixed(1)}{AXES[xAxis].unit}
                </text>
              </g>
            );
          })}

          <text x={(padL + width - padR) / 2} y={height - 4} textAnchor="middle" fontSize={10.5} fill="var(--text-secondary)" fontWeight={500}>
            {AXES[xAxis].label} ({AXES[xAxis].lowerIsBetter ? '← better' : 'better →'})
          </text>

          {paretoLine && (
            <path d={paretoLine} fill="none" stroke="rgba(110, 181, 154, 0.45)" strokeWidth={1.6} strokeDasharray="5 4" />
          )}

          {points.map((p) => {
            const cx = sx(p.x);
            const cy = sy(p.y);
            const isPareto = paretoIds.has(p.layout.id);
            const isHover = hoveredId === p.layout.id;
            const color = FAMILY_COLORS[p.layout.family] ?? '#95A4B8';
            const denseCloud = points.length > 80;
            const r = isHover ? 7.8 : isPareto ? 6.0 : denseCloud ? 3.5 : 5;
            return (
              <g
                key={p.layout.id}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredId(p.layout.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onInspect(p.layout.id)}
              >
                {isPareto && <circle cx={cx} cy={cy} r={r + 3.2} fill="none" stroke={color} strokeOpacity={0.55} strokeWidth={1.3} />}
                <circle cx={cx} cy={cy} r={r} fill={color} fillOpacity={isHover ? 1 : isPareto ? 0.95 : denseCloud ? 0.55 : 0.85} stroke="#121720" strokeWidth={denseCloud && !isPareto && !isHover ? 0.7 : 1.3} />
                {(isPareto || isHover || p.layout.id === 'qwerty' || p.layout.id === 'colemak-dh') && (
                  <text
                    x={cx > width - 115 ? cx - r - 5 : cx + r + 5}
                    y={cy + 3.5}
                    textAnchor={cx > width - 115 ? 'end' : 'start'}
                    fontSize={isHover ? 11 : 10}
                    fontWeight={isHover ? 600 : 500}
                    fill={isHover ? '#E7EDF6' : 'var(--text-secondary)'}
                    style={{ pointerEvents: 'none' }}
                  >
                    {p.layout.name}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            paddingTop: 8,
            borderTop: '1px solid var(--stroke)',
            fontSize: 11.5,
          }}
        >
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {Object.entries(FAMILY_COLORS).map(([fam, col]) => (
              <span key={fam} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: col }} />
                {fam}
              </span>
            ))}
          </div>

          {hovered && (
            <div className="mono-num" style={{ color: 'var(--text-primary)' }}>
              <strong>{hovered.layout.name}</strong> · Score {hovered.metrics.overallScore.toFixed(1)} ·{' '}
              {AXES[xAxis].label}: {hovered.x.toFixed(2)}{AXES[xAxis].unit} · {AXES[yAxis].label}: {hovered.y.toFixed(2)}{AXES[yAxis].unit}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ParetoScatter = memo(ParetoScatterInner);
