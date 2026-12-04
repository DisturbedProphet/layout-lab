import { FingerId, GeometrySpec, HandId, HardwareGeometryId, KeySlotGeometry } from './types';

export const FINGER_NAMES: Record<FingerId, string> = {
  0: 'L Pinky',
  1: 'L Ring',
  2: 'L Middle',
  3: 'L Index',
  4: 'R Index',
  5: 'R Middle',
  6: 'R Ring',
  7: 'R Pinky',
};

export const FINGER_SHORT: Record<FingerId, string> = {
  0: 'LP',
  1: 'LR',
  2: 'LM',
  3: 'LI',
  4: 'RI',
  5: 'RM',
  6: 'RR',
  7: 'RP',
};

export const FINGER_COLORS: Record<FingerId, string> = {
  0: '#C97A82', // Dusty Rose (L Pinky)
  1: '#8D94C7', // Slate Lavender (L Ring)
  2: '#6F95C4', // Steel Blue (L Middle)
  3: '#6BA8B2', // Mist Teal (L Index)
  4: '#6EB59A', // Matte Sage (R Index)
  5: '#6F95C4', // Steel Blue (R Middle)
  6: '#8D94C7', // Slate Lavender (R Ring)
  7: '#C97A82', // Dusty Rose (R Pinky)
};

/** Ideal anatomical workload distribution summing to 100% */
export const IDEAL_FINGER_LOAD = [6.8, 10.7, 15.0, 17.5, 17.5, 15.0, 10.7, 6.8];

/** Anatomical finger speed/strength divisor (higher = faster/stronger) */
export const FINGER_STRENGTH = [0.60, 0.80, 1.00, 1.05, 1.05, 1.00, 0.80, 0.60];

// Standard 3x10 finger assignment
const STANDARD_FINGERS: FingerId[] = [
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
];

// ANSI Angle-Mod: bottom-left keys Z X C V B shift left by one finger (LP hits X, LR hits C, LM hits V, LI hits B, Z is stretched or outer)
// In 30-key representation: col 0=LP(outer), col 1=LP, col 2=LR, col 3=LM, col 4=LI
const ANGLE_MOD_FINGERS: FingerId[] = [
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7, // physical coordinates adjust reach for angle-mod!
];

// Actually in true Angle-Mod, on ANSI row-stagger, the left bottom row is shifted +0.5u right,
// so curling fingers naturally aligns LP->col0/1, LR->col1/2, LM->col2/3, LI->col3/4:
// Specifically: col 0 = L Ring? No: Angle mod shifts Z(20)->L Pinky? Wait: standard angle-mod:
// Bottom row ANSI: Z(20) X(21) C(22) V(23) B(24):
// Angle-mod assigns: 20(Z)->LP, 21(X)->LR, 22(C)->LM, 23(V)->LI, 24(B)->LI (curled)!
// Wait: normally 20=LP, 21=LR, 22=LM, 23=LI, 24=LI already!
// What angle-mod ACTUALLY changes on an ISO/ANSI board is moving Z to the middle (between V and B) or shifting the bottom-left block LEFT by 1 key so fingers curl along the ANSI stagger:
// Standard ANSI bottom-left: col0=LP(0.5u right!), col1=LR(0.5u right!), col2=LM(0.5u right!), col3=LI(0.5u right!), col4=LI(1.5u right!).
// With Angle-Mod fingering on ANSI:
// col 0 (Z, x=0.5) -> L Ring? No, L Pinky sits at x=0, reaches 0.5; in Angle-Mod:
// Left hand angles slightly so: LP curls down-right to Z(x=0.5), LR to X(x=1.5), LM to C(x=2.5), LI to V(x=3.5) and B(x=4.5) — Wait: the ergonomic angle-mod swaps finger assignment to:
// Col 0 (x=0.5) = L Ring? No! Standard Colemak-DH Angle-Mod is:
// Home row: A(0) R(1) S(2) T(3) G(4)
// Bottom:   X(0.5) C(1.5) D(2.5) V(3.5) Z(4.5)  <-- X hit by LP, C by LR, D by LM, V by LI, Z by LI...
// Wait: on ANSI, home row is x = 0, 1, 2, 3, 4; bottom row is x = 0.5, 1.5, 2.5, 3.5, 4.5.
// Because your left wrist approaches from bottom-left, curling straight down from A(0) goes to x = -0.25 (left Shift!), from R(1) goes to Z(0.5), from S(2) goes to X(1.5), from T(3) goes to C(2.5), and V(3.5) is LI!
// YES! That's the exact biomechanical Angle-Mod:
// Bottom left row: 20(x=0.5) = LR(1), 21(x=1.5) = LM(2), 22(x=2.5) = LI(3), 23(x=3.5) = LI(3), 24(x=4.5) = LI(3) (hard reach) OR LP takes 20?
// In DreymaR's Angle-Mod: Left Pinky stays on Left Shift/ISO-key, LR takes col 0 (Z-slot), LM takes col 1 (X-slot), LI takes col 2 (C-slot) & col 3 (V-slot), and col 4 (B-slot) is LI outer stretch.
const TRUE_ANGLE_MOD_FINGERS: FingerId[] = [
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
  0, 1, 2, 3, 3, 4, 4, 5, 6, 7,
  1, 2, 3, 3, 3, 4, 4, 5, 6, 7,
];

