import {
  BiometricTypingProfile,
  FingerId,
  GeometrySpec,
  KeyboardLayout,
  KeystrokeSample,
  MetricWeights,
} from './types';
import { DEFAULT_WEIGHTS } from './analyzer';
import { FINGER_NAMES } from './geometry';

export interface DiagnosticPassage {
  id: string;
  title: string;
  focus: string;
  text: string;
}

/**
 * Biometric passages deliberately packed with balanced finger loads, SFB probes (ed, de, rt, un, lo, my),
 * inward/outward rolls, alternations, scissors (cr, br, nu, ex), and pinky reaches (p, q, a, z, ;).
 */
export const DIAGNOSTIC_PASSAGES: DiagnosticPassage[] = [
  {
    id: 'balanced-flow',
    title: 'Balanced Cadence & Finger Probe',
    focus: 'Tests all 8 fingers, rolls, alternations, and common SFB traps.',
    text: 'the quiet morning light drifted across the desk while amber glass prisms cast soft violet ripples on the wall. people rarely notice how much physical effort hides inside everyday words like needed, decided, expected, follow, minimum, and number until their fingers slow down.',
  },
  {
    id: 'code-rhythm',
    title: 'Developer & Punctuation Rhythm',
    focus: 'Tests camelCase alternation, pinky punctuation, and center-column reaches.',
    text: 'const profile = analyzeKeystrokes(events, geometry); if (profile.accuracy > 0.94 && profile.rolloverRatio > 0.22) { return synthesizeLayout(profile.fingerMultipliers, weights); }',
  },
  {
    id: 'outer-digits',
    title: 'Pinky, Ring & Scissor Stress Test',
    focus: 'Probes outer-column dexterity, vertical row jumps, and ring-pinky independence.',
    text: 'puzzled explorers quickly sketched crisp topographic maps, placing alpine plazas beside quiet azure lagoons while tracking every sharp quartz ridge and breezy valley path.',
  },
];

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export interface BiometricProfileOptions {
  label?: string;
  source?: 'measured' | 'typeracer' | 'simulated';
  wpmOverride?: number;
}

