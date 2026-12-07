export type FingerId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
// 0: Left Pinky, 1: Left Ring, 2: Left Middle, 3: Left Index
// 4: Right Index, 5: Right Middle, 6: Right Ring, 7: Right Pinky

export type HandId = 0 | 1; // 0 = Left, 1 = Right

export type HardwareGeometryId = 'ansi' | 'ansi-angle' | 'ortho' | 'colstag';

export type CorpusId =
  | 'mt-quotes-xl'
  | 'mt-quotes-med'
  | 'english-10k'
  | 'english-legal-med'
  | 'prose'
  | 'monkeytype'
  | 'chat'
  | 'technical'
  | 'code-ts-js'
  | 'code-python'
  | 'code-rust'
  | 'code-cpp'
  | 'code-go-java'
  | 'code'
  | 'python'
  | 'lang-french'
  | 'lang-german'
  | 'lang-spanish'
  | 'lang-italian'
  | 'lang-dutch'
  | 'lang-portuguese'
  | 'custom';

export type CorpusCategory = 'English' | 'Programming' | 'Languages' | 'Quick Built-In';

export interface CorpusCatalogItem {
  id: Exclude<CorpusId, 'custom'>;
  name: string;
  category: CorpusCategory;
  description: string;
  approxChars: string;
  file?: string; // present for large static corpora under /corpora/
}

export type LayoutFamily = 'Modern Roll' | 'Alternation' | 'Transitional' | 'Historic' | 'Experimental' | 'Generated' | 'Personalized';

export interface KeyboardLayout {
  id: string;
  name: string;
  /** 30 lowercase single-character strings: row 0 (0..9), row 1 (10..19), row 2 (20..29) */
  keys: string[];
  author: string;
  year: number;
  family: LayoutFamily;
  tagline: string;
  description: string;
  isCustom?: boolean;
  isPersonalized?: boolean;
  createdAt?: number;
}

export interface KeySlotGeometry {
  index: number;
  row: 0 | 1 | 2;
  col: number; // 0..9
  x: number; // in key units
  y: number; // in key units
  finger: FingerId;
  hand: HandId;
  isHome: boolean;
  isCenterCol: boolean;
  baseEffort: number;
  distanceFromHome: number;
}

export interface GeometrySpec {
  id: HardwareGeometryId;
  name: string;
  shortName: string;
  description: string;
  slots: KeySlotGeometry[];
  /** Precomputed 30x30 flat tables for ultra-fast analysis & optimization */
  distTable: Float32Array;
  sfbTable: Uint8Array; // 1 if same finger & distinct key
  fullScissorTable: Uint8Array;
  halfScissorTable: Uint8Array;
  lsbTable: Uint8Array;
  inRollTable: Uint8Array; // 1 if same-hand inward bigram
  outRollTable: Uint8Array; // 1 if same-hand outward bigram
}

export interface NGramEntry {
  seq: string;
  count: number;
  freq: number; // normalized 0..1
}

export interface WordEntry {
  word: string;
  count: number;
}

export interface CompiledCorpus {
  id: CorpusId;
  name: string;
  description: string;
  rawLength: number;
  charCount: number;
  bigramCount: number;
  skipgramCount: number;
  skip2Count: number;
  trigramCount: number;
  /** Map char -> freq (0..1) */
  unigrams: Map<string, number>;
  /** Top bigrams sorted by freq descending */
  bigrams: NGramEntry[];
  /** Top skip-1 bigrams (A _ B) sorted by freq descending */
  skipgrams: NGramEntry[];
  /** Top skip-2 bigrams (A _ _ B) sorted by freq descending */
  skip2grams: NGramEntry[];
  /** Top trigrams sorted by freq descending */
  trigrams: NGramEntry[];
  /** Unique corpus words sorted by frequency for word-effort & streak analysis */
  words: WordEntry[];
  /** Sample words indexed by bigram/trigram for human-readable offender examples */
  exampleWords: Map<string, string[]>;
}

export interface OffenderItem {
  ngram: string;
  percent: number;
  examples: string[];
  category: 'sfb' | 'scissor' | 'lsb' | 'bad-redirect' | 'sfs';
  detail: string;
}

