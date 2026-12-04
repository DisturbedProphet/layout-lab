import { CompiledCorpus, GeometrySpec, MetricWeights } from './types';
import { buildFastCorpus, FastCorpusData, fastScorePermutation } from './analyzer';

/**
 * Returns true when `weights` is purely minimizing SFB (all other 16 weights are 0).
 */
export function isPureSfbWeights(w: MetricWeights): boolean {
  return (
    w.sfb > 0 &&
    w.sfs === 0 &&
    w.fullScissors === 0 &&
    w.halfScissors === 0 &&
    w.lsb === 0 &&
    w.redirects === 0 &&
    w.badRedirects === 0 &&
    w.inwardRolls === 0 &&
    w.outwardRolls === 0 &&
    w.alternation === 0 &&
    w.travel === 0 &&
    w.keyEffort === 0 &&
    w.homeRow === 0 &&
    w.pinkyOffHome === 0 &&
    w.handImbalance === 0 &&
    w.fingerBalance === 0 &&
    w.shortcuts === 0
  );
}

/**
 * Returns true when SFB accounts for the overwhelming majority (>= 75%) of active objective
 * sensitivity (so seeding with an exact 30-key 8-finger SFB partition is highly beneficial).
 */
export function isSfbDominantWeights(w: MetricWeights): boolean {
  if (w.sfb <= 0) return false;
  // Normalize each weight by its typical metric span to compare effective objective influence
  const sfbMag = w.sfb * 1.5;
  const otherMag =
    w.sfs * 2.5 +
    w.fullScissors * 1.0 +
    w.halfScissors * 2.0 +
    w.lsb * 2.5 +
    w.redirects * 3.0 +
    w.badRedirects * 1.0 +
    w.inwardRolls * 12.0 +
    w.outwardRolls * 6.0 +
    w.alternation * 12.0 +
    w.travel * 0.35 +
    w.keyEffort * 0.45 +
    w.homeRow * 12.0 +
    w.pinkyOffHome * 2.0 +
    w.handImbalance * 4.0 +
    w.fingerBalance * 3.0 +
    w.shortcuts * 25.0;
  return sfbMag >= otherMag * 3.0;
}

/**
 * Returns true when none of the finger-load / pinky / effort weights are active,
 * allowing Exact Core-16 to explore arbitrary finger loads within physical slot capacities.
 */
export function hasNoLoadConstraints(w: MetricWeights): boolean {
  return (
    w.fingerBalance === 0 &&
    w.pinkyOffHome === 0 &&
    w.keyEffort === 0 &&
    w.travel === 0 &&
    w.homeRow === 0 &&
    w.handImbalance === 0
  );
}

/**
 * Builds the exact 30×30 symmetric bigram matrix (percentage of ALL mapped corpus bigrams,
 * zero truncation!) where symBi[a * 30 + b] = pct(a,b) + pct(b,a) for a != b.
 */
export function buildSymmetricBigramMatrix(
  corpus: CompiledCorpus,
  alphabet: string[]
): { symBi: Float64Array; uniPct: Float64Array } {
  const charToId = new Map<string, number>();
  alphabet.forEach((ch, idx) => charToId.set(ch, idx));

  const uniPct = new Float64Array(30);
  let uniTotal = 0;
  for (const [ch, freq] of corpus.unigrams.entries()) {
    const id = charToId.get(ch);
    if (id !== undefined) {
      uniPct[id] = freq;
      uniTotal += freq;
    }
  }
  if (uniTotal > 0) {
    for (let i = 0; i < 30; i++) uniPct[i] = (uniPct[i] / uniTotal) * 100;
  }

  const symBi = new Float64Array(900);
  let biTotal = 0;
  for (const bg of corpus.bigrams) {
    const a = charToId.get(bg.seq[0]);
    const b = charToId.get(bg.seq[1]);
    if (a === undefined || b === undefined) continue;
    biTotal += bg.freq;
  }
  if (biTotal > 0) {
    const scale = 100 / biTotal;
    for (const bg of corpus.bigrams) {
      const a = charToId.get(bg.seq[0]);
      const b = charToId.get(bg.seq[1]);
      if (a === undefined || b === undefined || a === b) continue;
      const w = bg.freq * scale;
      symBi[a * 30 + b] += w;
      symBi[b * 30 + a] += w;
    }
  }

  return { symBi, uniPct };
}

