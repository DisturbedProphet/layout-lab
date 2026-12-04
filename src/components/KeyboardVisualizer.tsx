import React, { memo, useMemo, useState } from 'react';
import { GeometrySpec, LayoutMetrics } from '../engine/types';
import { FINGER_COLORS, FINGER_NAMES, FINGER_SHORT } from '../engine/geometry';
import { QWERTY_KEYS } from '../engine/layouts';

export type HeatmapMode = 'frequency' | 'effort' | 'fingers' | 'sfb';

interface KeyboardVisualizerProps {
  keys: string[];
  geometry: GeometrySpec;
  metrics?: LayoutMetrics;
  heatmapMode?: HeatmapMode;
  compact?: boolean;
  interactionMode?: 'none' | 'swap' | 'lock';
  selectedSlot?: number | null;
  lockedIndices?: number[];
  onKeyClick?: (slotIndex: number) => void;
  highlightedSlots?: number[];
  /** Trainer mode: next target key slot to press */
  targetSlot?: number | null;
  /** Trainer mode: brief flash feedback on most recently pressed slot */
  feedbackSlot?: { slot: number; ok: boolean } | null;
  /** Trainer mode: display physical QWERTY label in corner of each key */
  showQwertyLegend?: boolean;
}

function heatFill(t: number): string {
  // Subtle matte greyish-blue ramp: cool slate -> steel blue -> mist teal -> soft dusty rose
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.04) return '#1D2534';
  if (c < 0.35) {
    const k = (c - 0.04) / 0.31;
    const r = Math.round(31 + k * 25);
    const g = Math.round(41 + k * 42);
    const b = Math.round(58 + k * 54);
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (c < 0.7) {
    const k = (c - 0.35) / 0.35;
    const r = Math.round(56 + k * 46);
    const g = Math.round(83 + k * 48);
    const b = Math.round(112 + k * 52);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const k = (c - 0.7) / 0.3;
  const r = Math.round(102 + k * 66);
  const g = Math.round(131 - k * 27);
  const b = Math.round(164 - k * 44);
  return `rgb(${r}, ${g}, ${b})`;
}

function effortFill(effort: number): string {
  if (effort <= 1.05) return '#274440'; // matte sage-slate
  if (effort <= 1.55) return '#273D4D'; // matte steel-teal
  if (effort <= 2.2) return '#2B354D';  // matte slate-blue
  if (effort <= 2.9) return '#443C31';  // matte warm sand
  return '#4A2F36';                     // matte dusty rose
}

const KeyboardVisualizerInner: React.FC<KeyboardVisualizerProps> = ({
  keys,
  geometry,
  metrics,
  heatmapMode = 'frequency',
  compact = false,
  interactionMode = 'none',
  selectedSlot = null,
  lockedIndices = [],
  onKeyClick,
  highlightedSlots = [],
  targetSlot = null,
  feedbackSlot = null,
  showQwertyLegend = false,
}) => {
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const lockedSet = useMemo(() => new Set(lockedIndices), [lockedIndices]);
  const highlightSet = useMemo(() => new Set(highlightedSlots), [highlightedSlots]);

  // Fixed logical SVG coordinate space; SVG viewBox scales cleanly to 100% of ANY parent container!
  const unit = 60;
  const keyW = 53;
  const keyH = 53;
  const padX = 12;
  const padY = 12;

  const layoutGeom = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of geometry.slots) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.y > maxY) maxY = s.y;
    }
    const width = (maxX - minX) * unit + keyW + padX * 2;
    const height = (maxY - minY) * unit + keyH + padY * 2;
    const positions = geometry.slots.map((s) => ({
      x: padX + (s.x - minX) * unit,
      y: padY + (s.y - minY) * unit,
      cx: padX + (s.x - minX) * unit + keyW / 2,
      cy: padY + (s.y - minY) * unit + keyH / 2,
    }));
    return { width, height, positions };
  }, [geometry]);

  const maxHeat = useMemo(() => {
    if (!metrics) return 12;
    return Math.max(8, ...metrics.keyHeat);
  }, [metrics]);

  const maxSfb = useMemo(() => {
    if (!metrics) return 1.5;
    return Math.max(0.4, ...metrics.keySfbHeat);
  }, [metrics]);

  const hoveredInfo = hoveredSlot !== null ? geometry.slots[hoveredSlot] : null;
  const interactive = interactionMode !== 'none' && !!onKeyClick;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compact ? 4 : 10, width: '100%' }}>
      <div
        style={{
          width: '100%',
          maxWidth: compact ? 520 : 740,
          margin: '0 auto',
        }}
      >
        <svg
          viewBox={`0 0 ${layoutGeom.width} ${layoutGeom.height}`}
          style={{ width: '100%', height: 'auto', display: 'block', userSelect: 'none' }}
          role="img"
          aria-label="Keyboard layout visualization"
        >
          {/* Keys */}
          {geometry.slots.map((slot, idx) => {
            const pos = layoutGeom.positions[idx];
            const ch = keys[idx] ?? '';
            const freq = metrics?.keyHeat[idx] ?? 0;
            const sfbVal = metrics?.keySfbHeat[idx] ?? 0;
            const isSelected = selectedSlot === idx;
            const isLocked = lockedSet.has(idx);
            const isHighlighted = highlightSet.has(idx);
            const isTarget = targetSlot === idx;
            const isFeedback = feedbackSlot?.slot === idx;
            const isHoming = idx === 13 || idx === 16;

            let fill = '#1E2736';
            let stroke = 'rgba(186, 206, 232, 0.16)';
            let strokeWidth = 1.2;

            if (heatmapMode === 'frequency') {
              fill = metrics ? heatFill(freq / maxHeat) : '#1E2736';
            } else if (heatmapMode === 'effort') {
              fill = effortFill(slot.baseEffort);
            } else if (heatmapMode === 'fingers') {
              fill = '#1D2534';
              stroke = FINGER_COLORS[slot.finger];
              strokeWidth = 1.5;
            } else if (heatmapMode === 'sfb') {
              if (sfbVal > 0.03) {
                const k = Math.min(1, sfbVal / maxSfb);
                const r = Math.round(62 + k * 96);
                const g = Math.round(45 + k * 28);
                const b = Math.round(56 + k * 24);
                fill = `rgb(${r}, ${g}, ${b})`;
                stroke = 'rgba(201, 122, 130, 0.65)';
              } else {
                fill = '#1A222F';
              }
            }

            if (isTarget) {
              fill = '#3A5A7E';
              stroke = '#9AC1ED';
              strokeWidth = 2.6;
            }
            if (isFeedback) {
              fill = feedbackSlot.ok ? '#325E51' : '#693941';
              stroke = feedbackSlot.ok ? '#6EB59A' : '#C97A82';
              strokeWidth = 2.4;
            } else if (isSelected) {
              stroke = '#87ABD6';
              strokeWidth = 2.6;
            } else if (isLocked) {
              stroke = '#D2A86E';
              strokeWidth = 2.2;
            } else if (isHighlighted) {
              stroke = '#6EB59A';
              strokeWidth = 2.2;
            }

            return (
              <g
                key={idx}
                className={`kb-key-group ${interactive ? 'is-interactive' : ''}`}
                onClick={() => interactive && onKeyClick?.(idx)}
                onMouseEnter={() => !compact && setHoveredSlot(idx)}
                onMouseLeave={() => !compact && setHoveredSlot(null)}
              >
                {/* Keycap body */}
                <rect
                  className="kb-key-rect"
                  x={pos.x}
                  y={pos.y}
                  width={keyW}
                  height={keyH}
                  rx={10}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                />

                {/* Finger tint bar when in Fingers mode */}
                {heatmapMode === 'fingers' && (
                  <rect
                    x={pos.x + 8}
                    y={pos.y + 4}
                    width={keyW - 16}
                    height={3}
                    rx={1.5}
                    fill={FINGER_COLORS[slot.finger]}
                    fillOpacity={0.85}
                  />
                )}

                {/* Main Keycap Legend */}
                <text
                  x={pos.cx}
                  y={compact || !metrics ? pos.cy + 1 : pos.cy - 4}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#EDF2FA"
                  fontSize={compact ? 19 : 18.5}
                  fontWeight={600}
                  fontFamily="var(--font-display)"
                >
                  {ch.toUpperCase()}
                </text>

                {/* Sub-metric label */}
                {!compact && metrics && (
                  <text
                    x={pos.cx}
                    y={pos.cy + 14}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="rgba(216, 228, 244, 0.62)"
                    fontSize={9.5}
                    fontWeight={500}
                    fontFamily="var(--font-sans)"
                  >
                    {heatmapMode === 'effort'
                      ? slot.baseEffort.toFixed(1)
                      : heatmapMode === 'fingers'
                      ? FINGER_SHORT[slot.finger]
                      : heatmapMode === 'sfb'
                      ? sfbVal > 0.01
                        ? `${sfbVal.toFixed(2)}%`
                        : '—'
                      : `${freq.toFixed(1)}%`}
                  </text>
                )}

                {/* Optional physical QWERTY sub-legend (Trainer mode) */}
                {showQwertyLegend && (
                  <text
                    x={pos.x + 8}
                    y={pos.y + 11}
                    textAnchor="start"
                    dominantBaseline="central"
                    fill="rgba(165, 185, 212, 0.50)"
                    fontSize={9.5}
                    fontWeight={600}
                    fontFamily="var(--font-sans)"
                  >
                    {QWERTY_KEYS[idx].toUpperCase()}
                  </text>
                )}

                {/* Tactile homing nub */}
                {isHoming && (
                  <rect
                    x={pos.cx - 7}
                    y={pos.y + keyH - 5.5}
                    width={14}
                    height={2}
                    rx={1}
                    fill="rgba(220, 232, 248, 0.45)"
                  />
                )}

                {/* Lock dot indicator */}
                {isLocked && (
                  <g transform={`translate(${pos.x + keyW - 13}, ${pos.y + 4})`}>
                    <rect x={1.5} y={4.5} width={7} height={5.2} rx={1.2} fill="#D2A86E" />
                    <path
                      d="M3 4.5 V3.2 A2 2 0 0 1 7 3.2 V4.5"
                      fill="none"
                      stroke="#D2A86E"
                      strokeWidth={1.3}
                    />
                  </g>
                )}
              </g>
            );
          })}

          {/* SFB Collision Arcs Overlay */}
          {heatmapMode === 'sfb' && metrics && metrics.topSfbPairs.length > 0 && (
            <g style={{ pointerEvents: 'none' }}>
              {metrics.topSfbPairs.slice(0, 7).map((pair, idx) => {
                const p1 = layoutGeom.positions[pair.from];
                const p2 = layoutGeom.positions[pair.to];
                const mx = (p1.cx + p2.cx) / 2 + (p1.cy < p2.cy ? 14 : -14);
                const my = (p1.cy + p2.cy) / 2 - 12;
                const opacity = Math.max(0.38, Math.min(0.92, pair.percent / 0.85));
                const width = Math.max(1.8, Math.min(4.0, 1.5 + pair.percent * 2.2));
                return (
                  <g key={`${pair.seq}-${idx}`}>
                    <path
                      d={`M ${p1.cx} ${p1.cy} Q ${mx} ${my} ${p2.cx} ${p2.cy}`}
                      fill="none"
                      stroke="#C97A82"
                      strokeWidth={width}
                      strokeOpacity={opacity}
                      strokeLinecap="round"
                    />
                    <circle cx={p1.cx} cy={p1.cy} r={3.2} fill="#D2A86E" fillOpacity={opacity} />
                    <circle cx={p2.cx} cy={p2.cy} r={3.2} fill="#C97A82" fillOpacity={opacity} />
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {/* Hover / Interaction Status Bar */}
      {!compact && (
        <div
          style={{
            minHeight: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: 10,
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          {hoveredInfo && hoveredSlot !== null ? (
            <>
              <span>
                Key <strong className="mono-num" style={{ color: 'var(--text-primary)' }}>{keys[hoveredSlot].toUpperCase()}</strong>
              </span>
              <span>·</span>
              <span style={{ color: FINGER_COLORS[hoveredInfo.finger], fontWeight: 600 }}>
                {FINGER_NAMES[hoveredInfo.finger]}
              </span>
              <span>·</span>
              <span className="mono-num">Effort {hoveredInfo.baseEffort.toFixed(2)}</span>
              <span>·</span>
              <span className="mono-num">Travel {hoveredInfo.distanceFromHome.toFixed(2)}u</span>
              {metrics && (
                <>
                  <span>·</span>
                  <span className="mono-num">Freq {metrics.keyHeat[hoveredSlot].toFixed(2)}%</span>
                </>
              )}
            </>
          ) : interactionMode === 'swap' ? (
            <span>
              {selectedSlot !== null
                ? `Click a second key to swap with "${keys[selectedSlot].toUpperCase()}"`
                : 'Click any two keys to swap them live and measure ergonomic deltas'}
            </span>
          ) : interactionMode === 'lock' ? (
            <span>Click any key to lock or unlock its position during optimization ({lockedIndices.length} locked)</span>
          ) : (
            <span>Hover any key for finger assignment, anatomical effort &amp; corpus frequency</span>
          )}
        </div>
      )}
    </div>
  );
};

export const KeyboardVisualizer = memo(KeyboardVisualizerInner);