export function buildBiometricProfile(
  samples: KeystrokeSample[],
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  personalText?: string,
  options?: BiometricProfileOptions
): BiometricTypingProfile {
  // Accuracy and per-finger error rates use ALL typed keystrokes (not pause-filtered!),
  // while timing outlier filters apply strictly to latency/IKI distributions.
  const totalTyped = Math.max(samples.length, 1);
  const correctCount = samples.filter((s) => s.correct).length;
  const accuracy = (correctCount / totalTyped) * 100;

  const valid = samples.filter((s) => s.flightMs === null || (s.flightMs > 20 && s.flightMs < 1600));

  // Compute WPM over active typing duration
  const firstAt = valid[0]?.downAt ?? samples[0]?.downAt ?? 0;
  const lastAt = valid[valid.length - 1]?.downAt ?? samples[samples.length - 1]?.downAt ?? 1000;
  const elapsedMin = Math.max((lastAt - firstAt) / 60000, 0.05);
  const wpm = options?.wpmOverride ?? Math.round(correctCount / 5 / elapsedMin);

  const fingerFlights: number[][] = Array.from({ length: 8 }, () => []);
  const fingerDwells: number[][] = Array.from({ length: 8 }, () => []);
  const fingerTotals = new Array<number>(8).fill(0);
  const fingerErrors = new Array<number>(8).fill(0);

  for (const s of samples) {
    if (s.finger !== null) {
      fingerTotals[s.finger]++;
      if (!s.correct) fingerErrors[s.finger]++;
    }
  }

  const sfbTimes: number[] = [];
  const inRollTimes: number[] = [];
  const outRollTimes: number[] = [];
  const altTimes: number[] = [];
  const rowJumpTimes: number[] = [];
  const scissorTimes: number[] = [];

  let overlapCount = 0;
  let overlapEligible = 0;

  for (const s of valid) {
    if (s.finger !== null) {
      if (s.dwellMs > 10 && s.dwellMs < 500) {
        fingerDwells[s.finger].push(s.dwellMs);
      }
      if (s.flightMs !== null && s.flightMs > 25 && s.flightMs < 1200) {
        fingerFlights[s.finger].push(s.flightMs);
      }
    }

    if (s.overlapMs !== null) {
      overlapEligible++;
      if (s.overlapMs > 4) overlapCount++;
    }

    if (s.flightMs !== null && s.flightMs > 25 && s.flightMs < 1200 && s.slotIndex !== null && s.prevSlotIndex !== null) {
      const cell = s.prevSlotIndex * 30 + s.slotIndex;
      const a = geometry.slots[s.prevSlotIndex];
      const b = geometry.slots[s.slotIndex];
      if (geometry.sfbTable[cell]) {
        sfbTimes.push(s.flightMs);
      } else if (geometry.fullScissorTable[cell] || geometry.halfScissorTable[cell]) {
        scissorTimes.push(s.flightMs);
      } else if (a.hand !== b.hand) {
        altTimes.push(s.flightMs);
      } else if (geometry.inRollTable[cell]) {
        inRollTimes.push(s.flightMs);
      } else if (geometry.outRollTable[cell]) {
        outRollTimes.push(s.flightMs);
      }

      if (Math.abs(a.row - b.row) >= 1) {
        rowJumpTimes.push(s.flightMs);
      }
    }
  }

  const allFlights = valid
    .map((s) => s.flightMs)
    .filter((v): v is number => v !== null && v > 25 && v < 1200);
  const globalMedianIki = median(allFlights, 155);

  const fingerLatencyMs = fingerFlights.map((arr, f) => {
    const defaultPrior = f === 0 || f === 7 ? globalMedianIki * 1.18 : f === 1 || f === 6 ? globalMedianIki * 1.06 : globalMedianIki * 0.94;
    return Math.round(median(arr, defaultPrior));
  });

  const fingerDwellMs = fingerDwells.map((arr) => Math.round(median(arr, 82)));

  const fingerErrorRate = fingerTotals.map((tot, f) => (tot > 0 ? fingerErrors[f] / tot : 0.02));

  // Derive personalized finger penalty multipliers (higher multiplier -> optimizer avoids putting frequent letters on that finger)
  const avgLat = fingerLatencyMs.reduce((a, b) => a + b, 0) / 8;
  const fingerMultipliers = fingerLatencyMs.map((lat, f) => {
    const speedRatio = lat / Math.max(avgLat, 60);
    const errPenalty = fingerErrorRate[f] * 3.2;
    return Number(clamp(speedRatio + errPenalty, 0.72, 2.15).toFixed(2));
  });

  const sfbMs = Math.round(median(sfbTimes, globalMedianIki * 1.38));
  const inwardRollMs = Math.round(median(inRollTimes, globalMedianIki * 0.88));
  const outwardRollMs = Math.round(median(outRollTimes, globalMedianIki * 1.04));
  const alternationMs = Math.round(median(altTimes, globalMedianIki * 0.92));
  const rowJumpMs = Math.round(median(rowJumpTimes, globalMedianIki * 1.10));
  const scissorMs = Math.round(median(scissorTimes, globalMedianIki * 1.28));

  const rolloverRatio = overlapEligible > 0 ? overlapCount / overlapEligible : 0.25;

  // Roll affinity: >0 if user is faster on inward rolls than alternations (and rolls overlap), <0 if faster alternating
  const rollAdvantage = (alternationMs - inwardRollMs) / Math.max(globalMedianIki, 80);
  const rollAffinity = clamp(rollAdvantage * 2.2 + (rolloverRatio - 0.25) * 0.9, -1, 1);

  // Hand dominance: compare left vs right average latency
  const leftAvg = (fingerLatencyMs[0] + fingerLatencyMs[1] + fingerLatencyMs[2] + fingerLatencyMs[3]) / 4;
  const rightAvg = (fingerLatencyMs[4] + fingerLatencyMs[5] + fingerLatencyMs[6] + fingerLatencyMs[7]) / 4;
  // Positive = right hand faster (lower latency); Negative = left hand faster
  const handDominance = clamp((leftAvg - rightAvg) / Math.max(globalMedianIki, 80) * 2.5, -1, 1);

  // Rank weakest & strongest fingers
  const fingerRank = ([0, 1, 2, 3, 4, 5, 6, 7] as FingerId[]).sort(
    (a, b) => fingerMultipliers[b] - fingerMultipliers[a]
  );
  const weakestFingers = fingerRank.slice(0, 2);
  const strongestFingers = fingerRank.slice(-2).reverse();

  const { archetype, summary } = classifyArchetype(rollAffinity, rolloverRatio, handDominance, weakestFingers, sfbMs, globalMedianIki);

  return {
    id: `profile-${Date.now()}`,
    label: options?.label ?? `Measured Session (${layout.name})`,
    createdAt: Date.now(),
    source: options?.source ?? 'measured',
    wpm,
    accuracy: Number(accuracy.toFixed(1)),
    sampleCount: valid.length,
    archetype,
    archetypeSummary: summary,
    fingerLatencyMs,
    fingerDwellMs,
    fingerErrorRate,
    fingerMultipliers,
    sfbMs,
    inwardRollMs,
    outwardRollMs,
    alternationMs,
    rowJumpMs,
    scissorMs,
    rolloverRatio: Number(rolloverRatio.toFixed(2)),
    rollAffinity: Number(rollAffinity.toFixed(2)),
    handDominance: Number(handDominance.toFixed(2)),
    weakestFingers,
    strongestFingers,
    personalText,
  };
}

