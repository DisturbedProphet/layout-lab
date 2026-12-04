import {
  CompiledCorpus,
  FirmwareAugmentReport,
  GeometrySpec,
  KeyboardLayout,
  LayoutMetrics,
  MetricWeights,
  OffenderItem,
  RadarScores,
  SwapSuggestion,
  WeightProfile,
  WordEffortItem,
} from './types';
import { FINGER_SHORT, FINGER_STRENGTH, IDEAL_FINGER_LOAD } from './geometry';
import { QWERTY_KEYS, swapKeys } from './layouts';

export const DEFAULT_WEIGHTS: MetricWeights = {
  sfb: 4.0,
  sfs: 1.05,
  fullScissors: 3.6,
  halfScissors: 0.95,
  lsb: 1.15,
  redirects: 0.65,
  badRedirects: 3.4,
  inwardRolls: 0.34,
  outwardRolls: 0.08,
  alternation: 0.22,
  travel: 8.0,
  keyEffort: 10.0,
  homeRow: 0.16,
  pinkyOffHome: 1.25,
  handImbalance: 0.25,
  fingerBalance: 0.35,
  shortcuts: 0.03,
};

export const WEIGHT_PROFILES: WeightProfile[] = [
  {
    id: 'balanced',
    name: 'AKL Balanced',
    description: 'Community-standard balance of low SFBs, low scissors/redirects, crisp rolls, and calm finger effort.',
    weights: { ...DEFAULT_WEIGHTS },
  },
  {
    id: 'comfort',
    name: 'Anti-RSI Comfort',
    description: 'Heavily guards against scissors, lateral stretches, pinky off-home reach, and high key effort.',
    weights: {
      ...DEFAULT_WEIGHTS,
      sfb: 4.5,
      fullScissors: 5.5,
      halfScissors: 1.6,
      lsb: 1.9,
      badRedirects: 4.2,
      pinkyOffHome: 2.2,
      keyEffort: 14.0,
      travel: 10.0,
      shortcuts: 0.02,
    },
  },
  {
    id: 'speed',
    name: 'Pure Velocity',
    description: 'Minimizes SFB, SFS, travel distance, and bad redirects while rewarding fast rolling momentum.',
    weights: {
      ...DEFAULT_WEIGHTS,
      sfb: 5.5,
      sfs: 1.7,
      inwardRolls: 0.50,
      alternation: 0.28,
      travel: 11.0,
      badRedirects: 4.2,
      shortcuts: 0.01,
    },
  },
  {
    id: 'rolls',
    name: 'Inward Roll Flow',
    description: 'Prioritizes piano-like inward finger cascades and minimal directional reversals.',
    weights: {
      ...DEFAULT_WEIGHTS,
      inwardRolls: 0.72,
      outwardRolls: 0.05,
      alternation: 0.08,
      redirects: 1.15,
      badRedirects: 4.8,
      sfb: 4.0,
    },
  },
  {
    id: 'alternation',
    name: 'Alternation Purist',
    description: 'Maximizes crisp left-right hand bouncing and balanced unilateral load.',
    weights: {
      ...DEFAULT_WEIGHTS,
      alternation: 0.65,
      inwardRolls: 0.16,
      handImbalance: 0.55,
      redirects: 1.2,
      badRedirects: 4.0,
    },
  },
  {
    id: 'coding',
    name: 'Dev & Shortcuts',
    description: 'Values left-hand ZXCV shortcut preservation, gentle pinkies, and comfortable punctuation.',
    weights: {
      ...DEFAULT_WEIGHTS,
      shortcuts: 0.14,
      pinkyOffHome: 1.8,
      sfb: 4.0,
      lsb: 1.5,
    },
  },
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function scoreToGrade(score: number): LayoutMetrics['grade'] {
  if (score >= 90) return 'S+';
  if (score >= 85) return 'S';
  if (score >= 80) return 'A+';
  if (score >= 74) return 'A';
  if (score >= 68) return 'B+';
  if (score >= 60) return 'B';
  if (score >= 52) return 'C';
  if (score >= 42) return 'D';
  return 'F';
}

const QWERTY_SLOT_MAP = new Map<string, number>();
QWERTY_KEYS.forEach((k, idx) => QWERTY_SLOT_MAP.set(k, idx));

export function classifyTrigram(
  a: number,
  b: number,
  c: number,
  geometry: GeometrySpec
): 'alt' | 'sft' | 'in-roll' | 'out-roll' | 'one-in' | 'one-out' | 'redirect' | 'bad-redirect' | 'other' {
  const sa = geometry.slots[a];
  const sb = geometry.slots[b];
  const sc = geometry.slots[c];

  if (sa.hand !== sb.hand && sb.hand !== sc.hand) {
    return 'alt';
  }

  if (sa.hand === sb.hand && sb.hand === sc.hand) {
    if (sa.finger === sb.finger && sb.finger === sc.finger) {
      if (a !== b && b !== c) return 'sft';
      return 'other';
    }
    if (sa.finger === sb.finger || sb.finger === sc.finger) {
      return 'other';
    }
    const dir1 = sb.finger - sa.finger;
    const dir2 = sc.finger - sb.finger;
    if ((dir1 > 0 && dir2 > 0) || (dir1 < 0 && dir2 < 0)) {
      const isInward = sa.hand === 0 ? dir1 > 0 : dir1 < 0;
      return isInward ? 'one-in' : 'one-out';
    }
    const usesIndex =
      sa.finger === 3 || sa.finger === 4 ||
      sb.finger === 3 || sb.finger === 4 ||
      sc.finger === 3 || sc.finger === 4;
    return usesIndex ? 'redirect' : 'bad-redirect';
  }

  if (sa.hand === sb.hand && sb.hand !== sc.hand) {
    if (sa.finger === sb.finger) return 'other';
    const isInward = sa.hand === 0 ? sb.finger > sa.finger : sb.finger < sa.finger;
    return isInward ? 'in-roll' : 'out-roll';
  }
  if (sa.hand !== sb.hand && sb.hand === sc.hand) {
    if (sb.finger === sc.finger) return 'other';
    const isInward = sb.hand === 0 ? sc.finger > sb.finger : sc.finger < sb.finger;
    return isInward ? 'in-roll' : 'out-roll';
  }

  return 'other';
}

export function computeCompositeScore(
  m: {
    sfb: number;
    sfs: number;
    fullScissors: number;
    halfScissors: number;
    lsb: number;
    redirects: number;
    badRedirects: number;
    inwardRolls: number;
    outwardRolls: number;
    alternation: number;
    travelPerKey: number;
    keyEffort: number;
    homeRow: number;
    pinkyOffHome: number;
    handImbalance: number;
    fingerBalanceError: number;
    shortcutScore: number;
    personalizedFingerPenalty?: number;
  },
  w: MetricWeights,
  clampOutput = true
): number {
  let score = 104.0;

  score -= m.sfb * w.sfb;
  score -= Math.max(0, m.sfs - 3.5) * w.sfs;
  score -= m.fullScissors * w.fullScissors;
  score -= m.halfScissors * w.halfScissors;
  score -= m.lsb * w.lsb;
  score -= m.redirects * w.redirects;
  score -= m.badRedirects * w.badRedirects;
  score -= Math.max(0, m.travelPerKey - 0.15) * w.travel;
  score -= Math.max(0, m.keyEffort - 0.95) * w.keyEffort;
  score -= m.pinkyOffHome * w.pinkyOffHome;
  score -= Math.max(0, m.handImbalance - 3.0) * w.handImbalance;
  score -= m.fingerBalanceError * w.fingerBalance;
  if (m.personalizedFingerPenalty) {
    score -= m.personalizedFingerPenalty;
  }

  score += (m.inwardRolls - 22.0) * w.inwardRolls;
  score += (m.outwardRolls - 12.0) * w.outwardRolls;
  score += (m.alternation - 28.0) * w.alternation;
  score += (m.homeRow - 58.0) * w.homeRow;
  score += (m.shortcutScore - 50.0) * w.shortcuts;

  if (!clampOutput) {
    return score;
  }
  const displayScore = score >= 60 ? 60 + (score - 60) * 1.15 : 32 + (score + 40) * 0.28;
  return clamp(displayScore, 5, 99.5);
}

export function analyzeLayout(
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  corpus: CompiledCorpus,
  weights: MetricWeights = DEFAULT_WEIGHTS
): LayoutMetrics {
  const charToSlot = new Map<string, number>();
  for (let i = 0; i < 30; i++) {
    charToSlot.set(layout.keys[i], i);
  }

  const fingerUsage = new Array<number>(8).fill(0);
  const fingerStrain = new Array<number>(8).fill(0);
  const fspeedPerFinger = new Array<number>(8).fill(0);
  const fingerMatrix: number[][] = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
  const keyHeat = new Array<number>(30).fill(0);
  const keySfbHeat = new Array<number>(30).fill(0);

  let mappedCharFreq = 0;
  let homeRow = 0;
  let topRow = 0;
  let bottomRow = 0;
  let leftHand = 0;
  let rightHand = 0;
  let pinkyOffHome = 0;
  let centerCol = 0;
  let travelSum = 0;
  let effortSum = 0;

  const fingerMults = weights.fingerMultipliers;

  for (const [ch, freq] of corpus.unigrams.entries()) {
    const slotIdx = charToSlot.get(ch);
    if (slotIdx === undefined) continue;
    const slot = geometry.slots[slotIdx];
    const pct = freq * 100;
    mappedCharFreq += freq;
    keyHeat[slotIdx] = pct;
    fingerUsage[slot.finger] += pct;

    if (slot.row === 1) homeRow += pct;
    else if (slot.row === 0) topRow += pct;
    else bottomRow += pct;

    if (slot.hand === 0) leftHand += pct;
    else rightHand += pct;

    if ((slot.finger === 0 || slot.finger === 7) && !slot.isHome) {
      pinkyOffHome += pct;
    }
    if (slot.isCenterCol) {
      centerCol += pct;
    }

    const mult = fingerMults ? fingerMults[slot.finger] : 1.0;
    travelSum += freq * slot.distanceFromHome;
    effortSum += freq * slot.baseEffort * mult;
    fingerStrain[slot.finger] += (freq * (1.0 + slot.distanceFromHome * 1.45) * mult) / FINGER_STRENGTH[slot.finger];
  }

  const uniScale = mappedCharFreq > 0 ? 1 / mappedCharFreq : 1;
  homeRow *= uniScale;
  topRow *= uniScale;
  bottomRow *= uniScale;
  leftHand *= uniScale;
  rightHand *= uniScale;
  pinkyOffHome *= uniScale;
  centerCol *= uniScale;
  const travelPerKey = travelSum * uniScale;
  const keyEffort = effortSum * uniScale;

  for (let f = 0; f < 8; f++) {
    fingerUsage[f] *= uniScale;
    fingerStrain[f] *= uniScale * 100;
  }
  for (let i = 0; i < 30; i++) {
    keyHeat[i] *= uniScale;
  }

  // Bigrams
  let mappedBigramFreq = 0;
  let sfb = 0;
  let sfbDist = 0;
  let fullScissors = 0;
  let halfScissors = 0;
  let lsb = 0;
  let repeatRate = 0;
  let weakFingerRepeats = 0;

  const sfbOffenders: OffenderItem[] = [];
  const scissorOffenders: OffenderItem[] = [];
  const lsbOffenders: OffenderItem[] = [];
  const topSfbPairs: { from: number; to: number; seq: string; percent: number }[] = [];

  for (const bg of corpus.bigrams) {
    const a = charToSlot.get(bg.seq[0]);
    const b = charToSlot.get(bg.seq[1]);
    if (a === undefined || b === undefined) continue;
    mappedBigramFreq += bg.freq;
    const pct = bg.freq * 100;
    const cell = a * 30 + b;
    fingerMatrix[geometry.slots[a].finger][geometry.slots[b].finger] += pct;

    if (a === b) {
      repeatRate += pct;
      const f = geometry.slots[a].finger;
      if (f === 0 || f === 1 || f === 6 || f === 7) {
        weakFingerRepeats += pct;
      }
      continue;
    }

    if (geometry.sfbTable[cell]) {
      sfb += pct;
      const dist = geometry.distTable[cell];
      sfbDist += pct * dist;
      keySfbHeat[a] += pct * 0.5;
      keySfbHeat[b] += pct * 0.5;
      const f = geometry.slots[a].finger;
      fingerStrain[f] += ((bg.freq * dist * 4.2) / FINGER_STRENGTH[f]) * 100;
      fspeedPerFinger[f] += (pct * Math.pow(Math.max(dist, 0.85), 1.35)) / FINGER_STRENGTH[f];

      if (sfbOffenders.length < 12) {
        sfbOffenders.push({
          ngram: bg.seq,
          percent: pct,
          examples: corpus.exampleWords.get(bg.seq) ?? [],
          category: 'sfb',
          detail: `${FINGER_SHORT[f]} • ${dist.toFixed(2)}u hop`,
        });
      }
      if (topSfbPairs.length < 10) {
        topSfbPairs.push({ from: a, to: b, seq: bg.seq, percent: pct });
      }
    }

    if (geometry.fullScissorTable[cell]) {
      fullScissors += pct;
      if (scissorOffenders.length < 10) {
        const fa = geometry.slots[a].finger;
        const fb = geometry.slots[b].finger;
        scissorOffenders.push({
          ngram: bg.seq,
          percent: pct,
          examples: corpus.exampleWords.get(bg.seq) ?? [],
          category: 'scissor',
          detail: `Full scissor (${FINGER_SHORT[fa]}↔${FINGER_SHORT[fb]})`,
        });
      }
    } else if (geometry.halfScissorTable[cell]) {
      halfScissors += pct;
      if (scissorOffenders.length < 10 && pct >= 0.12) {
        const fa = geometry.slots[a].finger;
        const fb = geometry.slots[b].finger;
        scissorOffenders.push({
          ngram: bg.seq,
          percent: pct,
          examples: corpus.exampleWords.get(bg.seq) ?? [],
          category: 'scissor',
          detail: `Half scissor (${FINGER_SHORT[fa]}↔${FINGER_SHORT[fb]})`,
        });
      }
    }

    if (geometry.lsbTable[cell]) {
      lsb += pct;
      if (lsbOffenders.length < 10) {
        const fa = geometry.slots[a].finger;
        const fb = geometry.slots[b].finger;
        lsbOffenders.push({
          ngram: bg.seq,
          percent: pct,
          examples: corpus.exampleWords.get(bg.seq) ?? [],
          category: 'lsb',
          detail: `Lateral stretch (${FINGER_SHORT[fa]}→${FINGER_SHORT[fb]})`,
        });
      }
    }
  }

  const bgScale = mappedBigramFreq > 0 ? 1 / mappedBigramFreq : 1;
  sfb *= bgScale;
  sfbDist *= bgScale;
  fullScissors *= bgScale;
  halfScissors *= bgScale;
  lsb *= bgScale;
  repeatRate *= bgScale;
  weakFingerRepeats *= bgScale;
  for (let i = 0; i < 30; i++) keySfbHeat[i] *= bgScale;
  for (let f = 0; f < 8; f++) {
    fspeedPerFinger[f] *= bgScale;
    for (let f2 = 0; f2 < 8; f2++) {
      fingerMatrix[f][f2] *= bgScale;
    }
  }
  sfbOffenders.forEach((o) => (o.percent *= bgScale));
  scissorOffenders.forEach((o) => (o.percent *= bgScale));
  lsbOffenders.forEach((o) => (o.percent *= bgScale));
  topSfbPairs.forEach((p) => (p.percent *= bgScale));

  // Skip-1 bigrams: SFS-1, LSS (Lateral Stretch Skipgram), Scissor Skipgram
  let mappedSkipFreq = 0;
  let sfs = 0;
  let lss = 0;
  let scissorSkip = 0;
  const fspeedSkip1 = new Array<number>(8).fill(0);

  for (const sg of corpus.skipgrams) {
    const a = charToSlot.get(sg.seq[0]);
    const b = charToSlot.get(sg.seq[1]);
    if (a === undefined || b === undefined) continue;
    mappedSkipFreq += sg.freq;
    const pct = sg.freq * 100;
    const cell = a * 30 + b;
    if (a !== b && geometry.sfbTable[cell]) {
      sfs += pct;
      const f = geometry.slots[a].finger;
      const dist = geometry.distTable[cell];
      fspeedSkip1[f] += (pct * Math.max(dist, 0.85) * 0.34) / FINGER_STRENGTH[f];
    }
    if (geometry.lsbTable[cell]) lss += pct;
    if (geometry.fullScissorTable[cell]) scissorSkip += pct;
  }
  const sgScale = mappedSkipFreq > 0 ? 1 / mappedSkipFreq : 1;
  sfs *= sgScale;
  lss *= sgScale;
  scissorSkip *= sgScale;
  for (let f = 0; f < 8; f++) fspeedPerFinger[f] += fspeedSkip1[f] * sgScale;

  // Skip-2 bigrams (SFS-2)
  let mappedSkip2Freq = 0;
  let sfs2 = 0;
  const fspeedSkip2 = new Array<number>(8).fill(0);
  for (const s2 of corpus.skip2grams) {
    const a = charToSlot.get(s2.seq[0]);
    const b = charToSlot.get(s2.seq[1]);
    if (a === undefined || b === undefined) continue;
    mappedSkip2Freq += s2.freq;
    const pct = s2.freq * 100;
    const cell = a * 30 + b;
    if (a !== b && geometry.sfbTable[cell]) {
      sfs2 += pct;
      const f = geometry.slots[a].finger;
      const dist = geometry.distTable[cell];
      fspeedSkip2[f] += (pct * Math.max(dist, 0.85) * 0.14) / FINGER_STRENGTH[f];
    }
  }
  const sg2Scale = mappedSkip2Freq > 0 ? 1 / mappedSkip2Freq : 1;
  sfs2 *= sg2Scale;
  for (let f = 0; f < 8; f++) fspeedPerFinger[f] += fspeedSkip2[f] * sg2Scale;

  const fspeed = fspeedPerFinger.reduce((sum, v) => sum + v, 0);

  // Trigrams (including Alt-SFS: L-R-L / R-L-R where 1st & 3rd use same finger!)
  let mappedTriFreq = 0;
  let alternation = 0;
  let altSfs = 0;
  let inwardRolls = 0;
  let outwardRolls = 0;
  let oneHandIn = 0;
  let oneHandOut = 0;
  let redirects = 0;
  let badRedirects = 0;
  let sft = 0;
  const badRedirectOffenders: OffenderItem[] = [];

  for (const tg of corpus.trigrams) {
    const a = charToSlot.get(tg.seq[0]);
    const b = charToSlot.get(tg.seq[1]);
    const c = charToSlot.get(tg.seq[2]);
    if (a === undefined || b === undefined || c === undefined) continue;
    mappedTriFreq += tg.freq;
    const pct = tg.freq * 100;
    const cls = classifyTrigram(a, b, c, geometry);
    switch (cls) {
      case 'alt':
        alternation += pct;
        if (a !== c && geometry.slots[a].finger === geometry.slots[c].finger) {
          altSfs += pct;
        }
        break;
      case 'in-roll':
        inwardRolls += pct;
        break;
      case 'out-roll':
        outwardRolls += pct;
        break;
      case 'one-in':
        oneHandIn += pct;
        inwardRolls += pct;
        break;
      case 'one-out':
        oneHandOut += pct;
        outwardRolls += pct;
        break;
      case 'redirect':
        redirects += pct;
        break;
      case 'bad-redirect':
        redirects += pct;
        badRedirects += pct;
        if (badRedirectOffenders.length < 10) {
          const fa = FINGER_SHORT[geometry.slots[a].finger];
          const fb = FINGER_SHORT[geometry.slots[b].finger];
          const fc = FINGER_SHORT[geometry.slots[c].finger];
          badRedirectOffenders.push({
            ngram: tg.seq,
            percent: pct,
            examples: corpus.exampleWords.get(tg.seq) ?? [],
            category: 'bad-redirect',
            detail: `Weak redirect (${fa}→${fb}→${fc})`,
          });
        }
        break;
      case 'sft':
        sft += pct;
        break;
    }
  }

  const tgScale = mappedTriFreq > 0 ? 1 / mappedTriFreq : 1;
  alternation *= tgScale;
  altSfs *= tgScale;
  inwardRolls *= tgScale;
  outwardRolls *= tgScale;
  oneHandIn *= tgScale;
  oneHandOut *= tgScale;
  redirects *= tgScale;
  badRedirects *= tgScale;
  sft *= tgScale;
  badRedirectOffenders.forEach((o) => (o.percent *= tgScale));

  // Same-Hand Strings & Hardest / Smoothest Words Analysis
  let streakCountSum = 0;
  let streakLenSum = 0;
  let totalWordsWeighted = 0;
  let wordsWith4Plus = 0;
  let longestSameHandWord: LayoutMetrics['longestSameHandWord'] = null;
  const wordEvaluations: WordEffortItem[] = [];

  const maxWordsEval = Math.min(corpus.words.length, 2500);
  for (let wIdx = 0; wIdx < maxWordsEval; wIdx++) {
    const wEntry = corpus.words[wIdx];
    const word = wEntry.word;
    const slots: number[] = [];
    for (let i = 0; i < word.length; i++) {
      const s = charToSlot.get(word[i]);
      if (s !== undefined) slots.push(s);
    }
    if (slots.length < 2) continue;

    let curHand = geometry.slots[slots[0]].hand;
    let curRun = 1;
    let maxRun = 1;
    let maxRunHand = curHand;
    let wordEffort = geometry.slots[slots[0]].baseEffort;
    let wSfb = 0;
    let wScissor = 0;
    let wRedir = 0;
    let wInRoll = 0;

    for (let i = 1; i < slots.length; i++) {
      const prev = slots[i - 1];
      const curr = slots[i];
      const cell = prev * 30 + curr;
      const slot = geometry.slots[curr];
      wordEffort += slot.baseEffort;

      if (slot.hand === curHand) {
        curRun++;
        if (curRun > maxRun) {
          maxRun = curRun;
          maxRunHand = curHand;
        }
      } else {
        streakLenSum += curRun * wEntry.count;
        streakCountSum += wEntry.count;
        curHand = slot.hand;
        curRun = 1;
      }

      if (geometry.sfbTable[cell]) {
        wSfb++;
        wordEffort += 3.2 * geometry.distTable[cell];
      } else if (geometry.fullScissorTable[cell]) {
        wScissor++;
        wordEffort += 2.6;
      } else if (geometry.halfScissorTable[cell]) {
        wordEffort += 0.9;
      } else if (geometry.lsbTable[cell]) {
        wordEffort += 1.25;
      } else if (geometry.inRollTable[cell]) {
        wInRoll++;
        wordEffort -= 0.22;
      }

      if (i >= 2) {
        const triCls = classifyTrigram(slots[i - 2], prev, curr, geometry);
        if (triCls === 'bad-redirect') {
          wRedir++;
          wordEffort += 2.2;
        } else if (triCls === 'redirect') {
          wRedir++;
          wordEffort += 0.95;
        }
      }
    }
    // Close final run
    streakLenSum += curRun * wEntry.count;
    streakCountSum += wEntry.count;

    totalWordsWeighted += wEntry.count;
    if (maxRun >= 4) {
      wordsWith4Plus += wEntry.count;
    }
    if (
      !longestSameHandWord ||
      maxRun > longestSameHandWord.streak ||
      (maxRun === longestSameHandWord.streak && word.length > longestSameHandWord.word.length)
    ) {
      longestSameHandWord = {
        word,
        streak: maxRun,
        hand: maxRunHand === 0 ? 'Left' : 'Right',
      };
    }

    if (slots.length >= 4) {
      wordEvaluations.push({
        word,
        count: wEntry.count,
        effortPerChar: wordEffort / slots.length,
        totalEffort: wordEffort,
        sfbCount: wSfb,
        scissorCount: wScissor,
        redirectCount: wRedir,
        inRollCount: wInRoll,
        maxHandRun: maxRun,
      });
    }
  }

  const avgSameHandStreak = streakCountSum > 0 ? streakLenSum / streakCountSum : 1.0;
  const sameHand4Plus = totalWordsWeighted > 0 ? (wordsWith4Plus / totalWordsWeighted) * 100 : 0;

  const hardestWords = [...wordEvaluations]
    .sort((a, b) => b.effortPerChar - a.effortPerChar)
    .slice(0, 12);

  const smoothestWords = wordEvaluations
    .filter((w) => w.word.length >= 5 && w.sfbCount === 0 && w.scissorCount === 0)
    .sort((a, b) => a.effortPerChar - b.effortPerChar)
    .slice(0, 10);

  const totalRolls = inwardRolls + outwardRolls;
  const rollRatio = outwardRolls > 0.01 ? inwardRolls / outwardRolls : inwardRolls;
  const totalScissors = fullScissors + halfScissors;
  const pinkyLoad = fingerUsage[0] + fingerUsage[7];
  const ringLoad = fingerUsage[1] + fingerUsage[6];
  const handImbalance = Math.abs(leftHand - rightHand);
  const maxFingerSpeed = Math.max(...fingerStrain);

  let fingerBalanceError = 0;
  for (let f = 0; f < 8; f++) {
    const excess = Math.abs(fingerUsage[f] - IDEAL_FINGER_LOAD[f]);
    const weight = f === 0 || f === 7 ? 1.5 : 1.0;
    fingerBalanceError += excess * weight * 0.25;
  }

  const shortcutChars = ['z', 'x', 'c', 'v'];
  let shortcutPts = 0;
  for (const sc of shortcutChars) {
    const slotIdx = charToSlot.get(sc);
    if (slotIdx === undefined) continue;
    const slot = geometry.slots[slotIdx];
    const qSlot = QWERTY_SLOT_MAP.get(sc);
    if (slotIdx === qSlot) shortcutPts += 25;
    else if (slot.hand === 0 && slot.row === 2) shortcutPts += 20;
    else if (slot.hand === 0) shortcutPts += 13;
    else shortcutPts += 2;
  }
  const shortcutScore = clamp(shortcutPts, 0, 100);

  // Extended one-handed OS/Browser/Editor shortcuts on left hand: Z X C V + A S F W T R
  const devShortcutChars = ['z', 'x', 'c', 'v', 'a', 's', 'f', 'w', 't', 'r'];
  let devPts = 0;
  for (const sc of devShortcutChars) {
    const slotIdx = charToSlot.get(sc);
    if (slotIdx === undefined) continue;
    const slot = geometry.slots[slotIdx];
    const qSlot = QWERTY_SLOT_MAP.get(sc);
    if (slotIdx === qSlot) devPts += 10;
    else if (slot.hand === 0) devPts += 7.5;
    else devPts += 1;
  }
  const devShortcutScore = clamp(devPts, 0, 100);

  let simPts = 0;
  for (let i = 0; i < 30; i++) {
    const ch = layout.keys[i];
    const qIdx = QWERTY_SLOT_MAP.get(ch);
    if (qIdx === undefined) continue;
    if (qIdx === i) simPts += 1;
    else if (geometry.slots[qIdx].finger === geometry.slots[i].finger) simPts += 0.45;
    else if (geometry.slots[qIdx].hand === geometry.slots[i].hand) simPts += 0.15;
  }
  const qwertySimilarity = (simPts / 30) * 100;

  const radar: RadarScores = {
    comfort: clamp(
      100 - sfb * 7.5 - fullScissors * 11 - halfScissors * 3.0 - lsb * 3.8 - pinkyOffHome * 3.5 - Math.max(0, keyEffort - 1.15) * 28,
      5,
      100
    ),
    flow: clamp(
      52 + (inwardRolls - 16) * 1.9 - redirects * 2.4 - badRedirects * 11.0 + Math.min(rollRatio, 3) * 6,
      5,
      100
    ),
    speed: clamp(
      100 - sfb * 8.2 - Math.max(0, sfs - 3.8) * 3.8 - Math.max(0, travelPerKey - 0.18) * 38 - badRedirects * 6.5 - Math.max(0, maxFingerSpeed - 28) * 0.9,
      5,
      100
    ),
    balance: clamp(
      100 - handImbalance * 2.2 - fingerBalanceError * 3.8 - Math.max(0, 72 - homeRow) * 0.9 - Math.max(0, pinkyLoad - 14) * 2.2,
      5,
      100
    ),
    alternation: clamp(
      24 + alternation * 1.95 - sft * 20 - Math.max(0, handImbalance - 5) * 1.2,
      5,
      100
    ),
    practicality: clamp(
      shortcutScore * 0.55 + qwertySimilarity * 0.25 + clamp(100 - centerCol * 2.5, 0, 100) * 0.20,
      5,
      100
    ),
  };

  const scoreInputs = {
    sfb,
    sfs,
    fullScissors,
    halfScissors,
    lsb,
    redirects,
    badRedirects,
    inwardRolls,
    outwardRolls,
    alternation,
    travelPerKey,
    keyEffort,
    homeRow,
    pinkyOffHome,
    handImbalance,
    fingerBalanceError,
    shortcutScore,
  };
  const overallScore = computeCompositeScore(scoreInputs, weights, true);
  const rawScore = computeCompositeScore(scoreInputs, weights, false);

  return {
    layoutId: layout.id,
    geometryId: geometry.id,
    corpusId: corpus.id,
    overallScore,
    rawScore,
    grade: scoreToGrade(overallScore),
    radar,
    sfb,
    sfbDistance: sfbDist,
    sfs,
    sfs2,
    altSfs,
    lss,
    scissorSkip,
    fullScissors,
    halfScissors,
    totalScissors,
    lsb,
    repeatRate,
    weakFingerRepeats,
    alternation,
    inwardRolls,
    outwardRolls,
    totalRolls,
    rollRatio,
    redirects,
    badRedirects,
    sft,
    oneHandIn,
    oneHandOut,
    fspeed,
    fspeedPerFinger,
    avgSameHandStreak,
    sameHand4Plus,
    longestSameHandWord,
    homeRow,
    topRow,
    bottomRow,
    leftHand,
    rightHand,
    handImbalance,
    pinkyLoad,
    pinkyOffHome,
    ringLoad,
    centerCol,
    travelPerKey,
    keyEffort,
    maxFingerSpeed,
    shortcutScore,
    devShortcutScore,
    qwertySimilarity,
    fingerUsage,
    fingerStrain,
    fingerMatrix,
    keyHeat,
    keySfbHeat,
    topSfbPairs,
    offenders: {
      sfb: sfbOffenders,
      scissors: scissorOffenders,
      lsb: lsbOffenders,
      badRedirects: badRedirectOffenders,
    },
    hardestWords,
    smoothestWords,
  };
}

// -----------------------------------------------------------------------------
// Ultra-Fast Typed-Array Scorer for Web Worker Metaheuristic Optimizer & Swap Advisor
// -----------------------------------------------------------------------------

export interface FastCorpusData {
  chars: string[];
  unigramFreq: Float32Array;
  biA: Uint8Array;
  biB: Uint8Array;
  biFreq: Float32Array;
  skipA: Uint8Array;
  skipB: Uint8Array;
  skipFreq: Float32Array;
  triA: Uint8Array;
  triB: Uint8Array;
  triC: Uint8Array;
  triFreq: Float32Array;
  shortcutCharIds: Int8Array;
}

export function buildFastCorpus(
  corpus: CompiledCorpus,
  alphabet: string[],
  limits?: { maxBigrams?: number; maxSkipgrams?: number; maxTrigrams?: number }
): FastCorpusData {
  // Retain up to all 900 ordered 30x30 bigrams by default so low-SFB / single-metric
  // optimization NEVER suffers from tail bigram truncation!
  const maxBi = limits?.maxBigrams ?? 900;
  const maxSkip = limits?.maxSkipgrams ?? 420;
  const maxTri = limits?.maxTrigrams ?? 550;
  const charToId = new Map<string, number>();
  alphabet.forEach((ch, idx) => charToId.set(ch, idx));

  const unigramFreq = new Float32Array(alphabet.length);
  let uniTotal = 0;
  for (const [ch, freq] of corpus.unigrams.entries()) {
    const id = charToId.get(ch);
    if (id !== undefined) {
      unigramFreq[id] = freq;
      uniTotal += freq;
    }
  }
  if (uniTotal > 0) {
    for (let i = 0; i < unigramFreq.length; i++) unigramFreq[i] = (unigramFreq[i] / uniTotal) * 100;
  }

  const allMappedBi = corpus.bigrams.filter((b) => charToId.has(b.seq[0]) && charToId.has(b.seq[1]));
  let biTotal = 0;
  for (const b of allMappedBi) biTotal += b.freq;
  const biFiltered = allMappedBi.slice(0, maxBi);
  const biA = new Uint8Array(biFiltered.length);
  const biB = new Uint8Array(biFiltered.length);
  const biFreq = new Float32Array(biFiltered.length);
  for (let i = 0; i < biFiltered.length; i++) {
    biA[i] = charToId.get(biFiltered[i].seq[0])!;
    biB[i] = charToId.get(biFiltered[i].seq[1])!;
    biFreq[i] = biTotal > 0 ? (biFiltered[i].freq / biTotal) * 100 : 0;
  }

  const allMappedSkip = corpus.skipgrams.filter((s) => charToId.has(s.seq[0]) && charToId.has(s.seq[1]));
  let skipTotal = 0;
  for (const s of allMappedSkip) skipTotal += s.freq;
  const skipFiltered = allMappedSkip.slice(0, maxSkip);
  const skipA = new Uint8Array(skipFiltered.length);
  const skipB = new Uint8Array(skipFiltered.length);
  const skipFreq = new Float32Array(skipFiltered.length);
  for (let i = 0; i < skipFiltered.length; i++) {
    skipA[i] = charToId.get(skipFiltered[i].seq[0])!;
    skipB[i] = charToId.get(skipFiltered[i].seq[1])!;
    skipFreq[i] = skipTotal > 0 ? (skipFiltered[i].freq / skipTotal) * 100 : 0;
  }

  const allMappedTri = corpus.trigrams.filter(
    (t) => charToId.has(t.seq[0]) && charToId.has(t.seq[1]) && charToId.has(t.seq[2])
  );
  let triTotal = 0;
  for (const t of allMappedTri) triTotal += t.freq;
  const triFiltered = allMappedTri.slice(0, maxTri);
  const triA = new Uint8Array(triFiltered.length);
  const triB = new Uint8Array(triFiltered.length);
  const triC = new Uint8Array(triFiltered.length);
  const triFreq = new Float32Array(triFiltered.length);
  for (let i = 0; i < triFiltered.length; i++) {
    triA[i] = charToId.get(triFiltered[i].seq[0])!;
    triB[i] = charToId.get(triFiltered[i].seq[1])!;
    triC[i] = charToId.get(triFiltered[i].seq[2])!;
    triFreq[i] = triTotal > 0 ? (triFiltered[i].freq / triTotal) * 100 : 0;
  }

  const shortcutCharIds = new Int8Array(4);
  ['z', 'x', 'c', 'v'].forEach((ch, idx) => {
    shortcutCharIds[idx] = charToId.get(ch) ?? -1;
  });

  return {
    chars: alphabet,
    unigramFreq,
    biA,
    biB,
    biFreq,
    skipA,
    skipB,
    skipFreq,
    triA,
    triB,
    triC,
    triFreq,
    shortcutCharIds,
  };
}

export function fastScorePermutation(
  slotOfChar: Uint8Array,
  geometry: GeometrySpec,
  fast: FastCorpusData,
  weights: MetricWeights
): number {
  const slots = geometry.slots;
  const sfbTable = geometry.sfbTable;
  const fullScissorTable = geometry.fullScissorTable;
  const halfScissorTable = geometry.halfScissorTable;
  const lsbTable = geometry.lsbTable;
  const fingerMults = weights.fingerMultipliers;

  const needUnigrams =
    weights.homeRow !== 0 ||
    weights.pinkyOffHome !== 0 ||
    weights.travel !== 0 ||
    weights.keyEffort !== 0 ||
    weights.handImbalance !== 0 ||
    weights.fingerBalance !== 0;
  const needBigrams =
    weights.sfb !== 0 ||
    weights.fullScissors !== 0 ||
    weights.halfScissors !== 0 ||
    weights.lsb !== 0;
  const needSkipgrams = weights.sfs !== 0;
  const needTrigrams =
    weights.inwardRolls !== 0 ||
    weights.outwardRolls !== 0 ||
    weights.alternation !== 0 ||
    weights.redirects !== 0 ||
    weights.badRedirects !== 0;
  const needShortcuts = weights.shortcuts !== 0;

  let homeRow = 0;
  let leftHand = 0;
  let rightHand = 0;
  let pinkyOffHome = 0;
  let travelPerKey = 0;
  let keyEffort = 0;

  let f0 = 0, f1 = 0, f2 = 0, f3 = 0, f4 = 0, f5 = 0, f6 = 0, f7 = 0;

  if (needUnigrams) {
    const uni = fast.unigramFreq;
    for (let cid = 0; cid < 30; cid++) {
      const pct = uni[cid];
      if (pct === 0) continue;
      const slot = slots[slotOfChar[cid]];
      const f = slot.finger;
      if (f === 0) f0 += pct;
      else if (f === 1) f1 += pct;
      else if (f === 2) f2 += pct;
      else if (f === 3) f3 += pct;
      else if (f === 4) f4 += pct;
      else if (f === 5) f5 += pct;
      else if (f === 6) f6 += pct;
      else f7 += pct;

      if (slot.row === 1) homeRow += pct;
      if (slot.hand === 0) leftHand += pct;
      else rightHand += pct;
      if ((f === 0 || f === 7) && !slot.isHome) pinkyOffHome += pct;
      const mult = fingerMults ? fingerMults[f] : 1.0;
      const frac = pct * 0.01;
      travelPerKey += frac * slot.distanceFromHome;
      keyEffort += frac * slot.baseEffort * mult;
    }
  }

  let sfb = 0;
  let fullScissors = 0;
  let halfScissors = 0;
  let lsb = 0;

  if (needBigrams) {
    const biA = fast.biA;
    const biB = fast.biB;
    const biFreq = fast.biFreq;
    const checkSfb = weights.sfb !== 0;
    const checkScissors = weights.fullScissors !== 0 || weights.halfScissors !== 0;
    const checkLsb = weights.lsb !== 0;
    for (let i = 0; i < biA.length; i++) {
      const sa = slotOfChar[biA[i]];
      const sb = slotOfChar[biB[i]];
      if (sa === sb) continue;
      const cell = sa * 30 + sb;
      const pct = biFreq[i];
      if (checkSfb && sfbTable[cell]) sfb += pct;
      if (checkScissors) {
        if (fullScissorTable[cell]) fullScissors += pct;
        else if (halfScissorTable[cell]) halfScissors += pct;
      }
      if (checkLsb && lsbTable[cell]) lsb += pct;
    }
  }

  let sfs = 0;
  if (needSkipgrams) {
    const skipA = fast.skipA;
    const skipB = fast.skipB;
    const skipFreq = fast.skipFreq;
    for (let i = 0; i < skipA.length; i++) {
      const sa = slotOfChar[skipA[i]];
      const sb = slotOfChar[skipB[i]];
      if (sa !== sb && sfbTable[sa * 30 + sb]) {
        sfs += skipFreq[i];
      }
    }
  }

  let alternation = 0;
  let inwardRolls = 0;
  let outwardRolls = 0;
  let redirects = 0;
  let badRedirects = 0;

  if (needTrigrams) {
    const triA = fast.triA;
    const triB = fast.triB;
    const triC = fast.triC;
    const triFreq = fast.triFreq;

    for (let i = 0; i < triA.length; i++) {
      const sa = slots[slotOfChar[triA[i]]];
      const sb = slots[slotOfChar[triB[i]]];
      const sc = slots[slotOfChar[triC[i]]];
      const pct = triFreq[i];

      const ha = sa.hand;
      const hb = sb.hand;
      const hc = sc.hand;

      if (ha !== hb && hb !== hc) {
        alternation += pct;
      } else if (ha === hb && hb === hc) {
        const fa = sa.finger;
        const fb = sb.finger;
        const fc = sc.finger;
        if (fa !== fb && fb !== fc) {
          const d1 = fb - fa;
          const d2 = fc - fb;
          if ((d1 > 0 && d2 > 0) || (d1 < 0 && d2 < 0)) {
            if (ha === 0 ? d1 > 0 : d1 < 0) inwardRolls += pct;
            else outwardRolls += pct;
          } else {
            redirects += pct;
            if (fa !== 3 && fa !== 4 && fb !== 3 && fb !== 4 && fc !== 3 && fc !== 4) {
              badRedirects += pct;
            }
          }
        }
      } else if (ha === hb) {
        if (sa.finger !== sb.finger) {
          if (ha === 0 ? sb.finger > sa.finger : sb.finger < sa.finger) inwardRolls += pct;
          else outwardRolls += pct;
        }
      } else {
        if (sb.finger !== sc.finger) {
          if (hb === 0 ? sc.finger > sb.finger : sc.finger < sb.finger) inwardRolls += pct;
          else outwardRolls += pct;
        }
      }
    }
  }

  const handImbalance = needUnigrams ? Math.abs(leftHand - rightHand) : 0;
  let fingerBalanceError = 0;
  if (weights.fingerBalance !== 0) {
    const fArr = [f0, f1, f2, f3, f4, f5, f6, f7];
    for (let f = 0; f < 8; f++) {
      const excess = Math.abs(fArr[f] - IDEAL_FINGER_LOAD[f]);
      fingerBalanceError += excess * (f === 0 || f === 7 ? 1.5 : 1.0) * 0.25;
    }
  }

  let shortcutScore = 0;
  if (needShortcuts) {
    const scIds = fast.shortcutCharIds;
    const qTarget = [20, 21, 22, 23];
    for (let k = 0; k < 4; k++) {
      const cid = scIds[k];
      if (cid < 0) continue;
      const sIdx = slotOfChar[cid];
      const s = slots[sIdx];
      if (sIdx === qTarget[k]) shortcutScore += 25;
      else if (s.hand === 0 && s.row === 2) shortcutScore += 20;
      else if (s.hand === 0) shortcutScore += 13;
      else shortcutScore += 2;
    }
  }

  return computeCompositeScore(
    {
      sfb,
      sfs,
      fullScissors,
      halfScissors,
      lsb,
      redirects,
      badRedirects,
      inwardRolls,
      outwardRolls,
      alternation,
      travelPerKey,
      keyEffort,
      homeRow,
      pinkyOffHome,
      handImbalance,
      fingerBalanceError,
      shortcutScore,
    },
    weights,
    false
  );
}

// -----------------------------------------------------------------------------
// Smart Swap Advisor (Exhaustively tests all 435 single 2-key swaps in <8ms!)
// -----------------------------------------------------------------------------

export function findTopSwaps(
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  corpus: CompiledCorpus,
  weights: MetricWeights = DEFAULT_WEIGHTS,
  topN = 5
): SwapSuggestion[] {
  const fast = buildFastCorpus(corpus, layout.keys);
  const slotOfChar = new Uint8Array(30);
  for (let i = 0; i < 30; i++) slotOfChar[i] = i;

  const baseFast = fastScorePermutation(slotOfChar, geometry, fast, weights);
  const candidates: { a: number; b: number; fastDelta: number }[] = [];

  for (let a = 0; a < 30; a++) {
    for (let b = a + 1; b < 30; b++) {
      // Swap char a (at slot a) and char b (at slot b)
      slotOfChar[a] = b;
      slotOfChar[b] = a;
      const sc = fastScorePermutation(slotOfChar, geometry, fast, weights);
      slotOfChar[a] = a;
      slotOfChar[b] = b;

      if (sc > baseFast + 0.05) {
        candidates.push({ a, b, fastDelta: sc - baseFast });
      }
    }
  }

  candidates.sort((x, y) => y.fastDelta - x.fastDelta);
  const baseFull = analyzeLayout(layout, geometry, corpus, weights);

  const results: SwapSuggestion[] = [];
  for (const cand of candidates.slice(0, topN * 2)) {
    const swapped = swapKeys(layout.keys, cand.a, cand.b);
    const nextMetrics = analyzeLayout({ ...layout, keys: swapped }, geometry, corpus, weights);
    const scoreDelta = nextMetrics.overallScore - baseFull.overallScore;
    if (scoreDelta > 0.04) {
      results.push({
        slotA: cand.a,
        slotB: cand.b,
        charA: layout.keys[cand.a],
        charB: layout.keys[cand.b],
        scoreDelta,
        newScore: nextMetrics.overallScore,
        sfbDelta: nextMetrics.sfb - baseFull.sfb,
        inRollDelta: nextMetrics.inwardRolls - baseFull.inwardRolls,
        badRedirectDelta: nextMetrics.badRedirects - baseFull.badRedirects,
      });
    }
    if (results.length >= topN) break;
  }

  return results.sort((a, b) => b.scoreDelta - a.scoreDelta);
}

// -----------------------------------------------------------------------------
// Firmware & Thumb Key What-If Simulator (Repeat Key, Magic Key, Thumb Alpha)
// -----------------------------------------------------------------------------

export function analyzeFirmwareAugments(
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  corpus: CompiledCorpus,
  weights: MetricWeights = DEFAULT_WEIGHTS
): FirmwareAugmentReport {
  const base = analyzeLayout(layout, geometry, corpus, weights);

  // 1. Repeat Key: offloads double letters to a dedicated thumb repeat key
  const repeatKey = {
    eliminatedRepeatsPct: base.repeatRate,
    weakFingerRepeatsSavedPct: base.weakFingerRepeats,
    estimatedScoreGain: Number((base.repeatRate * 0.42 + base.weakFingerRepeats * 1.1).toFixed(2)),
  };

  // 2. Magic / Adaptive Key: resolves top 6 worst SFB bigrams via contextual thumb tap
  const top6 = base.offenders.sfb.slice(0, 6);
  const sfbReductionPct = top6.reduce((sum, item) => sum + item.percent, 0);
  const magicKey = {
    coveredBigrams: top6.map((item) => ({ seq: item.ngram, pct: item.percent })),
    sfbReductionPct,
    newSfbPct: Math.max(0, base.sfb - sfbReductionPct),
    estimatedScoreGain: Number((sfbReductionPct * weights.sfb * 0.92).toFixed(2)),
  };

  // 3. Thumb Alpha Key: evaluate moving high-frequency candidate letters onto a zero-effort thumb key
  const thumbCandidates = ['e', 't', 'r', 'n', 'h', 's'];
  const charToSlot = new Map<string, number>();
  layout.keys.forEach((k, idx) => charToSlot.set(k, idx));

  const thumbAlphaOptions = thumbCandidates
    .map((ch) => {
      const slotIdx = charToSlot.get(ch);
      if (slotIdx === undefined) return null;
      const slot = geometry.slots[slotIdx];
      const freqPct = base.keyHeat[slotIdx] ?? 0;

      // Exact SFBs eliminated when `ch` moves to thumb
      let sfbSaved = 0;
      let mappedBi = 0;
      for (const bg of corpus.bigrams) {
        const a = charToSlot.get(bg.seq[0]);
        const b = charToSlot.get(bg.seq[1]);
        if (a === undefined || b === undefined) continue;
        mappedBi += bg.freq;
        if (a !== b && (a === slotIdx || b === slotIdx) && geometry.sfbTable[a * 30 + b]) {
          sfbSaved += bg.freq * 100;
        }
      }
      if (mappedBi > 0) sfbSaved /= mappedBi;

      const travelSavedPerKey = (freqPct / 100) * slot.distanceFromHome;
      const homeRowGainPct = slot.isHome ? 0 : freqPct;
      const estimatedScoreGain =
        sfbSaved * weights.sfb +
        travelSavedPerKey * weights.travel +
        homeRowGainPct * weights.homeRow +
        (freqPct / 100) * Math.max(0, slot.baseEffort - 0.65) * weights.keyEffort;

      return {
        char: ch,
        currentSlot: slotIdx,
        sfbSavedPct: Number(sfbSaved.toFixed(2)),
        travelSavedPerKey: Number(travelSavedPerKey.toFixed(3)),
        homeRowGainPct: Number(homeRowGainPct.toFixed(1)),
        estimatedScoreGain: Number(estimatedScoreGain.toFixed(2)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.estimatedScoreGain - a.estimatedScoreGain);

  return {
    repeatKey,
    magicKey,
    thumbAlphaOptions,
  };
}

// -----------------------------------------------------------------------------
// Live Phrase Finger-Path Analyzer
// -----------------------------------------------------------------------------

export interface PhraseStep {
  char: string;
  slotIndex: number | null;
  finger: number | null;
  hand: number | null;
  event: 'normal' | 'sfb' | 'scissor' | 'lsb' | 'in-roll' | 'out-roll' | 'alt' | 'repeat';
  distance: number;
}

export interface PhraseAnalysis {
  steps: PhraseStep[];
  sfbCount: number;
  scissorCount: number;
  lsbCount: number;
  inRollCount: number;
  outRollCount: number;
  altCount: number;
  totalTravel: number;
  totalEffort: number;
}

export function analyzePhrase(phrase: string, layout: KeyboardLayout, geometry: GeometrySpec): PhraseAnalysis {
  const charToSlot = new Map<string, number>();
  layout.keys.forEach((k, i) => charToSlot.set(k, i));

  const steps: PhraseStep[] = [];
  let prevSlot: number | null = null;
  let sfbCount = 0;
  let scissorCount = 0;
  let lsbCount = 0;
  let inRollCount = 0;
  let outRollCount = 0;
  let altCount = 0;
  let totalTravel = 0;
  let totalEffort = 0;

  for (const rawCh of phrase) {
    const ch = rawCh.toLowerCase();
    const slotIdx = charToSlot.get(ch) ?? null;
    if (slotIdx === null) {
      steps.push({ char: rawCh, slotIndex: null, finger: null, hand: null, event: 'normal', distance: 0 });
      prevSlot = null;
      continue;
    }

    const slot = geometry.slots[slotIdx];
    totalTravel += slot.distanceFromHome;
    totalEffort += slot.baseEffort;

    let event: PhraseStep['event'] = 'normal';
    let dist = slot.distanceFromHome;

    if (prevSlot !== null) {
      const cell = prevSlot * 30 + slotIdx;
      const prev = geometry.slots[prevSlot];
      if (prevSlot === slotIdx) {
        event = 'repeat';
      } else if (geometry.sfbTable[cell]) {
        event = 'sfb';
        sfbCount++;
        dist = geometry.distTable[cell];
      } else if (geometry.fullScissorTable[cell] || geometry.halfScissorTable[cell]) {
        event = 'scissor';
        scissorCount++;
      } else if (geometry.lsbTable[cell]) {
        event = 'lsb';
        lsbCount++;
      } else if (prev.hand !== slot.hand) {
        event = 'alt';
        altCount++;
      } else if (geometry.inRollTable[cell]) {
        event = 'in-roll';
        inRollCount++;
      } else if (geometry.outRollTable[cell]) {
        event = 'out-roll';
        outRollCount++;
      }
    }

    steps.push({
      char: rawCh,
      slotIndex: slotIdx,
      finger: slot.finger,
      hand: slot.hand,
      event,
      distance: dist,
    });
    prevSlot = slotIdx;
  }

  return {
    steps,
    sfbCount,
    scissorCount,
    lsbCount,
    inRollCount,
    outRollCount,
    altCount,
    totalTravel,
    totalEffort,
  };
}
