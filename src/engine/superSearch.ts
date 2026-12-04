import {
  CompiledCorpus,
  GeometrySpec,
  HardwareGeometryId,
  MetricWeights,
} from './types';
import { buildFastCorpus, FastCorpusData, fastScorePermutation } from './analyzer';
import { BUILTIN_LAYOUTS, QWERTY_KEYS } from './layouts';
import { STANDARD_ALPHABET } from './optimizer';
import {
  deterministicFinalPolish,
  estimateObjectiveScoreScale,
  isSfbDominantWeights,
  optimizeSfbPartition,
} from './sfbSolver';

export type SearchMethodId =
  | 'parallel-tempering'
  | 'alns-sa'
  | 'memetic-ga'
  | 'tabu-ils'
  | 'lahc'
  | 'path-relinking';

export type MoveOperatorId =
  | 'swap2'
  | 'cycle3'
  | 'ruin4'
  | 'col-swap'
  | 'row-swap';

export interface MethodTelemetry {
  id: SearchMethodId;
  name: string;
  shortDesc: string;
  budgetShare: number;       // 0..1 dynamic UCB1 compute allocation
  roundsRun: number;
  totalEvals: number;
  bestScore: number;
  improvements: number;
  breakthroughs: number;     // new global all-time records
  avgGainPerSec: number;
  ucbScore: number;
  isActive: boolean;
}

export interface OperatorTelemetry {
  id: MoveOperatorId;
  label: string;
  weight: number;            // adaptive probability share 0..1
  uses: number;
  improvements: number;
}

export interface ArchiveEntry {
  id: string;
  keys: string[];
  rawScore: number;
  foundBy: SearchMethodId;
  foundAtSec: number;
  evalIndex: number;
}

export interface SuperSearchEvent {
  timeSec: number;
  evals: number;
  method: SearchMethodId;
  newBestRaw: number;
  delta: number;
  note: string;
}

export interface SuperSearchConfig {
  geometryId: HardwareGeometryId;
  weights: MetricWeights;
  lockedIndices: number[];
  seedKeys?: string[] | null;
  durationSeconds: number; // 0 = run indefinitely until stopped
  seedWithBenchmarks: boolean;
  epochDurationMs?: number; // target ms per meta-round (~180ms)
}

export interface SuperSearchSnapshot {
  elapsedSec: number;
  targetSec: number;
  epoch: number;
  totalEvals: number;
  evalsPerSec: number;
  globalBestRaw: number;
  globalBestKeys: string[];
  championMethod: SearchMethodId;
  activeMethod: SearchMethodId;
  methods: MethodTelemetry[];
  operators: OperatorTelemetry[];
  archive: ArchiveEntry[];
  history: { sec: number; evals: number; best: number; activeBest: number }[];
  events: SuperSearchEvent[];
  done: boolean;
}

const METHOD_META: Record<SearchMethodId, { name: string; shortDesc: string }> = {
  'parallel-tempering': {
    name: 'Parallel Tempering',
    shortDesc: '4 coupled thermal replicas exchanging states via Metropolis-Hastings',
  },
  'alns-sa': {
    name: 'Adaptive SA (ALNS)',
    shortDesc: 'Simulated annealing with online adaptive operator weighting & reheating',
  },
  'memetic-ga': {
    name: 'Memetic Genetic',
    shortDesc: 'Cycle Crossover (CX) population evolution + elite 2-opt polish',
  },
  'tabu-ils': {
    name: 'Tabu ILS',
    shortDesc: 'Steepest-ascent 2-opt with tabu memory & adaptive double-bridge kicks',
  },
  lahc: {
    name: 'Late Acceptance HC',
    shortDesc: 'Circular fitness-history acceptance buffer escaping basins without cooling',
  },
  'path-relinking': {
    name: 'Path Relink + 3-Opt',
    shortDesc: 'Bridges distinct archive elites step-by-step + targeted 3-opt cyclic polish',
  },
};

const ALL_METHODS: SearchMethodId[] = [
  'parallel-tempering',
  'alns-sa',
  'memetic-ga',
  'tabu-ils',
  'lahc',
  'path-relinking',
];

const OPERATOR_LABELS: Record<MoveOperatorId, string> = {
  swap2: '2-Key Swap',
  cycle3: '3-Key Cycle',
  ruin4: '4-Key Ruin & Recreate',
  'col-swap': 'Column Swap',
  'row-swap': 'Hand/Row Block Swap',
};

const ALL_OPERATORS: MoveOperatorId[] = ['swap2', 'cycle3', 'ruin4', 'col-swap', 'row-swap'];

// =============================================================================
// Low-level zero-allocation permutation utilities
// =============================================================================

function clonePerm(src: Uint8Array): Uint8Array {
  return new Uint8Array(src);
}

function invertPerm(charAtSlot: Uint8Array): Uint8Array {
  const slotOfChar = new Uint8Array(30);
  for (let s = 0; s < 30; s++) slotOfChar[charAtSlot[s]] = s;
  return slotOfChar;
}

function keysToCharAtSlot(keys: string[], alphabet: string[]): Uint8Array {
  const map = new Map<string, number>();
  alphabet.forEach((ch, idx) => map.set(ch, idx));
  const arr = new Uint8Array(30);
  for (let s = 0; s < 30; s++) arr[s] = map.get(keys[s]) ?? s;
  return arr;
}

function charAtSlotToKeys(charAtSlot: Uint8Array, alphabet: string[]): string[] {
  const out = new Array<string>(30);
  for (let s = 0; s < 30; s++) out[s] = alphabet[charAtSlot[s]];
  return out;
}

function swapSlots(charAtSlot: Uint8Array, slotOfChar: Uint8Array, s1: number, s2: number): void {
  const c1 = charAtSlot[s1];
  const c2 = charAtSlot[s2];
  charAtSlot[s1] = c2;
  charAtSlot[s2] = c1;
  slotOfChar[c1] = s2;
  slotOfChar[c2] = s1;
}

function hammingDistance(a: Uint8Array, b: Uint8Array): number {
  let diff = 0;
  for (let i = 0; i < 30; i++) if (a[i] !== b[i]) diff++;
  return diff;
}

function randomPerm(base: Uint8Array, lockedMask: Uint8Array, freeSlots: number[]): Uint8Array {
  const arr = clonePerm(base);
  for (let i = freeSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = freeSlots[i];
    const b = freeSlots[j];
    const tmp = arr[a];
    arr[a] = arr[b];
    arr[b] = tmp;
  }
  return arr;
}

