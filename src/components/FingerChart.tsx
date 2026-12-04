import React, { memo } from 'react';
import { FingerId } from '../engine/types';
import { FINGER_COLORS, FINGER_SHORT, IDEAL_FINGER_LOAD } from '../engine/geometry';

const FingerChartInner: React.FC<{
  usage: number[];
  leftHand: number;
  rightHand: number;
}> = ({ usage, leftHand, rightHand }) => {
  const maxVal = Math.max(24, ...usage, ...IDEAL_FINGER_LOAD);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
        <span style={{ color: 'var(--text-secondary)' }}>
          Left Hand <strong className="mono-num" style={{ color: '#6BA8B2' }}>{leftHand.toFixed(1)}%</strong>
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Dashed tick = anatomical ideal</span>
        <span style={{ color: 'var(--text-secondary)' }}>
          Right Hand <strong className="mono-num" style={{ color: '#6EB59A' }}>{rightHand.toFixed(1)}%</strong>
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr) 12px repeat(4, 1fr)',
          gap: 6,
          alignItems: 'end',
          height: 124,
          paddingTop: 12,
        }}
      >
        {([0, 1, 2, 3, -1, 4, 5, 6, 7] as number[]).map((f, idx) => {
          if (f === -1) {
            return (
              <div key={`sep-${idx}`} style={{ height: '100%', display: 'flex', justifyContent: 'center' }}>
                <div style={{ width: 1, height: '80%', background: 'rgba(186, 206, 232, 0.12)' }} />
              </div>
            );
          }

          const val = usage[f] ?? 0;
          const ideal = IDEAL_FINGER_LOAD[f];
          const barPct = (val / maxVal) * 100;
          const idealPct = (ideal / maxVal) * 100;
          const color = FINGER_COLORS[f as FingerId];

          return (
            <div
              key={f}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                height: '100%',
                justifyContent: 'flex-end',
                gap: 5,
              }}
            >
              <span className="mono-num" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                {val.toFixed(1)}%
              </span>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: 34,
                  height: 80,
                  borderRadius: 7,
                  background: 'var(--bg-well)',
                  border: '1px solid var(--stroke)',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'flex-end',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: `${Math.min(100, barPct)}%`,
                    background: color,
                    opacity: 0.78,
                    borderRadius: '5px 5px 0 0',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: 2,
                    right: 2,
                    bottom: `${Math.min(96, idealPct)}%`,
                    borderTop: '1.5px dashed rgba(231, 237, 246, 0.58)',
                    pointerEvents: 'none',
                  }}
                />
              </div>
              <span className="mono-num" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                {FINGER_SHORT[f as FingerId]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const FingerChart = memo(FingerChartInner);