function classifyArchetype(
  rollAffinity: number,
  rolloverRatio: number,
  handDominance: number,
  weakestFingers: FingerId[],
  sfbMs: number,
  medianIki: number
): { archetype: string; summary: string } {
  const weakPinky = weakestFingers.some((f) => f === 0 || f === 7);
  if (rollAffinity > 0.3 && rolloverRatio > 0.32) {
    return {
      archetype: 'Chorded Fluid Roller',
      summary:
        'You naturally overlap consecutive same-hand keystrokes like piano chords. Your ideal layout maximizes cascading inward rolls and keeps redirects near zero.',
    };
  }
  if (rollAffinity < -0.25) {
    return {
      archetype: 'Metronomic Alternator',
      summary:
        'Your fastest, cleanest cadence happens when bouncing crisply between left and right hands. Your ideal layout cleanly separates vowels and high-frequency consonants across opposing hands.',
    };
  }
  if (weakPinky && sfbMs > medianIki * 1.32) {
    return {
      archetype: 'Center-Weighted Tactician',
      summary:
        'Your index and middle fingers carry far higher speed and accuracy than your outer pinkies. Your optimal layout aggressively shields outer columns and eliminates same-finger hops.',
    };
  }
  if (Math.abs(handDominance) > 0.32) {
    const fastSide = handDominance > 0 ? 'right' : 'left';
    return {
      archetype: `${fastSide === 'right' ? 'Right' : 'Left'}-Lead Dynamic Typist`,
      summary: `Your ${fastSide} hand reacts noticeably faster with lower variance. Shifting subtle roll-heavy clusters toward your ${fastSide} hand while keeping overall load balanced unlocks effortless speed.`,
    };
  }
  return {
    archetype: 'Balanced Cadence Hybrid',
    summary:
      'You transition smoothly between both inward rolls and left-right alternation. A modern hybrid layout with sub-1% SFB, balanced home-row density, and low scissors fits you naturally.',
  };
}

