#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

// Parse CLI args: --seconds 60 | --minutes 10 | --geometry colstag | --corpus prose | --profile balanced | --lock-zxcv | --warm-seed
const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}
const hasFlag = (name) => args.includes(`--${name}`);

function getNumArg(name, fallback, min) {
  const raw = getArg(name, String(fallback));
  const val = Number(raw);
  if (!Number.isFinite(val) || val < min) {
    console.error(`Invalid --${name} value "${raw}" (expected finite number >= ${min})`);
    process.exit(1);
  }
  return val;
}

const minutes = getNumArg('minutes', 0, 0);
const seconds = minutes > 0 ? minutes * 60 : getNumArg('seconds', 30, 0);
const geometryId = getArg('geometry', 'colstag');
const corpusId = getArg('corpus', 'mt-quotes-xl');
const customFile = getArg('file', '');
const profileId = getArg('profile', 'balanced');
const lockZxcv = hasFlag('lock-zxcv');
const warmSeed = hasFlag('warm-seed');

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const { GEOMETRIES } = await vite.ssrLoadModule('/src/engine/geometry.ts');
  const { getBuiltinCorpus, compileCorpus, CORPUS_CATALOG } = await vite.ssrLoadModule('/src/engine/corpora.ts');
  const { analyzeLayout, WEIGHT_PROFILES, DEFAULT_WEIGHTS } = await vite.ssrLoadModule('/src/engine/analyzer.ts');
  const { runSuperSearchCampaign } = await vite.ssrLoadModule('/src/engine/superSearch.ts');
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
      const filePath = path.resolve(process.cwd(), 'public/corpora', meta.file);
      const raw = fs.readFileSync(filePath, 'utf8');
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
  const graphiteMetrics = analyzeLayout(graphite, geometry, corpus, profile.weights);

  console.log('\n==============================================================');
  console.log('  LAYOUT LAB — SUPER SEARCH META-OPTIMIZATION CAMPAIGN (CLI)');
  console.log('==============================================================');
  console.log(`  Duration:    ${seconds}s`);
  console.log(`  Board:       ${geometry.name}`);
  console.log(`  Corpus:      ${corpus.name}`);
  console.log(`  Objective:   ${profile.name}`);
  console.log(`  Locks:       ${lockZxcv ? 'ZXCV pinned' : 'None (full 30-key freedom)'}`);
  console.log(`  Start Mode:  ${warmSeed ? 'Warm-seeded with benchmarks' : 'Pure discovery from scratch'}`);
  console.log(`  Benchmark:   Graphite = ${graphiteMetrics.overallScore.toFixed(2)} (SFB ${graphiteMetrics.sfb.toFixed(2)}%, fSpeed ${graphiteMetrics.fspeed.toFixed(2)})`);
  console.log('--------------------------------------------------------------\n');

  let stopRequested = false;
  process.on('SIGINT', () => {
    console.log('\n[SIGINT] Stopping cleanly and running final 2-Opt + 3-Opt polish...');
    stopRequested = true;
  });

  let lastLogSec = -10;
  const finalSnap = runSuperSearchCampaign(
    {
      geometryId: geometry.id,
      weights: profile.weights,
      lockedIndices: lockZxcv ? [20, 21, 22, 23] : [],
      durationSeconds: seconds,
      seedWithBenchmarks: warmSeed,
    },
    geometry,
    corpus,
    {
      shouldStop: () => stopRequested,
      onProgress: (snap) => {
        if (snap.done || snap.elapsedSec - lastLogSec >= 3) {
          lastLogSec = snap.elapsedSec;
          const m = analyzeLayout(
            {
              id: 'cli-best',
              name: 'Champion',
              keys: snap.globalBestKeys,
              author: 'Super Search',
              year: 2026,
              family: 'Generated',
              tagline: '',
              description: '',
            },
            geometry,
            corpus,
            profile.weights
          );
          const topShare = [...snap.methods].sort((a, b) => b.budgetShare - a.budgetShare)[0];
          console.log(
            `[${snap.elapsedSec.toFixed(1).padStart(5)}s] Epoch ${String(snap.epoch).padStart(4)} | ` +
              `${snap.totalEvals.toLocaleString().padStart(10)} evals (${snap.evalsPerSec.toLocaleString()}/s) | ` +
              `Score ${m.overallScore.toFixed(2)} (${m.grade}) | SFB ${m.sfb.toFixed(2)}% | ` +
              `InRoll ${m.inwardRolls.toFixed(1)}% | Top Method: ${topShare.name} (${(topShare.budgetShare * 100).toFixed(0)}%)`
          );
        }
      },
    }
  );

  const champLayout = {
    id: `super-cli-${Date.now()}`,
    name: `Super Champion (${geometry.shortName})`,
    keys: finalSnap.globalBestKeys,
    author: 'Layout Lab Super Search CLI',
    year: new Date().getFullYear(),
    family: 'Generated',
    tagline: `${finalSnap.totalEvals.toLocaleString()} evals in ${finalSnap.elapsedSec.toFixed(1)}s`,
    description: `Discovered via 6-method UCB1 Meta-Optimizer on ${geometry.name} (${corpus.name}).`,
  };
  const champMetrics = analyzeLayout(champLayout, geometry, corpus, profile.weights);

  console.log('\n==============================================================');
  console.log(`  GLOBAL CHAMPION: Score ${champMetrics.overallScore.toFixed(2)} (Grade ${champMetrics.grade})`);
  console.log(`  vs Graphite:     ${champMetrics.overallScore >= graphiteMetrics.overallScore ? '+' : ''}${(champMetrics.overallScore - graphiteMetrics.overallScore).toFixed(2)} pts`);
  console.log('==============================================================');
  console.log(formatLayoutGrid(champLayout.keys).toUpperCase());
  console.log('--------------------------------------------------------------');
  console.log(
    `  SFB: ${champMetrics.sfb.toFixed(2)}% | fSpeed: ${champMetrics.fspeed.toFixed(2)} | ` +
      `SFS: ${champMetrics.sfs.toFixed(2)}% | Scissors: ${champMetrics.totalScissors.toFixed(2)}% | ` +
      `LSB: ${champMetrics.lsb.toFixed(2)}%`
  );
  console.log(
    `  In-Rolls: ${champMetrics.inwardRolls.toFixed(1)}% | Alt: ${champMetrics.alternation.toFixed(1)}% | ` +
      `Bad Redir: ${champMetrics.badRedirects.toFixed(2)}% | Home: ${champMetrics.homeRow.toFixed(1)}% | ` +
      `Pinky Off: ${champMetrics.pinkyOffHome.toFixed(2)}%`
  );
  console.log('\n  Meta-Scheduler Method Breakdown:');
  for (const m of [...finalSnap.methods].sort((a, b) => b.budgetShare - a.budgetShare)) {
    console.log(
      `   - ${m.name.padEnd(20)} ${(m.budgetShare * 100).toFixed(1).padStart(5)}% CPU | ` +
        `${String(m.roundsRun).padStart(4)} epochs | ${m.totalEvals.toLocaleString().padStart(9)} evals | ${m.breakthroughs} records`
    );
  }

  // Save checkpoint & report to results/
  const outDir = path.resolve(process.cwd(), 'results');
  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, 'super-search-latest.json');
  fs.writeFileSync(
    jsonPath,
    JSON.stringify(
      {
        config: { seconds, geometryId, corpusId, profileId, lockZxcv, warmSeed },
        champion: champLayout,
        metrics: {
          overallScore: champMetrics.overallScore,
          grade: champMetrics.grade,
          sfb: champMetrics.sfb,
          fspeed: champMetrics.fspeed,
          sfs: champMetrics.sfs,
          fullScissors: champMetrics.fullScissors,
          lsb: champMetrics.lsb,
          inwardRolls: champMetrics.inwardRolls,
          alternation: champMetrics.alternation,
          badRedirects: champMetrics.badRedirects,
          homeRow: champMetrics.homeRow,
          pinkyOffHome: champMetrics.pinkyOffHome,
        },
        snapshot: finalSnap,
      },
      null,
      2
    )
  );
  console.log(`\n  Saved full results & diverse Hall-of-Fame archive to: ${jsonPath}\n`);
} finally {
  await vite.close();
}
