import React, { memo, useState } from 'react';
import { ArrowLeftRight, BarChart3 } from 'lucide-react';
import { FingerId, KeyboardLayout, LayoutMetrics } from '../engine/types';
import { FINGER_SHORT, IDEAL_FINGER_LOAD } from '../engine/geometry';
import { GlassSegmented } from './FathomUI';

const SERIES_COLORS = ['#7399C6', '#D2A86E', '#6EB59A'];

interface CompareChartsProps {
  layouts: KeyboardLayout[];
  metricsList: LayoutMetrics[];
}

const DELTA_ROWS: {
  label: string;
  get: (m: LayoutMetrics) => number;
  higherIsBetter: boolean;
  scale: number; // typical significant spread for normalizing bar width
  fmtDelta: (d: number) => string;
}[] = [
  { label: 'Overall Score', get: (m) => m.overallScore, higherIsBetter: true, scale: 18, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)} pts` },
  { label: 'SFB Rate', get: (m) => m.sfb, higherIsBetter: false, scale: 2.2, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}%` },
  { label: 'Finger Speed (fSpeed)', get: (m) => m.fspeed, higherIsBetter: false, scale: 5.5, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}` },
  { label: 'Skipgrams (SFS-1)', get: (m) => m.sfs, higherIsBetter: false, scale: 3.5, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}%` },
  { label: 'Full Scissors', get: (m) => m.fullScissors, higherIsBetter: false, scale: 1.8, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}%` },
  { label: 'Lateral Stretch (LSB)', get: (m) => m.lsb, higherIsBetter: false, scale: 3.0, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}%` },
  { label: 'Bad Redirects', get: (m) => m.badRedirects, higherIsBetter: false, scale: 0.9, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}%` },
  { label: 'Inward Rolls', get: (m) => m.inwardRolls, higherIsBetter: true, scale: 10, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}%` },
  { label: 'Hand Alternation', get: (m) => m.alternation, higherIsBetter: true, scale: 10, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}%` },
  { label: 'Home Row Usage', get: (m) => m.homeRow, higherIsBetter: true, scale: 12, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)}%` },
  { label: 'Carpalx Key Effort', get: (m) => m.keyEffort, higherIsBetter: false, scale: 0.25, fmtDelta: (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}` },
];

const CompareChartsInner: React.FC<CompareChartsProps> = ({ layouts, metricsList }) => {
  const [fingerMode, setFingerMode] = useState<'usage' | 'fspeed'>('usage');

  if (layouts.length < 2 || metricsList.length < 2) return null;

  const layoutA = layouts[0];
  const layoutB = layouts[1];
  const metricsA = metricsList[0];
  const metricsB = metricsList[1];

  const maxFingerVal =
    fingerMode === 'usage'
      ? Math.max(24, ...IDEAL_FINGER_LOAD, ...metricsList.flatMap((m) => m.fingerUsage))
      : Math.max(2.0, ...metricsList.flatMap((m) => m.fspeedPerFinger));

  return (
    <div className="grid-2">
      {/* CHART 1: Diverging Delta Tug-of-War (Layout A vs Layout B) */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ArrowLeftRight size={15} style={{ color: '#7399C6' }} />
            <div>
              <div className="section-label">Head-to-Head Advantage (A vs B)</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Pulls left when <strong style={{ color: SERIES_COLORS[0] }}>{layoutA.name}</strong> wins · Pulls right when{' '}
                <strong style={{ color: SERIES_COLORS[1] }}>{layoutB.name}</strong> wins
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {DELTA_ROWS.map((row) => {
            const va = row.get(metricsA);
            const vb = row.get(metricsB);
            // Positive advantage = A is better; negative = B is better
            const rawDiffAminusB = va - vb;
            const advA = row.higherIsBetter ? rawDiffAminusB : -rawDiffAminusB;
            const norm = Math.max(-1, Math.min(1, advA / row.scale));
            const widthPct = Math.abs(norm) * 50;
            const aWins = advA > 1e-4;
            const bWins = advA < -1e-4;
            const winnerDeltaText = aWins
              ? row.fmtDelta(va - vb)
              : bWins
              ? row.fmtDelta(vb - va)
              : 'Tie';

            return (
              <div
                key={row.label}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '124px 1fr 68px',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 11.5,
                }}
              >
                <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {row.label}
                </span>

                {/* Diverging bar track */}
                <div
                  style={{
                    position: 'relative',
                    height: 12,
                    borderRadius: 99,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                    overflow: 'hidden',
                  }}
                >
                  {/* Center zero line */}
                  <div
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: 0,
                      bottom: 0,
                      width: 1,
                      background: 'rgba(231, 237, 246, 0.25)',
                    }}
                  />
                  {aWins && (
                    <div
                      style={{
                        position: 'absolute',
                        right: '50%',
                        top: 1,
                        bottom: 1,
                        width: `${Math.max(2, widthPct)}%`,
                        background: SERIES_COLORS[0],
                        borderRadius: '99px 0 0 99px',
                      }}
                    />
                  )}
                  {bWins && (
                    <div
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: 1,
                        bottom: 1,
                        width: `${Math.max(2, widthPct)}%`,
                        background: SERIES_COLORS[1],
                        borderRadius: '0 99px 99px 0',
                      }}
                    />
                  )}
                </div>

                <span
                  className="mono-num"
                  style={{
                    textAlign: 'right',
                    fontWeight: 700,
                    fontSize: 11,
                    color: aWins ? SERIES_COLORS[0] : bWins ? SERIES_COLORS[1] : 'var(--text-tertiary)',
                  }}
                >
                  {aWins ? `A ${winnerDeltaText}` : bWins ? `B ${winnerDeltaText}` : 'Tie'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* CHART 2: Grouped 8-Finger Comparison (A vs B vs C) */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={15} style={{ color: '#6EB59A' }} />
            <div>
              <div className="section-label">8-Finger Comparative Profile</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {fingerMode === 'usage'
                  ? 'Keystroke load % per finger (dashed line = anatomical ideal)'
                  : 'Oxeylyzer fSpeed strain per finger (lower = faster & calmer)'}
              </div>
            </div>
          </div>

          <GlassSegmented
            value={fingerMode}
            onChange={setFingerMode}
            options={[
              { value: 'usage', label: 'Load %' },
              { value: 'fspeed', label: 'fSpeed' },
            ]}
          />
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11.5 }}>
          {layouts.map((l, idx) => (
            <span key={`${l.id}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: SERIES_COLORS[idx], fontWeight: 600 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: SERIES_COLORS[idx] }} />
              {l.name}
            </span>
          ))}
        </div>

        {/* Grouped Bars */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr) 10px repeat(4, 1fr)',
            gap: 6,
            alignItems: 'end',
            height: 170,
            paddingTop: 10,
          }}
        >
          {([0, 1, 2, 3, -1, 4, 5, 6, 7] as number[]).map((f, idx) => {
            if (f === -1) {
              return (
                <div key={`mid-${idx}`} style={{ height: '100%', display: 'flex', justifyContent: 'center' }}>
                  <div style={{ width: 1, height: '84%', background: 'rgba(186,206,232,0.14)' }} />
                </div>
              );
            }
            const idealPct = fingerMode === 'usage' ? (IDEAL_FINGER_LOAD[f] / maxFingerVal) * 100 : null;
            return (
              <div key={f} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 5 }}>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: 132,
                    borderRadius: 7,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    gap: 3,
                    padding: '4px 4px 0',
                    overflow: 'hidden',
                  }}
                >
                  {metricsList.map((m, li) => {
                    const val = fingerMode === 'usage' ? m.fingerUsage[f] : m.fspeedPerFinger[f];
                    const hPct = Math.max(3, Math.min(100, (val / maxFingerVal) * 100));
                    return (
                      <div
                        key={li}
                        title={`${layouts[li].name} ${FINGER_SHORT[f as FingerId]}: ${val.toFixed(fingerMode === 'usage' ? 1 : 2)}${fingerMode === 'usage' ? '%' : ''}`}
                        style={{
                          flex: 1,
                          maxWidth: 13,
                          height: `${hPct}%`,
                          background: SERIES_COLORS[li],
                          opacity: 0.86,
                          borderRadius: '3px 3px 0 0',
                        }}
                      />
                    );
                  })}
                  {idealPct !== null && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 2,
                        right: 2,
                        bottom: `${Math.min(96, idealPct)}%`,
                        borderTop: '1.5px dashed rgba(231, 237, 246, 0.55)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </div>
                <span className="mono-num" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {FINGER_SHORT[f as FingerId]}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const CompareCharts = memo(CompareChartsInner);