// Calibrated Carpalx + Oxeylyzer base effort maps (3 rows x 10 cols, lower = easier)
const EFFORT_ANSI: number[] = [
  3.2, 2.0, 1.6, 1.8, 3.0,   3.2, 1.8, 1.6, 2.0, 3.2,
  1.4, 1.0, 0.85, 0.8, 2.2,  2.2, 0.8, 0.85, 1.0, 1.4,
  3.5, 2.8, 2.4, 2.1, 3.8,   2.8, 1.9, 2.1, 2.6, 3.6,
];

const EFFORT_ANGLE: number[] = [
  3.2, 2.0, 1.6, 1.8, 3.0,   3.2, 1.8, 1.6, 2.0, 3.2,
  1.4, 1.0, 0.85, 0.8, 2.2,  2.2, 0.8, 0.85, 1.0, 1.4,
  2.4, 1.8, 1.7, 2.1, 3.7,   2.8, 1.9, 2.1, 2.6, 3.6,
];

const EFFORT_ORTHO: number[] = [
  2.8, 1.9, 1.5, 1.6, 2.7,   2.7, 1.6, 1.5, 1.9, 2.8,
  1.3, 0.95, 0.8, 0.75, 2.0, 2.0, 0.75, 0.8, 0.95, 1.3,
  3.0, 2.4, 2.0, 1.8, 2.9,   2.9, 1.8, 2.0, 2.4, 3.0,
];

const EFFORT_COLSTAG: number[] = [
  2.3, 1.7, 1.4, 1.5, 2.4,   2.4, 1.5, 1.4, 1.7, 2.3,
  1.15, 0.9, 0.78, 0.75, 1.85, 1.85, 0.75, 0.78, 0.9, 1.15,
  2.5, 2.1, 1.8, 1.65, 2.6,  2.6, 1.65, 1.8, 2.1, 2.5,
];

// Home slot indices for each finger (0..7)
const HOME_SLOT_BY_FINGER: Record<FingerId, number> = {
  0: 10,
  1: 11,
  2: 12,
  3: 13,
  4: 16,
  5: 17,
  6: 18,
  7: 19,
};

function computeCoordinates(id: HardwareGeometryId, row: 0 | 1 | 2, col: number): { x: number; y: number } {
  if (id === 'ansi' || id === 'ansi-angle') {
    const rowXOffset = row === 0 ? -0.25 : row === 1 ? 0 : 0.5;
    return { x: col + rowXOffset, y: row };
  }
  if (id === 'ortho') {
    const splitGap = col >= 5 ? 0.5 : 0;
    return { x: col + splitGap, y: row };
  }
  // Column-staggered split (Corne / Voyager / Ferris style)
  const splitGap = col >= 5 ? 1.4 : 0;
  // Vertical stagger matching natural finger lengths (negative y = higher up)
  const colYOffset = [0.45, 0.12, -0.15, 0.0, 0.12, 0.12, 0.0, -0.15, 0.12, 0.45][col];
  return { x: col + splitGap, y: row + colYOffset };
}

