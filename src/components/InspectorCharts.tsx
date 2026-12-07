import React, { memo, useMemo, useState } from 'react';
import { Activity, BarChart2, Compass, Cpu } from 'lucide-react';
import { FingerId, GeometrySpec, LayoutMetrics } from '../engine/types';
import { FINGER_COLORS, FINGER_NAMES, FINGER_SHORT } from '../engine/geometry';

interface InspectorChartsProps {
  layoutName: string;
  metrics: LayoutMetrics;
  crossGeoScores: { geometry: GeometrySpec; metrics: LayoutMetrics }[];
  crossCorpusScores: { id: string; name: string; metrics: LayoutMetrics }[];
}

const InspectorChartsInner: React.FC<InspectorChartsProps> = ({
  layoutName,
  metrics,
  crossGeoScores,
  crossCorpusScores,
}) => {
  const [hoverSlice, setHoverSlice] = useState<string | null>(null);
  const [resilienceTab, setResilienceTab] = useState<'score' | 'sfb'>('score');

  // 1. Trigram cadence breakdown segments (summing to 100%)
  const cadenceSegments = useMemo(() => {
    const cleanRedirects = Math.max(0, metrics.redirects - metrics.badRedirects);
    const known =
      metrics.alternation +
      metrics.inwardRolls +
      metrics.outwardRolls +
      cleanRedirects +
      metrics.badRedirects +
      metrics.sft;
    const other = Math.max(0, 100 - known);
    return [
      { id: 'alt', label: 'Hand Alternation', pct: metrics.alternation, color: '#6BA8B2' },
      { id: 'in-roll', label: 'Inward Rolls', pct: metrics.inwardRolls, color: '#6EB59A' },
      { id: 'out-roll', label: 'Outward Rolls', pct: metrics.outwardRolls, color: '#7399C6' },
      { id: 'redir', label: 'Index Redirects', pct: cleanRedirects, color: '#8D94C7' },
      { id: 'bad-redir', label: 'Bad Redirects', pct: metrics.badRedirects, color: '#D2A86E' },
      { id: 'sft', label: 'Same-Finger Tri', pct: metrics.sft, color: '#C97A82' },
      { id: 'other', label: 'Repeats / Other', pct: other, color: '#4A576B' },
    ].filter((s) => s.pct > 0.05);
  }, [metrics]);

  // SVG Donut geometry
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutArcs = useMemo(() => {
    let offset = 0;
    return cadenceSegments.map((seg) => {
      const length = (seg.pct / 100) * donutCircumference;
      const item = { ...seg, length, offset };
      offset += length;
      return item;
    });
  }, [cadenceSegments, donutCircumference]);

  const activeSeg = cadenceSegments.find((s) => s.id === hoverSlice) ?? cadenceSegments[0];

  // 2. Per-finger fSpeed strain
  const maxFspeed = Math.max(1.8, ...metrics.fspeedPerFinger);
  const bottleneckFinger = metrics.fspeedPerFinger.reduce(
    (bestIdx, val, idx, arr) => (val > arr[bestIdx] ? idx : bestIdx),
    0
  ) as FingerId;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Row 1: Trigram Cadence Donut + Per-Finger fSpeed & Row Distribution */}
      <div className="grid-2">
        {/* CHART 1: Trigram Cadence Donut */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Compass size={15} style={{ color: '#6BA8B2' }} />
            <div>
              <div className="section-label">Trigram Cadence &amp; Flow Composition</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                How 100% of 3-key sequences distribute across alternation, rolls, and redirects
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '154px 1fr', gap: 14, alignItems: 'center' }}>
            <div style={{ position: 'relative', width: 150, height: 150, margin: '0 auto' }}>
              <svg viewBox="0 0 150 150" style={{ width: 150, height: 150, transform: 'rotate(-90deg)' }}>
                <circle
                  cx={75}
                  cy={75}
                  r={donutRadius}
                  fill="none"
                  stroke="rgba(186,206,232,0.08)"
                  strokeWidth={18}
                />
                {donutArcs.map((arc) => {
                  const isHover = hoverSlice === arc.id;
                  return (
                    <circle
                      key={arc.id}
                      cx={75}
                      cy={75}
                      r={donutRadius}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth={isHover ? 21 : 17}
                      strokeDasharray={`${Math.max(0, arc.length - 1.2)} ${donutCircumference}`}
                      strokeDashoffset={-arc.offset}
                      style={{ cursor: 'pointer', transition: 'stroke-width 0.14s ease' }}
                      onMouseEnter={() => setHoverSlice(arc.id)}
                      onMouseLeave={() => setHoverSlice(null)}
                    />
                  );
                })}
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
                  padding: 16,
                }}
              >
                <div className="mono-num display-title" style={{ fontSize: 18, color: activeSeg?.color ?? '#fff' }}>
                  {activeSeg ? `${activeSeg.pct.toFixed(1)}%` : '—'}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)', lineHeight: 1.2, marginTop: 2 }}>
                  {activeSeg?.label ?? 'Cadence'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {cadenceSegments.map((seg) => {
                const isHover = hoverSlice === seg.id;
                return (
                  <div
                    key={seg.id}
                    onMouseEnter={() => setHoverSlice(seg.id)}
                    onMouseLeave={() => setHoverSlice(null)}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '10px 1fr 48px',
                      alignItems: 'center',
                      gap: 8,
                      padding: '3px 6px',
                      borderRadius: 7,
                      background: isHover ? 'rgba(186,206,232,0.08)' : 'transparent',
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: seg.color }} />
                    <span style={{ color: isHover ? '#fff' : 'var(--text-secondary)' }}>{seg.label}</span>
                    <span className="mono-num" style={{ textAlign: 'right', fontWeight: 700, color: seg.color }}>
                      {seg.pct.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stacked Flow Summary Bar */}
          <div style={{ display: 'flex', height: 8, borderRadius: 99, overflow: 'hidden', background: 'var(--bg-well)' }}>
            {cadenceSegments.map((seg) => (
              <div
                key={seg.id}
                style={{ width: `${seg.pct}%`, background: seg.color }}
                title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
              />
            ))}
          </div>
        </div>

        {/* CHART 2: Per-Finger fSpeed Bottleneck + Row Distribution */}
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={15} style={{ color: '#D2A86E' }} />
              <div>
                <div className="section-label">Per-Finger Speed Strain (Oxeylyzer fSpeed)</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Total <strong className="mono-num" style={{ color: '#fff' }}>{metrics.fspeed.toFixed(2)}</strong> · Bottleneck:{' '}
                  <strong style={{ color: FINGER_COLORS[bottleneckFinger] }}>{FINGER_NAMES[bottleneckFinger]}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* 8-Finger fSpeed Bars */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr) 10px repeat(4, 1fr)',
              gap: 6,
              alignItems: 'end',
              height: 116,
              paddingTop: 6,
            }}
          >
            {([0, 1, 2, 3, -1, 4, 5, 6, 7] as number[]).map((f, idx) => {
              if (f === -1) {
                return (
                  <div key={`gap-${idx}`} style={{ height: '100%', display: 'flex', justifyContent: 'center' }}>
                    <div style={{ width: 1, height: '80%', background: 'rgba(186,206,232,0.12)' }} />
                  </div>
                );
              }
              const val = metrics.fspeedPerFinger[f] ?? 0;
              const pct = (val / maxFspeed) * 100;
              const isPeak = f === bottleneckFinger;
              const col = isPeak ? '#C97A82' : FINGER_COLORS[f as FingerId];
              return (
                <div key={f} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 4 }}>
                  <span className="mono-num" style={{ fontSize: 10, color: isPeak ? '#E8A5AC' : 'var(--text-secondary)', fontWeight: isPeak ? 700 : 500 }}>
                    {val.toFixed(2)}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 32,
                      height: 74,
                      borderRadius: 6,
                      background: 'var(--bg-well)',
                      border: `1px solid ${isPeak ? 'rgba(201,122,130,0.45)' : 'var(--stroke)'}`,
                      display: 'flex',
                      alignItems: 'flex-end',
                      overflow: 'hidden',
                    }}
                  >
                    <div style={{ width: '100%', height: `${Math.max(4, Math.min(100, pct))}%`, background: col, opacity: isPeak ? 0.92 : 0.72, borderRadius: '4px 4px 0 0' }} />
                  </div>
                  <span className="mono-num" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {FINGER_SHORT[f as FingerId]}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Row Residency Stacked Bar (Top / Home / Bottom) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 6, borderTop: '1px solid var(--stroke)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }} className="mono-num">
              <span style={{ color: '#7399C6' }}>Top {metrics.topRow.toFixed(1)}%</span>
              <span style={{ color: '#6EB59A', fontWeight: 700 }}>Home Row {metrics.homeRow.toFixed(1)}%</span>
              <span style={{ color: '#D2A86E' }}>Bottom {metrics.bottomRow.toFixed(1)}%</span>
            </div>
            <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', background: 'var(--bg-well)' }}>
              <div style={{ width: `${metrics.topRow}%`, background: '#7399C6' }} />
              <div style={{ width: `${metrics.homeRow}%`, background: '#6EB59A' }} />
              <div style={{ width: `${metrics.bottomRow}%`, background: '#D2A86E' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Cross-Geometry & Cross-Corpus Visual Resilience Bar Charts */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart2 size={15} style={{ color: '#6EB59A' }} />
            <div>
              <div className="section-label">Cross-Hardware &amp; Cross-Corpus Resilience Profile</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                How <strong>{layoutName}</strong> holds up across all 4 physical keyboard geometries and 6 built-in writing domains
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={resilienceTab === 'score' ? 'glow-btn' : 'glass-btn compact'}
              style={resilienceTab === 'score' ? { padding: '4px 11px', fontSize: 11.5 } : undefined}
              onClick={() => setResilienceTab('score')}
            >
              Overall Score
            </button>
            <button
              type="button"
              className={resilienceTab === 'sfb' ? 'glow-btn' : 'glass-btn compact'}
              style={resilienceTab === 'sfb' ? { padding: '4px 11px', fontSize: 11.5 } : undefined}
              onClick={() => setResilienceTab('sfb')}
            >
              SFB %
            </button>
          </div>
        </div>

        <div className="grid-2">
          {/* Hardware Geometries */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 12, background: 'var(--bg-well)', border: '1px solid var(--stroke)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#87ABD6', fontWeight: 600 }}>
              <Cpu size={12} />
              <span>By Hardware Geometry</span>
            </div>
            {crossGeoScores.map(({ geometry: g, metrics: gm }) => {
              const val = resilienceTab === 'score' ? gm.overallScore : gm.sfb;
              const maxScale = resilienceTab === 'score' ? 100 : Math.max(4, ...crossGeoScores.map((x) => x.metrics.sfb));
              const barPct = Math.min(100, (val / maxScale) * 100);
              const color =
                resilienceTab === 'score'
                  ? val >= 84 ? '#6EB59A' : val >= 72 ? '#6BA8B2' : '#D2A86E'
                  : val <= 1.2 ? '#6EB59A' : val <= 2.5 ? '#D2A86E' : '#C97A82';
              return (
                <div key={g.id} style={{ display: 'grid', gridTemplateColumns: '115px 1fr 56px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {g.shortName}
                  </span>
                  <div style={{ height: 9, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(4, barPct)}%`, height: '100%', borderRadius: 99, background: color }} />
                  </div>
                  <span className="mono-num" style={{ textAlign: 'right', fontWeight: 700, color }}>
                    {resilienceTab === 'score' ? val.toFixed(1) : `${val.toFixed(2)}%`}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Built-in Corpora */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 12, background: 'var(--bg-well)', border: '1px solid var(--stroke)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#6EB59A', fontWeight: 600 }}>
              <BarChart2 size={12} />
              <span>By Writing Corpus</span>
            </div>
            {crossCorpusScores.map(({ id, name, metrics: cm }) => {
              const val = resilienceTab === 'score' ? cm.overallScore : cm.sfb;
              const maxScale = resilienceTab === 'score' ? 100 : Math.max(4, ...crossCorpusScores.map((x) => x.metrics.sfb));
              const barPct = Math.min(100, (val / maxScale) * 100);
              const color =
                resilienceTab === 'score'
                  ? val >= 84 ? '#6EB59A' : val >= 72 ? '#6BA8B2' : '#D2A86E'
                  : val <= 1.2 ? '#6EB59A' : val <= 2.5 ? '#D2A86E' : '#C97A82';
              return (
                <div key={id} style={{ display: 'grid', gridTemplateColumns: '115px 1fr 56px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {name.replace(/\s*\(.*\)/, '')}
                  </span>
                  <div style={{ height: 9, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(4, barPct)}%`, height: '100%', borderRadius: 99, background: color }} />
                  </div>
                  <span className="mono-num" style={{ textAlign: 'right', fontWeight: 700, color }}>
                    {resilienceTab === 'score' ? val.toFixed(1) : `${val.toFixed(2)}%`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const InspectorCharts = memo(InspectorChartsInner);
