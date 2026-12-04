import React, { memo, useState } from 'react';
import { FingerId } from '../engine/types';
import { FINGER_NAMES, FINGER_SHORT } from '../engine/geometry';

const FINGERS: FingerId[] = [0, 1, 2, 3, 4, 5, 6, 7];

const FingerMatrixInner: React.FC<{
  matrix: number[][];
}> = ({ matrix }) => {
  const [hoverCell, setHoverCell] = useState<{ from: FingerId; to: FingerId; pct: number } | null>(null);

  let maxVal = 2.0;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      if (matrix[i][j] > maxVal) maxVal = matrix[i][j];
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div className="section-label">8 × 8 Finger-to-Finger Transition Matrix</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
            Diagonal = same-finger hops (rose) · Same-hand off-diagonal = rolls (steel/teal) · Cross-hand quadrants = alternation (sage)
          </div>
        </div>
        <div className="mono-num" style={{ fontSize: 12, color: 'var(--text-primary)', minHeight: 18 }}>
          {hoverCell
            ? `${FINGER_NAMES[hoverCell.from]} → ${FINGER_NAMES[hoverCell.to]}: ${hoverCell.pct.toFixed(2)}%`
            : 'Hover any cell for exact bigram %'}
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '38px repeat(8, minmax(34px, 1fr))',
            gap: 4,
            minWidth: 340,
          }}
        >
          {/* Header row */}
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', alignSelf: 'end', textAlign: 'right', paddingRight: 4 }}>
            From\To
          </div>
          {FINGERS.map((f) => (
            <div
              key={`col-${f}`}
              className="mono-num"
              style={{
                textAlign: 'center',
                fontSize: 10.5,
                fontWeight: 600,
                color: 'var(--text-secondary)',
                paddingBottom: 2,
              }}
            >
              {FINGER_SHORT[f]}
            </div>
          ))}

          {/* Matrix rows */}
          {FINGERS.map((from) => (
            <React.Fragment key={`row-${from}`}>
              <div
                className="mono-num"
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  paddingRight: 6,
                }}
              >
                {FINGER_SHORT[from]}
              </div>
              {FINGERS.map((to) => {
                const val = matrix[from][to] ?? 0;
                const t = Math.min(1, val / maxVal);
                const sameFinger = from === to;
                const sameHand = (from < 4) === (to < 4);
                const isInward = sameHand && !sameFinger && (from < 4 ? to > from : to < from);

                let bg = 'var(--bg-well)';
                if (val > 0.04) {
                  if (sameFinger) {
                    bg = `rgba(201, 122, 130, ${(0.16 + t * 0.62).toFixed(2)})`;
                  } else if (!sameHand) {
                    bg = `rgba(110, 181, 154, ${(0.10 + t * 0.45).toFixed(2)})`;
                  } else if (isInward) {
                    bg = `rgba(107, 168, 178, ${(0.12 + t * 0.52).toFixed(2)})`;
                  } else {
                    bg = `rgba(115, 153, 198, ${(0.10 + t * 0.45).toFixed(2)})`;
                  }
                }

                return (
                  <div
                    key={`${from}-${to}`}
                    onMouseEnter={() => setHoverCell({ from, to, pct: val })}
                    onMouseLeave={() => setHoverCell(null)}
                    className="mono-num"
                    style={{
                      height: 30,
                      borderRadius: 6,
                      background: bg,
                      border: sameFinger
                        ? '1px solid rgba(201, 122, 130, 0.30)'
                        : '1px solid rgba(186, 206, 232, 0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      color: val >= 1.5 ? '#EEF3FA' : 'rgba(205, 218, 236, 0.65)',
                      cursor: 'default',
                    }}
                  >
                    {val >= 0.1 ? val.toFixed(1) : '·'}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};

export const FingerMatrix = memo(FingerMatrixInner);