function pickTwoFree(freeSlots: number[]): [number, number] {
  const n = freeSlots.length;
  const i = Math.floor(Math.random() * n);
  let j = Math.floor(Math.random() * (n - 1));
  if (j >= i) j++;
  return [freeSlots[i], freeSlots[j]];
}

function cycleCrossover(p1: Uint8Array, p2: Uint8Array, lockedMask: Uint8Array): Uint8Array {
  const child = new Uint8Array(30);
  const visited = new Uint8Array(30);
  for (let i = 0; i < 30; i++) {
    if (lockedMask[i]) {
      child[i] = p1[i];
      visited[i] = 1;
    }
  }
  const p1Pos = new Uint8Array(30);
  for (let i = 0; i < 30; i++) p1Pos[p1[i]] = i;

  let fromP1 = true;
  for (let start = 0; start < 30; start++) {
    if (visited[start]) continue;
    let idx = start;
    while (!visited[idx]) {
      visited[idx] = 1;
      child[idx] = fromP1 ? p1[idx] : p2[idx];
      idx = p1Pos[p2[idx]];
      if (visited[idx]) break;
    }
    fromP1 = !fromP1;
  }

  // Repair if locked slots broke a cycle
  const seen = new Uint8Array(30);
  const missing: number[] = [];
  const dupSlots: number[] = [];
  for (let i = 0; i < 30; i++) {
    if (seen[child[i]]) {
      if (!lockedMask[i]) dupSlots.push(i);
    } else {
      seen[child[i]] = 1;
    }
  }
  for (let c = 0; c < 30; c++) if (!seen[c]) missing.push(c);
  for (let k = 0; k < dupSlots.length && k < missing.length; k++) {
    child[dupSlots[k]] = missing[k];
  }
  return child;
}

/**
 * Exhaustive steepest-ascent 2-opt local search (returns new score & eval count).
 */
function polish2Opt(
  charAtSlot: Uint8Array,
  slotOfChar: Uint8Array,
  freeSlots: number[],
  geometry: GeometrySpec,
  fast: FastCorpusData,
  weights: MetricWeights,
  maxPasses = 4
): { score: number; evals: number } {
  let bestScore = fastScorePermutation(slotOfChar, geometry, fast, weights);
  let evals = 1;
  for (let pass = 0; pass < maxPasses; pass++) {
    let bestA = -1;
    let bestB = -1;
    let passBest = bestScore;

    for (let i = 0; i < freeSlots.length; i++) {
      const s1 = freeSlots[i];
      for (let j = i + 1; j < freeSlots.length; j++) {
        const s2 = freeSlots[j];
        swapSlots(charAtSlot, slotOfChar, s1, s2);
        const sc = fastScorePermutation(slotOfChar, geometry, fast, weights);
        evals++;
        if (sc > passBest + 1e-6) {
          passBest = sc;
          bestA = s1;
          bestB = s2;
        }
        swapSlots(charAtSlot, slotOfChar, s1, s2);
      }
    }

    if (bestA >= 0) {
      swapSlots(charAtSlot, slotOfChar, bestA, bestB);
      bestScore = passBest;
    } else {
      break;
    }
  }
  return { score: bestScore, evals };
}

/**
 * Targeted 3-opt cyclic polish: samples high-leverage 3-cycles across active slots
 * to escape 2-opt local optima!
 */
function polish3OptSampled(
  charAtSlot: Uint8Array,
  slotOfChar: Uint8Array,
  freeSlots: number[],
  geometry: GeometrySpec,
  fast: FastCorpusData,
  weights: MetricWeights,
  trials = 900
): { score: number; evals: number } {
  let bestScore = fastScorePermutation(slotOfChar, geometry, fast, weights);
  let evals = 1;
  if (freeSlots.length < 3) return { score: bestScore, evals };

  for (let t = 0; t < trials; t++) {
    const n = freeSlots.length;
    const i = Math.floor(Math.random() * n);
    let j = Math.floor(Math.random() * (n - 1));
    if (j >= i) j++;
    let k = Math.floor(Math.random() * (n - 2));
    const lo = Math.min(i, j);
    const hi = Math.max(i, j);
    if (k >= lo) k++;
    if (k >= hi) k++;

    const s1 = freeSlots[i];
    const s2 = freeSlots[j];
    const s3 = freeSlots[k];

    // Forward 3-cycle: s1<-s2<-s3<-s1
    const c1 = charAtSlot[s1];
    const c2 = charAtSlot[s2];
    const c3 = charAtSlot[s3];
    charAtSlot[s1] = c2;
    charAtSlot[s2] = c3;
    charAtSlot[s3] = c1;
    slotOfChar[c2] = s1;
    slotOfChar[c3] = s2;
    slotOfChar[c1] = s3;

    const sc = fastScorePermutation(slotOfChar, geometry, fast, weights);
    evals++;
    if (sc > bestScore + 1e-6) {
      bestScore = sc;
    } else {
      // Revert
      charAtSlot[s1] = c1;
      charAtSlot[s2] = c2;
      charAtSlot[s3] = c3;
      slotOfChar[c1] = s1;
      slotOfChar[c2] = s2;
      slotOfChar[c3] = s3;
    }
  }
  return { score: bestScore, evals };
}

/**
 * Applies a chosen move operator and returns an undo function.
 */
