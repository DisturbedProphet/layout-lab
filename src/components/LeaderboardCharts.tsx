import React, { memo, useMemo, useState } from 'react';
import { BarChart3, Layers } from 'lucide-react';
import { KeyboardLayout, LayoutMetrics } from '../engine/types';
import { GlassSegmented } from './FathomUI';

type DistMetricKey = 'overallScore' | 'sfb' | 'inwardRolls' | 'alternation' | 'homeRow' | 'keyEffort';

const DIST_METRICS: Record<
  DistMetricKey,
  { label: string; short: string; unit: string; lowerIsBetter: boolean; decimals: number }
> = {
  overallScore: { label: 'Overall Score', short: 'Score', unit: '', lowerIsBetter: false, decimals: 1 },
  sfb: { label: 'Same-Finger Bigrams', short: 'SFB %', unit: '%', lowerIsBetter: true, decimals: 2 },
  inwardRolls: { label: 'Inward Rolls', short: 'Rolls', unit: '%', lowerIsBetter: false, decimals: 1 },
  alternation: { label: 'Hand Alternation', short: 'Alt', unit: '%', lowerIsBetter: false, decimals: 1 },
  homeRow: { label: 'Home Row Usage', short: 'Home', unit: '%', lowerIsBetter: false, decimals: 1 },
  keyEffort: { label: 'Carpalx Effort', short: 'Effort', unit: '', lowerIsBetter: true, decimals: 2 },
};

const FAMILY_COLORS: Record<string, string> = {
  'Modern Roll': '#6EB59A',
  Alternation: '#6BA8B2',
  Transitional: '#8D94C7',
  Experimental: '#B889C4',
  Historic: '#C97A82',
  Generated: '#7399C6',
  Personalized: '#D2A86E',
};

const REFERENCE_PINS: { id: string; label: string; color: string }[] = [
  { id: 'qwerty', label: 'QWERTY', color: '#C97A82' },
  { id: 'colemak-dh', label: 'Colemak-DH', color: '#8D94C7' },
  { id: 'graphite', label: 'Graphite', color: '#6EB59A' },
];

interface LeaderboardChartsProps {
  layouts: KeyboardLayout[];
  metricsById: Map<string, LayoutMetrics>;
  onInspect: (id: string) => void;
}

