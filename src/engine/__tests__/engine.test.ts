import { describe, expect, it } from 'vitest';
import { BUILTIN_LAYOUTS, validateLayoutKeys } from '../layouts';
import { parseCustomLayoutInput } from '../layoutParser';
import { GEOMETRIES } from '../geometry';
import { blendCorpusTexts, getBuiltinCorpus } from '../corpora';
import {
  analyzeFirmwareAugments,
  analyzeLayout,
  analyzePhrase,
  DEFAULT_WEIGHTS,
  findTopSwaps,
} from '../analyzer';
import { runOptimizationSync } from '../optimizer';
import { runSuperSearchCampaign } from '../superSearch';
import { runExactHierarchicalSolver } from '../exactSolver';
import {
  buildBiometricProfile,
  DEMO_BIOMETRIC_PROFILES,
  synthesizePersonalizedWeights,
} from '../biometrics';
import {
  analyzeManualTypeRacerLogs,
  extractTypingLogFromHtml,
  normalizeTypeRacerUsername,
  parseTypeRacerImportText,
  parseTypeRacerKeylog,
} from '../typeracer';
import {
  exportJSON,
  exportKanata,
  exportMacOSKeylayout,
  exportQMK,
  exportZMK,
} from '../exporters';
import { KeystrokeSample } from '../types';