function applyOperator(
  op: MoveOperatorId,
  charAtSlot: Uint8Array,
  slotOfChar: Uint8Array,
  freeSlots: number[],
  lockedMask: Uint8Array
): () => void {
  if (op === 'swap2' || freeSlots.length < 3) {
    const [s1, s2] = pickTwoFree(freeSlots);
    swapSlots(charAtSlot, slotOfChar, s1, s2);
    return () => swapSlots(charAtSlot, slotOfChar, s1, s2);
  }

  if (op === 'cycle3') {
    const n = freeSlots.length;
    const i = Math.floor(Math.random() * n);
    let j = Math.floor(Math.random() * (n - 1));
    if (j >= i) j++;
    let k = Math.floor(Math.random() * (n - 2));
    const lo = Math.min(i, j);
    const hi = Math.max(i, j);
    if (k >= lo) k++;
    if (k >= hi) k++;
    const s1 = freeSlots[i];
    const s2 = freeSlots[j];
    const s3 = freeSlots[k];
    const c1 = charAtSlot[s1];
    const c2 = charAtSlot[s2];
    const c3 = charAtSlot[s3];
    charAtSlot[s1] = c2;
    charAtSlot[s2] = c3;
    charAtSlot[s3] = c1;
    slotOfChar[c2] = s1;
    slotOfChar[c3] = s2;
    slotOfChar[c1] = s3;
    return () => {
      charAtSlot[s1] = c1;
      charAtSlot[s2] = c2;
      charAtSlot[s3] = c3;
      slotOfChar[c1] = s1;
      slotOfChar[c2] = s2;
      slotOfChar[c3] = s3;
    };
  }

  if (op === 'ruin4' && freeSlots.length >= 4) {
    // Pick 4 distinct free slots and apply a random derangement
    const picked: number[] = [];
    while (picked.length < 4) {
      const s = freeSlots[Math.floor(Math.random() * freeSlots.length)];
      if (!picked.includes(s)) picked.push(s);
    }
    const oldChars = picked.map((s) => charAtSlot[s]);
    const shuffled = [...oldChars];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }
    for (let i = 0; i < 4; i++) {
      charAtSlot[picked[i]] = shuffled[i];
      slotOfChar[shuffled[i]] = picked[i];
    }
    return () => {
      for (let i = 0; i < 4; i++) {
        charAtSlot[picked[i]] = oldChars[i];
        slotOfChar[oldChars[i]] = picked[i];
      }
    };
  }

  if (op === 'col-swap') {
    const colA = Math.floor(Math.random() * 10);
    let colB = Math.floor(Math.random() * 9);
    if (colB >= colA) colB++;
    const ok =
      !lockedMask[colA] && !lockedMask[colA + 10] && !lockedMask[colA + 20] &&
      !lockedMask[colB] && !lockedMask[colB + 10] && !lockedMask[colB + 20];
    if (ok) {
      swapSlots(charAtSlot, slotOfChar, colA, colB);
      swapSlots(charAtSlot, slotOfChar, colA + 10, colB + 10);
      swapSlots(charAtSlot, slotOfChar, colA + 20, colB + 20);
      return () => {
        swapSlots(charAtSlot, slotOfChar, colA, colB);
        swapSlots(charAtSlot, slotOfChar, colA + 10, colB + 10);
        swapSlots(charAtSlot, slotOfChar, colA + 20, colB + 20);
      };
    }
  }

  if (op === 'row-swap') {
    // Swap two 3-key horizontal segments within or across hands
    const startA = Math.floor(Math.random() * 3) * 10 + (Math.random() < 0.5 ? 1 : 6);
    const startB = Math.floor(Math.random() * 3) * 10 + (Math.random() < 0.5 ? 1 : 6);
    if (startA !== startB) {
      let ok = true;
      for (let k = 0; k < 3; k++) {
        if (lockedMask[startA + k] || lockedMask[startB + k]) ok = false;
      }
      if (ok) {
        for (let k = 0; k < 3; k++) swapSlots(charAtSlot, slotOfChar, startA + k, startB + k);
        return () => {
          for (let k = 0; k < 3; k++) swapSlots(charAtSlot, slotOfChar, startA + k, startB + k);
        };
      }
    }
  }

  // Fallback to 2-swap
  const [s1, s2] = pickTwoFree(freeSlots);
  swapSlots(charAtSlot, slotOfChar, s1, s2);
  return () => swapSlots(charAtSlot, slotOfChar, s1, s2);
}

// =============================================================================
// Main Multi-Method Adaptive Meta-Optimizer Engine
// =============================================================================

export interface SuperSearchControls {
  shouldStop: () => boolean;
  onProgress: (snapshot: SuperSearchSnapshot) => void;
}

