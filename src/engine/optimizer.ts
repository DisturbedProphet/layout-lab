import {
  CompiledCorpus,
  GeometrySpec,
  OptimizerConfig,
  OptimizerSnapshot,
} from './types';
import { buildFastCorpus, FastCorpusData, fastScorePermutation } from './analyzer';
import {
  deterministicFinalPolish,
  estimateObjectiveScoreScale,
  isSfbDominantWeights,
  optimizeSfbPartition,
} from './sfbSolver';

// Standard 30-character alphabet used when generating layouts from scratch
export const STANDARD_ALPHABET = [
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j',
  'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't',
  'u', 'v', 'w', 'x', 'y', 'z', ',', '.', "'", ';',
];

function shuffleMutable(arr: Uint8Array, lockedMask: Uint8Array): void {
  const freeSlots: number[] = [];
  for (let i = 0; i < 30; i++) {
    if (!lockedMask[i]) freeSlots.push(i);
  }
  for (let i = freeSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = freeSlots[i];
    const b = freeSlots[j];
    const tmp = arr[a];
    arr[a] = arr[b];
    arr[b] = tmp;
  }
}

function keysToPerm(keys: string[], alphabet: string[]): { charAtSlot: Uint8Array; slotOfChar: Uint8Array } {
  const map = new Map<string, number>();
  alphabet.forEach((ch, idx) => map.set(ch, idx));
  const charAtSlot = new Uint8Array(30);
  const slotOfChar = new Uint8Array(30);
  for (let s = 0; s < 30; s++) {
    const cid = map.get(keys[s]) ?? s;
    charAtSlot[s] = cid;
    slotOfChar[cid] = s;
  }
  return { charAtSlot, slotOfChar };
}