describe('Layout Lab Core Engine', () => {
  it('validates all 280+ built-in layouts have unique IDs and 30 unique keys covering a-z', () => {
    expect(BUILTIN_LAYOUTS.length).toBeGreaterThanOrEqual(280);
    const ids = new Set<string>();
    const grids = new Set<string>();
    for (const layout of BUILTIN_LAYOUTS) {
      expect(ids.has(layout.id), `Duplicate layout id: ${layout.id}`).toBe(false);
      ids.add(layout.id);
      const sig = layout.keys.join('');
      expect(grids.has(sig), `Duplicate 30-key grid on ${layout.name}`).toBe(false);
      grids.add(sig);
      const check = validateLayoutKeys(layout.keys);
      expect(check.valid, `${layout.name} errors: ${check.errors.join(', ')}`).toBe(true);
    }
  });

  it('produces realistic AKL, Oxeylyzer & Cyanophage metrics separating QWERTY from modern layouts', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;

    const qwerty = analyzeLayout(BUILTIN_LAYOUTS.find((l) => l.id === 'qwerty')!, geo, corpus);
    const graphite = analyzeLayout(BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!, geo, corpus);
    const gallium = analyzeLayout(BUILTIN_LAYOUTS.find((l) => l.id === 'gallium')!, geo, corpus);
    const colemakDh = analyzeLayout(BUILTIN_LAYOUTS.find((l) => l.id === 'colemak-dh')!, geo, corpus);
    const dvorak = analyzeLayout(BUILTIN_LAYOUTS.find((l) => l.id === 'dvorak')!, geo, corpus);

    expect(qwerty.sfb).toBeGreaterThan(4.5);
    expect(qwerty.homeRow).toBeLessThan(40);
    expect(graphite.sfb).toBeLessThan(1.8);
    expect(gallium.sfb).toBeLessThan(1.6);
    expect(graphite.homeRow).toBeGreaterThan(64);
    expect(colemakDh.homeRow).toBeGreaterThan(64);
    expect(colemakDh.shortcutScore).toBeGreaterThanOrEqual(90);
    expect(dvorak.alternation).toBeGreaterThan(qwerty.alternation);

    // Advanced Oxeylyzer / Cyanophage metrics
    expect(graphite.fspeed).toBeLessThan(qwerty.fspeed * 0.55);
    expect(graphite.sfs2).toBeGreaterThan(0);
    expect(graphite.altSfs).toBeGreaterThanOrEqual(0);
    expect(graphite.lss).toBeLessThan(qwerty.lss);
    expect(graphite.sameHand4Plus).toBeLessThan(qwerty.sameHand4Plus);
    expect(graphite.hardestWords.length).toBeGreaterThan(0);
    expect(graphite.smoothestWords.length).toBeGreaterThan(0);
    expect(graphite.hardestWords[0].effortPerChar).toBeGreaterThan(graphite.smoothestWords[0].effortPerChar);

    // 8x8 Finger Transition Matrix should sum cleanly to ~100% and diagonal equals SFB + Repeats
    const matrixTotal = graphite.fingerMatrix.flat().reduce((a, b) => a + b, 0);
    const matrixDiag = graphite.fingerMatrix.reduce((sum, row, i) => sum + row[i], 0);
    expect(matrixTotal).toBeGreaterThan(99.5);
    expect(matrixTotal).toBeLessThan(100.5);
    expect(Math.abs(matrixDiag - (graphite.sfb + graphite.repeatRate))).toBeLessThan(0.1);
    expect(colemakDh.devShortcutScore).toBeGreaterThan(dvorak.devShortcutScore);

    // Overall ranking separation
    expect(qwerty.overallScore).toBeGreaterThan(20);
    expect(qwerty.overallScore).toBeLessThan(50);
    expect(graphite.overallScore).toBeGreaterThan(qwerty.overallScore + 35);
    expect(gallium.overallScore).toBeGreaterThan(qwerty.overallScore + 35);
    expect(colemakDh.overallScore).toBeGreaterThan(qwerty.overallScore + 30);
  });

  it('models hardware geometry differences and compiles all 6 built-in corpora', () => {
    for (const id of ['prose', 'monkeytype', 'chat', 'code', 'python', 'technical'] as const) {
      const c = getBuiltinCorpus(id);
      expect(c.charCount).toBeGreaterThan(500);
      expect(c.skip2grams.length).toBeGreaterThan(50);
      expect(c.words.length).toBeGreaterThan(50);
    }

    const corpus = getBuiltinCorpus('prose');
    const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!;
    const ansi = analyzeLayout(graphite, GEOMETRIES.ansi, corpus);
    const colstag = analyzeLayout(graphite, GEOMETRIES.colstag, corpus);
    const ortho = analyzeLayout(graphite, GEOMETRIES.ortho, corpus);

    expect(colstag.keyEffort).toBeLessThan(ansi.keyEffort);
    expect(ortho.travelPerKey).toBeLessThan(ansi.travelPerKey);
  });

  it('finds genuinely improving single-key swaps via Smart Swap Advisor', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const qwerty = BUILTIN_LAYOUTS.find((l) => l.id === 'qwerty')!;
    const swaps = findTopSwaps(qwerty, geo, corpus, DEFAULT_WEIGHTS, 5);

    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps[0].scoreDelta).toBeGreaterThan(0.5);
    for (let i = 1; i < swaps.length; i++) {
      expect(swaps[i - 1].scoreDelta).toBeGreaterThanOrEqual(swaps[i].scoreDelta);
    }
  });

  it('simulates Repeat Key, Adaptive Magic Key, and Thumb Alpha firmware gains', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const qwerty = BUILTIN_LAYOUTS.find((l) => l.id === 'qwerty')!;
    const report = analyzeFirmwareAugments(qwerty, geo, corpus, DEFAULT_WEIGHTS);

    expect(report.repeatKey.eliminatedRepeatsPct).toBeGreaterThan(0);
    expect(report.magicKey.coveredBigrams.length).toBeGreaterThan(0);
    expect(report.magicKey.newSfbPct).toBeLessThan(analyzeLayout(qwerty, geo, corpus).sfb);
    expect(report.thumbAlphaOptions.length).toBe(6);
    expect(report.thumbAlphaOptions[0].estimatedScoreGain).toBeGreaterThan(0);
  });

  it('exports valid Kanata, macOS .keylayout XML, QMK, ZMK, and JSON configs', () => {
    const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!;
    const kanata = exportKanata(graphite);
    const macXml = exportMacOSKeylayout(graphite);
    const qmk = exportQMK(graphite);
    const zmk = exportZMK(graphite);
    const json = JSON.parse(exportJSON(graphite));

    expect(kanata).toContain('(defsrc');
    expect(kanata).toContain('(deflayer base');
    expect(macXml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(macXml).toContain('<keyMap index="0">');
    expect(macXml).toContain('<keyMap index="1">');
    expect(qmk).toContain('LAYOUT_split_3x5_3');
    expect(qmk).toContain('KC_N');
    expect(zmk).toContain('default_layer');
    expect(zmk).toContain('&kp N');
    expect(json.keys).toHaveLength(30);
  });

  it('detects SFB collisions in live phrase analysis on QWERTY vs Graphite', () => {
    const geo = GEOMETRIES.colstag;
    const qwerty = BUILTIN_LAYOUTS.find((l) => l.id === 'qwerty')!;
    const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!;

    const qPhrase = analyzePhrase('needed decided minimum number', qwerty, geo);
    const gPhrase = analyzePhrase('needed decided minimum number', graphite, geo);

    expect(qPhrase.sfbCount).toBeGreaterThanOrEqual(5);
    expect(gPhrase.sfbCount).toBeLessThan(qPhrase.sfbCount);
  });

  it('runs Simulated Annealing, Genetic Algorithm, and Tabu Search while honoring locked keys', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const qwerty = BUILTIN_LAYOUTS[0];
    const baseMetrics = analyzeLayout(qwerty, geo, corpus);
    const locked = [20, 21, 22, 23];

    for (const algorithm of ['annealing', 'genetic', 'tabu'] as const) {
      const result = runOptimizationSync(
        {
          algorithm,
          geometryId: 'colstag',
          weights: DEFAULT_WEIGHTS,
          lockedIndices: locked,
          seedKeys: qwerty.keys,
          iterations: 4500,
          populationSize: 32,
        },
        geo,
        corpus,
        {
          shouldStop: () => false,
          onProgress: () => {},
        }
      );

      expect(result.done).toBe(true);
      expect(validateLayoutKeys(result.bestKeys).valid).toBe(true);
      for (const idx of locked) {
        expect(result.bestKeys[idx]).toBe(qwerty.keys[idx]);
      }
      expect(result.bestScore).toBeGreaterThan(baseMetrics.overallScore + 18);
    }
  });

  it('builds biometric profiles from keystroke telemetry and synthesizes personalized weights', () => {
    const qwerty = BUILTIN_LAYOUTS[0];
    const geo = GEOMETRIES.ansi;
    const chars = 'asdfjkl;qweruiopasdfjkl;asdfjkl;qweruiop';
    const samples: KeystrokeSample[] = [];
    let t = 1000;
    let prevFinger: KeystrokeSample['finger'] = null;
    let prevSlot: number | null = null;
    for (const ch of chars) {
      const slot = qwerty.keys.indexOf(ch);
      const finger = geo.slots[slot].finger;
      const isPinky = finger === 0 || finger === 7;
      const iki = isPinky ? 210 : 85;
      t += iki;
      samples.push({
        char: ch,
        expected: ch,
        correct: !isPinky || Math.random() > 0.25,
        downAt: t,
        upAt: t + 75,
        dwellMs: 75,
        flightMs: prevSlot === null ? null : iki,
        overlapMs: 12,
        finger,
        prevFinger,
        slotIndex: slot,
        prevSlotIndex: prevSlot,
      });
      prevFinger = finger;
      prevSlot = slot;
    }

    const built = buildBiometricProfile(samples, qwerty, geo);
    expect(built.fingerLatencyMs[0]).toBeGreaterThan(built.fingerLatencyMs[3]);
    expect(built.fingerMultipliers[0]).toBeGreaterThan(built.fingerMultipliers[3]);

    const roller = DEMO_BIOMETRIC_PROFILES[0];
    const alternator = DEMO_BIOMETRIC_PROFILES[1];
    const rSynth = synthesizePersonalizedWeights(roller);
    const aSynth = synthesizePersonalizedWeights(alternator);

    expect(rSynth.weights.inwardRolls).toBeGreaterThan(aSynth.weights.inwardRolls);
    expect(aSynth.weights.alternation).toBeGreaterThan(rSynth.weights.alternation);
    expect(rSynth.weights.fingerMultipliers).toHaveLength(8);
    expect(rSynth.rationales.length).toBeGreaterThan(0);
  });

  it('runs the 6-method UCB1 Super Search Meta-Optimizer and builds a diverse Hall-of-Fame archive', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const locked = [20, 21, 22, 23];

    const snap = runSuperSearchCampaign(
      {
        geometryId: 'colstag',
        weights: DEFAULT_WEIGHTS,
        lockedIndices: locked,
        durationSeconds: 1.5,
        seedWithBenchmarks: false,
      },
      geo,
      corpus,
      {
        shouldStop: () => false,
        onProgress: () => {},
      }
    );

    expect(snap.done).toBe(true);
    expect(snap.totalEvals).toBeGreaterThan(5000);
    expect(snap.methods).toHaveLength(6);
    expect(snap.operators).toHaveLength(5);
    expect(snap.archive.length).toBeGreaterThan(0);
    expect(validateLayoutKeys(snap.globalBestKeys).valid).toBe(true);
    for (const idx of locked) {
      expect(snap.globalBestKeys[idx]).toBe(BUILTIN_LAYOUTS[0].keys[idx]);
    }
    const champMetrics = analyzeLayout(
      {
        id: 'super-test',
        name: 'Super Test',
        keys: snap.globalBestKeys,
        author: 'Super Search',
        year: 2026,
        family: 'Generated',
        tagline: '',
        description: '',
      },
      geo,
      corpus
    );
    expect(champMetrics.overallScore).toBeGreaterThan(80);
  });

  it('runs the Exhaustive Core-16 Exact Branch-and-Bound Solver with 100% bit-for-bit determinism', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const cfg = {
      geometryId: 'colstag' as const,
      weights: DEFAULT_WEIGHTS,
      maxCoreSfbPct: 0.72,
      topSkeletonsStage3: 10,
    };

    const snap1 = runExactHierarchicalSolver(cfg, geo, corpus, {
      shouldStop: () => false,
      onProgress: () => {},
    });
    const snap2 = runExactHierarchicalSolver(cfg, geo, corpus, {
      shouldStop: () => false,
      onProgress: () => {},
    });

    expect(snap1.done).toBe(true);
    expect(snap1.stage1Partitions).toBeGreaterThan(20);
    expect(snap1.stage2PartitionsProcessed).toBe(snap1.stage1Partitions);
    expect(snap1.stage2OrderingsEvaluated).toBeGreaterThan(1000);
    expect(snap1.stage3Completed).toBeGreaterThan(0);
    expect(snap1.solutions.length).toBeGreaterThan(0);
    expect(validateLayoutKeys(snap1.bestKeys).valid).toBe(true);

    // Strict determinism: consecutive runs must produce the exact same champion & score
    expect(snap2.bestKeys).toEqual(snap1.bestKeys);
    expect(snap2.bestRawScore).toBe(snap1.bestRawScore);
    expect(snap2.stage1Partitions).toBe(snap1.stage1Partitions);
    expect(snap2.stage2OrderingsEvaluated).toBe(snap1.stage2OrderingsEvaluated);

    const champMetrics = analyzeLayout(
      {
        id: 'exact-test',
        name: 'Exact Test',
        keys: snap1.bestKeys,
        author: 'Exact B&B',
        year: 2026,
        family: 'Generated',
        tagline: '',
        description: '',
      },
      geo,
      corpus
    );
    expect(champMetrics.overallScore).toBeGreaterThan(85);
  }, 15000);

  it('honors locked keys (both ZXCV and Core-16 locks) in the Exhaustive Exact Solver', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const qwerty = BUILTIN_LAYOUTS[0].keys;
    // Lock QWERTY Z,X,C,V (20..23) + lock 'a' at slot 10 (Core-16 key!)
    const locked = [10, 20, 21, 22, 23];

    const snap = runExactHierarchicalSolver(
      {
        geometryId: 'colstag',
        weights: DEFAULT_WEIGHTS,
        maxCoreSfbPct: 0.78,
        topSkeletonsStage3: 10,
        lockedIndices: locked,
        seedKeys: qwerty,
      },
      geo,
      corpus,
      {
        shouldStop: () => false,
        onProgress: () => {},
      }
    );

    expect(snap.done).toBe(true);
    expect(snap.hasSolution).toBe(true);
    expect(validateLayoutKeys(snap.bestKeys).valid).toBe(true);
    for (const idx of locked) {
      expect(snap.bestKeys[idx]).toBe(qwerty[idx]);
    }
  });

  it('preserves apostrophe and slash locks on non-QWERTY seeds (Graphite) in Super Search and Exact Solver', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;
    const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!;
    const apostropheIdx = graphite.keys.indexOf("'");
    const slashIdx = graphite.keys.indexOf('/');
    expect(apostropheIdx).toBeGreaterThanOrEqual(0);
    expect(slashIdx).toBeGreaterThanOrEqual(0);
    const locked = [0, apostropheIdx, slashIdx];

    const superSnap = runSuperSearchCampaign(
      {
        geometryId: 'colstag',
        weights: DEFAULT_WEIGHTS,
        lockedIndices: locked,
        seedKeys: graphite.keys,
        durationSeconds: 0.6,
        seedWithBenchmarks: false,
      },
      geo,
      corpus,
      { shouldStop: () => false, onProgress: () => {} }
    );

    expect(validateLayoutKeys(superSnap.globalBestKeys).valid).toBe(true);
    for (const idx of locked) {
      expect(superSnap.globalBestKeys[idx]).toBe(graphite.keys[idx]);
    }

    const exactSnap = runExactHierarchicalSolver(
      {
        geometryId: 'colstag',
        weights: DEFAULT_WEIGHTS,
        maxCoreSfbPct: 0.85,
        topSkeletonsStage3: 6,
        lockedIndices: locked,
        seedKeys: graphite.keys,
      },
      geo,
      corpus,
      { shouldStop: () => false, onProgress: () => {} }
    );

    expect(exactSnap.done).toBe(true);
    expect(exactSnap.hasSolution).toBe(true);
    expect(validateLayoutKeys(exactSnap.bestKeys).valid).toBe(true);
    for (const idx of locked) {
      expect(exactSnap.bestKeys[idx]).toBe(graphite.keys[idx]);
    }
  }, 15000);

  it('returns explicit hasSolution=false with empty bestKeys when Exact Solver has zero feasible partitions', () => {
    const corpus = getBuiltinCorpus('prose');
    const geo = GEOMETRIES.colstag;

    const snap = runExactHierarchicalSolver(
      {
        geometryId: 'colstag',
        weights: DEFAULT_WEIGHTS,
        maxCoreSfbPct: 0.01,
        topSkeletonsStage3: 6,
      },
      geo,
      corpus,
      { shouldStop: () => false, onProgress: () => {} }
    );

    expect(snap.done).toBe(true);
    expect(snap.hasSolution).toBe(false);
    expect(snap.bestKeys).toEqual([]);
    expect(snap.solutions).toEqual([]);
  });

  it('honors 0% and 100% corpus blend endpoints without leaking characters from the zero-weight source', () => {
    const alpha = 'aaaa '.repeat(400);
    const beta = 'zzzz '.repeat(400);

    const onlyB = blendCorpusTexts(alpha, beta, 0, 'Alpha', 'Beta');
    const onlyA = blendCorpusTexts(alpha, beta, 1, 'Alpha', 'Beta');

    expect(onlyB.rawText).not.toContain('a');
    expect(onlyB.rawText).toContain('z');
    expect(onlyA.rawText).not.toContain('z');
    expect(onlyA.rawText).toContain('a');
  });

  it('rejects unsupported layout key characters and >30-key layouts', () => {
    const qwerty = [...BUILTIN_LAYOUTS[0].keys];
    const withUnsupported = [...qwerty];
    withUnsupported[29] = '@';
    expect(validateLayoutKeys(withUnsupported).valid).toBe(false);

    const thirtyOneKeys = [...qwerty, '-'];
    expect(validateLayoutKeys(thirtyOneKeys).valid).toBe(false);
  });

  it('exports valid XML 1.0 macOS .keylayout with separate Caps Lock map and shifted symbols', () => {
    const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!;
    const macXml = exportMacOSKeylayout(graphite);

    expect(macXml).not.toContain('&#x0008;');
    expect(macXml).not.toContain('&#x001B;');
    expect(macXml).toContain('<keyMap index="2">');
    expect(macXml).toContain('mapIndex="2"');
    expect(macXml).toContain('<key code="18" output="!"/>');
  });

  it('parses TypeRacer TLv1 keylogs (escaped dashes/digits, commas in edits, cascade-free typos) and builds biometric profiles', () => {
    // Real TypeRacer TLv1 format: includes escaped dash (\b-), escaped digits (\b2\b0), comma inside edits (49,5+,),
    // and a typo cascade on "slept." where user hit 'o' instead of 'p', kept typing 'pt.', backspaced, then fixed it.
    const rawLog =
      'TLv1,en,27,S243t54i48l25l103,49 64s50l45e40p65t55.60 55\b-80 60\b270\b065 55i64s71 49h40e45r50e42.|' +
      '0,7,243,0+S,54,1+t,48,2+i,25,3+l,103,4+l,49,5+,,64,6+ ,' +
      '7,15,50,0+s,45,1+l,40,2+e,65,3+o,40,4+p,54,5+t,72,6+.,200,6-.,120,5-t,112,4-p,112,3-o,41,3+p,55,4+t,60,5+.,55,6+ ,' +
      '19,5,64,0+x,304,0-x,64,0+i,71,1+s,49,2+ ';

    const parsed = parseTypeRacerKeylog(rawLog);
    expect(parsed).not.toBeNull();
    expect(parsed!.text).toBe('Still, slept. - 20 is here.');
    expect(parsed!.keypresses[0]).toEqual({ char: 'S', dtMs: 243 });
    expect(parsed!.keypresses[1]).toEqual({ char: 't', dtMs: 54 });
    // Cascade-free: only 2 root typos ('p' mistyped as 'o', and 'i' mistyped as 'x') — not the trailing 'p','t','.'!
    expect(parsed!.typos).toHaveLength(2);
    expect(parsed!.typos[0].expected).toBe('p');
    expect(parsed!.typos[0].typed).toBe('o');
    expect(parsed!.typos[1].expected).toBe('i');
    expect(parsed!.typos[1].typed).toBe('x');

    // HTML extraction
    const html = `<script>var typingLog = ${JSON.stringify(rawLog)};</script>`;
    expect(extractTypingLogFromHtml(html)).toBe(rawLog);

    // Username / URL normalization
    expect(normalizeTypeRacerUsername('tr:keegant')).toBe('keegant');
    expect(normalizeTypeRacerUsername('https://www.typeracerdata.com/profile?username=keegant')).toBe('keegant');
    expect(normalizeTypeRacerUsername('https://data.typeracer.com/pit/profile?user=flandre')).toBe('flandre');

    // Multi-format import parser (JSON + CSV)
    const jsonImport = parseTypeRacerImportText('[{"gn": 1001, "tid": 123, "wpm": 145.2, "ac": 0.98, "t": 1700000000}]');
    expect(jsonImport.format).toBe('json');
    expect(jsonImport.games).toHaveLength(1);
    expect(jsonImport.games[0].gn).toBe(1001);

    const csvImport = parseTypeRacerImportText('Race,WPM,Accuracy,Text ID\n42,132.5,98.5%,9911\n43,140.0,99.0%,9912');
    expect(csvImport.format).toBe('csv');
    expect(csvImport.games).toHaveLength(2);
    expect(csvImport.games[0].ac).toBeCloseTo(0.985, 3);

    // Full biometric synthesis from imported logs
    const qwerty = BUILTIN_LAYOUTS[0];
    const result = analyzeManualTypeRacerLogs([rawLog, rawLog, rawLog], qwerty, GEOMETRIES.ansi, '@demo');
    expect(result.profile.source).toBe('typeracer');
    expect(result.totalReplaysParsed).toBe(3);
    expect(result.racedText).toContain('Still, slept.');
    expect(result.errorHotspots.some((h) => h.char === 'p' || h.char === 'i')).toBe(true);
  });

  it('beats Whorf decisively on SFB across multiple corpora under Pure SFB objective in Exact, Super Search, and Single-Run', () => {
    const pureSfbWeights = {
      sfb: 10,
      sfs: 0,
      fullScissors: 0,
      halfScissors: 0,
      lsb: 0,
      redirects: 0,
      badRedirects: 0,
      inwardRolls: 0,
      outwardRolls: 0,
      alternation: 0,
      travel: 0,
      keyEffort: 0,
      homeRow: 0,
      pinkyOffHome: 0,
      handImbalance: 0,
      fingerBalance: 0,
      shortcuts: 0,
    };
    const geo = GEOMETRIES.colstag;
    const whorf = BUILTIN_LAYOUTS.find((l) => l.id === 'whorf')!;

    for (const cid of ['prose', 'monkeytype', 'chat', 'code'] as const) {
      const corpus = getBuiltinCorpus(cid);
      const whorfMetrics = analyzeLayout(whorf, geo, corpus, pureSfbWeights);

      const saSnap = runOptimizationSync(
        {
          algorithm: 'annealing',
          geometryId: 'colstag',
          weights: pureSfbWeights,
          lockedIndices: [],
          seedKeys: null,
          iterations: 6000,
        },
        geo,
        corpus,
        { shouldStop: () => false, onProgress: () => {} }
      );
      const saMetrics = analyzeLayout(
        { id: 'sa-sfb', name: 'SA SFB', keys: saSnap.bestKeys, author: '', year: 2026, family: 'Generated', tagline: '', description: '' },
        geo,
        corpus,
        pureSfbWeights
      );
      expect(saMetrics.sfb, `Single-Run SA on ${cid} (${saMetrics.sfb.toFixed(3)}%) vs Whorf (${whorfMetrics.sfb.toFixed(3)}%)`).toBeLessThan(whorfMetrics.sfb);
      expect(saMetrics.rawScore).toBeGreaterThan(whorfMetrics.rawScore);
    }

    // Also verify Exact Core-16 and Super Search strictly beat Whorf on English prose under Pure SFB
    const prose = getBuiltinCorpus('prose');
    const whorfProse = analyzeLayout(whorf, geo, prose, pureSfbWeights);

    const exactSnap = runExactHierarchicalSolver(
      {
        geometryId: 'colstag',
        weights: pureSfbWeights,
        maxCoreSfbPct: 0.75,
        topSkeletonsStage3: 10,
      },
      geo,
      prose,
      { shouldStop: () => false, onProgress: () => {} }
    );
    expect(exactSnap.hasSolution).toBe(true);
    const exactMetrics = analyzeLayout(
      { id: 'exact-sfb', name: 'Exact SFB', keys: exactSnap.bestKeys, author: '', year: 2026, family: 'Generated', tagline: '', description: '' },
      geo,
      prose,
      pureSfbWeights
    );
    expect(exactMetrics.sfb).toBeLessThan(whorfProse.sfb);

    const superSnap = runSuperSearchCampaign(
      {
        geometryId: 'colstag',
        weights: pureSfbWeights,
        lockedIndices: [],
        durationSeconds: 0.8,
        seedWithBenchmarks: false,
      },
      geo,
      prose,
      { shouldStop: () => false, onProgress: () => {} }
    );
    const superMetrics = analyzeLayout(
      { id: 'super-sfb', name: 'Super SFB', keys: superSnap.globalBestKeys, author: '', year: 2026, family: 'Generated', tagline: '', description: '' },
      geo,
      prose,
      pureSfbWeights
    );
    expect(superMetrics.sfb).toBeLessThan(whorfProse.sfb);
  }, 20000);

  it('auto-detects and parses custom layouts from cmini JSON, Oxey/DOF JSON, Keycraft .klf, Genkey, Kanata, QMK, and ZMK', () => {
    const graphite = BUILTIN_LAYOUTS.find((l) => l.id === 'graphite')!;
    const qwerty = BUILTIN_LAYOUTS[0];

    // 1. Apsu/cmini JSON
    const cminiKeys: Record<string, { row: number; col: number; finger: string }> = {};
    graphite.keys.forEach((ch, idx) => {
      cminiKeys[ch] = { row: Math.floor(idx / 10), col: idx % 10, finger: 'LI' };
    });
    const cminiRes = parseCustomLayoutInput(JSON.stringify({ name: 'Graphite Test', keys: cminiKeys }));
    expect(cminiRes.format).toBe('cmini-json');
    expect(cminiRes.candidates[0].valid).toBe(true);
    expect(cminiRes.candidates[0].keys).toEqual(graphite.keys);

    // 2. Oxey Playground JSON
    const oxeyRes = parseCustomLayoutInput(
      JSON.stringify({ name: 'QWERTY Oxey', author: 'Sholes', year: 1873, layout: qwerty.keys.join('') })
    );
    expect(oxeyRes.format).toBe('oxey-json');
    expect(oxeyRes.candidates[0].valid).toBe(true);
    expect(oxeyRes.candidates[0].keys).toEqual(qwerty.keys);

    // 3. Keycraft .klf
    const klfRes = parseCustomLayoutInput(`
      # https://example.com
      rowstag
      ~ b l d w z ' f o u j ;
      ~ n r t s g y h a e i ,
      ~ q x m c v k p , . / ~
    `);
    expect(klfRes.format).toBe('keycraft-klf');
    expect(klfRes.candidates[0].valid).toBe(true);
    expect(klfRes.candidates[0].keys).toEqual(graphite.keys);

    // 4. Genkey format
    const genkeyRes = parseCustomLayoutInput(`
      APT
      q c d l x z y o u /
      r s t h k p n e i a
      w g b m v j f ' , .
      0 1 2 3 3 4 4 5 6 7
      0 1 2 3 3 4 4 5 6 7
      0 1 2 3 3 4 4 5 6 7
    `);
    expect(genkeyRes.format).toBe('genkey');
    expect(genkeyRes.candidates[0].valid).toBe(true);
    expect(genkeyRes.candidates[0].name).toBe('APT');

    // 5. Kanata (deflayer ...)
    const kanataRes = parseCustomLayoutInput(
      `(deflayer base q w e r t y u i o p a s d f g h j k l scln z x c v b n m comm dot slsh)`
    );
    expect(kanataRes.format).toBe('kanata');
    expect(kanataRes.candidates[0].valid).toBe(true);
    expect(kanataRes.candidates[0].keys).toEqual(qwerty.keys);

    // 6. QMK KC_*
    const qmkRes = parseCustomLayoutInput(
      `LAYOUT(KC_Q, KC_W, KC_E, KC_R, KC_T, KC_Y, KC_U, KC_I, KC_O, KC_P, KC_A, KC_S, KC_D, KC_F, KC_G, KC_H, KC_J, KC_K, KC_L, KC_SCLN, KC_Z, KC_X, KC_C, KC_V, KC_B, KC_N, KC_M, KC_COMM, KC_DOT, KC_SLSH)`
    );
    expect(qmkRes.format).toBe('qmk');
    expect(qmkRes.candidates[0].valid).toBe(true);
    expect(qmkRes.candidates[0].keys).toEqual(qwerty.keys);

    // 7. ZMK &kp
    const zmkRes = parseCustomLayoutInput(
      `&kp Q &kp W &kp E &kp R &kp T &kp Y &kp U &kp I &kp O &kp P &kp A &kp S &kp D &kp F &kp G &kp H &kp J &kp K &kp L &kp SEMI &kp Z &kp X &kp C &kp V &kp B &kp N &kp M &kp COMMA &kp DOT &kp FSLH`
    );
    expect(zmkRes.format).toBe('zmk');
    expect(zmkRes.candidates[0].valid).toBe(true);
    expect(zmkRes.candidates[0].keys).toEqual(qwerty.keys);

    // 8. Batch JSON array
    const batchRes = parseCustomLayoutInput(
      JSON.stringify([
        { name: 'Batch A', keys: qwerty.keys },
        { name: 'Batch B', keys: graphite.keys },
      ])
    );
    expect(batchRes.format).toBe('batch-json');
    expect(batchRes.candidates).toHaveLength(2);
    expect(batchRes.candidates.every((c) => c.valid)).toBe(true);
  });
});