const LeaderboardChartsInner: React.FC<LeaderboardChartsProps> = ({
  layouts,
  metricsById,
  onInspect,
}) => {
  const [metricKey, setMetricKey] = useState<DistMetricKey>('overallScore');
  const [hoverBin, setHoverBin] = useState<number | null>(null);
  const meta = DIST_METRICS[metricKey];

  const rows = useMemo(
    () =>
      layouts
        .map((layout) => {
          const metrics = metricsById.get(layout.id);
          return metrics ? { layout, metrics, val: metrics[metricKey] } : null;
        })
        .filter((r): r is NonNullable<typeof r> => Boolean(r)),
    [layouts, metricsById, metricKey]
  );

  // 1. Histogram bins (16 evenly spaced buckets)
  const histogram = useMemo(() => {
    if (rows.length === 0) return { bins: [], min: 0, max: 100, maxCount: 1, median: 0 };
    const vals = rows.map((r) => r.val).sort((a, b) => a - b);
    const min = vals[0];
    const max = vals[vals.length - 1];
    const span = Math.max(max - min, 0.01);
    const binCount = 16;
    const step = span / binCount;
    const bins = Array.from({ length: binCount }, (_, i) => ({
      idx: i,
      lo: min + i * step,
      hi: min + (i + 1) * step,
      items: [] as typeof rows,
    }));

    for (const r of rows) {
      const bi = Math.min(binCount - 1, Math.max(0, Math.floor((r.val - min) / step)));
      bins[bi].items.push(r);
    }
    const maxCount = Math.max(1, ...bins.map((b) => b.items.length));
    const median = vals[Math.floor(vals.length / 2)];
    return { bins, min, max, maxCount, median };
  }, [rows]);

  // Top champion + reference markers on histogram X axis
  const markers = useMemo(() => {
    const out: { id: string; label: string; val: number; color: string }[] = [];
    for (const ref of REFERENCE_PINS) {
      const m = metricsById.get(ref.id);
      if (m) out.push({ id: ref.id, label: ref.label, val: m[metricKey], color: ref.color });
    }
    if (rows.length > 0) {
      const best = [...rows].sort((a, b) => (meta.lowerIsBetter ? a.val - b.val : b.val - a.val))[0];
      if (best && !out.some((o) => o.id === best.layout.id)) {
        out.push({ id: best.layout.id, label: `#1 ${best.layout.name}`, val: best.val, color: '#D2A86E' });
      }
    }
    return out;
  }, [metricsById, rows, metricKey, meta.lowerIsBetter]);

  // 2. Family range / median statistics
  const familyStats = useMemo(() => {
    const groups = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = groups.get(r.layout.family) ?? [];
      list.push(r);
      groups.set(r.layout.family, list);
    }

    const out = Array.from(groups.entries()).map(([family, list]) => {
      const sorted = [...list].sort((a, b) => a.val - b.val);
      const min = sorted[0].val;
      const max = sorted[sorted.length - 1].val;
      const median = sorted[Math.floor(sorted.length / 2)].val;
      const q1 = sorted[Math.floor(sorted.length * 0.25)].val;
      const q3 = sorted[Math.floor(sorted.length * 0.75)].val;
      const bestItem = meta.lowerIsBetter ? sorted[0] : sorted[sorted.length - 1];
      return {
        family,
        count: list.length,
        min,
        q1,
        median,
        q3,
        max,
        bestLayout: bestItem.layout,
        bestVal: bestItem.val,
        color: FAMILY_COLORS[family] ?? '#87ABD6',
      };
    });

    out.sort((a, b) => (meta.lowerIsBetter ? a.median - b.median : b.median - a.median));
    return out;
  }, [rows, meta.lowerIsBetter]);

  const histW = 540;
  const histH = 210;
  const padL = 34;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const plotW = histW - padL - padR;
  const plotH = histH - padT - padB;

  const span = Math.max(histogram.max - histogram.min, 0.01);
  const sx = (v: number) => padL + ((v - histogram.min) / span) * plotW;

  const activeBin = hoverBin !== null ? histogram.bins[hoverBin] : null;

  return (
    <div className="grid-2">
      {/* CHART 1: Metric Distribution Histogram */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={15} style={{ color: '#7399C6' }} />
            <div>
              <div className="section-label">Database Distribution ({rows.length} Layouts)</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {meta.label} spread · Median{' '}
                <strong className="mono-num" style={{ color: '#fff' }}>
                  {histogram.median.toFixed(meta.decimals)}
                  {meta.unit}
                </strong>
              </div>
            </div>
          </div>

          <GlassSegmented
            value={metricKey}
            onChange={setMetricKey}
            options={(Object.keys(DIST_METRICS) as DistMetricKey[]).slice(0, 4).map((k) => ({
              value: k,
              label: DIST_METRICS[k].short,
            }))}
          />
        </div>

        <svg viewBox={`0 0 ${histW} ${histH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
          {/* Horizontal grid lines */}
          {[0, 0.5, 1].map((t) => {
            const y = padT + (1 - t) * plotH;
            const countTick = Math.round(t * histogram.maxCount);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={histW - padR} y2={y} stroke="rgba(186,206,232,0.08)" strokeDasharray="3 3" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={9.5} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
                  {countTick}
                </text>
              </g>
            );
          })}

          {/* Histogram bars */}
          {histogram.bins.map((bin, idx) => {
            const bw = plotW / histogram.bins.length;
            const x = padL + idx * bw + 1.5;
            const h = (bin.items.length / histogram.maxCount) * plotH;
            const y = padT + plotH - h;
            const isHover = hoverBin === idx;
            const frac = idx / Math.max(1, histogram.bins.length - 1);
            const goodFrac = meta.lowerIsBetter ? 1 - frac : frac;
            const fill = goodFrac > 0.68 ? '#6EB59A' : goodFrac > 0.35 ? '#7399C6' : '#C97A82';
            return (
              <g
                key={idx}
                style={{ cursor: bin.items.length > 0 ? 'pointer' : 'default' }}
                onMouseEnter={() => setHoverBin(idx)}
                onMouseLeave={() => setHoverBin(null)}
                onClick={() => {
                  if (bin.items.length > 0) onInspect(bin.items[0].layout.id);
                }}
              >
                <rect
                  x={x}
                  y={Math.max(padT, y)}
                  width={Math.max(2, bw - 3)}
                  height={Math.max(0, h)}
                  rx={3.5}
                  fill={fill}
                  fillOpacity={isHover ? 0.95 : 0.62}
                />
              </g>
            );
          })}

          {/* Reference benchmark vertical markers */}
          {markers.map((mk, idx) => {
            const x = Math.max(padL, Math.min(histW - padR, sx(mk.val)));
            const labelY = idx % 2 === 0 ? 11 : 21;
            const anchor = x > histW - 78 ? 'end' : x < padL + 55 ? 'start' : 'middle';
            return (
              <g key={mk.id} style={{ cursor: 'pointer' }} onClick={() => onInspect(mk.id)}>
                <line x1={x} y1={padT - 3} x2={x} y2={padT + plotH} stroke={mk.color} strokeWidth={1.6} strokeDasharray="3 2" />
                <circle cx={x} cy={padT - 3} r={3} fill={mk.color} />
                <text x={x} y={labelY} textAnchor={anchor} fontSize={9.5} fontWeight={600} fill={mk.color} fontFamily="var(--font-sans)">
                  {mk.label}
                </text>
              </g>
            );
          })}

          {/* X-axis ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const x = padL + t * plotW;
            const v = histogram.min + t * span;
            return (
              <text key={t} x={x} y={histH - 12} textAnchor="middle" fontSize={9.5} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
                {v.toFixed(meta.decimals)}
                {meta.unit}
              </text>
            );
          })}
        </svg>

        <div
          style={{
            minHeight: 20,
            paddingTop: 6,
            borderTop: '1px solid var(--stroke)',
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          {activeBin ? (
            <>
              <span className="mono-num">
                <strong style={{ color: '#fff' }}>{activeBin.items.length}</strong> layouts in{' '}
                {activeBin.lo.toFixed(meta.decimals)}–{activeBin.hi.toFixed(meta.decimals)}
                {meta.unit}
              </span>
              <span style={{ color: 'var(--text-tertiary)' }}>
                e.g. {activeBin.items.slice(0, 3).map((i) => i.layout.name).join(', ')}
              </span>
            </>
          ) : (
            <span>Hover any bucket to inspect layouts in that range · Click benchmark markers to open Inspector</span>
          )}
        </div>
      </div>

      {/* CHART 2: Family Performance Range (Min / IQR / Median / Max) */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={15} style={{ color: '#6EB59A' }} />
            <div>
              <div className="section-label">Layout Family Benchmarks ({meta.short})</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Thin bar = min–max · Thick box = middle 50% (IQR) · White dot = median
              </div>
            </div>
          </div>

          <select
            className="glass-select"
            style={{ fontSize: 11.5, padding: '4px 8px' }}
            value={metricKey}
            onChange={(e) => setMetricKey(e.target.value as DistMetricKey)}
            aria-label="Choose metric for distribution charts"
          >
            {(Object.keys(DIST_METRICS) as DistMetricKey[]).map((k) => (
              <option key={k} value={k}>
                {DIST_METRICS[k].label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 1, justifyContent: 'center' }}>
          {familyStats.map((fam) => {
            const pct = (v: number) => Math.max(0, Math.min(100, ((v - histogram.min) / span) * 100));
            const minP = pct(fam.min);
            const maxP = pct(fam.max);
            const q1P = pct(fam.q1);
            const q3P = pct(fam.q3);
            const medP = pct(fam.median);
            return (
              <div
                key={fam.family}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '112px 1fr 86px',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                }}
                onClick={() => onInspect(fam.bestLayout.id)}
                title={`Best in ${fam.family}: ${fam.bestLayout.name} (${fam.bestVal.toFixed(meta.decimals)}${meta.unit})`}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: fam.color, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {fam.family}
                  </div>
                  <div className="mono-num" style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>
                    n={fam.count} · ★ {fam.bestLayout.name.slice(0, 12)}
                  </div>
                </div>

                {/* Whisker + IQR box + Median dot */}
                <div style={{ position: 'relative', height: 22, display: 'flex', alignItems: 'center' }}>
                  <div style={{ position: 'absolute', left: 0, right: 0, height: 2, background: 'rgba(186,206,232,0.08)', borderRadius: 99 }} />
                  {/* Full range whisker */}
                  <div
                    style={{
                      position: 'absolute',
                      left: `${minP}%`,
                      width: `${Math.max(1.5, maxP - minP)}%`,
                      height: 3,
                      background: fam.color,
                      opacity: 0.42,
                      borderRadius: 99,
                    }}
                  />
                  {/* IQR box */}
                  <div
                    style={{
                      position: 'absolute',
                      left: `${q1P}%`,
                      width: `${Math.max(2.5, q3P - q1P)}%`,
                      height: 12,
                      background: fam.color,
                      opacity: 0.78,
                      borderRadius: 4,
                    }}
                  />
                  {/* Median dot */}
                  <div
                    style={{
                      position: 'absolute',
                      left: `calc(${medP}% - 4.5px)`,
                      width: 9,
                      height: 9,
                      borderRadius: 99,
                      background: '#E7EDF6',
                      border: `2px solid ${fam.color}`,
                    }}
                  />
                </div>

                <div className="mono-num" style={{ textAlign: 'right', fontSize: 11.5 }}>
                  <div style={{ fontWeight: 700, color: '#fff' }}>
                    {fam.median.toFixed(meta.decimals)}
                    {meta.unit}
                  </div>
                  <div style={{ fontSize: 9.5, color: 'var(--text-tertiary)' }}>
                    best {fam.bestVal.toFixed(meta.decimals)}
                    {meta.unit}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const LeaderboardCharts = memo(LeaderboardChartsInner);