/**
 * Converts a BiometricTypingProfile into a tailored MetricWeights objective function
 * for the Layout Forge optimizer.
 */
export function synthesizePersonalizedWeights(
  profile: BiometricTypingProfile,
  base: MetricWeights = DEFAULT_WEIGHTS
): { weights: MetricWeights; rationales: string[] } {
  const w: MetricWeights = {
    ...base,
    fingerMultipliers: [...profile.fingerMultipliers],
  };
  const rationales: string[] = [];

  // 1. SFB sensitivity based on measured SFB slowdown
  const avgFast = Math.min(profile.inwardRollMs, profile.alternationMs);
  const sfbRatio = profile.sfbMs / Math.max(avgFast, 60);
  if (sfbRatio > 1.45) {
    w.sfb = Number((base.sfb * 1.38).toFixed(2));
    w.sfs = Number((base.sfs * 1.25).toFixed(2));
    rationales.push(
      `Boosted SFB penalty (+38%) because your same-finger transitions (${profile.sfbMs}ms) are ${Math.round((sfbRatio - 1) * 100)}% slower than your best flow.`
    );
  } else {
    w.sfb = Number((base.sfb * 1.1).toFixed(2));
  }

  // 2. Roll vs Alternation preference
  if (profile.rollAffinity > 0.2) {
    const boost = 1 + profile.rollAffinity * 0.95;
    w.inwardRolls = Number((base.inwardRolls * boost).toFixed(2));
    w.badRedirects = Number((base.badRedirects * 1.32).toFixed(2));
    w.alternation = Number((base.alternation * 0.75).toFixed(2));
    rationales.push(
      `Amplified inward roll reward (${profile.inwardRollMs}ms avg) & strict bad-redirect shielding to match your natural rolling cadence.`
    );
  } else if (profile.rollAffinity < -0.2) {
    const boost = 1 + Math.abs(profile.rollAffinity) * 1.2;
    w.alternation = Number((base.alternation * boost).toFixed(2));
    w.inwardRolls = Number((base.inwardRolls * 0.78).toFixed(2));
    rationales.push(
      `Prioritized hand alternation (${profile.alternationMs}ms avg) over dense same-hand clusters to match your crisp left-right rhythm.`
    );
  } else {
    rationales.push(
      `Maintained balanced roll-to-alternation weighting (${profile.inwardRollMs}ms roll vs ${profile.alternationMs}ms alt).`
    );
  }

  // 3. Pinky & Weak-Finger Protection
  const pinkyMax = Math.max(profile.fingerMultipliers[0], profile.fingerMultipliers[7]);
  if (pinkyMax > 1.22) {
    w.pinkyOffHome = Number((base.pinkyOffHome * (1 + (pinkyMax - 1) * 1.35)).toFixed(2));
    rationales.push(
      `Shielded ${profile.weakestFingers.map((f) => FINGER_NAMES[f]).join(' & ')} with elevated off-home & effort multipliers (${pinkyMax.toFixed(2)}×).`
    );
  }

  // 4. Scissor & row jump sensitivity
  if (profile.scissorMs > avgFast * 1.38) {
    w.fullScissors = Number((base.fullScissors * 1.35).toFixed(2));
    w.halfScissors = Number((base.halfScissors * 1.3).toFixed(2));
    rationales.push(
      `Increased vertical scissor penalties after detecting ${profile.scissorMs}ms latency spikes on opposing-row transitions.`
    );
  }

  if (profile.rowJumpMs > avgFast * 1.22) {
    w.homeRow = Number((base.homeRow * 1.35).toFixed(2));
    w.travel = Number((base.travel * 1.25).toFixed(2));
    rationales.push(
      `Prioritized tighter home-row residency & reduced vertical travel (${profile.rowJumpMs}ms on row jumps).`
    );
  }

  return { weights: w, rationales };
}

/**
 * Simulated Biometric Personas so users can immediately explore & test personalized optimization
 * or compare against their live measured session.
 */