/**
 * Deterministic PRNG (Mulberry32) so multi-start SFB partitioning is reproducible when seeded.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SfbPartitionCandidate {
  charAtSlot: Uint8Array;
  slotOfChar: Uint8Array;
  sfbPct: number;
  evals: number;
}

/**
 * Ultra-fast, exact 30-key Capacitated 8-Way Graph Partitioning solver for SFB minimization!
 *
 * Because SFB depends ONLY on which finger (0..7) each of the 30 keys sits on (and is invariant
 * to row position within each finger), this solver operates directly on the 8 finger buckets
 * using O(1) incremental delta updates over 100% of ALL corpus bigrams:
 *   1. Multi-start conflict-minimizing greedy + randomized partitions
 *   2. Exhaustive 2-Opt across all inter-finger pairs (O(1) delta per swap)
 *   3. Exhaustive 3-Cycle across all unlocked triples on distinct fingers (O(1) delta per cycle)
 *   4. Kernighan-Lin / Fiduccia-Mattheyses (KL/FM) chained swap passes to escape deep local minima
 *   5. Multi-finger ruin-and-recreate ILS kicks around the best partition
 *   6. Deterministic intra-finger slot ordering (highest-frequency letters on lowest-effort slots)
 */
export function optimizeSfbPartition(
  corpus: CompiledCorpus,
  alphabet: string[],
  geometry: GeometrySpec,
  lockedMask: Uint8Array,
  baseCharAtSlot: Uint8Array,
  options: {
    restarts?: number;
    ilsRounds?: number;
    seed?: number;
    maxCandidates?: number;
  } = {}
): { best: SfbPartitionCandidate; candidates: SfbPartitionCandidate[]; totalMovesChecked: number } {
  const restarts = options.restarts ?? 32;
  const ilsRounds = options.ilsRounds ?? 18;
  const maxCandidates = options.maxCandidates ?? 8;
  const rng = mulberry32(options.seed ?? 0x5f3759df);

  const { symBi, uniPct } = buildSymmetricBigramMatrix(corpus, alphabet);

  // Per-finger sorted slot preferences (lowest baseEffort first -> cleanest intra-finger placement)
  const fingerSlots: number[][] = Array.from({ length: 8 }, () => []);
  for (let s = 0; s < 30; s++) {
    fingerSlots[geometry.slots[s].finger].push(s);
  }
  for (let f = 0; f < 8; f++) {
    fingerSlots[f].sort((a, b) => {
      const sa = geometry.slots[a];
      const sb = geometry.slots[b];
      if (sa.isHome !== sb.isHome) return sa.isHome ? -1 : 1;
      return sa.baseEffort - sb.baseEffort;
    });
  }

  // Track locked chars & their fixed fingers
  const charLocked = new Uint8Array(30);
  const lockedFingerOfChar = new Int8Array(30).fill(-1);
  const lockedCountOnFinger = new Uint8Array(8);
  const freeChars: number[] = [];

  for (let s = 0; s < 30; s++) {
    const cid = baseCharAtSlot[s];
    if (lockedMask[s]) {
      charLocked[cid] = 1;
      const f = geometry.slots[s].finger;
      lockedFingerOfChar[cid] = f;
      lockedCountOnFinger[f]++;
    } else {
      freeChars.push(cid);
    }
  }

  // Free slot capacity per finger
  const fingerCap = new Uint8Array(8);
  for (let f = 0; f < 8; f++) {
    fingerCap[f] = fingerSlots[f].length;
  }

  // Helper: convert finger assignment (fingerOfChar[30]) -> concrete 30-key layout
  // placing locked keys in exact locked slots & unlocked keys on their finger's best remaining slots
  const materializeLayout = (fingerOfChar: Uint8Array, sfbPct: number, evals: number): SfbPartitionCandidate => {
    const charAtSlot = new Uint8Array(30);
    const slotOfChar = new Uint8Array(30);
    const slotUsed = new Uint8Array(30);

    for (let s = 0; s < 30; s++) {
      if (lockedMask[s]) {
        const cid = baseCharAtSlot[s];
        charAtSlot[s] = cid;
        slotOfChar[cid] = s;
        slotUsed[s] = 1;
      }
    }

    for (let f = 0; f < 8; f++) {
      const members: number[] = [];
      for (let c = 0; c < 30; c++) {
        if (!charLocked[c] && fingerOfChar[c] === f) members.push(c);
      }
      // Put highest-frequency letters on the best slots of that finger
      members.sort((a, b) => uniPct[b] - uniPct[a]);
      let m = 0;
      for (const s of fingerSlots[f]) {
        if (slotUsed[s]) continue;
        if (m >= members.length) break;
        const cid = members[m++];
        charAtSlot[s] = cid;
        slotOfChar[cid] = s;
        slotUsed[s] = 1;
      }
    }

    return { charAtSlot, slotOfChar, sfbPct, evals };
  };

  // Trivial case: fewer than 2 unlocked chars
  if (freeChars.length < 2) {
    const fOf = new Uint8Array(30);
    for (let s = 0; s < 30; s++) fOf[baseCharAtSlot[s]] = geometry.slots[s].finger;
    let sfb = 0;
    for (let a = 0; a < 30; a++) {
      for (let b = a + 1; b < 30; b++) {
        if (fOf[a] === fOf[b]) sfb += symBi[a * 30 + b];
      }
    }
    const cand = materializeLayout(fOf, sfb, 1);
    return { best: cand, candidates: [cand], totalMovesChecked: 1 };
  }

  // Order freeChars by descending total bigram degree so greedy initialization places hardest keys first
  const degree = new Float64Array(30);
  for (let a = 0; a < 30; a++) {
    let sum = 0;
    for (let b = 0; b < 30; b++) sum += symBi[a * 30 + b];
    degree[a] = sum;
  }
  const freeByDegree = [...freeChars].sort((a, b) => degree[b] - degree[a]);

  // Working buffers for O(1) incremental SFB evaluation
  const fingerOf = new Uint8Array(30);
  // aff[c * 8 + f] = sum of symBi[c][u] for all u currently on finger f (u != c)
  const aff = new Float64Array(30 * 8);
  let totalMovesChecked = 0;

  const rebuildAff = (fOf: Uint8Array): number => {
    aff.fill(0);
    let sfb = 0;
    for (let a = 0; a < 30; a++) {
      const fa = fOf[a];
      const aRow = a * 30;
      const aAff = a * 8;
      for (let b = 0; b < 30; b++) {
        if (a === b) continue;
        const w = symBi[aRow + b];
        if (w === 0) continue;
        const fb = fOf[b];
        aff[aAff + fb] += w;
        if (fa === fb && a < b) sfb += w;
      }
    }
    return sfb;
  };

  // O(1) exact ΔSFB for swapping char a (on fa) with char b (on fb != fa)
  const deltaSwap2 = (a: number, b: number, fa: number, fb: number): number => {
    const ab = symBi[a * 30 + b];
    return (aff[a * 8 + fb] - ab - aff[a * 8 + fa]) + (aff[b * 8 + fa] - ab - aff[b * 8 + fb]);
  };

  // Apply 2-swap and update `aff` in O(30)
  const applySwap2 = (a: number, b: number, fa: number, fb: number): void => {
    fingerOf[a] = fb;
    fingerOf[b] = fa;
    const aRow = a * 30;
    const bRow = b * 30;
    for (let u = 0; u < 30; u++) {
      if (u === a || u === b) continue;
      const wa = symBi[u * 30 + a];
      const wb = symBi[u * 30 + b];
      if (wa !== 0 || wb !== 0) {
        const uAff = u * 8;
        aff[uAff + fa] += wb - wa;
        aff[uAff + fb] += wa - wb;
      }
    }
    // Update a and b's own affinities for fa and fb
    const ab = symBi[aRow + b];
    aff[a * 8 + fa] += ab;
    aff[a * 8 + fb] -= ab;
    aff[b * 8 + fb] += ab;
    aff[b * 8 + fa] -= ab;
  };

  // O(1) exact ΔSFB for 3-cycle: a (fa -> fb), b (fb -> fc), c (fc -> fa) where fa, fb, fc all distinct
  const deltaCycle3 = (a: number, b: number, c: number, fa: number, fb: number, fc: number): number => {
    const ab = symBi[a * 30 + b];
    const bc = symBi[b * 30 + c];
    const ca = symBi[c * 30 + a];
    // New edges gained minus old edges lost:
    // a moves into fb (without b): + aff[a, fb] - ab - aff[a, fa]
    // b moves into fc (without c): + aff[b, fc] - bc - aff[b, fb]
    // c moves into fa (without a): + aff[c, fa] - ca - aff[c, fc]
    return (
      (aff[a * 8 + fb] - ab - aff[a * 8 + fa]) +
      (aff[b * 8 + fc] - bc - aff[b * 8 + fb]) +
      (aff[c * 8 + fa] - ca - aff[c * 8 + fc])
    );
  };

  const applyCycle3 = (a: number, b: number, c: number, fa: number, fb: number, fc: number): void => {
    // Decompose a(fa->fb), b(fb->fc), c(fc->fa) as two 2-swaps:
    // 1. swap(a, b): a->fb, b->fa
    // 2. swap(b, c): b->fc, c->fa
    applySwap2(a, b, fa, fb);
    applySwap2(b, c, fa, fc);
  };

  // Exhaustive 2-Opt + 3-Cycle hill climb to strict local optimality
  const polishLocal = (curSfb: number): number => {
    const nFree = freeChars.length;
    let sfb = curSfb;

    for (let outer = 0; outer < 12; outer++) {
      let improved = false;

      // 1. Exhaustive steepest-descent 2-Opt
      while (true) {
        let bestDelta = -1e-9;
        let bestA = -1;
        let bestB = -1;
        for (let i = 0; i < nFree; i++) {
          const a = freeChars[i];
          const fa = fingerOf[a];
          for (let j = i + 1; j < nFree; j++) {
            const b = freeChars[j];
            const fb = fingerOf[b];
            if (fa === fb) continue;
            totalMovesChecked++;
            const d = deltaSwap2(a, b, fa, fb);
            if (d < bestDelta) {
              bestDelta = d;
              bestA = a;
              bestB = b;
            }
          }
        }
        if (bestA >= 0) {
          applySwap2(bestA, bestB, fingerOf[bestA], fingerOf[bestB]);
          sfb += bestDelta;
          improved = true;
        } else {
          break;
        }
      }

      // 2. Exhaustive 3-Cycle across all unlocked triples on 3 distinct fingers
      let best3Delta = -1e-9;
      let ba = -1, bb = -1, bc = -1;
      let dir = 0; // 0: a->fb,b->fc,c->fa ; 1: a->fc,c->fb,b->fa
      for (let i = 0; i < nFree; i++) {
        const a = freeChars[i];
        const fa = fingerOf[a];
        for (let j = i + 1; j < nFree; j++) {
          const b = freeChars[j];
          const fb = fingerOf[b];
          if (fa === fb) continue;
          for (let k = j + 1; k < nFree; k++) {
            const c = freeChars[k];
            const fc = fingerOf[c];
            if (fc === fa || fc === fb) continue;
            totalMovesChecked += 2;
            const d1 = deltaCycle3(a, b, c, fa, fb, fc);
            if (d1 < best3Delta) {
              best3Delta = d1;
              ba = a; bb = b; bc = c; dir = 0;
            }
            const d2 = deltaCycle3(a, c, b, fa, fc, fb);
            if (d2 < best3Delta) {
              best3Delta = d2;
              ba = a; bb = b; bc = c; dir = 1;
            }
          }
        }
      }

      if (ba >= 0) {
        if (dir === 0) {
          applyCycle3(ba, bb, bc, fingerOf[ba], fingerOf[bb], fingerOf[bc]);
        } else {
          applyCycle3(ba, bc, bb, fingerOf[ba], fingerOf[bc], fingerOf[bb]);
        }
        sfb += best3Delta;
        improved = true;
      }

      if (!improved) break;
    }

    return Math.max(0, sfb);
  };

  // Kernighan-Lin / Fiduccia-Mattheyses (KL/FM) chained swap pass:
  // Locks each swapped pair for the remainder of the pass, allowing uphill bridges
  // to discover compound multi-pair escapes that 2-Opt and 3-Cycle cannot see!
  const runKlPass = (startSfb: number): { sfb: number; improved: boolean } => {
    const savedFinger = new Uint8Array(fingerOf);
    const nFree = freeChars.length;
    const usedInPass = new Uint8Array(30);
    const maxSteps = Math.min(12, Math.floor(nFree / 2));

    let curSfb = startSfb;
    let bestSfb = startSfb;
    let bestStep = -1;
    const movesA = new Uint8Array(maxSteps);
    const movesB = new Uint8Array(maxSteps);

    for (let step = 0; step < maxSteps; step++) {
      let stepBestDelta = Infinity;
      let ba = -1;
      let bb = -1;

      for (let i = 0; i < nFree; i++) {
        const a = freeChars[i];
        if (usedInPass[a]) continue;
        const fa = fingerOf[a];
        for (let j = i + 1; j < nFree; j++) {
          const b = freeChars[j];
          if (usedInPass[b]) continue;
          const fb = fingerOf[b];
          if (fa === fb) continue;
          totalMovesChecked++;
          const d = deltaSwap2(a, b, fa, fb);
          if (d < stepBestDelta) {
            stepBestDelta = d;
            ba = a;
            bb = b;
          }
        }
      }

      if (ba < 0) break;
      applySwap2(ba, bb, fingerOf[ba], fingerOf[bb]);
      usedInPass[ba] = 1;
      usedInPass[bb] = 1;
      movesA[step] = ba;
      movesB[step] = bb;
      curSfb += stepBestDelta;

      if (curSfb < bestSfb - 1e-7) {
        bestSfb = curSfb;
        bestStep = step;
      }
    }

    // Restore start state and replay only the improving prefix!
    fingerOf.set(savedFinger);
    rebuildAff(fingerOf);
    if (bestStep >= 0) {
      for (let s = 0; s <= bestStep; s++) {
        const a = movesA[s];
        const b = movesB[s];
        applySwap2(a, b, fingerOf[a], fingerOf[b]);
      }
      return { sfb: Math.max(0, bestSfb), improved: true };
    }
    return { sfb: startSfb, improved: false };
  };

  // Build one randomized greedy conflict-minimizing initial partition
  const buildGreedyPartition = (noiseScale: number): void => {
    const fCount = new Uint8Array(lockedCountOnFinger);
    for (let c = 0; c < 30; c++) {
      fingerOf[c] = charLocked[c] ? lockedFingerOfChar[c] : 255;
    }

    // Slightly perturb placement order for diverse restarts
    const order = [...freeByDegree];
    if (noiseScale > 0) {
      for (let i = 0; i < order.length - 1; i++) {
        if (rng() < 0.35) {
          const j = Math.min(order.length - 1, i + 1 + Math.floor(rng() * 4));
          const tmp = order[i];
          order[i] = order[j];
          order[j] = tmp;
        }
      }
    }

    for (const c of order) {
      let bestF = -1;
      let bestCost = Infinity;
      for (let f = 0; f < 8; f++) {
        if (fCount[f] >= fingerCap[f]) continue;
        let cost = 0;
        const cRow = c * 30;
        for (let u = 0; u < 30; u++) {
          if (fingerOf[u] === f) cost += symBi[cRow + u];
        }
        // Small noise breaks ties and explores distinct basins
        cost += rng() * noiseScale;
        if (cost < bestCost) {
          bestCost = cost;
          bestF = f;
        }
      }
      fingerOf[c] = bestF;
      fCount[bestF]++;
    }
  };

  // Track diverse best finger partitions
  const topPartitions: { fingerOf: Uint8Array; sfb: number }[] = [];
  const registerPartition = (fOf: Uint8Array, sfb: number) => {
    // Check partition signature similarity (number of chars differing in finger)
    for (let i = 0; i < topPartitions.length; i++) {
      let diff = 0;
      for (let c = 0; c < 30; c++) {
        if (topPartitions[i].fingerOf[c] !== fOf[c]) diff++;
      }
      if (diff < 4) {
        if (sfb < topPartitions[i].sfb - 1e-7) {
          topPartitions[i] = { fingerOf: new Uint8Array(fOf), sfb };
        }
        topPartitions.sort((x, y) => x.sfb - y.sfb);
        return;
      }
    }
    topPartitions.push({ fingerOf: new Uint8Array(fOf), sfb });
    topPartitions.sort((x, y) => x.sfb - y.sfb);
    if (topPartitions.length > maxCandidates) topPartitions.length = maxCandidates;
  };

  // Phase 1: Multi-start Greedy + Local 2/3-Opt + KL/FM chains
  for (let r = 0; r < restarts; r++) {
    buildGreedyPartition(r === 0 ? 0 : r < 8 ? 0.12 : 1.5);
    let sfb = rebuildAff(fingerOf);
    sfb = polishLocal(sfb);

    for (let kl = 0; kl < 4; kl++) {
      const res = runKlPass(sfb);
      if (!res.improved) break;
      sfb = polishLocal(res.sfb);
    }

    registerPartition(fingerOf, sfb);
  }

  // Phase 2: Iterated Local Search (ILS) multi-finger ruin-and-recreate around the best basin!
  if (topPartitions.length > 0 && freeChars.length >= 6) {
    for (let round = 0; round < ilsRounds; round++) {
      const baseIdx = round % Math.min(3, topPartitions.length);
      fingerOf.set(topPartitions[baseIdx].fingerOf);
      let sfb = rebuildAff(fingerOf);

      // Perform 3 to 6 random cross-finger swaps (strong kick)
      const kicks = 3 + (round % 4);
      for (let k = 0; k < kicks; k++) {
        const a = freeChars[Math.floor(rng() * freeChars.length)];
        const b = freeChars[Math.floor(rng() * freeChars.length)];
        if (a !== b && fingerOf[a] !== fingerOf[b]) {
          const fa = fingerOf[a];
          const fb = fingerOf[b];
          sfb += deltaSwap2(a, b, fa, fb);
          applySwap2(a, b, fa, fb);
        }
      }

      sfb = polishLocal(sfb);
      for (let kl = 0; kl < 3; kl++) {
        const res = runKlPass(sfb);
        if (!res.improved) break;
        sfb = polishLocal(res.sfb);
      }

      // Recompute exact SFB from scratch to eliminate any float drift
      sfb = rebuildAff(fingerOf);
      registerPartition(fingerOf, sfb);
    }
  }

  const candidates = topPartitions.map((p) => materializeLayout(p.fingerOf, p.sfb, totalMovesChecked));
  return {
    best: candidates[0],
    candidates,
    totalMovesChecked,
  };
}

