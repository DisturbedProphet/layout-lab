import React, { memo } from 'react';

const ConvergenceChartInner: React.FC<{
  history: { iter: number; best: number; current: number }[];
  height?: number;
}> = ({ history, height = 160 }) => {
  const width = 560;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 24;

  if (history.length < 2) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-tertiary)',
          fontSize: 12.5,
          borderRadius: 10,
          background: 'var(--bg-well)',
          border: '1px dashed var(--stroke-strong)',
        }}
      >
        Start the optimizer to observe live fitness convergence
      </div>
    );
  }

  const maxIter = Math.max(1, history[history.length - 1].iter);
  const allScores = history.flatMap((h) => [h.best, h.current]);
  const minScore = Math.floor(Math.min(...allScores) - 3);
  const maxScore = Math.ceil(Math.max(...allScores) + 2);
  const span = Math.max(1, maxScore - minScore);

  const sx = (iter: number) => padL + (iter / maxIter) * (width - padL - padR);
  const sy = (score: number) => padT + (1 - (score - minScore) / span) * (height - padT - padB);

  const bestPath = history
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${sx(h.iter).toFixed(1)} ${sy(h.best).toFixed(1)}`)
    .join(' ');
  const currPath = history
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${sx(h.iter).toFixed(1)} ${sy(h.current).toFixed(1)}`)
    .join(' ');
  const areaPath = `${bestPath} L ${sx(maxIter).toFixed(1)} ${(height - padB).toFixed(1)} L ${padL} ${(height - padB).toFixed(1)} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height, display: 'block' }}>
      <defs>
        <linearGradient id="conv-area" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#6EB59A" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#6BA8B2" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {[0, 0.5, 1].map((t) => {
        const y = padT + t * (height - padT - padB);
        const val = maxScore - t * span;
        return (
          <g key={t}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="rgba(186,206,232,0.09)" strokeDasharray="3 3" />
            <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
              {val.toFixed(0)}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill="url(#conv-area)" />
      <path d={currPath} fill="none" stroke="rgba(141, 148, 199, 0.48)" strokeWidth={1.3} />
      <path d={bestPath} fill="none" stroke="#6EB59A" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />

      <text x={padL} y={height - 5} fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
        0
      </text>
      <text x={width - padR} y={height - 5} textAnchor="end" fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
        {maxIter.toLocaleString()} evals
      </text>
    </svg>
  );
};

export const ConvergenceChart = memo(ConvergenceChartInner);