function permToKeys(charAtSlot: Uint8Array, alphabet: string[]): string[] {
  const out = new Array<string>(30);
  for (let s = 0; s < 30; s++) {
    out[s] = alphabet[charAtSlot[s]];
  }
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

function cycle3Slots(charAtSlot: Uint8Array, slotOfChar: Uint8Array, s1: number, s2: number, s3: number): void {
  const c1 = charAtSlot[s1];
  const c2 = charAtSlot[s2];
  const c3 = charAtSlot[s3];
  charAtSlot[s1] = c2;
  charAtSlot[s2] = c3;
  charAtSlot[s3] = c1;
  slotOfChar[c2] = s1;
  slotOfChar[c3] = s2;
  slotOfChar[c1] = s3;
}

function uncycle3Slots(charAtSlot: Uint8Array, slotOfChar: Uint8Array, s1: number, s2: number, s3: number): void {
  const c1 = charAtSlot[s1];
  const c2 = charAtSlot[s2];
  const c3 = charAtSlot[s3];
  charAtSlot[s1] = c3;
  charAtSlot[s2] = c1;
  charAtSlot[s3] = c2;
  slotOfChar[c3] = s1;
  slotOfChar[c1] = s2;
  slotOfChar[c2] = s3;
}

/**
 * Cycle Crossover (CX) on two valid permutations respecting locked slots.
 */
function cycleCrossover(
  p1: Uint8Array,
  p2: Uint8Array,
  lockedMask: Uint8Array
): { charAtSlot: Uint8Array; slotOfChar: Uint8Array } {
  const child = new Uint8Array(30);
  const visited = new Uint8Array(30);

  // Copy locked slots directly from p1
  for (let i = 0; i < 30; i++) {
    if (lockedMask[i]) {
      child[i] = p1[i];
      visited[i] = 1;
    }
  }

  // Build reverse index of p1
  const p1Pos = new Uint8Array(30);
  for (let i = 0; i < 30; i++) p1Pos[p1[i]] = i;

  let takeFromP1 = true;
  for (let start = 0; start < 30; start++) {
    if (visited[start]) continue;
    let idx = start;
    while (!visited[idx]) {
      visited[idx] = 1;
      child[idx] = takeFromP1 ? p1[idx] : p2[idx];
      const valFromP2 = p2[idx];
      idx = p1Pos[valFromP2];
      if (visited[idx]) break;
    }
    takeFromP1 = !takeFromP1;
  }

  // Repair safety check (if locked slots split a cycle)
  const seen = new Uint8Array(30);
  const missing: number[] = [];
  const dupSlots: number[] = [];
  for (let i = 0; i < 30; i++) {
    const c = child[i];
    if (seen[c]) {
      if (!lockedMask[i]) dupSlots.push(i);
    } else {
      seen[c] = 1;
    }
  }
  for (let c = 0; c < 30; c++) {
    if (!seen[c]) missing.push(c);
  }
  for (let k = 0; k < dupSlots.length && k < missing.length; k++) {
    child[dupSlots[k]] = missing[k];
  }

  const slotOfChar = new Uint8Array(30);
  for (let s = 0; s < 30; s++) slotOfChar[child[s]] = s;
  return { charAtSlot: child, slotOfChar };
}

/**
 * Steepest-ascent 2-opt local polish pass (fast deterministic improvement).
 */
function localPolish(
  charAtSlot: Uint8Array,
  slotOfChar: Uint8Array,
  freeSlots: number[],
  geometry: GeometrySpec,
  fast: FastCorpusData,
  weights: OptimizerConfig['weights'],
  maxPasses = 2
): number {
  let bestScore = fastScorePermutation(slotOfChar, geometry, fast, weights);
  for (let pass = 0; pass < maxPasses; pass++) {
    let improved = false;
    for (let i = 0; i < freeSlots.length; i++) {
      for (let j = i + 1; j < freeSlots.length; j++) {
        const s1 = freeSlots[i];
        const s2 = freeSlots[j];
        swapSlots(charAtSlot, slotOfChar, s1, s2);
        const sc = fastScorePermutation(slotOfChar, geometry, fast, weights);
        if (sc > bestScore + 1e-6) {
          bestScore = sc;
          improved = true;
        } else {
          swapSlots(charAtSlot, slotOfChar, s1, s2);
        }
      }
    }
    if (!improved) break;
  }
  return bestScore;
}

export interface OptimizerControls {
  shouldStop: () => boolean;
  onProgress: (snapshot: OptimizerSnapshot) => void;
}

export function runOptimizationSync(
  config: OptimizerConfig,
  geometry: GeometrySpec,
  corpus: CompiledCorpus,
  controls: OptimizerControls
): OptimizerSnapshot {
  const alphabet = config.seedKeys && config.seedKeys.length === 30 ? [...config.seedKeys] : [...STANDARD_ALPHABET];
  const fast = buildFastCorpus(corpus, alphabet);

  const lockedMask = new Uint8Array(30);
  for (const idx of config.lockedIndices) {
    if (idx >= 0 && idx < 30) lockedMask[idx] = 1;
  }
  const freeSlots: number[] = [];
  for (let i = 0; i < 30; i++) {
    if (!lockedMask[i]) freeSlots.push(i);
  }

  const startTime = performance.now();
  const history: { iter: number; best: number; current: number }[] = [];

  if (freeSlots.length < 2) {
    const keys = config.seedKeys ? [...config.seedKeys] : [...alphabet];
    const { slotOfChar } = keysToPerm(keys, alphabet);
    const score = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
    const snap: OptimizerSnapshot = {
      iteration: 0,
      totalIterations: 0,
      bestScore: score,
      currentScore: score,
      bestKeys: keys,
      evalsPerSec: 0,
      done: true,
      history: [{ iter: 0, best: score, current: score }],
    };
    controls.onProgress(snap);
    return snap;
  }

  // Initialize starting permutation
  const initialKeys = config.seedKeys ? [...config.seedKeys] : [...alphabet];
  const { charAtSlot, slotOfChar } = keysToPerm(initialKeys, alphabet);
  if (!config.seedKeys) {
    shuffleMutable(charAtSlot, lockedMask);
    for (let s = 0; s < 30; s++) slotOfChar[charAtSlot[s]] = s;
  }

  let bestCharAtSlot = new Uint8Array(charAtSlot);
  let bestScore = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
  let currentScore = bestScore;
  let totalEvals = 1;

  // Dynamic score scale calibration so single-metric & custom objectives always anneal at the right temperature!
  const scoreScale = estimateObjectiveScoreScale(charAtSlot, freeSlots, geometry, fast, config.weights);

  // When optimizing heavily or purely for SFB, warm-seed from the exact 30-key KL/FM + 3-Opt SFB partitioner!
  if (isSfbDominantWeights(config.weights)) {
    const sfbOpt = optimizeSfbPartition(corpus, alphabet, geometry, lockedMask, charAtSlot, {
      restarts: 24,
      ilsRounds: 14,
      seed: (Date.now() ^ 0x9e3779b9) >>> 0,
      maxCandidates: 4,
    });
    const seedCand = sfbOpt.best;
    const seedScore = fastScorePermutation(seedCand.slotOfChar, geometry, fast, config.weights);
    totalEvals++;
    if (seedScore > bestScore) {
      bestScore = seedScore;
      bestCharAtSlot = new Uint8Array(seedCand.charAtSlot);
      charAtSlot.set(seedCand.charAtSlot);
      slotOfChar.set(seedCand.slotOfChar);
      currentScore = seedScore;
    }
  }

  const totalIters = Math.max(500, config.iterations);
  const reportEvery = Math.max(100, Math.floor(totalIters / 65));

  history.push({ iter: 0, best: bestScore, current: currentScore });

  // ===========================================================================
  // ALGORITHM 1: SIMULATED ANNEALING (multi-move + adaptive reheating)
  // ===========================================================================
  if (config.algorithm === 'annealing') {
    const calibratedT0 = Math.max(0.08, scoreScale * 1.6);
    const t0 = config.initialTemp !== undefined ? Math.min(config.initialTemp, calibratedT0 * 1.8) : calibratedT0;
    const tMin = Math.max(0.0004, scoreScale * 0.003);
    const cooling = Math.pow(tMin / t0, 1 / totalIters);
    let temp = t0;
    let stagnantSteps = 0;
    const reheatThreshold = Math.max(1500, Math.floor(totalIters * 0.14));

    for (let iter = 1; iter <= totalIters; iter++) {
      if (iter % 250 === 0 && controls.shouldStop()) break;

      const rMove = Math.random();
      let newScore: number;

      if (rMove < 0.76 || freeSlots.length < 3) {
        // 2-key swap
        const i = Math.floor(Math.random() * freeSlots.length);
        let j = Math.floor(Math.random() * (freeSlots.length - 1));
        if (j >= i) j++;
        const s1 = freeSlots[i];
        const s2 = freeSlots[j];

        swapSlots(charAtSlot, slotOfChar, s1, s2);
        newScore = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
        totalEvals++;

        const delta = newScore - currentScore;
        if (delta >= 0 || Math.random() < Math.exp(delta / temp)) {
          currentScore = newScore;
          if (newScore > bestScore) {
            bestScore = newScore;
            bestCharAtSlot = new Uint8Array(charAtSlot);
            stagnantSteps = 0;
          } else {
            stagnantSteps++;
          }
        } else {
          swapSlots(charAtSlot, slotOfChar, s1, s2);
          stagnantSteps++;
        }
      } else if (rMove < 0.94) {
        // 3-key cyclic rotation (great for escaping 2-opt local optima)
        const i = Math.floor(Math.random() * freeSlots.length);
        let j = Math.floor(Math.random() * (freeSlots.length - 1));
        if (j >= i) j++;
        let k = Math.floor(Math.random() * (freeSlots.length - 2));
        const lo = Math.min(i, j);
        const hi = Math.max(i, j);
        if (k >= lo) k++;
        if (k >= hi) k++;
        const s1 = freeSlots[i];
        const s2 = freeSlots[j];
        const s3 = freeSlots[k];

        cycle3Slots(charAtSlot, slotOfChar, s1, s2, s3);
        newScore = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
        totalEvals++;

        const delta = newScore - currentScore;
        if (delta >= 0 || Math.random() < Math.exp(delta / temp)) {
          currentScore = newScore;
          if (newScore > bestScore) {
            bestScore = newScore;
            bestCharAtSlot = new Uint8Array(charAtSlot);
            stagnantSteps = 0;
          } else {
            stagnantSteps++;
          }
        } else {
          uncycle3Slots(charAtSlot, slotOfChar, s1, s2, s3);
          stagnantSteps++;
        }
      } else {
        // Column-pair swap (if neither column has locked keys)
        const colA = Math.floor(Math.random() * 10);
        let colB = Math.floor(Math.random() * 9);
        if (colB >= colA) colB++;
        const canSwapCol =
          !lockedMask[colA] && !lockedMask[colA + 10] && !lockedMask[colA + 20] &&
          !lockedMask[colB] && !lockedMask[colB + 10] && !lockedMask[colB + 20];

        if (canSwapCol) {
          swapSlots(charAtSlot, slotOfChar, colA, colB);
          swapSlots(charAtSlot, slotOfChar, colA + 10, colB + 10);
          swapSlots(charAtSlot, slotOfChar, colA + 20, colB + 20);
          newScore = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
          totalEvals++;

          const delta = newScore - currentScore;
          if (delta >= 0 || Math.random() < Math.exp(delta / temp)) {
            currentScore = newScore;
            if (newScore > bestScore) {
              bestScore = newScore;
              bestCharAtSlot = new Uint8Array(charAtSlot);
              stagnantSteps = 0;
            } else {
              stagnantSteps++;
            }
          } else {
            swapSlots(charAtSlot, slotOfChar, colA, colB);
            swapSlots(charAtSlot, slotOfChar, colA + 10, colB + 10);
            swapSlots(charAtSlot, slotOfChar, colA + 20, colB + 20);
            stagnantSteps++;
          }
        }
      }

      temp = Math.max(tMin, temp * cooling);

      // Adaptive reheat on deep plateau (only before last 20% polish phase)
      if (stagnantSteps >= reheatThreshold && iter < totalIters * 0.80) {
        temp = Math.min(t0 * 0.35, temp * 8.0 + 0.6);
        stagnantSteps = 0;
      }

      if (iter % reportEvery === 0 || iter === totalIters) {
        const elapsed = Math.max((performance.now() - startTime) / 1000, 0.001);
        history.push({ iter, best: bestScore, current: currentScore });
        controls.onProgress({
          iteration: iter,
          totalIterations: totalIters,
          bestScore,
          currentScore,
          bestKeys: permToKeys(bestCharAtSlot, alphabet),
          evalsPerSec: Math.round(totalEvals / elapsed),
          temperature: temp,
          done: false,
          history: [...history],
        });
      }
    }

    // Final deterministic 2-opt polish on best found
    const bestSlotOfChar = new Uint8Array(30);
    for (let s = 0; s < 30; s++) bestSlotOfChar[bestCharAtSlot[s]] = s;
    bestScore = localPolish(bestCharAtSlot, bestSlotOfChar, freeSlots, geometry, fast, config.weights, 2);
  }

  // ===========================================================================
  // ALGORITHM 2: MEMETIC GENETIC ALGORITHM (CX + Mutation + Local Polish)
  // ===========================================================================
  else if (config.algorithm === 'genetic') {
    const popSize = Math.max(24, Math.min(96, config.populationSize ?? 48));
    const generations = Math.max(40, Math.round(totalIters / popSize));
    const reportGenEvery = Math.max(1, Math.floor(generations / 60));

    interface Individual {
      charAtSlot: Uint8Array;
      slotOfChar: Uint8Array;
      score: number;
    }

    const pop: Individual[] = [];
    for (let p = 0; p < popSize; p++) {
      const c = new Uint8Array(charAtSlot);
      if (p > 0 || !config.seedKeys) {
        shuffleMutable(c, lockedMask);
      }
      const sOfC = new Uint8Array(30);
      for (let s = 0; s < 30; s++) sOfC[c[s]] = s;
      const sc = fastScorePermutation(sOfC, geometry, fast, config.weights);
      totalEvals++;
      pop.push({ charAtSlot: c, slotOfChar: sOfC, score: sc });
    }

    const tournament = (k = 4): Individual => {
      let best = pop[Math.floor(Math.random() * pop.length)];
      for (let i = 1; i < k; i++) {
        const cand = pop[Math.floor(Math.random() * pop.length)];
        if (cand.score > best.score) best = cand;
      }
      return best;
    };

    for (let gen = 1; gen <= generations; gen++) {
      if (gen % 4 === 0 && controls.shouldStop()) break;

      pop.sort((a, b) => b.score - a.score);
      if (pop[0].score > bestScore) {
        bestScore = pop[0].score;
        bestCharAtSlot = new Uint8Array(pop[0].charAtSlot);
      }
      currentScore = pop[Math.floor(pop.length * 0.25)].score;

      const eliteCount = Math.max(3, Math.floor(popSize * 0.14));
      const nextPop: Individual[] = pop.slice(0, eliteCount).map((ind) => ({
        charAtSlot: new Uint8Array(ind.charAtSlot),
        slotOfChar: new Uint8Array(ind.slotOfChar),
        score: ind.score,
      }));

      // Polish top elite periodically
      if (gen % 8 === 0) {
        nextPop[0].score = localPolish(
          nextPop[0].charAtSlot,
          nextPop[0].slotOfChar,
          freeSlots,
          geometry,
          fast,
          config.weights,
          1
        );
        totalEvals += (freeSlots.length * (freeSlots.length - 1)) / 2;
        if (nextPop[0].score > bestScore) {
          bestScore = nextPop[0].score;
          bestCharAtSlot = new Uint8Array(nextPop[0].charAtSlot);
        }
      }

      while (nextPop.length < popSize) {
        const p1 = tournament(4);
        const p2 = tournament(4);
        const child = cycleCrossover(p1.charAtSlot, p2.charAtSlot, lockedMask);

        // Adaptive swap mutations (1 to 3 swaps)
        const mutCount = Math.random() < 0.65 ? 1 : Math.random() < 0.85 ? 2 : 3;
        for (let m = 0; m < mutCount; m++) {
          const i = Math.floor(Math.random() * freeSlots.length);
          let j = Math.floor(Math.random() * (freeSlots.length - 1));
          if (j >= i) j++;
          swapSlots(child.charAtSlot, child.slotOfChar, freeSlots[i], freeSlots[j]);
        }

        const sc = fastScorePermutation(child.slotOfChar, geometry, fast, config.weights);
        totalEvals++;
        if (sc > bestScore) {
          bestScore = sc;
          bestCharAtSlot = new Uint8Array(child.charAtSlot);
        }
        nextPop.push({ charAtSlot: child.charAtSlot, slotOfChar: child.slotOfChar, score: sc });
      }

      for (let i = 0; i < popSize; i++) pop[i] = nextPop[i];

      if (gen % reportGenEvery === 0 || gen === generations) {
        const elapsed = Math.max((performance.now() - startTime) / 1000, 0.001);
        const iterEquiv = Math.min(totalIters, gen * popSize);
        history.push({ iter: iterEquiv, best: bestScore, current: currentScore });
        controls.onProgress({
          iteration: iterEquiv,
          totalIterations: totalIters,
          bestScore,
          currentScore,
          bestKeys: permToKeys(bestCharAtSlot, alphabet),
          evalsPerSec: Math.round(totalEvals / elapsed),
          generation: gen,
          done: false,
          history: [...history],
        });
      }
    }

    const bestSlotOfChar = new Uint8Array(30);
    for (let s = 0; s < 30; s++) bestSlotOfChar[bestCharAtSlot[s]] = s;
    bestScore = localPolish(bestCharAtSlot, bestSlotOfChar, freeSlots, geometry, fast, config.weights, 2);
  }

  // ===========================================================================
  // ALGORITHM 3: TABU-GUIDED ITERATED LOCAL SEARCH (ILS)
  // ===========================================================================
  else {
    const tenure = config.tabuTenure ?? 14;
    const tabuUntil = new Int32Array(900); // slotA * 30 + slotB -> step when tabu expires
    const steps = Math.max(80, Math.round(totalIters / 110));
    const reportStepEvery = Math.max(1, Math.floor(steps / 60));
    const samplePairs = Math.min(110, (freeSlots.length * (freeSlots.length - 1)) / 2);
    let noImproveSteps = 0;

    for (let step = 1; step <= steps; step++) {
      if (step % 5 === 0 && controls.shouldStop()) break;

      let bestMoveS1 = -1;
      let bestMoveS2 = -1;
      let bestMoveScore = -Infinity;

      for (let k = 0; k < samplePairs; k++) {
        const i = Math.floor(Math.random() * freeSlots.length);
        let j = Math.floor(Math.random() * (freeSlots.length - 1));
        if (j >= i) j++;
        const s1 = freeSlots[i];
        const s2 = freeSlots[j];
        const lo = s1 < s2 ? s1 : s2;
        const hi = s1 < s2 ? s2 : s1;
        const isTabu = tabuUntil[lo * 30 + hi] > step;

        swapSlots(charAtSlot, slotOfChar, s1, s2);
        const sc = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
        totalEvals++;
        swapSlots(charAtSlot, slotOfChar, s1, s2);

        // Aspiration criterion: override tabu if strictly beats global best
        if ((!isTabu || sc > bestScore + 1e-6) && sc > bestMoveScore) {
          bestMoveScore = sc;
          bestMoveS1 = s1;
          bestMoveS2 = s2;
        }
      }

      if (bestMoveS1 >= 0) {
        swapSlots(charAtSlot, slotOfChar, bestMoveS1, bestMoveS2);
        currentScore = bestMoveScore;
        const lo = bestMoveS1 < bestMoveS2 ? bestMoveS1 : bestMoveS2;
        const hi = bestMoveS1 < bestMoveS2 ? bestMoveS2 : bestMoveS1;
        tabuUntil[lo * 30 + hi] = step + tenure;

        if (currentScore > bestScore + 1e-6) {
          bestScore = currentScore;
          bestCharAtSlot = new Uint8Array(charAtSlot);
          noImproveSteps = 0;
        } else {
          noImproveSteps++;
        }
      }

      // Double-bridge kick perturbation if trapped in a deep basin
      if (noImproveSteps >= 22) {
        for (let kick = 0; kick < 4; kick++) {
          const i = Math.floor(Math.random() * freeSlots.length);
          let j = Math.floor(Math.random() * (freeSlots.length - 1));
          if (j >= i) j++;
          swapSlots(charAtSlot, slotOfChar, freeSlots[i], freeSlots[j]);
        }
        currentScore = fastScorePermutation(slotOfChar, geometry, fast, config.weights);
        totalEvals++;
        if (currentScore > bestScore + 1e-6) {
          bestScore = currentScore;
          bestCharAtSlot = new Uint8Array(charAtSlot);
        }
        noImproveSteps = 0;
      }

      if (step % reportStepEvery === 0 || step === steps) {
        const elapsed = Math.max((performance.now() - startTime) / 1000, 0.001);
        const iterEquiv = Math.min(totalIters, step * samplePairs);
        history.push({ iter: iterEquiv, best: bestScore, current: currentScore });
        controls.onProgress({
          iteration: iterEquiv,
          totalIterations: totalIters,
          bestScore,
          currentScore,
          bestKeys: permToKeys(bestCharAtSlot, alphabet),
          evalsPerSec: Math.round(totalEvals / elapsed),
          done: false,
          history: [...history],
        });
      }
    }

    const bestSlotOfChar = new Uint8Array(30);
    for (let s = 0; s < 30; s++) bestSlotOfChar[bestCharAtSlot[s]] = s;
    bestScore = localPolish(bestCharAtSlot, bestSlotOfChar, freeSlots, geometry, fast, config.weights, 2);
  }

  // Final deterministic exhaustive 2-Opt + 3-Cycle polish on the best layout (only ~15ms for single-metric runs!)
  if (!controls.shouldStop()) {
    const finalSlot = new Uint8Array(30);
    for (let s = 0; s < 30; s++) finalSlot[bestCharAtSlot[s]] = s;
    const polished = deterministicFinalPolish(
      bestCharAtSlot,
      finalSlot,
      freeSlots,
      geometry,
      fast,
      config.weights,
      true
    );
    bestScore = polished.score;
    totalEvals += polished.evals;
  }

  const elapsed = Math.max((performance.now() - startTime) / 1000, 0.001);
  history.push({ iter: totalIters, best: bestScore, current: bestScore });
  const finalSnap: OptimizerSnapshot = {
    iteration: totalIters,
    totalIterations: totalIters,
    bestScore,
    currentScore: bestScore,
    bestKeys: permToKeys(bestCharAtSlot, alphabet),
    evalsPerSec: Math.round(totalEvals / elapsed),
    done: true,
    history,
  };
  controls.onProgress(finalSnap);
  return finalSnap;
}