export function runSuperSearchCampaign(
  config: SuperSearchConfig,
  geometry: GeometrySpec,
  corpus: CompiledCorpus,
  controls: SuperSearchControls
): SuperSearchSnapshot {
  const lockedMask = new Uint8Array(30);
  for (const idx of config.lockedIndices) {
    if (idx >= 0 && idx < 30) lockedMask[idx] = 1;
  }
  const freeSlots: number[] = [];
  for (let i = 0; i < 30; i++) if (!lockedMask[i]) freeSlots.push(i);

  // Derive the 30-character search alphabet from a validated seed whenever provided
  // (guarantees locking keys on Graphite, BEAKL, QWERTY, etc. NEVER drops or replaces locked chars!)
  const hasValidSeed =
    Array.isArray(config.seedKeys) &&
    config.seedKeys.length === 30 &&
    new Set(config.seedKeys).size === 30;
  const alphabet = hasValidSeed
    ? [...config.seedKeys!]
    : config.lockedIndices.length > 0
    ? [...QWERTY_KEYS]
    : [...STANDARD_ALPHABET];
  const fast = buildFastCorpus(corpus, alphabet);
  const basePerm = keysToCharAtSlot(alphabet, alphabet);

  const evalPerm = (cAtS: Uint8Array) =>
    fastScorePermutation(invertPerm(cAtS), geometry, fast, config.weights);

  const startMs = performance.now();
  const targetMs = config.durationSeconds > 0 ? config.durationSeconds * 1000 : Infinity;

  // Diverse Elite Archive (Hall of Fame, min Hamming distance >= 6)
  const archive: { perm: Uint8Array; rawScore: number; foundBy: SearchMethodId; foundAtSec: number; evalIndex: number }[] = [];

  let globalBestPerm = randomPerm(basePerm, lockedMask, freeSlots);
  let globalBestRaw = evalPerm(globalBestPerm);
  let championMethod: SearchMethodId = 'parallel-tempering';
  let totalEvals = 1;

  const events: SuperSearchEvent[] = [];
  const history: { sec: number; evals: number; best: number; activeBest: number }[] = [];

  const registerCandidate = (
    perm: Uint8Array,
    rawScore: number,
    method: SearchMethodId,
    note?: string
  ): boolean => {
    const nowSec = (performance.now() - startMs) / 1000;
    let isBreakthrough = false;

    if (rawScore > globalBestRaw + 1e-4) {
      const delta = rawScore - globalBestRaw;
      globalBestRaw = rawScore;
      globalBestPerm = clonePerm(perm);
      championMethod = method;
      isBreakthrough = true;
      events.unshift({
        timeSec: Number(nowSec.toFixed(1)),
        evals: totalEvals,
        method,
        newBestRaw: rawScore,
        delta,
        note: note ?? `${METHOD_META[method].name} hit new global record`,
      });
      if (events.length > 40) events.pop();
    }

    // Update diverse Hall-of-Fame Archive (keep top 8 structurally distinct layouts)
    let replacedSimilar = false;
    for (let i = 0; i < archive.length; i++) {
      if (hammingDistance(archive[i].perm, perm) < 6) {
        replacedSimilar = true;
        if (rawScore > archive[i].rawScore + 1e-4) {
          archive[i] = { perm: clonePerm(perm), rawScore, foundBy: method, foundAtSec: nowSec, evalIndex: totalEvals };
        }
        break;
      }
    }
    if (!replacedSimilar) {
      archive.push({ perm: clonePerm(perm), rawScore, foundBy: method, foundAtSec: nowSec, evalIndex: totalEvals });
    }
    archive.sort((a, b) => b.rawScore - a.rawScore);
    if (archive.length > 8) archive.length = 8;

    return isBreakthrough;
  };

  // Optional warm seeding from diverse built-in layouts (respecting locked keys!)
  if (config.seedWithBenchmarks && config.lockedIndices.length === 0) {
    const seedIds = ['graphite', 'gallium', 'sturdy', 'canary', 'hands-down-neu', 'colemak-dh', 'semimak', 'engram'];
    for (const sid of seedIds) {
      const found = BUILTIN_LAYOUTS.find((l) => l.id === sid);
      if (!found) continue;
      // Only seed if layout uses exact same alphabet characters
      if (found.keys.every((k) => alphabet.includes(k))) {
        const p = keysToCharAtSlot(found.keys, alphabet);
        const sc = evalPerm(p);
        totalEvals++;
        registerCandidate(p, sc, 'parallel-tempering', `Seeded benchmark: ${found.name}`);
      }
    }
  }

  // Always seed with 4 random starts too so random discovery is strong even with locked keys
  for (let r = 0; r < 4; r++) {
    const rp = randomPerm(basePerm, lockedMask, freeSlots);
    const sc = evalPerm(rp);
    totalEvals++;
    registerCandidate(rp, sc, 'alns-sa', 'Random exploration seed');
  }

  // When optimizing heavily or purely for SFB, warm-seed with exact 30-key KL/FM + 3-Opt SFB partitions!
  if (isSfbDominantWeights(config.weights)) {
    const sfbOpt = optimizeSfbPartition(corpus, alphabet, geometry, lockedMask, basePerm, {
      restarts: 28,
      ilsRounds: 16,
      seed: (Date.now() ^ 0x5f3759df) >>> 0,
      maxCandidates: 6,
    });
    for (let idx = 0; idx < sfbOpt.candidates.length; idx++) {
      const c = sfbOpt.candidates[idx];
      const sc = fastScorePermutation(c.slotOfChar, geometry, fast, config.weights);
      totalEvals++;
      registerCandidate(
        c.charAtSlot,
        sc,
        'path-relinking',
        `Exact 8-way SFB partition #${idx + 1} (${c.sfbPct.toFixed(2)}% SFB)`
      );
    }
  }

  // Calibrate SA / Parallel Tempering temperatures dynamically to ANY custom or single-metric weight profile!
  const scoreScale = estimateObjectiveScoreScale(globalBestPerm, freeSlots, geometry, fast, config.weights);

  // ===========================================================================
  // Persistent Island States for all 6 Search Methods
  // ===========================================================================

  // 1. Parallel Tempering: 4 coupled replicas at auto-calibrated geometric temperatures
  const ptTemps = [
    Math.max(0.008, scoreScale * 0.04),
    Math.max(0.035, scoreScale * 0.18),
    Math.max(0.14, scoreScale * 0.65),
    Math.max(0.5, scoreScale * 2.1),
  ];
  const ptReplicas = ptTemps.map((_, idx) => {
    const p = idx === 0 ? clonePerm(globalBestPerm) : randomPerm(basePerm, lockedMask, freeSlots);
    const sc = evalPerm(p);
    totalEvals++;
    return { perm: p, slotOfChar: invertPerm(p), score: sc };
  });

  // 2. Adaptive SA (ALNS)
  const alnsPerm = clonePerm(globalBestPerm);
  const alnsState = {
    perm: alnsPerm,
    slotOfChar: invertPerm(alnsPerm),
    score: globalBestRaw,
    temp: Math.max(0.12, scoreScale * 1.25),
    stagnant: 0,
  };

  // Adaptive Move Operator Weights (shared telemetry across ALNS & PT)
  const opStats: Record<MoveOperatorId, { weight: number; uses: number; improvements: number; recentGain: number }> = {
    swap2: { weight: 0.42, uses: 0, improvements: 0, recentGain: 1.0 },
    cycle3: { weight: 0.24, uses: 0, improvements: 0, recentGain: 1.0 },
    ruin4: { weight: 0.14, uses: 0, improvements: 0, recentGain: 1.0 },
    'col-swap': { weight: 0.10, uses: 0, improvements: 0, recentGain: 1.0 },
    'row-swap': { weight: 0.10, uses: 0, improvements: 0, recentGain: 1.0 },
  };

  const sampleOperator = (): MoveOperatorId => {
    let sum = 0;
    for (const op of ALL_OPERATORS) sum += opStats[op].weight;
    let r = Math.random() * sum;
    for (const op of ALL_OPERATORS) {
      r -= opStats[op].weight;
      if (r <= 0) return op;
    }
    return 'swap2';
  };

  const updateOperatorWeights = () => {
    // Exponentially smooth operator weights toward observed improvement yield (with floor 0.05)
    let totalScore = 0;
    const raw: Record<MoveOperatorId, number> = {
      swap2: 0.05,
      cycle3: 0.05,
      ruin4: 0.05,
      'col-swap': 0.05,
      'row-swap': 0.05,
    };
    for (const op of ALL_OPERATORS) {
      const st = opStats[op];
      const rate = st.uses > 0 ? st.improvements / st.uses : 0.05;
      raw[op] = Math.max(0.05, rate * 10 + st.recentGain * 0.4 + 0.05);
      st.recentGain *= 0.82; // decay window
      totalScore += raw[op];
    }
    for (const op of ALL_OPERATORS) {
      opStats[op].weight = 0.65 * opStats[op].weight + 0.35 * (raw[op] / totalScore);
    }
  };

  // 3. Memetic Genetic Algorithm Population (size 40)
  const gaPopSize = 40;
  const gaPop = Array.from({ length: gaPopSize }, (_, idx) => {
    const p = idx < archive.length ? clonePerm(archive[idx].perm) : randomPerm(basePerm, lockedMask, freeSlots);
    const sc = evalPerm(p);
    totalEvals++;
    return { perm: p, score: sc };
  });

  // 4. Tabu ILS State
  const tabuPerm = clonePerm(globalBestPerm);
  const tabuState = {
    perm: tabuPerm,
    slotOfChar: invertPerm(tabuPerm),
    score: globalBestRaw,
    tabuUntil: new Int32Array(900),
    step: 0,
    noImprove: 0,
  };

  // 5. Late Acceptance Hill Climbing (LAHC) State
  const lahcLen = 140;
  const lahcPerm = randomPerm(basePerm, lockedMask, freeSlots);
  const lahcScore = evalPerm(lahcPerm);
  totalEvals++;
  const lahcBuf = new Float32Array(lahcLen).fill(lahcScore);
  const lahcState = {
    perm: lahcPerm,
    slotOfChar: invertPerm(lahcPerm),
    score: lahcScore,
    buf: lahcBuf,
    ptr: 0,
    stagnant: 0,
  };

  // Meta-Scheduler (UCB1 Bandit with Stagnation Decay) Telemetry per Method
  const methodStats: Record<
    SearchMethodId,
    {
      rounds: number;
      evals: number;
      bestScore: number;
      improvements: number;
      breakthroughs: number;
      emaReward: number;
      stagnantRounds: number;
      totalTimeSec: number;
      budgetShare: number;
      ucbScore: number;
    }
  > = {
    'parallel-tempering': { rounds: 0, evals: 0, bestScore: globalBestRaw, improvements: 0, breakthroughs: 0, emaReward: 0.5, stagnantRounds: 0, totalTimeSec: 0, budgetShare: 1 / 6, ucbScore: 1 },
    'alns-sa': { rounds: 0, evals: 0, bestScore: globalBestRaw, improvements: 0, breakthroughs: 0, emaReward: 0.5, stagnantRounds: 0, totalTimeSec: 0, budgetShare: 1 / 6, ucbScore: 1 },
    'memetic-ga': { rounds: 0, evals: 0, bestScore: globalBestRaw, improvements: 0, breakthroughs: 0, emaReward: 0.5, stagnantRounds: 0, totalTimeSec: 0, budgetShare: 1 / 6, ucbScore: 1 },
    'tabu-ils': { rounds: 0, evals: 0, bestScore: globalBestRaw, improvements: 0, breakthroughs: 0, emaReward: 0.5, stagnantRounds: 0, totalTimeSec: 0, budgetShare: 1 / 6, ucbScore: 1 },
    lahc: { rounds: 0, evals: 0, bestScore: globalBestRaw, improvements: 0, breakthroughs: 0, emaReward: 0.5, stagnantRounds: 0, totalTimeSec: 0, budgetShare: 1 / 6, ucbScore: 1 },
    'path-relinking': { rounds: 0, evals: 0, bestScore: globalBestRaw, improvements: 0, breakthroughs: 0, emaReward: 0.5, stagnantRounds: 0, totalTimeSec: 0, budgetShare: 1 / 6, ucbScore: 1 },
  };

  // ===========================================================================
  // Epoch Runner for Each Individual Search Method
  // ===========================================================================

  const runMethodEpoch = (method: SearchMethodId, budgetEvals: number): { evals: number; localBest: number; gained: number; breakthroughs: number } => {
    let evals = 0;
    let localBest = -Infinity;
    let gained = 0;
    let breakthroughs = 0;
    const beforeGlobal = globalBestRaw;

    if (freeSlots.length < 2) return { evals: 0, localBest: globalBestRaw, gained: 0, breakthroughs: 0 };

    if (method === 'parallel-tempering') {
      const stepsPerReplica = Math.max(80, Math.floor(budgetEvals / ptReplicas.length));
      // Inject global best into coldest replica occasionally if it drifted far behind
      if (ptReplicas[0].score < globalBestRaw - 3.5 && Math.random() < 0.35) {
        ptReplicas[0].perm = clonePerm(globalBestPerm);
        ptReplicas[0].slotOfChar = invertPerm(globalBestPerm);
        ptReplicas[0].score = globalBestRaw;
      }

      for (let step = 0; step < stepsPerReplica; step++) {
        for (let r = 0; r < ptReplicas.length; r++) {
          const rep = ptReplicas[r];
          const op = r === 0 ? (Math.random() < 0.72 ? 'swap2' : 'cycle3') : sampleOperator();
          const undo = applyOperator(op, rep.perm, rep.slotOfChar, freeSlots, lockedMask);
          const sc = fastScorePermutation(rep.slotOfChar, geometry, fast, config.weights);
          evals++;
          totalEvals++;
          opStats[op].uses++;

          const delta = sc - rep.score;
          if (delta >= 0 || Math.random() < Math.exp(delta / ptTemps[r])) {
            if (delta > 1e-4) {
              opStats[op].improvements++;
              opStats[op].recentGain += delta;
              gained += delta;
            }
            rep.score = sc;
            if (sc > localBest) localBest = sc;
            if (sc > globalBestRaw + 1e-4) {
              if (registerCandidate(rep.perm, sc, method)) breakthroughs++;
            }
          } else {
            undo();
          }
        }

        // Replica exchange every 24 steps
        if (step > 0 && step % 24 === 0) {
          const r = Math.floor(Math.random() * (ptReplicas.length - 1));
          const cold = ptReplicas[r];
          const hot = ptReplicas[r + 1];
          const betaDiff = 1 / ptTemps[r] - 1 / ptTemps[r + 1];
          const logProb = betaDiff * (hot.score - cold.score);
          if (logProb >= 0 || Math.random() < Math.exp(logProb)) {
            const tmpPerm = cold.perm;
            const tmpSlot = cold.slotOfChar;
            const tmpScore = cold.score;
            cold.perm = hot.perm;
            cold.slotOfChar = hot.slotOfChar;
            cold.score = hot.score;
            hot.perm = tmpPerm;
            hot.slotOfChar = tmpSlot;
            hot.score = tmpScore;
          }
        }
      }
      // Polish coldest replica once per epoch
      const pol = polish2Opt(ptReplicas[0].perm, ptReplicas[0].slotOfChar, freeSlots, geometry, fast, config.weights, 1);
      evals += pol.evals;
      totalEvals += pol.evals;
      ptReplicas[0].score = pol.score;
      if (pol.score > localBest) localBest = pol.score;
      if (registerCandidate(ptReplicas[0].perm, pol.score, method, 'Parallel Tempering cold replica polish')) breakthroughs++;
    } else if (method === 'alns-sa') {
      const steps = Math.max(250, budgetEvals);
      for (let i = 0; i < steps; i++) {
        const op = sampleOperator();
        const undo = applyOperator(op, alnsState.perm, alnsState.slotOfChar, freeSlots, lockedMask);
        const sc = fastScorePermutation(alnsState.slotOfChar, geometry, fast, config.weights);
        evals++;
        totalEvals++;
        opStats[op].uses++;

        const delta = sc - alnsState.score;
        if (delta >= 0 || Math.random() < Math.exp(delta / Math.max(alnsState.temp, 0.015))) {
          alnsState.score = sc;
          if (delta > 1e-4) {
            opStats[op].improvements++;
            opStats[op].recentGain += delta;
            gained += delta;
            alnsState.stagnant = 0;
          } else {
            alnsState.stagnant++;
          }
          if (sc > localBest) localBest = sc;
          if (sc > globalBestRaw + 1e-4) {
            if (registerCandidate(alnsState.perm, sc, method)) breakthroughs++;
          }
        } else {
          undo();
          alnsState.stagnant++;
        }

        alnsState.temp = Math.max(0.015, alnsState.temp * 0.9988);
        if (alnsState.stagnant > 450) {
          // Adaptive reheat or jump to a diverse archive member!
          if (archive.length > 1 && Math.random() < 0.45) {
            const pick = archive[Math.floor(Math.random() * Math.min(4, archive.length))];
            alnsState.perm = clonePerm(pick.perm);
            alnsState.slotOfChar = invertPerm(pick.perm);
            alnsState.score = pick.rawScore;
          }
          alnsState.temp = 2.8 + Math.random() * 4.5;
          alnsState.stagnant = 0;
        }
      }
      updateOperatorWeights();
    } else if (method === 'memetic-ga') {
      const gens = Math.max(4, Math.floor(budgetEvals / gaPopSize));
      const tournament = () => {
        let best = gaPop[Math.floor(Math.random() * gaPop.length)];
        for (let k = 0; k < 3; k++) {
          const c = gaPop[Math.floor(Math.random() * gaPop.length)];
          if (c.score > best.score) best = c;
        }
        return best;
      };

      // Inject top archive elite to share cross-island discoveries
      if (archive.length > 0) {
        gaPop[gaPop.length - 1] = { perm: clonePerm(archive[0].perm), score: archive[0].rawScore };
      }

      for (let g = 0; g < gens; g++) {
        gaPop.sort((a, b) => b.score - a.score);
        if (gaPop[0].score > localBest) localBest = gaPop[0].score;
        const elites = gaPop.slice(0, 5).map((e) => ({ perm: clonePerm(e.perm), score: e.score }));
        const next: { perm: Uint8Array; score: number }[] = [...elites];

        while (next.length < gaPopSize) {
          const p1 = tournament();
          const p2 = tournament();
          const childPerm = cycleCrossover(p1.perm, p2.perm, lockedMask);
          const childSlot = invertPerm(childPerm);
          const muts = Math.random() < 0.6 ? 1 : 2;
          for (let m = 0; m < muts; m++) {
            const [s1, s2] = pickTwoFree(freeSlots);
            swapSlots(childPerm, childSlot, s1, s2);
          }
          const sc = fastScorePermutation(childSlot, geometry, fast, config.weights);
          evals++;
          totalEvals++;
          if (sc > Math.max(p1.score, p2.score) + 1e-4) {
            gained += sc - Math.max(p1.score, p2.score);
          }
          if (sc > localBest) localBest = sc;
          if (sc > globalBestRaw + 1e-4) {
            if (registerCandidate(childPerm, sc, method)) breakthroughs++;
          }
          next.push({ perm: childPerm, score: sc });
        }

        for (let i = 0; i < gaPopSize; i++) gaPop[i] = next[i];
      }

      // Memetic local polish on best GA individual
      gaPop.sort((a, b) => b.score - a.score);
      const topSlot = invertPerm(gaPop[0].perm);
      const pol = polish2Opt(gaPop[0].perm, topSlot, freeSlots, geometry, fast, config.weights, 1);
      evals += pol.evals;
      totalEvals += pol.evals;
      gaPop[0].score = pol.score;
      if (pol.score > localBest) localBest = pol.score;
      if (registerCandidate(gaPop[0].perm, pol.score, method, 'Memetic GA elite polish')) breakthroughs++;
    } else if (method === 'tabu-ils') {
      const samplePerStep = Math.min(85, Math.floor((freeSlots.length * (freeSlots.length - 1)) / 2));
      const steps = Math.max(6, Math.floor(budgetEvals / samplePerStep));

      for (let st = 0; st < steps; st++) {
        tabuState.step++;
        let bestS1 = -1;
        let bestS2 = -1;
        let bestSc = -Infinity;

        for (let k = 0; k < samplePerStep; k++) {
          const [s1, s2] = pickTwoFree(freeSlots);
          const lo = s1 < s2 ? s1 : s2;
          const hi = s1 < s2 ? s2 : s1;
          const isTabu = tabuState.tabuUntil[lo * 30 + hi] > tabuState.step;

          swapSlots(tabuState.perm, tabuState.slotOfChar, s1, s2);
          const sc = fastScorePermutation(tabuState.slotOfChar, geometry, fast, config.weights);
          evals++;
          totalEvals++;
          swapSlots(tabuState.perm, tabuState.slotOfChar, s1, s2);

          if ((!isTabu || sc > globalBestRaw + 1e-4) && sc > bestSc) {
            bestSc = sc;
            bestS1 = s1;
            bestS2 = s2;
          }
        }

        if (bestS1 >= 0) {
          swapSlots(tabuState.perm, tabuState.slotOfChar, bestS1, bestS2);
          if (bestSc > tabuState.score + 1e-4) {
            gained += bestSc - tabuState.score;
            tabuState.noImprove = 0;
          } else {
            tabuState.noImprove++;
          }
          tabuState.score = bestSc;
          const lo = bestS1 < bestS2 ? bestS1 : bestS2;
          const hi = bestS1 < bestS2 ? bestS2 : bestS1;
          tabuState.tabuUntil[lo * 30 + hi] = tabuState.step + 14;

          if (bestSc > localBest) localBest = bestSc;
          if (registerCandidate(tabuState.perm, bestSc, method)) breakthroughs++;
        }

        if (tabuState.noImprove >= 16) {
          // Double-bridge perturbation from top archive elite
          if (archive.length > 0 && Math.random() < 0.6) {
            const pick = archive[Math.floor(Math.random() * Math.min(3, archive.length))];
            tabuState.perm = clonePerm(pick.perm);
            tabuState.slotOfChar = invertPerm(pick.perm);
          }
          for (let kick = 0; kick < 4; kick++) {
            const [a, b] = pickTwoFree(freeSlots);
            swapSlots(tabuState.perm, tabuState.slotOfChar, a, b);
          }
          tabuState.score = fastScorePermutation(tabuState.slotOfChar, geometry, fast, config.weights);
          evals++;
          totalEvals++;
          tabuState.noImprove = 0;
        }
      }
    } else if (method === 'lahc') {
      const steps = Math.max(250, budgetEvals);
      for (let i = 0; i < steps; i++) {
        const op = Math.random() < 0.72 ? 'swap2' : sampleOperator();
        const undo = applyOperator(op, lahcState.perm, lahcState.slotOfChar, freeSlots, lockedMask);
        const sc = fastScorePermutation(lahcState.slotOfChar, geometry, fast, config.weights);
        evals++;
        totalEvals++;

        const v = lahcState.ptr % lahcLen;
        if (sc >= lahcState.score || sc >= lahcState.buf[v]) {
          if (sc > lahcState.score + 1e-4) {
            gained += sc - lahcState.score;
            lahcState.stagnant = 0;
          } else {
            lahcState.stagnant++;
          }
          lahcState.score = sc;
          if (sc > localBest) localBest = sc;
          if (sc > globalBestRaw + 1e-4) {
            if (registerCandidate(lahcState.perm, sc, method)) breakthroughs++;
          }
        } else {
          undo();
          lahcState.stagnant++;
        }

        if (lahcState.score > lahcState.buf[v]) {
          lahcState.buf[v] = lahcState.score;
        }
        lahcState.ptr++;

        if (lahcState.stagnant > 700) {
          // Escape deep plateau with random kick from global best or fresh random start
          const base = Math.random() < 0.55 ? clonePerm(globalBestPerm) : randomPerm(basePerm, lockedMask, freeSlots);
          lahcState.perm = base;
          lahcState.slotOfChar = invertPerm(base);
          for (let k = 0; k < 3; k++) {
            const [a, b] = pickTwoFree(freeSlots);
            swapSlots(lahcState.perm, lahcState.slotOfChar, a, b);
          }
          lahcState.score = fastScorePermutation(lahcState.slotOfChar, geometry, fast, config.weights);
          evals++;
          totalEvals++;
          lahcState.buf.fill(lahcState.score);
          lahcState.stagnant = 0;
        }
      }
    } else if (method === 'path-relinking') {
      // Bridge two distinct elites in the archive, then apply 2-opt + sampled 3-opt cyclic polish!
      const startPerm = clonePerm(archive[0]?.perm ?? globalBestPerm);
      const targetPerm =
        archive.length >= 2
          ? clonePerm(archive[1 + Math.floor(Math.random() * (archive.length - 1))].perm)
          : randomPerm(basePerm, lockedMask, freeSlots);

      const cur = clonePerm(startPerm);
      const curSlot = invertPerm(cur);
      let bestBridgePerm = clonePerm(startPerm);
      let bestBridgeScore = evalPerm(startPerm);
      evals++;
      totalEvals++;

      // Trace greedy path from startPerm -> targetPerm
      for (let s = 0; s < 30; s++) {
        if (lockedMask[s] || cur[s] === targetPerm[s]) continue;
        const desiredChar = targetPerm[s];
        const whereIsDesired = curSlot[desiredChar];
        if (lockedMask[whereIsDesired]) continue;

        swapSlots(cur, curSlot, s, whereIsDesired);
        const sc = fastScorePermutation(curSlot, geometry, fast, config.weights);
        evals++;
        totalEvals++;
        if (sc > bestBridgeScore + 1e-4) {
          gained += sc - bestBridgeScore;
          bestBridgeScore = sc;
          bestBridgePerm = clonePerm(cur);
        }
        if (sc > localBest) localBest = sc;
        if (sc > globalBestRaw + 1e-4) {
          if (registerCandidate(cur, sc, method, 'Path Relinking valley bridge')) breakthroughs++;
        }
      }

      // Polish best bridge (or global best) with exact 2-opt + targeted 3-opt!
      const polishTarget = bestBridgeScore > globalBestRaw - 1.5 ? bestBridgePerm : clonePerm(globalBestPerm);
      const polSlot = invertPerm(polishTarget);
      const p2 = polish2Opt(polishTarget, polSlot, freeSlots, geometry, fast, config.weights, 2);
      evals += p2.evals;
      totalEvals += p2.evals;
      const p3 = polish3OptSampled(
        polishTarget,
        polSlot,
        freeSlots,
        geometry,
        fast,
        config.weights,
        Math.max(400, Math.min(1800, budgetEvals - evals))
      );
      evals += p3.evals;
      totalEvals += p3.evals;
      const p2Final = polish2Opt(polishTarget, polSlot, freeSlots, geometry, fast, config.weights, 2);
      evals += p2Final.evals;
      totalEvals += p2Final.evals;

      if (p2Final.score > localBest) localBest = p2Final.score;
      if (p2Final.score > globalBestRaw + 1e-4) {
        gained += p2Final.score - globalBestRaw;
        if (registerCandidate(polishTarget, p2Final.score, method, 'Path Relinking + 3-Opt breakthrough')) breakthroughs++;
      }
    }

    const globalGain = Math.max(0, globalBestRaw - beforeGlobal);
    return { evals, localBest, gained: gained + globalGain * 8, breakthroughs };
  };

  // ===========================================================================
  // UCB1 Meta-Scheduler Loop (Optimizes HOW it searches over time!)
  // ===========================================================================

  let epoch = 0;
  let lastReportMs = startMs;
  let activeMethod: SearchMethodId = ALL_METHODS[0];
  const epochBudgetBase = 2400;

  const buildSnapshot = (done: boolean): SuperSearchSnapshot => {
    const elapsedSec = Math.max((performance.now() - startMs) / 1000, 0.001);
    const totalShare = ALL_METHODS.reduce((s, m) => s + methodStats[m].budgetShare, 0) || 1;
    const methods: MethodTelemetry[] = ALL_METHODS.map((id) => {
      const st = methodStats[id];
      return {
        id,
        name: METHOD_META[id].name,
        shortDesc: METHOD_META[id].shortDesc,
        budgetShare: st.budgetShare / totalShare,
        roundsRun: st.rounds,
        totalEvals: st.evals,
        bestScore: st.bestScore,
        improvements: st.improvements,
        breakthroughs: st.breakthroughs,
        avgGainPerSec: st.totalTimeSec > 0 ? st.emaReward / Math.max(st.totalTimeSec / Math.max(st.rounds, 1), 0.01) : 0,
        ucbScore: st.ucbScore,
        isActive: !done && activeMethod === id,
      };
    });

    const opWeightSum = ALL_OPERATORS.reduce((s, o) => s + opStats[o].weight, 0) || 1;
    const operators: OperatorTelemetry[] = ALL_OPERATORS.map((id) => ({
      id,
      label: OPERATOR_LABELS[id],
      weight: opStats[id].weight / opWeightSum,
      uses: opStats[id].uses,
      improvements: opStats[id].improvements,
    }));

    return {
      elapsedSec,
      targetSec: config.durationSeconds,
      epoch,
      totalEvals,
      evalsPerSec: Math.round(totalEvals / elapsedSec),
      globalBestRaw,
      globalBestKeys: charAtSlotToKeys(globalBestPerm, alphabet),
      championMethod,
      activeMethod,
      methods,
      operators,
      archive: archive.map((a, idx) => ({
        id: `hof-${idx + 1}`,
        keys: charAtSlotToKeys(a.perm, alphabet),
        rawScore: a.rawScore,
        foundBy: a.foundBy,
        foundAtSec: Number(a.foundAtSec.toFixed(1)),
        evalIndex: a.evalIndex,
      })),
      history: [...history],
      events: [...events],
      done,
    };
  };

  history.push({ sec: 0, evals: totalEvals, best: globalBestRaw, activeBest: globalBestRaw });
  controls.onProgress(buildSnapshot(false));

  while (true) {
    const nowMs = performance.now();
    if (nowMs - startMs >= targetMs || controls.shouldStop()) {
      break;
    }

    epoch++;

    // Warmup: run every method at least once in epochs 1..6, then let UCB1 Meta-Scheduler allocate compute!
    if (epoch <= ALL_METHODS.length) {
      activeMethod = ALL_METHODS[epoch - 1];
    } else {
      let bestUcb = -Infinity;
      let chosen: SearchMethodId = ALL_METHODS[0];
      const logEpoch = Math.log(epoch + 1);
      for (const m of ALL_METHODS) {
        const st = methodStats[m];
        // UCB1 with anti-stagnation pressure: stalled methods yield automatically to under-explored solvers
        const explore = 0.85 * Math.sqrt(logEpoch / Math.max(1, st.rounds));
        const fatiguePenalty = Math.min(0.95, st.stagnantRounds * 0.08);
        const ucb = st.emaReward + explore - fatiguePenalty;
        st.ucbScore = ucb;
        if (ucb > bestUcb) {
          bestUcb = ucb;
          chosen = m;
        }
      }
      activeMethod = chosen;
    }

    // Dynamic compute budget scales with method's UCB confidence
    const mStat = methodStats[activeMethod];
    const dynamicBudget = Math.round(epochBudgetBase * (0.75 + Math.min(1.5, mStat.budgetShare * 4.5)));

    const prevArchiveTop = archive[archive.length - 1]?.rawScore ?? -Infinity;
    const prevMethodBest = mStat.bestScore;
    const epStart = performance.now();
    const res = runMethodEpoch(activeMethod, dynamicBudget);
    const epSec = Math.max((performance.now() - epStart) / 1000, 0.002);

    mStat.rounds++;
    mStat.evals += res.evals;
    mStat.totalTimeSec += epSec;
    const improvedOwnBest = res.localBest > prevMethodBest + 1e-3;
    const beatArchiveFloor = res.localBest > prevArchiveTop + 1e-3;
    if (res.localBest > mStat.bestScore) mStat.bestScore = res.localBest;
    if (res.breakthroughs > 0 || improvedOwnBest) {
      mStat.improvements++;
      mStat.stagnantRounds = 0;
    } else {
      mStat.stagnantRounds++;
    }
    mStat.breakthroughs += res.breakthroughs;

    // Reward signal strictly measures real elite progress (breakthroughs + own-best improvement + archive competitiveness)
    const gapToBest = Math.max(0, globalBestRaw - res.localBest);
    const proximityBonus = Math.exp(-gapToBest * 0.45) * 0.40;
    const stepReward =
      res.breakthroughs * 2.8 +
      (improvedOwnBest ? 0.85 : 0) +
      (beatArchiveFloor ? 0.30 : 0) +
      proximityBonus;

    // Sliding-window exponential moving average adapts smoothly across early/mid/late search phases
    mStat.emaReward = 0.70 * mStat.emaReward + 0.30 * stepReward;

    // Recompute normalized UCB budget shares across all 6 methods
    const totalRounds = ALL_METHODS.reduce((s, m) => s + methodStats[m].rounds, 0) || 1;
    let weightSum = 0;
    const rawShares: Record<SearchMethodId, number> = {} as Record<SearchMethodId, number>;
    for (const m of ALL_METHODS) {
      const st = methodStats[m];
      const w = Math.max(0.06, st.emaReward * 0.75 + 0.35 * (st.rounds / totalRounds));
      rawShares[m] = w;
      weightSum += w;
    }
    for (const m of ALL_METHODS) {
      methodStats[m].budgetShare = rawShares[m] / weightSum;
    }

    // Stream progress every ~220ms (keeps browser UI silky 60fps!)
    const afterMs = performance.now();
    if (afterMs - lastReportMs >= 220 || res.breakthroughs > 0) {
      lastReportMs = afterMs;
      const elapsedSec = Number(((afterMs - startMs) / 1000).toFixed(2));
      history.push({
        sec: elapsedSec,
        evals: totalEvals,
        best: globalBestRaw,
        activeBest: res.localBest,
      });
      if (history.length > 260) {
        // Downsample oldest half smoothly to keep chart ultra-fast even over 60-minute runs
        const thinned = history.filter((_, idx) => idx % 2 === 0 || idx > history.length - 80);
        history.length = 0;
        history.push(...thinned);
      }
      controls.onProgress(buildSnapshot(false));
    }
  }

  // Final exhaustive deterministic 2-Opt + All-30 3-Cycle polish on the Global Champion before returning!
  const finalPerm = clonePerm(globalBestPerm);
  const finalSlot = invertPerm(finalPerm);
  const fpAll = deterministicFinalPolish(finalPerm, finalSlot, freeSlots, geometry, fast, config.weights, true);
  totalEvals += fpAll.evals;
  registerCandidate(finalPerm, fpAll.score, 'path-relinking', 'Final exhaustive 2-Opt + 3-Opt polish');

  const finalSec = Number(((performance.now() - startMs) / 1000).toFixed(2));
  history.push({ sec: finalSec, evals: totalEvals, best: globalBestRaw, activeBest: globalBestRaw });

  const finalSnap = buildSnapshot(true);
  controls.onProgress(finalSnap);
  return finalSnap;
}