function buildGeometry(
  id: HardwareGeometryId,
  name: string,
  shortName: string,
  description: string,
  fingers: FingerId[],
  effortMap: number[]
): GeometrySpec {
  const rawCoords = Array.from({ length: 30 }, (_, idx) => {
    const row = Math.floor(idx / 10) as 0 | 1 | 2;
    const col = idx % 10;
    return computeCoordinates(id, row, col);
  });

  const slots: KeySlotGeometry[] = rawCoords.map((coord, idx) => {
    const row = Math.floor(idx / 10) as 0 | 1 | 2;
    const col = idx % 10;
    const finger = fingers[idx];
    const hand: HandId = finger < 4 ? 0 : 1;
    const homeIdx = HOME_SLOT_BY_FINGER[finger];
    const homeCoord = rawCoords[homeIdx];
    const dx = coord.x - homeCoord.x;
    const dy = coord.y - homeCoord.y;
    const dist = Math.hypot(dx, dy);
    return {
      index: idx,
      row,
      col,
      x: coord.x,
      y: coord.y,
      finger,
      hand,
      isHome: idx === homeIdx,
      isCenterCol: col === 4 || col === 5,
      baseEffort: effortMap[idx],
      distanceFromHome: dist,
    };
  });

  const distTable = new Float32Array(900);
  const sfbTable = new Uint8Array(900);
  const fullScissorTable = new Uint8Array(900);
  const halfScissorTable = new Uint8Array(900);
  const lsbTable = new Uint8Array(900);
  const inRollTable = new Uint8Array(900);
  const outRollTable = new Uint8Array(900);

  // Relative anatomical finger lengths: pinky(0) < ring(1) < middle(2) > index(1.2)
  const fingerLen = (f: FingerId) => {
    const rank = f < 4 ? f : 7 - f; // 0=pinky, 1=ring, 2=middle, 3=index
    return [0, 1.0, 1.45, 1.15][rank];
  };

  for (let i = 0; i < 30; i++) {
    const a = slots[i];
    for (let j = 0; j < 30; j++) {
      const b = slots[j];
      const cell = i * 30 + j;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      distTable[cell] = dist;

      if (i === j) continue;

      if (a.finger === b.finger) {
        sfbTable[cell] = 1;
        continue;
      }

      if (a.hand !== b.hand) continue;

      // Same-hand, different fingers
      const fingerDiff = Math.abs(a.finger - b.finger);
      const rowDiff = Math.abs(a.row - b.row);

      // Roll direction: inward moves closer to center (left hand: finger increases; right hand: finger decreases)
      const isInward = a.hand === 0 ? b.finger > a.finger : b.finger < a.finger;
      if (isInward) {
        inRollTable[cell] = 1;
      } else {
        outRollTable[cell] = 1;
      }

      // Full Scissor: adjacent (or ring-pinky / middle-ring / index-middle) spanning 2 rows (top <-> bottom)
      if (fingerDiff === 1 && rowDiff === 2) {
        fullScissorTable[cell] = 1;
      } else if (fingerDiff === 2 && rowDiff === 2) {
        // Pinky-middle 2-row stretch is also a noticeable scissor (especially when pinky is on top & middle on bottom)
        const pinkyUpper = ((a.finger === 0 || a.finger === 7) && a.row === 0 && b.row === 2) ||
          ((b.finger === 0 || b.finger === 7) && b.row === 0 && a.row === 2);
        if (pinkyUpper) fullScissorTable[cell] = 1;
      }

      // Half Scissor: 1-row separation where shorter finger is ABOVE longer finger (awkward tendon opposition)
      // On row-stagger/ortho: row 0 is top, row 2 is bottom.
      if (fingerDiff === 1 && rowDiff === 1) {
        const lenA = fingerLen(a.finger);
        const lenB = fingerLen(b.finger);
        const shorterAboveLonger = (lenA < lenB && a.row < b.row) || (lenB < lenA && b.row < a.row);
        // Especially penalize ring/pinky and middle/ring half-scissors
        const involvesOuter = a.finger === 0 || b.finger === 0 || a.finger === 7 || b.finger === 7 ||
          a.finger === 1 || b.finger === 1 || a.finger === 6 || b.finger === 6;
        if (shorterAboveLonger && involvesOuter) {
          halfScissorTable[cell] = 1;
        }
      }

      // LSB (Lateral Stretch Bigram): index stretches to center column while adjacent middle/ring hits home/outer col
      const involvesCenter = a.isCenterCol || b.isCenterCol;
      if (involvesCenter) {
        const isAdjacentFinger = fingerDiff === 1;
        const horizSpan = Math.abs(a.x - b.x);
        if (isAdjacentFinger && horizSpan >= 1.85) {
          lsbTable[cell] = 1;
        } else if (fingerDiff === 2 && horizSpan >= 2.85) {
          lsbTable[cell] = 1;
        }
      }
    }
  }

  return {
    id,
    name,
    shortName,
    description,
    slots,
    distTable,
    sfbTable,
    fullScissorTable,
    halfScissorTable,
    lsbTable,
    inRollTable,
    outRollTable,
  };
}

export const GEOMETRIES: Record<HardwareGeometryId, GeometrySpec> = {
  ansi: buildGeometry(
    'ansi',
    'ANSI Row-Stagger',
    'ANSI',
    'Standard staggered laptop & desktop keyboards with classic fingering.',
    STANDARD_FINGERS,
    EFFORT_ANSI
  ),
  'ansi-angle': buildGeometry(
    'ansi-angle',
    'ANSI Angle-Mod',
    'Angle-Mod',
    'Standard ANSI board with ergonomic left-bottom curl fingering (eliminates wrist twist).',
    TRUE_ANGLE_MOD_FINGERS,
    EFFORT_ANGLE
  ),
  ortho: buildGeometry(
    'ortho',
    'Ortholinear Grid',
    'Ortho',
    'Uniform 1u vertical grid (Planck, Preonic, ID75) eliminating diagonal row skew.',
    STANDARD_FINGERS,
    EFFORT_ORTHO
  ),
  colstag: buildGeometry(
    'colstag',
    'Column-Stagger Split',
    'ColStag Split',
    'Ergonomic split keyboard (Corne, Voyager, Glove80) matched to natural finger lengths.',
    STANDARD_FINGERS,
    EFFORT_COLSTAG
  ),
};

export const GEOMETRY_LIST: GeometrySpec[] = [
  GEOMETRIES.colstag,
  GEOMETRIES.ansi,
  GEOMETRIES['ansi-angle'],
  GEOMETRIES.ortho,
];