export interface WordEffortItem {
  word: string;
  count: number;
  effortPerChar: number;
  totalEffort: number;
  sfbCount: number;
  scissorCount: number;
  redirectCount: number;
  inRollCount: number;
  maxHandRun: number;
}

export interface SwapSuggestion {
  slotA: number;
  slotB: number;
  charA: string;
  charB: string;
  scoreDelta: number;
  newScore: number;
  sfbDelta: number;
  inRollDelta: number;
  badRedirectDelta: number;
}

export interface FirmwareAugmentReport {
  repeatKey: {
    eliminatedRepeatsPct: number;
    weakFingerRepeatsSavedPct: number;
    estimatedScoreGain: number;
  };
  magicKey: {
    coveredBigrams: { seq: string; pct: number }[];
    sfbReductionPct: number;
    newSfbPct: number;
    estimatedScoreGain: number;
  };
  thumbAlphaOptions: {
    char: string;
    currentSlot: number;
    sfbSavedPct: number;
    travelSavedPerKey: number;
    homeRowGainPct: number;
    estimatedScoreGain: number;
  }[];
}

export interface RadarScores {
  comfort: number;      // 0..100
  flow: number;         // 0..100
  speed: number;        // 0..100
  balance: number;      // 0..100
  alternation: number;  // 0..100
  practicality: number; // 0..100
}

export interface LayoutMetrics {
  layoutId: string;
  geometryId: HardwareGeometryId;
  corpusId: CorpusId;

  // Composite & Pillar scores (0..100)
  overallScore: number;
  /** Exact unclamped composite score used for ranking/tie-breaking under extreme or single-metric objectives */
  rawScore: number;
  grade: 'S+' | 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D' | 'F';
  radar: RadarScores;

  // Core Bigram Metrics (% of all bigrams)
  sfb: number;
  sfbDistance: number; // avg key-units per 100 bigrams
  sfs: number;         // Skip-1 Same-Finger Skipgrams (% of skip-1)
  sfs2: number;        // Skip-2 Same-Finger Skipgrams (% of skip-2)
  altSfs: number;      // Alternating Same-Finger Skipgrams (L-R-L / R-L-R same finger)
  lss: number;         // Lateral Stretch Skipgrams (skip-1 LSB)
  scissorSkip: number; // Scissor Skipgrams (skip-1 full scissor)
  fullScissors: number;
  halfScissors: number;
  totalScissors: number;
  lsb: number;
  repeatRate: number;
  weakFingerRepeats: number;

  // Core Trigram / Flow Metrics (% of all trigrams)
  alternation: number;
  inwardRolls: number;
  outwardRolls: number;
  totalRolls: number;
  rollRatio: number; // inward / outward
  redirects: number;
  badRedirects: number;
  sft: number; // same-finger trigrams
  oneHandIn: number;
  oneHandOut: number;

  // Same-Hand Streaks & Oxeylyzer Finger Speed
  fspeed: number;            // Weighted finger speed strain (lower = faster/cleaner)
  fspeedPerFinger: number[]; // length 8
  avgSameHandStreak: number; // avg consecutive strokes on one hand within words
  sameHand4Plus: number;     // % of words containing 4+ consecutive same-hand letters
  longestSameHandWord: { word: string; streak: number; hand: 'Left' | 'Right' } | null;

  // Spatial & Biomechanical Metrics
  homeRow: number;
  topRow: number;
  bottomRow: number;
  leftHand: number;
  rightHand: number;
  handImbalance: number; // abs(L - R)
  pinkyLoad: number;
  pinkyOffHome: number;
  ringLoad: number;
  centerCol: number;
  travelPerKey: number;  // key units per stroke
  keyEffort: number;     // Carpalx-like effort score (lower = better)
  maxFingerSpeed: number; // bottleneck finger strain index

  // Practicality
  shortcutScore: number;     // 0..100 (Z/X/C/V left-hand accessibility)
  devShortcutScore: number;  // 0..100 (A/S/F/T/W/R + Z/X/C/V left-hand one-handed shortcuts)
  qwertySimilarity: number;  // 0..100 (% matching QWERTY slot or finger)