/**
 * Estimates the typical single-swap score magnitude (`median |Δscore|`) for ANY custom weight profile
 * so Simulated Annealing, Parallel Tempering, and ALNS automatically scale their temperatures
 * cleanly for both single-metric objectives (e.g. pure SFB, pure Rolls, pure Scissors) and balanced profiles.
 */
export function estimateObjectiveScoreScale(
  baseCharAtSlot: Uint8Array,
  freeSlots: number[],
  geometry: GeometrySpec,
  fast: FastCorpusData,
  weights: MetricWeights
): number {
  if (freeSlots.length < 2) return 1.0;
  const cAtS = new Uint8Array(baseCharAtSlot);
  const sOfC = new Uint8Array(30);
  for (let s = 0; s < 30; s++) sOfC[cAtS[s]] = s;

  const baseScore = fastScorePermutation(sOfC, geometry, fast, weights);
  const deltas: number[] = [];
  const n = freeSlots.length;
  const probes = 48;

  for (let k = 0; k < probes; k++) {
    const i = (k * 7) % n;
    const j = (i + 1 + ((k * 13) % (n - 1))) % n;
    const s1 = freeSlots[i];
    const s2 = freeSlots[j];
    const c1 = cAtS[s1];
    const c2 = cAtS[s2];
    sOfC[c1] = s2;
    sOfC[c2] = s1;
    const sc = fastScorePermutation(sOfC, geometry, fast, weights);
    sOfC[c1] = s1;
    sOfC[c2] = s2;
    const d = Math.abs(sc - baseScore);
    if (d > 1e-6) deltas.push(d);
  }

  if (deltas.length === 0) return 0.5;
  deltas.sort((a, b) => a - b);
  return Math.max(0.05, deltas[Math.floor(deltas.length * 0.5)]);
}

