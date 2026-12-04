import React, { memo } from 'react';
import { RadarScores } from '../engine/types';

export interface RadarSeries {
  label: string;
  scores: RadarScores;
  color: string;
}

const AXES: { key: keyof RadarScores; label: string }[] = [
  { key: 'comfort', label: 'Comfort' },
  { key: 'flow', label: 'Flow' },
  { key: 'speed', label: 'Speed' },
  { key: 'balance', label: 'Balance' },
  { key: 'alternation', label: 'Alternation' },
  { key: 'practicality', label: 'Practicality' },
];

const RadarChartInner: React.FC<{
  series: RadarSeries[];
  size?: number;
}> = ({ series, size = 260 }) => {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const rings = [25, 50, 75, 100];

  const pointFor = (axisIdx: number, pct: number) => {
    const angle = (Math.PI * 2 * axisIdx) / AXES.length - Math.PI / 2;
    const r = (pct / 100) * radius;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible', maxWidth: '100%' }}>
        {rings.map((pct) => {
          const pts = AXES.map((_, i) => {
            const p = pointFor(i, pct);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={pct}
              points={pts}
              fill="none"
              stroke="rgba(186, 206, 232, 0.12)"
              strokeWidth={pct === 100 ? 1.1 : 0.8}
              strokeDasharray={pct < 100 ? '3 3' : undefined}
            />
          );
        })}

        {AXES.map((axis, i) => {
          const outer = pointFor(i, 100);
          const lbl = pointFor(i, 124);
          return (
            <g key={axis.key}>
              <line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="rgba(186, 206, 232, 0.12)" strokeWidth={1} />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--text-secondary)"
                fontSize={11}
                fontWeight={500}
                fontFamily="var(--font-sans)"
              >
                {axis.label}
              </text>
            </g>
          );
        })}

        {series.map((s) => {
          const pts = AXES.map((a, i) => {
            const p = pointFor(i, s.scores[a.key]);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <g key={s.label}>
              <polygon
                points={pts}
                fill={s.color}
                fillOpacity={series.length > 1 ? 0.15 : 0.22}
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {AXES.map((a, i) => {
                const p = pointFor(i, s.scores[a.key]);
                return (
                  <circle
                    key={a.key}
                    cx={p.x}
                    cy={p.y}
                    r={3.2}
                    fill={s.color}
                    stroke="#121720"
                    strokeWidth={1.2}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      {series.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 14 }}>
          {series.map((s) => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: s.color }} />
              <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const RadarChart = memo(RadarChartInner);
