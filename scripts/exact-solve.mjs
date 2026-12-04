#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

function getNumArg(name, fallback, min, max) {
  const raw = getArg(name, String(fallback));
  const val = Number(raw);
  if (!Number.isFinite(val) || val < min || val > max) {
    console.error(`Invalid --${name} value "${raw}" (expected finite number in [${min}, ${max}])`);
    process.exit(1);
  }
  return val;
}

const maxSfb = getNumArg('max-sfb', 0.75, 0, 100);
const topSkels = Math.floor(getNumArg('top-skeletons', 160, 1, 2000));
const geometryId = getArg('geometry', 'colstag');
const corpusId = getArg('corpus', 'mt-quotes-xl');
const customFile = getArg('file', '');
const profileId = getArg('profile', 'balanced');

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const { GEOMETRIES } = await vite.ssrLoadModule('/src/engine/geometry.ts');
  const { getBuiltinCorpus, compileCorpus, CORPUS_CATALOG } = await vite.ssrLoadModule('/src/engine/corpora.ts');
  const { analyzeLayout, WEIGHT_PROFILES, DEFAULT_WEIGHTS } = await vite.ssrLoadModule('/src/engine/analyzer.ts');
  const { runExactHierarchicalSolver } = await vite.ssrLoadModule('/src/engine/exactSolver.ts');
  const { BUILTIN_LAYOUTS, formatLayoutGrid } = await vite.ssrLoadModule('/src/engine/layouts.ts');

  const geometry = GEOMETRIES[geometryId];
  if (!geometry) {
    console.error(`Unknown --geometry "${geometryId}". Supported: ${Object.keys(GEOMETRIES).join(', ')}`);
    process.exit(1);
  }
  let corpus;
  if (customFile) {
    const raw = fs.readFileSync(path.resolve(customFile), 'utf8');
    corpus = compileCorpus('custom', path.basename(customFile), `Loaded from ${customFile}`, raw);
  } else {
    const meta = CORPUS_CATALOG.find((c) => c.id === corpusId);
    if (!meta) {
      console.error(`Unknown --corpus "${corpusId}". Supported: ${CORPUS_CATALOG.map((c) => c.id).join(', ')}`);
      process.exit(1);
    }
    if (meta.file) {
      const raw = fs.readFileSync(path.resolve(process.cwd(), 'public/corpora', meta.file), 'utf8');
      corpus = compileCorpus(meta.id, meta.name, meta.description, raw);
    } else {
      corpus = getBuiltinCorpus(corpusId);
    }
  }
  const profile = WEIGHT_PROFILES.find((p) => p.id === profileId);
  if (!profile) {
    console.error(`Unknown --profile "${profileId}". Supported: ${WEIGHT_PROFILES.map((p) => p.id).join(', ')}`);
    process.exit(1);
  }
  const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite');
  const gMetrics = analyzeLayout(graphite, geometry, corpus, profile.weights);

  console.log('\n==============================================================');
  console.log('  LAYOUT LAB — DETERMINISTIC EXHAUSTIVE CORE-16 SOLVER (CLI)');
  console.log('==============================================================');
  console.log(`  Mode:        Exhaustive Core-16 (0 dropped partitions) | Max SFB: ${maxSfb.toFixed(2)}%`);
  console.log(`  Board:       ${geometry.name} | Corpus: ${corpus.name} (${corpus.charCount.toLocaleString()} chars)`);
  console.log(`  Objective:   ${profile.name} | Benchmark Graphite = ${gMetrics.overallScore.toFixed(2)}`);
  console.log('--------------------------------------------------------------\n');

  let lastStage = '';
  const snap = runExactHierarchicalSolver(
    {
      geometryId: geometry.id,
      weights: profile.weights,
      maxCoreSfbPct: maxSfb,
      topSkeletonsStage3: topSkels,
    },
    geometry,
    corpus,
    {
      shouldStop: () => false,
      onProgress: (s) => {
        if (s.stage !== lastStage) {
          lastStage = s.stage;
          console.log(`[${s.elapsedSec.toFixed(2).padStart(5)}s] ${s.stageLabel}`);
        }
      },
    }
  );

  if (!snap.hasSolution || snap.bestKeys.length !== 30) {
    console.error(`\n[ERROR] No feasible solution found under --max-sfb ${maxSfb.toFixed(2)}% on ${geometry.name}. Try raising --max-sfb.`);
    process.exitCode = 1;
    return;
  }

  const champ = {
    id: `exact-cli-${Date.now()}`,
    name: 'Exhaustive Core-16 Exact Champion',
    keys: snap.bestKeys,
    author: 'Exhaustive Exact B&B Solver',
    year: new Date().getFullYear(),
    family: 'Generated',
    tagline: '',
    description: '',
  };
  const m = analyzeLayout(champ, geometry, corpus, profile.weights);

  console.log('\n==============================================================');
  console.log(`  EXACT CHAMPION: Score ${m.overallScore.toFixed(2)} (Grade ${m.grade}) in ${snap.elapsedSec}s`);
  console.log(`  vs Graphite:    ${m.overallScore >= gMetrics.overallScore ? '+' : ''}${(m.overallScore - gMetrics.overallScore).toFixed(2)} pts`);
  console.log('==============================================================');
  console.log(formatLayoutGrid(champ.keys).toUpperCase());
  console.log('--------------------------------------------------------------');
  console.log(`  Stage 1: ${snap.stage1Nodes.toLocaleString()} DFS nodes -> ${snap.stage1Partitions.toLocaleString()} exact partitions`);
  console.log(`  Stage 2: ${snap.stage2PartitionsProcessed.toLocaleString()}/${snap.stage2PartitionsTotal.toLocaleString()} partitions -> ${snap.stage2OrderingsEvaluated.toLocaleString()} separable hand orderings`);
  console.log(`  Stage 3: ${snap.stage3Completed} diverse basins settled & polished (${snap.stage3PolishEvals.toLocaleString()} exact evals)`);
  console.log(
    `  Metrics: SFB ${m.sfb.toFixed(2)}% | fSpeed ${m.fspeed.toFixed(2)} | SFS ${m.sfs.toFixed(2)}% | ` +
      `Scissors ${m.totalScissors.toFixed(2)}% | LSB ${m.lsb.toFixed(2)}%`
  );
  console.log(
    `           In-Rolls ${m.inwardRolls.toFixed(1)}% | Alt ${m.alternation.toFixed(1)}% | ` +
      `Bad Redir ${m.badRedirects.toFixed(2)}% | Home ${m.homeRow.toFixed(1)}% | Pinky Off ${m.pinkyOffHome.toFixed(2)}%\n`
  );
} finally {
  await vite.close();
}