  // Detailed breakdowns
  fingerUsage: number[]; // length 8, percentages summing ~100
  fingerStrain: number[]; // length 8, relative strain score
  fingerMatrix: number[][]; // 8x8 bigram % matrix (fromFinger -> toFinger)
  keyHeat: number[];     // length 30, frequency % per slot
  keySfbHeat: number[];  // length 30, SFB contribution % per slot
  topSfbPairs: { from: number; to: number; seq: string; percent: number }[];
  offenders: {
    sfb: OffenderItem[];
    scissors: OffenderItem[];
    lsb: OffenderItem[];
    badRedirects: OffenderItem[];
  };
  hardestWords: WordEffortItem[];
  smoothestWords: WordEffortItem[];
}

export interface WeightProfile {
  id: string;
  name: string;
  description: string;
  weights: MetricWeights;
  isCustom?: boolean;
}

export interface MetricWeights {
  sfb: number;
  sfs: number;
  fullScissors: number;
  halfScissors: number;
  lsb: number;
  redirects: number;
  badRedirects: number;
  inwardRolls: number;   // reward
  outwardRolls: number;  // mild reward
  alternation: number;   // reward
  travel: number;
  keyEffort: number;
  homeRow: number;       // reward
  pinkyOffHome: number;
  handImbalance: number;
  fingerBalance: number;
  shortcuts: number;     // reward
  /** Optional personalized multipliers per finger (length 8, default 1.0) */
  fingerMultipliers?: number[];
}

export type OptimizerAlgorithm = 'annealing' | 'genetic' | 'tabu';

export interface OptimizerConfig {
  algorithm: OptimizerAlgorithm;
  geometryId: HardwareGeometryId;
  weights: MetricWeights;
  lockedIndices: number[];
  seedKeys: string[] | null; // null = random start
  iterations: number;
  populationSize?: number;
  initialTemp?: number;
  coolingRate?: number;
  tabuTenure?: number;
}

export interface OptimizerSnapshot {
  iteration: number;
  totalIterations: number;
  bestScore: number;
  currentScore: number;
  bestKeys: string[];
  evalsPerSec: number;
  temperature?: number;
  generation?: number;
  done: boolean;
  history: { iter: number; best: number; current: number }[];
}

export interface KeystrokeSample {
  char: string;
  expected: string;
  correct: boolean;
  downAt: number;
  upAt: number;
  dwellMs: number;
  flightMs: number | null; // IKI from previous downAt
  overlapMs: number | null; // prev upAt - curr downAt (>0 means rolled overlap)
  finger: FingerId | null;
  prevFinger: FingerId | null;
  slotIndex: number | null;
  prevSlotIndex: number | null;
}

export interface BiometricTypingProfile {
  id: string;
  label: string;
  createdAt: number;
  source: 'measured' | 'typeracer' | 'simulated';
  wpm: number;
  accuracy: number;
  sampleCount: number;
  archetype: string;
  archetypeSummary: string;

  /** Per-finger average IKI in ms (length 8) */
  fingerLatencyMs: number[];
  /** Per-finger average dwell in ms (length 8) */
  fingerDwellMs: number[];
  /** Per-finger error rate 0..1 (length 8) */
  fingerErrorRate: number[];
  /** Derived personal penalty multipliers per finger (0.7..2.2) */
  fingerMultipliers: number[];

  /** Transition timings in ms */
  sfbMs: number;
  inwardRollMs: number;
  outwardRollMs: number;
  alternationMs: number;
  rowJumpMs: number;
  scissorMs: number;

  /** Derived behavioral traits */
  rolloverRatio: number;        // 0..1 (% overlapping keystrokes)
  rollAffinity: number;         // -1 (pure alternator) to +1 (strong roller)
  handDominance: number;        // -1 (left faster) to +1 (right faster)
  weakestFingers: FingerId[];
  strongestFingers: FingerId[];

  /** Optional custom writing text blended into optimization */
  personalText?: string;
}