/**
 * Deterministic exhaustive 2-Opt + targeted 3-Cycle polish under `fastScorePermutation`.
 * Ensures no 2-swap or top-slot 3-cycle improvement is ever missed at the end of SA/GA/Tabu/SuperSearch.
 */
export function deterministicFinalPolish(
  charAtSlot: Uint8Array,
  slotOfChar: Uint8Array,
  freeSlots: number[],
  geometry: GeometrySpec,
  fast: FastCorpusData,
  weights: MetricWeights,
  include3Opt = true
): { score: number; evals: number } {
  let evals = 0;
  let bestScore = fastScorePermutation(slotOfChar, geometry, fast, weights);
  evals++;
  const n = freeSlots.length;

  // 1. Exhaustive steepest-ascent 2-Opt
  for (let pass = 0; pass < 8; pass++) {
    let improved = false;
    for (let i = 0; i < n; i++) {
      const s1 = freeSlots[i];
      for (let j = i + 1; j < n; j++) {
        const s2 = freeSlots[j];
        const c1 = charAtSlot[s1];
        const c2 = charAtSlot[s2];
        charAtSlot[s1] = c2;
        charAtSlot[s2] = c1;
        slotOfChar[c1] = s2;
        slotOfChar[c2] = s1;

        const sc = fastScorePermutation(slotOfChar, geometry, fast, weights);
        evals++;
        if (sc > bestScore + 1e-6) {
          bestScore = sc;
          improved = true;
        } else {
          charAtSlot[s1] = c1;
          charAtSlot[s2] = c2;
          slotOfChar[c1] = s1;
          slotOfChar[c2] = s2;
        }
      }
    }
    if (!improved) break;
  }

  // 2. Exhaustive 3-Cycle pass across all free slots (both rotation directions!)
  if (include3Opt && n >= 3) {
    for (let pass = 0; pass < 2; pass++) {
      let improved = false;
      for (let i = 0; i < n; i++) {
        const s1 = freeSlots[i];
        for (let j = i + 1; j < n; j++) {
          const s2 = freeSlots[j];
          for (let k = j + 1; k < n; k++) {
            const s3 = freeSlots[k];
            const c1 = charAtSlot[s1];
            const c2 = charAtSlot[s2];
            const c3 = charAtSlot[s3];

            // Dir A: s1<-c2, s2<-c3, s3<-c1
            charAtSlot[s1] = c2; charAtSlot[s2] = c3; charAtSlot[s3] = c1;
            slotOfChar[c2] = s1; slotOfChar[c3] = s2; slotOfChar[c1] = s3;
            const scA = fastScorePermutation(slotOfChar, geometry, fast, weights);
            evals++;

            // Dir B: s1<-c3, s2<-c1, s3<-c2
            charAtSlot[s1] = c3; charAtSlot[s2] = c1; charAtSlot[s3] = c2;
            slotOfChar[c3] = s1; slotOfChar[c1] = s2; slotOfChar[c2] = s3;
            const scB = fastScorePermutation(slotOfChar, geometry, fast, weights);
            evals++;

            if (scB > bestScore + 1e-6 && scB >= scA) {
              bestScore = scB;
              improved = true;
            } else if (scA > bestScore + 1e-6) {
              charAtSlot[s1] = c2; charAtSlot[s2] = c3; charAtSlot[s3] = c1;
              slotOfChar[c2] = s1; slotOfChar[c3] = s2; slotOfChar[c1] = s3;
              bestScore = scA;
              improved = true;
            } else {
              // Restore
              charAtSlot[s1] = c1; charAtSlot[s2] = c2; charAtSlot[s3] = c3;
              slotOfChar[c1] = s1; slotOfChar[c2] = s2; slotOfChar[c3] = s3;
            }
          }
        }
      }
      if (!improved) break;
    }
  }

  return { score: bestScore, evals };
}

export { buildFastCorpus };