export const DEMO_BIOMETRIC_PROFILES: BiometricTypingProfile[] = [
  {
    id: 'demo-roller',
    label: 'Simulated: Chorded Speed Roller',
    createdAt: Date.now(),
    source: 'simulated',
    wpm: 118,
    accuracy: 97.4,
    sampleCount: 320,
    archetype: 'Chorded Fluid Roller',
    archetypeSummary:
      'High keystroke overlap (44%) with blazing inward rolls (84ms) but sensitive to left-pinky stretches and SFB hops (178ms).',
    fingerLatencyMs: [152, 118, 96, 88, 90, 94, 115, 146],
    fingerDwellMs: [92, 84, 76, 72, 74, 77, 82, 90],
    fingerErrorRate: [0.055, 0.028, 0.015, 0.012, 0.014, 0.016, 0.025, 0.048],
    fingerMultipliers: [1.54, 1.13, 0.89, 0.81, 0.84, 0.88, 1.09, 1.46],
    sfbMs: 178,
    inwardRollMs: 84,
    outwardRollMs: 114,
    alternationMs: 109,
    rowJumpMs: 126,
    scissorMs: 164,
    rolloverRatio: 0.44,
    rollAffinity: 0.68,
    handDominance: 0.12,
    weakestFingers: [0, 7],
    strongestFingers: [3, 4],
  },
  {
    id: 'demo-alternator',
    label: 'Simulated: Precision Coder (Alternator)',
    createdAt: Date.now(),
    source: 'simulated',
    wpm: 96,
    accuracy: 98.6,
    sampleCount: 290,
    archetype: 'Metronomic Alternator',
    archetypeSummary:
      'Clean staccato rhythm with ultra-fast left-right hand alternations (96ms) and elevated right-ring fatigue during long coding sessions.',
    fingerLatencyMs: [134, 122, 108, 102, 100, 106, 142, 148],
    fingerDwellMs: [78, 74, 68, 66, 65, 69, 80, 84],
    fingerErrorRate: [0.022, 0.018, 0.010, 0.008, 0.009, 0.012, 0.044, 0.036],
    fingerMultipliers: [1.22, 1.10, 0.94, 0.88, 0.86, 0.93, 1.38, 1.39],
    sfbMs: 185,
    inwardRollMs: 128,
    outwardRollMs: 138,
    alternationMs: 96,
    rowJumpMs: 132,
    scissorMs: 171,
    rolloverRatio: 0.14,
    rollAffinity: -0.62,
    handDominance: -0.18,
    weakestFingers: [7, 6],
    strongestFingers: [4, 3],
  },
  {
    id: 'demo-ergo',
    label: 'Simulated: RSI-Cautious Pinky Guard',
    createdAt: Date.now(),
    source: 'simulated',
    wpm: 82,
    accuracy: 96.2,
    sampleCount: 260,
    archetype: 'Center-Weighted Tactician',
    archetypeSummary:
      'Noticeable latency and error spikes on outer pinky & ring columns and vertical scissors; thrives on ultra-compact home-row clusters.',
    fingerLatencyMs: [198, 154, 118, 108, 110, 120, 158, 206],
    fingerDwellMs: [104, 92, 82, 78, 79, 83, 94, 108],
    fingerErrorRate: [0.072, 0.042, 0.016, 0.012, 0.014, 0.018, 0.048, 0.078],
    fingerMultipliers: [1.82, 1.32, 0.92, 0.82, 0.84, 0.94, 1.38, 1.91],
    sfbMs: 214,
    inwardRollMs: 118,
    outwardRollMs: 148,
    alternationMs: 124,
    rowJumpMs: 162,
    scissorMs: 205,
    rolloverRatio: 0.24,
    rollAffinity: 0.18,
    handDominance: -0.08,
    weakestFingers: [7, 0],
    strongestFingers: [3, 4],
  },
];
