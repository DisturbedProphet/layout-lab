import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Fingerprint,
  Globe,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  BiometricTypingProfile,
  CompiledCorpus,
  FingerId,
  GeometrySpec,
  KeyboardLayout,
  KeystrokeSample,
  OptimizerSnapshot,
  WeightProfile,
} from '../engine/types';
import {
  buildBiometricProfile,
  DEMO_BIOMETRIC_PROFILES,
  DIAGNOSTIC_PASSAGES,
  synthesizePersonalizedWeights,
} from '../engine/biometrics';
import {
  analyzeBigramTimings,
  analyzeManualTypeRacerLogs,
  BigramTimingStat,
  fetchReplaysForImportedGames,
  fetchTypeRacerAccounts,
  KeyErrorHotspot,
  normalizeTypeRacerUsername,
  parseTypeRacerImportText,
  TransitionKind,
  TypeRacerAccountInput,
  TypeRacerAccountSummary,
  TypeRacerProgress,
} from '../engine/typeracer';
import { analyzeLayout } from '../engine/analyzer';
import { FINGER_COLORS, FINGER_NAMES, FINGER_SHORT } from '../engine/geometry';
import type { WorkerInMessage, WorkerOutMessage } from '../engine/optimizer.worker';
import {
  GlassSegmented,
  GradeBadge,
  PageHeader,
  RingGauge,
} from '../components/FathomUI';
import { KeyboardVisualizer } from '../components/KeyboardVisualizer';

interface StyleProfilerViewProps {
  layouts: KeyboardLayout[];
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  corpusRawText: string;
  onSavePersonalizedLayout: (layout: KeyboardLayout) => void;
  onSaveObjectiveProfile: (profile: WeightProfile) => void;
  onCompare: (aId: string, bId: string) => void;
  onInspect: (layoutId: string) => void;
  onOpenExport: (layout: KeyboardLayout) => void;
  onToast: (msg: string) => void;
}

interface AccountRow extends TypeRacerAccountInput {
  rowId: string;
}

const TRANSITION_BADGE: Record<TransitionKind, { label: string; color: string }> = {
  sfb: { label: 'SFB', color: '#C97A82' },
  scissor: { label: 'Scissor', color: '#D2A86E' },
  'in-roll': { label: 'In-Roll', color: '#6EB59A' },
  'out-roll': { label: 'Out-Roll', color: '#7399C6' },
  alt: { label: 'Alt', color: '#6BA8B2' },
  other: { label: 'Move', color: '#8D94C7' },
};

export const StyleProfilerView: React.FC<StyleProfilerViewProps> = ({
  layouts,
  geometry,
  corpus,
  corpusRawText,
  onSavePersonalizedLayout,
  onSaveObjectiveProfile,
  onCompare,
  onInspect,
  onOpenExport,
  onToast,
}) => {
  const [captureMode, setCaptureMode] = useState<'typeracer' | 'live'>('typeracer');
  const [currentLayoutId, setCurrentLayoutId] = useState<string>('qwerty');
  const [passageId, setPassageId] = useState<string>(DIAGNOSTIC_PASSAGES[0].id);
  const [typed, setTyped] = useState<string>('');
  const [samples, setSamples] = useState<KeystrokeSample[]>([]);
  const [personalText, setPersonalText] = useState<string>('');
  const [profile, setProfile] = useState<BiometricTypingProfile | null>(null);

  // TypeRacer / TypeRacerData Multi-Account Importer state
  const [accountRows, setAccountRows] = useState<AccountRow[]>([
    { rowId: 'acc-1', username: '', universe: 'play', layoutId: 'qwerty' },
  ]);
  const [racesPerAccount, setRacesPerAccount] = useState<number>(30);
  const [useRacedQuotes, setUseRacedQuotes] = useState<boolean>(true);
  const [showManualImport, setShowManualImport] = useState<boolean>(false);
  const [manualImportText, setManualImportText] = useState<string>('');
  const [manualImportUser, setManualImportUser] = useState<string>('');
  const [trFetching, setTrFetching] = useState<boolean>(false);
  const [trProgress, setTrProgress] = useState<TypeRacerProgress | null>(null);
  const [trError, setTrError] = useState<string | null>(null);
  const [trWarnings, setTrWarnings] = useState<string[]>([]);
  const [accountSummaries, setAccountSummaries] = useState<TypeRacerAccountSummary[]>([]);
  const [slowestBigrams, setSlowestBigrams] = useState<BigramTimingStat[]>([]);
  const [fastestBigrams, setFastestBigrams] = useState<BigramTimingStat[]>([]);
  const [errorHotspots, setErrorHotspots] = useState<KeyErrorHotspot[]>([]);

  // Synthesis worker state
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthSnap, setSynthSnap] = useState<OptimizerSnapshot | null>(null);
  const [personalizedLayout, setPersonalizedLayout] = useState<KeyboardLayout | null>(null);
  const [lockShortcuts, setLockShortcuts] = useState(true);

  const activeDownRef = useRef<Map<string, { downAt: number; sampleIdx: number }>>(new Map());
  const prevEventRef = useRef<{ sampleIdx: number; downAt: number; upAt: number | null; finger: FingerId | null; slotIndex: number | null } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef<number>(0);
  const trAbortRef = useRef<AbortController | null>(null);

  const cancelActiveSynthesis = () => {
    runIdRef.current++;
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setSynthesizing(false);
  };

  const cancelTypeRacerFetch = () => {
    if (trAbortRef.current) {
      trAbortRef.current.abort();
      trAbortRef.current = null;
    }
    setTrFetching(false);
    setTrProgress(null);
  };

  useEffect(() => {
    return () => {
      cancelActiveSynthesis();
      cancelTypeRacerFetch();
    };
  }, []);

  const currentLayout = useMemo(
    () => layouts.find((l) => l.id === currentLayoutId) ?? layouts[0],
    [layouts, currentLayoutId]
  );

  const charToSlot = useMemo(() => {
    const m = new Map<string, number>();
    currentLayout.keys.forEach((k, idx) => m.set(k, idx));
    return m;
  }, [currentLayout]);

  const passage = DIAGNOSTIC_PASSAGES.find((p) => p.id === passageId) ?? DIAGNOSTIC_PASSAGES[0];

  const resetTest = () => {
    setTyped('');
    setSamples([]);
    activeDownRef.current.clear();
    prevEventRef.current = null;
    inputRef.current?.focus();
  };

  const applyMeasuredLiveProfile = (captured: KeystrokeSample[]) => {
    cancelActiveSynthesis();
    const built = buildBiometricProfile(captured, currentLayout, geometry, personalText);
    const { slowestBigrams: slow, fastestBigrams: fast, errorHotspots: errs } = analyzeBigramTimings(
      captured,
      geometry,
      2
    );
    setProfile(built);
    setAccountSummaries([]);
    setTrWarnings([]);
    setSlowestBigrams(slow);
    setFastestBigrams(fast);
    setErrorHotspots(errs);
    setPersonalizedLayout(null);
    setSynthSnap(null);
    return built;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.key === 'Backspace') {
      if (typed.length > 0) {
        setTyped((t) => t.slice(0, -1));
      }
      e.preventDefault();
      return;
    }
    if (e.key.length !== 1) return;
    e.preventDefault();

    if (typed.length >= passage.text.length) return;

    const now = performance.now();
    const expected = passage.text[typed.length];
    const chLower = e.key.toLowerCase();
    const correct = e.key === expected;
    const slotIndex = charToSlot.get(chLower) ?? null;
    const finger: FingerId | null = slotIndex !== null ? geometry.slots[slotIndex].finger : null;

    const prev = prevEventRef.current;
    const flightMs = prev ? now - prev.downAt : null;
    const overlapMs = prev && prev.upAt !== null ? prev.upAt - now : prev ? 18 : null;

    const sampleIdx = samples.length;
    const sample: KeystrokeSample = {
      char: e.key,
      expected,
      correct,
      downAt: now,
      upAt: now + 80,
      dwellMs: 80,
      flightMs,
      overlapMs,
      finger,
      prevFinger: prev?.finger ?? null,
      slotIndex,
      prevSlotIndex: prev?.slotIndex ?? null,
    };

    const nextSamples = [...samples, sample];
    setSamples(nextSamples);
    activeDownRef.current.set(e.code, { downAt: now, sampleIdx });
    prevEventRef.current = { sampleIdx, downAt: now, upAt: null, finger, slotIndex };

    const nextTyped = typed + e.key;
    setTyped(nextTyped);

    if (nextTyped.length >= passage.text.length) {
      const built = applyMeasuredLiveProfile(nextSamples);
      onToast(`Biometric profile captured: ${built.archetype} (${built.wpm} WPM)`);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const active = activeDownRef.current.get(e.code);
    if (!active) return;
    const now = performance.now();
    const dwell = Math.max(12, Math.min(450, now - active.downAt));
    activeDownRef.current.delete(e.code);
    if (prevEventRef.current && prevEventRef.current.sampleIdx === active.sampleIdx) {
      prevEventRef.current.upAt = now;
    }
    setSamples((prev) => {
      if (!prev[active.sampleIdx]) return prev;
      const copy = [...prev];
      copy[active.sampleIdx] = { ...copy[active.sampleIdx], upAt: now, dwellMs: dwell };
      return copy;
    });
  };

  const finishNow = () => {
    if (samples.length < 20) {
      onToast('Type at least 20 characters (or import a TypeRacer account) to analyze your style');
      return;
    }
    const built = applyMeasuredLiveProfile(samples);
    onToast(`Analyzed ${samples.length} keystrokes — ${built.archetype}`);
  };

  // Multi-account row helpers
  const addAccountRow = () => {
    setAccountRows((prev) => [
      ...prev,
      {
        rowId: `acc-${Date.now()}-${prev.length + 1}`,
        username: '',
        universe: 'play',
        layoutId: currentLayoutId,
      },
    ]);
  };

  const updateAccountRow = (rowId: string, patch: Partial<TypeRacerAccountInput>) => {
    setAccountRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const removeAccountRow = (rowId: string) => {
    setAccountRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  const handleFetchTypeRacer = async () => {
    const validRows = accountRows.filter((r) => normalizeTypeRacerUsername(r.username).length > 0);
    if (validRows.length === 0) {
      setTrError('Enter at least one TypeRacer username (or paste a TypeRacer / TypeRacerData profile URL).');
      return;
    }

    cancelActiveSynthesis();
    cancelTypeRacerFetch();
    setTrError(null);
    setTrWarnings([]);
    setTrFetching(true);

    const controller = new AbortController();
    trAbortRef.current = controller;

    try {
      const result = await fetchTypeRacerAccounts(validRows, {
        racesPerAccount,
        layouts,
        geometry,
        signal: controller.signal,
        onProgress: (p) => setTrProgress(p),
      });

      if (controller.signal.aborted) return;
      setProfile(result.profile);
      setAccountSummaries(result.accounts);
      setSlowestBigrams(result.slowestBigrams);
      setFastestBigrams(result.fastestBigrams);
      setErrorHotspots(result.errorHotspots);
      setTrWarnings(result.warnings);
      setPersonalizedLayout(null);
      setSynthSnap(null);

      if (useRacedQuotes && result.racedText.length > 30) {
        setPersonalText(result.racedText.slice(0, 20000));
      }

      // Sync topbar "I currently type on" to first imported account's layout
      if (result.accounts[0]?.layoutId) {
        setCurrentLayoutId(result.accounts[0].layoutId);
      }

      onToast(
        `Analyzed ${result.totalKeystrokes.toLocaleString()} keystrokes across ${result.totalReplaysParsed} TypeRacer races — ${result.profile.archetype}!`
      );
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        onToast('Cancelled TypeRacer import');
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setTrError(msg);
        onToast(`TypeRacer import failed: ${msg}`);
      }
    } finally {
      if (trAbortRef.current === controller) {
        trAbortRef.current = null;
      }
      setTrFetching(false);
      setTrProgress(null);
    }
  };

  const handleAnalyzeManualImport = async () => {
    const payload = parseTypeRacerImportText(manualImportText);
    if (payload.logs.length === 0 && payload.games.length === 0) {
      setTrError(
        'Could not detect TLv1 keylogs, TypeRacer JSON, or TypeRacerData CSV columns. Paste raw TLv1 strings, /games JSON, or a race CSV export.'
      );
      return;
    }

    cancelActiveSynthesis();
    cancelTypeRacerFetch();
    setTrError(null);
    setTrWarnings([]);

    try {
      if (payload.logs.length > 0) {
        const result = analyzeManualTypeRacerLogs(
          payload.logs,
          currentLayout,
          geometry,
          manualImportUser.trim() ? `@${normalizeTypeRacerUsername(manualImportUser)}` : 'Imported Logs'
        );
        setProfile(result.profile);
        setAccountSummaries(result.accounts);
        setSlowestBigrams(result.slowestBigrams);
        setFastestBigrams(result.fastestBigrams);
        setErrorHotspots(result.errorHotspots);
        setPersonalizedLayout(null);
        setSynthSnap(null);
        if (useRacedQuotes && result.racedText.length > 30) {
          setPersonalText(result.racedText.slice(0, 20000));
        }
        onToast(
          `Parsed ${result.totalKeystrokes.toLocaleString()} keystrokes from ${result.totalReplaysParsed} imported keylog${result.totalReplaysParsed === 1 ? '' : 's'}!`
        );
        return;
      }

      // JSON/CSV contained race numbers without embedded TLv1 logs -> hydrate from TypeRacer
      const targetUser = normalizeTypeRacerUsername(
        manualImportUser || payload.detectedUsername || accountRows[0]?.username || ''
      );
      if (!targetUser) {
        setTrError(
          `Detected ${payload.games.length} races in ${payload.format.toUpperCase()}, but no embedded TLv1 keylogs. Enter the TypeRacer username below so Layout Lab can pull their millisecond keylogs.`
        );
        return;
      }

      const controller = new AbortController();
      trAbortRef.current = controller;
      setTrFetching(true);

      const result = await fetchReplaysForImportedGames(
        targetUser,
        accountRows[0]?.universe || 'play',
        payload.games,
        currentLayout,
        geometry,
        {
          maxRaces: racesPerAccount,
          signal: controller.signal,
          onProgress: (p) => setTrProgress(p),
        }
      );

      if (controller.signal.aborted) return;
      setProfile(result.profile);
      setAccountSummaries(result.accounts);
      setSlowestBigrams(result.slowestBigrams);
      setFastestBigrams(result.fastestBigrams);
      setErrorHotspots(result.errorHotspots);
      setPersonalizedLayout(null);
      setSynthSnap(null);
      if (useRacedQuotes && result.racedText.length > 30) {
        setPersonalText(result.racedText.slice(0, 20000));
      }
      onToast(
        `Hydrated ${result.totalReplaysParsed} imported races (${result.totalKeystrokes.toLocaleString()} keystrokes) for @${targetUser}!`
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : String(err);
        setTrError(msg);
        onToast(msg);
      }
    } finally {
      setTrFetching(false);
      setTrProgress(null);
      trAbortRef.current = null;
    }
  };

  const handleManualFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = typeof reader.result === 'string' ? reader.result : '';
      setManualImportText(txt);
      onToast(`Loaded ${file.name} (${txt.length.toLocaleString()} chars)`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const synthesizedSpec = useMemo(() => {
    if (!profile) return null;
    return synthesizePersonalizedWeights(profile);
  }, [profile]);

  const runPersonalSynthesis = () => {
    if (!profile || !synthesizedSpec) return;
    cancelActiveSynthesis();
    const myRunId = runIdRef.current;
    const runProfile = profile;
    const runGeoShort = geometry.shortName;

    try {
      const worker = new Worker(new URL('../engine/optimizer.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;
      setSynthesizing(true);
      setSynthSnap(null);
      setPersonalizedLayout(null);

      const blendedText =
        personalText.trim().length >= 50
          ? `${corpusRawText.slice(0, 60000)}\n\n${personalText}\n\n${personalText}`
          : corpusRawText;

      const failWorker = (reason: string) => {
        if (runIdRef.current !== myRunId) return;
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        setSynthesizing(false);
        onToast(`Synthesis error: ${reason}`);
      };

      worker.onerror = (ev) => failWorker(ev.message || 'Worker failed to start');
      worker.onmessageerror = () => failWorker('Worker message decoding failed');

      worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
        if (runIdRef.current !== myRunId) return;
        const msg = e.data;
        if (msg.type === 'progress' && msg.snapshot) {
          setSynthSnap(msg.snapshot);
        } else if (msg.type === 'done' && msg.snapshot) {
          setSynthSnap(msg.snapshot);
          setSynthesizing(false);
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
          const custom: KeyboardLayout = {
            id: `personal-${Date.now()}`,
            name: `My ${runProfile.archetype.split(' ')[0]} Layout`,
            keys: [...msg.snapshot.bestKeys],
            author: runProfile.source === 'typeracer' ? 'You (TypeRacer Biometrics)' : 'You (Biometric Synthesis)',
            year: new Date().getFullYear(),
            family: 'Personalized',
            tagline: `Tailored to ${runProfile.archetype} (${runProfile.wpm} WPM • ${runGeoShort})`,
            description: `Generated from your measured finger latencies, roll/alternation cadence, and personal writing style.`,
            isCustom: true,
            isPersonalized: true,
            createdAt: Date.now(),
          };
          setPersonalizedLayout(custom);
          onToast(`Synthesized "${custom.name}" tailored to your typing biometrics!`);
        } else if (msg.type === 'error') {
          failWorker(msg.error ?? 'Unknown worker error');
        }
      };

      const payload: WorkerInMessage = {
        type: 'start',
        config: {
          algorithm: 'annealing',
          geometryId: geometry.id,
          weights: synthesizedSpec.weights,
          lockedIndices: lockShortcuts ? [20, 21, 22, 23] : [],
          seedKeys: lockShortcuts ? [...currentLayout.keys] : null,
          iterations: 42000,
          initialTemp: 8.5,
        },
        corpusId: 'custom',
        corpusName: personalText.trim().length >= 50 ? 'Your Blended Writing' : corpus.name,
        corpusText: blendedText,
      };
      worker.postMessage(payload);
    } catch (err) {
      setSynthesizing(false);
      onToast(`Failed to launch synthesis worker: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const stopPersonalSynthesis = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setSynthesizing(false);
    if (synthSnap && profile) {
      setPersonalizedLayout({
        id: `personal-${Date.now()}`,
        name: `My ${profile.archetype.split(' ')[0]} Layout`,
        keys: [...synthSnap.bestKeys],
        author: profile.source === 'typeracer' ? 'You (TypeRacer Biometrics)' : 'You (Biometric Synthesis)',
        year: new Date().getFullYear(),
        family: 'Personalized',
        tagline: `Tailored to ${profile.archetype} (${profile.wpm} WPM • ${geometry.shortName})`,
        description: `Stopped early — kept best personalized layout found.`,
        isCustom: true,
        isPersonalized: true,
        createdAt: Date.now(),
      });
      onToast('Stopped synthesis — kept best personalized layout found so far');
    }
  };

  const saveBiometricObjective = () => {
    if (!profile || !synthesizedSpec) return;
    const prefix = profile.source === 'typeracer' ? 'TR' : 'Bio';
    const customObj: WeightProfile = {
      id: `bio-obj-${Date.now()}`,
      name: `${prefix}: ${profile.archetype.split(' ')[0]}`,
      description: `Synthesized from ${profile.label} (${profile.archetype}, ${profile.wpm} WPM).`,
      weights: { ...synthesizedSpec.weights },
      isCustom: true,
    };
    onSaveObjectiveProfile(customObj);
  };

  const currentMetrics = useMemo(
    () => analyzeLayout(currentLayout, geometry, corpus, synthesizedSpec?.weights),
    [currentLayout, geometry, corpus, synthesizedSpec]
  );

  const personalMetrics = useMemo(() => {
    const keys = personalizedLayout?.keys ?? synthSnap?.bestKeys;
    if (!keys) return null;
    const temp: KeyboardLayout = personalizedLayout ?? {
      ...currentLayout,
      id: 'personal-live',
      name: 'Synthesizing…',
      keys,
    };
    return analyzeLayout(temp, geometry, corpus, synthesizedSpec?.weights);
  }, [personalizedLayout, synthSnap, currentLayout, geometry, corpus, synthesizedSpec]);

  // Live typing stats
  const liveAccuracy =
    samples.length > 0 ? (samples.filter((s) => s.correct).length / samples.length) * 100 : 100;
  const liveWpm = useMemo(() => {
    if (samples.length < 4) return 0;
    const mins = Math.max((samples[samples.length - 1].downAt - samples[0].downAt) / 60000, 0.02);
    return Math.round(samples.filter((s) => s.correct).length / 5 / mins);
  }, [samples]);

  const trProgressPct = useMemo(() => {
    if (!trProgress) return 0;
    const perAcc = 100 / Math.max(1, trProgress.totalAccounts);
    const base = trProgress.accountIdx * perAcc;
    const frac =
      trProgress.phase === 'profile'
        ? 0.08
        : trProgress.phase === 'games'
        ? 0.18
        : trProgress.phase === 'replays'
        ? 0.2 + 0.75 * (trProgress.completedReplays / Math.max(1, trProgress.totalReplays))
        : 0.98;
    return Math.min(100, Math.round(base + perAcc * frac));
  }, [trProgress]);

  const sourceBadgeLabel =
    profile?.source === 'typeracer'
      ? `TypeRacer Replay Keylogs · ${profile.sampleCount.toLocaleString()} strokes`
      : profile?.source === 'measured'
      ? `Live Measured · ${profile.sampleCount.toLocaleString()} strokes`
      : 'Simulated Persona';

  return (
    <>
      <PageHeader
        title="My Typing Style Profiler"
        subtitle="Import real millisecond keystroke replays from one or multiple TypeRacer accounts (or TypeRacerData exports), or take a quick live typing diagnostic—then sculpt a layout for your hands."
        icon={<Fingerprint size={22} />}
        colors={['#467363', '#315448']}
        trailing={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Baseline layout:</span>
            <select
              className="glass-select"
              value={currentLayoutId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCurrentLayoutId(nextId);
                setAccountRows((prev) =>
                  prev.length === 1 && !prev[0].username.trim()
                    ? [{ ...prev[0], layoutId: nextId }]
                    : prev
                );
                resetTest();
              }}
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {/* Step 1: TypeRacer Multi-Account Importer OR Live Biometric Arena */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {captureMode === 'typeracer' ? (
              <Globe size={17} style={{ color: '#6EB59A' }} />
            ) : (
              <Activity size={17} style={{ color: '#6EB59A' }} />
            )}
            <div>
              <div className="display-title" style={{ fontSize: 16 }}>
                Step 1 · {captureMode === 'typeracer' ? 'TypeRacer & TypeRacerData Import' : 'Live Biometric Keystroke Capture'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {captureMode === 'typeracer'
                  ? 'Analyze real millisecond TLv1 replay logs from one or multiple accounts—assign each account the layout you raced on for accurate multi-account finger profiling.'
                  : 'Click the passage below and type naturally—Layout Lab measures every key-down, key-up, overlap, and finger latency.'}
              </div>
            </div>
          </div>

          <GlassSegmented
            value={captureMode}
            onChange={(m) => {
              setCaptureMode(m);
              setTrError(null);
            }}
            options={[
              { value: 'typeracer', label: 'TypeRacer Import', icon: <Globe size={12} /> },
              { value: 'live', label: 'Live Typing Test', icon: <Activity size={12} /> },
            ]}
          />
        </div>

        {/* MODE A: TypeRacer / TypeRacerData Multi-Account Importer */}
        {captureMode === 'typeracer' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Account Rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {accountRows.map((row, idx) => (
                <div
                  key={row.rowId}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(180px, 1.5fr) minmax(110px, 0.7fr) minmax(150px, 1fr) auto',
                    gap: 8,
                    alignItems: 'center',
                    padding: '9px 11px',
                    borderRadius: 12,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>
                      Account #{idx + 1} Username or Profile URL
                    </span>
                    <input
                      className="glass-input"
                      style={{ padding: '6px 10px', fontSize: 13 }}
                      disabled={trFetching}
                      value={row.username}
                      onChange={(e) => updateAccountRow(row.rowId, { username: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !trFetching) handleFetchTypeRacer();
                      }}
                      placeholder="e.g. keegant or typeracerdata.com/profile?username=..."
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>Universe</span>
                    <input
                      className="glass-input"
                      style={{ padding: '6px 10px', fontSize: 13 }}
                      disabled={trFetching}
                      value={row.universe}
                      onChange={(e) => updateAccountRow(row.rowId, { universe: e.target.value })}
                      placeholder="play"
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>Layout Used on Account</span>
                    <select
                      className="glass-select"
                      style={{ padding: '6px 10px', fontSize: 12.5 }}
                      disabled={trFetching}
                      value={row.layoutId}
                      onChange={(e) => updateAccountRow(row.rowId, { layoutId: e.target.value })}
                    >
                      {layouts.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="glass-btn compact"
                    style={{ marginTop: 15, opacity: accountRows.length === 1 ? 0.35 : 1 }}
                    disabled={trFetching || accountRows.length === 1}
                    onClick={() => removeAccountRow(row.rowId)}
                    title="Remove account row"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {/* Importer Action Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={trFetching || accountRows.length >= 6}
                  onClick={addAccountRow}
                >
                  <Plus size={13} />
                  <span>Add Account</span>
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Races / acct:</span>
                  <GlassSegmented
                    value={String(racesPerAccount)}
                    onChange={(v) => !trFetching && setRacesPerAccount(Number(v))}
                    options={[
                      { value: '15', label: '15' },
                      { value: '30', label: '30' },
                      { value: '60', label: '60' },
                      { value: '100', label: '100' },
                    ]}
                  />
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    disabled={trFetching}
                    checked={useRacedQuotes}
                    onChange={(e) => setUseRacedQuotes(e.target.checked)}
                  />
                  <span>Use raced quotes as personal corpus</span>
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={trFetching}
                  onClick={() => setShowManualImport((s) => !s)}
                >
                  <FileUp size={13} />
                  <span>{showManualImport ? 'Hide File / Paste' : 'Paste CSV / JSON / TLv1'}</span>
                </button>

                {trFetching ? (
                  <button
                    type="button"
                    className="glow-btn danger"
                    style={{ padding: '7px 14px', fontSize: 12.5 }}
                    onClick={cancelTypeRacerFetch}
                  >
                    <Square size={13} />
                    <span>Cancel Import</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="glow-btn fresh"
                    style={{ padding: '7px 15px', fontSize: 12.5 }}
                    onClick={handleFetchTypeRacer}
                  >
                    <Globe size={14} />
                    <span>
                      Fetch &amp; Analyze {accountRows.length > 1 ? `${accountRows.length} Accounts` : 'Account'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Optional Paste / Upload TypeRacerData CSV, /games JSON, or TLv1 Keylogs */}
            {showManualImport && (
              <div
                style={{
                  padding: 13,
                  borderRadius: 14,
                  background: 'var(--bg-well)',
                  border: '1px solid var(--stroke)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div className="section-label">Offline / TypeRacerData File &amp; Paste Import</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Supports raw <code>TLv1,...</code> replay strings, <code>data.typeracer.com/games</code> JSON, or TypeRacerData CSV exports (analyzed on <strong>{currentLayout.name}</strong>).
                    </div>
                  </div>
                  <label className="glass-btn compact" style={{ cursor: 'pointer' }}>
                    <FileUp size={12} />
                    <span>Upload .csv / .json / .txt</span>
                    <input
                      type="file"
                      accept=".csv,.json,.txt,.log"
                      onChange={handleManualFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                <textarea
                  className="glass-textarea"
                  rows={4}
                  value={manualImportText}
                  onChange={(e) => setManualImportText(e.target.value)}
                  placeholder="Paste one or more TLv1,... keylog strings, a /games JSON export, or a TypeRacerData CSV file…"
                />

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <input
                    className="glass-input"
                    style={{ width: 250, padding: '6px 10px', fontSize: 12.5 }}
                    value={manualImportUser}
                    onChange={(e) => setManualImportUser(e.target.value)}
                    placeholder="Optional username (needed to hydrate CSV/JSON race #s)"
                  />
                  <button
                    type="button"
                    className="glow-btn"
                    style={{ padding: '6px 14px', fontSize: 12.5 }}
                    disabled={trFetching || !manualImportText.trim()}
                    onClick={handleAnalyzeManualImport}
                  >
                    <CheckCircle2 size={13} />
                    <span>Analyze Pasted Data</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Progress Bar */}
            {trFetching && trProgress && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }} className="mono-num">
                  <span style={{ color: '#6BA8B2', fontWeight: 600 }}>{trProgress.message}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{trProgressPct}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-well)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.max(4, trProgressPct)}%`,
                      height: '100%',
                      borderRadius: 99,
                      background: 'linear-gradient(90deg, #5B7FA8, #6BA8B2, #6EB59A)',
                      transition: 'width 0.18s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Error / Warnings */}
            {trError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'rgba(201, 122, 130, 0.14)',
                  border: '1px solid rgba(201, 122, 130, 0.35)',
                  color: '#E8A5AC',
                  fontSize: 12,
                }}
              >
                <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                <span>{trError}</span>
              </div>
            )}

            {trWarnings.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'rgba(210, 168, 110, 0.12)',
                  border: '1px solid rgba(210, 168, 110, 0.30)',
                  color: '#E5C392',
                  fontSize: 11.5,
                }}
              >
                {trWarnings.map((w, idx) => (
                  <div key={idx}>• {w}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MODE B: Live Interactive Typing Arena */}
        {captureMode === 'live' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <GlassSegmented
                value={passageId}
                onChange={(id) => {
                  setPassageId(id);
                  resetTest();
                }}
                options={DIAGNOSTIC_PASSAGES.map((p) => ({
                  value: p.id,
                  label: p.title.split(' ')[0],
                }))}
              />
            </div>

            <div
              onClick={() => inputRef.current?.focus()}
              style={{
                position: 'relative',
                padding: '18px 20px',
                borderRadius: 18,
                background: 'var(--bg-well)',
                border: '1px solid rgba(110, 181, 154, 0.26)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
                cursor: 'text',
                fontFamily: 'var(--font-mono)',
                fontSize: 16,
                lineHeight: 1.75,
                letterSpacing: '0.01em',
              }}
            >
              <input
                ref={inputRef}
                value=""
                onChange={() => {}}
                onKeyDown={handleKeyDown}
                onKeyUp={handleKeyUp}
                aria-label="Typing biometric capture input"
                style={{
                  position: 'absolute',
                  opacity: 0,
                  pointerEvents: 'none',
                  width: 1,
                  height: 1,
                }}
              />

              {passage.text.split('').map((ch, idx) => {
                let color = 'rgba(255,255,255,0.36)';
                let bg = 'transparent';
                if (idx < typed.length) {
                  const ok = typed[idx] === ch;
                  color = ok ? '#6EB59A' : '#C97A82';
                  bg = ok ? 'transparent' : 'rgba(201, 122, 130, 0.22)';
                } else if (idx === typed.length) {
                  color = '#ffffff';
                  bg = 'rgba(115, 153, 198, 0.45)';
                }
                return (
                  <span key={idx} style={{ color, background: bg, borderRadius: 3 }}>
                    {ch}
                  </span>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 18, fontSize: 12.5 }} className="mono-num">
                <span>WPM: <strong style={{ color: '#6BA8B2' }}>{liveWpm}</strong></span>
                <span>Accuracy: <strong style={{ color: '#6EB59A' }}>{liveAccuracy.toFixed(1)}%</strong></span>
                <span>Keystrokes: <strong style={{ color: '#fff' }}>{samples.length}</strong> / {passage.text.length}</span>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="glass-btn compact" onClick={resetTest}>
                  <RotateCcw size={12} />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  className="glow-btn fresh"
                  style={{ padding: '6px 14px', fontSize: 12.5 }}
                  disabled={samples.length < 20}
                  onClick={finishNow}
                >
                  <CheckCircle2 size={13} />
                  <span>Analyze Captured Keystrokes</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* Instant Demo Personas */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            paddingTop: 10,
            borderTop: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--text-secondary)' }}>
            <UserCheck size={14} style={{ color: '#D2A86E' }} />
            <span>Or load a simulated biometric profile to preview personalization instantly:</span>
          </div>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {DEMO_BIOMETRIC_PROFILES.map((demo) => (
              <button
                key={demo.id}
                type="button"
                className={profile?.id === demo.id ? 'glow-btn' : 'glass-btn compact'}
                style={profile?.id === demo.id ? { padding: '5px 12px', fontSize: 12 } : undefined}
                onClick={() => {
                  cancelActiveSynthesis();
                  cancelTypeRacerFetch();
                  setProfile(demo);
                  setAccountSummaries([]);
                  setSlowestBigrams([]);
                  setFastestBigrams([]);
                  setErrorHotspots([]);
                  setTrWarnings([]);
                  setTrError(null);
                  setPersonalizedLayout(null);
                  setSynthSnap(null);
                  onToast(`Loaded ${demo.archetype} biometric profile`);
                }}
              >
                {demo.archetype}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Imported Accounts Breakdown Strip (shown after TypeRacer / TypeRacerData import) */}
      {accountSummaries.length > 0 && (
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-label">Imported TypeRacer Account Telemetry</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
            {accountSummaries.map((acc) => (
              <div
                key={`${acc.username}-${acc.universe}-${acc.layoutId}`}
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--bg-well)',
                  border: acc.error ? '1px solid rgba(201, 122, 130, 0.35)' : '1px solid var(--stroke)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>
                    {acc.username.startsWith('@') ? acc.username : `@${acc.username}`}
                  </span>
                  <span
                    className="mono-num"
                    style={{
                      fontSize: 10.5,
                      padding: '2px 7px',
                      borderRadius: 99,
                      background: 'rgba(115, 153, 198, 0.16)',
                      color: '#87ABD6',
                    }}
                  >
                    {acc.layoutName}
                  </span>
                </div>
                {acc.error ? (
                  <div style={{ fontSize: 11.5, color: '#E8A5AC' }}>{acc.error}</div>
                ) : (
                  <>
                    <div className="mono-num" style={{ fontSize: 12, color: '#6EB59A' }}>
                      {acc.avgWpm} WPM avg · {acc.peakWpm} peak · {acc.avgAccuracy}% acc
                    </div>
                    <div className="mono-num" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                      {acc.replaysParsed}/{acc.racesFetched} replays · {acc.keystrokes.toLocaleString()} strokes · {acc.typos} typos
                      {acc.careerGames ? ` · ${acc.careerGames.toLocaleString()} career races` : ''}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Step 2 & 3: Biometric Fingerprint + Real Bigram Bottlenecks + Personalized Layout Synthesizer */}
      {profile && synthesizedSpec && (
        <>
          <div className="grid-2">
            {/* Archetype & Transition Timings */}
            <div className="glass glass-tint-violet" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <div className="section-label" style={{ color: '#6EB59A' }}>
                    Step 2 · Your Motor Signature ({sourceBadgeLabel})
                  </div>
                  <h2 className="display-title" style={{ fontSize: 24, marginTop: 4 }}>{profile.archetype}</h2>
                  <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {profile.archetypeSummary}
                  </p>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="mono-num display-title" style={{ fontSize: 22, color: '#6BA8B2' }}>{profile.wpm} WPM</div>
                  <div className="mono-num" style={{ fontSize: 11.5, color: '#6EB59A' }}>{profile.accuracy}% acc</div>
                </div>
              </div>

              {/* Behavioral Traits */}
              <div className="grid-3">
                <div style={{ padding: '9px 11px', borderRadius: 13, background: 'var(--bg-well)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>
                    {profile.source === 'typeracer' ? 'Roll vs Alt Edge' : 'Rollover Overlap'}
                  </div>
                  <div className="mono-num display-title" style={{ fontSize: 17, color: '#6BA8B2' }}>
                    {profile.source === 'typeracer'
                      ? `${profile.alternationMs - profile.inwardRollMs >= 0 ? '+' : ''}${profile.alternationMs - profile.inwardRollMs}ms`
                      : `${Math.round(profile.rolloverRatio * 100)}%`}
                  </div>
                </div>
                <div style={{ padding: '9px 11px', borderRadius: 13, background: 'var(--bg-well)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>Cadence Affinity</div>
                  <div className="display-title" style={{ fontSize: 14.5, color: '#7399C6', marginTop: 2 }}>
                    {profile.rollAffinity > 0.2 ? 'Inward Roller' : profile.rollAffinity < -0.2 ? 'Alternator' : 'Hybrid'}
                  </div>
                </div>
                <div style={{ padding: '9px 11px', borderRadius: 13, background: 'var(--bg-well)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>Weakest Digits</div>
                  <div className="display-title" style={{ fontSize: 13.5, color: '#D2A86E', marginTop: 2 }}>
                    {profile.weakestFingers.map((f) => FINGER_SHORT[f]).join(' & ')}
                  </div>
                </div>
              </div>

              {/* Transition Latency Bars */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div className="section-label">Measured Inter-Key Interval (ms — Lower = Faster)</div>
                {[
                  { label: 'Inward Roll', ms: profile.inwardRollMs, color: '#6EB59A' },
                  { label: 'Hand Alternation', ms: profile.alternationMs, color: '#6BA8B2' },
                  { label: 'Outward Roll', ms: profile.outwardRollMs, color: '#6F95C4' },
                  { label: 'Row Jump', ms: profile.rowJumpMs, color: '#8D94C7' },
                  { label: 'Scissor Transition', ms: profile.scissorMs, color: '#D2A86E' },
                  { label: 'Same-Finger (SFB)', ms: profile.sfbMs, color: '#C97A82' },
                ].map((tr) => {
                  const maxMs = Math.max(160, profile.sfbMs, profile.scissorMs, profile.rowJumpMs);
                  const pct = Math.min(100, (tr.ms / maxMs) * 100);
                  return (
                    <div key={tr.label} style={{ display: 'grid', gridTemplateColumns: '125px 1fr 48px', alignItems: 'center', gap: 10, fontSize: 12 }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{tr.label}</span>
                      <div style={{ height: 8, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 99, background: tr.color }} />
                      </div>
                      <span className="mono-num" style={{ textAlign: 'right', fontWeight: 700, color: tr.color }}>{tr.ms}ms</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Per-Finger Latency & Derived Penalty Multipliers */}
            <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div className="section-label">Per-Finger Biometric Speed &amp; Penalty Multipliers</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Slower or more error-prone fingers automatically receive elevated cost multipliers so the optimizer relocates heavy letters onto your strongest digits.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                {([0, 1, 2, 3, 4, 5, 6, 7] as FingerId[]).map((f) => {
                  const lat = profile.fingerLatencyMs[f];
                  const mult = profile.fingerMultipliers[f];
                  const errPct = (profile.fingerErrorRate[f] * 100).toFixed(1);
                  const isWeak = profile.weakestFingers.includes(f);
                  return (
                    <div
                      key={f}
                      style={{
                        padding: '10px 10px',
                        borderRadius: 14,
                        background: isWeak ? 'rgba(201, 122, 130, 0.14)' : 'rgba(255,255,255,0.04)',
                        border: `1px solid ${isWeak ? 'rgba(201, 122, 130, 0.34)' : 'rgba(255,255,255,0.08)'}`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: FINGER_COLORS[f] }}>{FINGER_NAMES[f]}</span>
                      </div>
                      <div className="mono-num display-title" style={{ fontSize: 16, marginTop: 4 }}>{lat}ms</div>
                      <div className="mono-num" style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {mult.toFixed(2)}× • {errPct}% err
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Synthesized Rationales */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="section-label">Personalized Objective Adjustments</div>
                {synthesizedSpec.rationales.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      fontSize: 12,
                      color: 'rgba(255,255,255,0.88)',
                      padding: '7px 11px',
                      borderRadius: 11,
                      background: 'rgba(110, 181, 154, 0.09)',
                      border: '1px solid rgba(110, 181, 154, 0.16)',
                    }}
                  >
                    ✦ {r}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Measured Bigram Bottlenecks & Error Hotspots (from TypeRacer or Live Typing) */}
          {(slowestBigrams.length > 0 || errorHotspots.length > 0) && (
            <div className="grid-2">
              <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Zap size={15} style={{ color: '#C97A82' }} />
                  <div>
                    <div className="section-label">Your Real Slowest Bigrams</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Measured median inter-key interval from your actual typing data
                    </div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 7 }}>
                  {slowestBigrams.map((bg) => {
                    const badge = TRANSITION_BADGE[bg.kind];
                    return (
                      <div
                        key={bg.bigram}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'var(--bg-well)',
                          border: '1px solid var(--stroke)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span className="mono-num" style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.06em' }}>
                            {bg.bigram.toUpperCase()}
                          </span>
                          <span
                            className="mono-num"
                            style={{
                              fontSize: 9.5,
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 99,
                              background: `${badge.color}22`,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="mono-num" style={{ fontSize: 11.5, color: '#E8A5AC' }}>
                          {bg.medianMs}ms <span style={{ color: 'var(--text-tertiary)' }}>({bg.ratioToGlobal}× · n={bg.count})</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {fastestBigrams.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div className="section-label" style={{ color: '#6EB59A' }}>Your Fastest Natural Bigrams</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {fastestBigrams.map((bg) => {
                        const badge = TRANSITION_BADGE[bg.kind];
                        return (
                          <span
                            key={bg.bigram}
                            className="mono-num"
                            style={{
                              fontSize: 11.5,
                              padding: '4px 9px',
                              borderRadius: 9,
                              background: 'var(--bg-well)',
                              border: '1px solid var(--stroke)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <strong>{bg.bigram.toUpperCase()}</strong>{' '}
                            <span style={{ color: '#6EB59A' }}>{bg.medianMs}ms</span>{' '}
                            <span style={{ fontSize: 10, color: badge.color }}>{badge.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {errorHotspots.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div className="section-label" style={{ color: '#D2A86E' }}>Most Error-Prone Keys</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {errorHotspots.map((eh) => (
                        <span
                          key={eh.char}
                          className="mono-num"
                          style={{
                            fontSize: 11.5,
                            padding: '4px 9px',
                            borderRadius: 9,
                            background: 'rgba(201, 122, 130, 0.12)',
                            border: '1px solid rgba(201, 122, 130, 0.28)',
                            color: '#E8A5AC',
                          }}
                        >
                          <strong style={{ color: '#fff' }}>{eh.char.toUpperCase()}</strong>{' '}
                          {(eh.errorRate * 100).toFixed(1)}% ({eh.errors}/{eh.total})
                          {eh.finger !== null ? ` · ${FINGER_SHORT[eh.finger]}` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Personal Corpus + Synthesize My Perfect Layout */}
          <div className="glass glass-tint-mint" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
              <div>
                <div className="section-label" style={{ color: '#6EB59A' }}>Step 3 · Personalized Layout Synthesis</div>
                <div className="display-title" style={{ fontSize: 19, marginTop: 2 }}>
                  Generate a Bespoke Layout Sculpted for Your Hands
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Optionally paste samples of your real emails, notes, or code (or keep your auto-extracted TypeRacer quotes) so your unique vocabulary is optimized alongside your biometrics.
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={lockShortcuts}
                    onChange={(e) => setLockShortcuts(e.target.checked)}
                  />
                  <span>Keep ZXCV shortcuts</span>
                </label>

                <button
                  type="button"
                  className="glass-btn"
                  onClick={saveBiometricObjective}
                  title="Save your biometric weights as a global Custom Objective Profile for Rankings, Compare & Exact Core-16"
                >
                  <Sliders size={14} />
                  <span>Save Biometric Objective</span>
                </button>

                {synthesizing ? (
                  <button
                    type="button"
                    className="glow-btn danger large"
                    onClick={stopPersonalSynthesis}
                  >
                    <Square size={14} />
                    <span>Stop &amp; Keep Best</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="glow-btn large"
                    onClick={runPersonalSynthesis}
                  >
                    <Wand2 size={15} />
                    <span>Synthesize My Perfect Layout</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              className="glass-textarea"
              rows={3}
              value={personalText}
              onChange={(e) => setPersonalText(e.target.value)}
              placeholder="(Optional) Paste paragraphs of your own writing, chat messages, or source code to personalize character & bigram frequencies…"
            />

            {/* Live / Completed Synthesized Result */}
            {(synthSnap || personalizedLayout) && personalMetrics && (
              <div
                style={{
                  padding: 18,
                  borderRadius: 20,
                  background: 'var(--bg-well)',
                  border: '1px solid rgba(110, 181, 154, 0.26)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <RingGauge
                      value={personalMetrics.overallScore}
                      size={92}
                      strokeWidth={10}
                      label={personalMetrics.overallScore.toFixed(1)}
                      sublabel="Personal"
                      colors={['#6EB59A', '#6BA8B2', '#7399C6']}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h3 className="display-title" style={{ fontSize: 20 }}>
                          {personalizedLayout?.name ?? 'Synthesizing Personal Optimal…'}
                        </h3>
                        <GradeBadge grade={personalMetrics.grade} />
                      </div>
                      <div style={{ fontSize: 12.5, color: '#6EB59A', marginTop: 4 }} className="mono-num">
                        +{(personalMetrics.overallScore - currentMetrics.overallScore).toFixed(1)} pts vs {currentLayout.name} • SFB{' '}
                        {currentMetrics.sfb.toFixed(2)}% → {personalMetrics.sfb.toFixed(2)}% • Travel{' '}
                        {currentMetrics.travelPerKey.toFixed(2)}u → {personalMetrics.travelPerKey.toFixed(2)}u
                      </div>
                    </div>
                  </div>

                  {personalizedLayout && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="glow-btn fresh"
                        onClick={() => {
                          onSavePersonalizedLayout(personalizedLayout);
                          onToast(`Saved "${personalizedLayout.name}" to your library & rankings!`);
                        }}
                      >
                        <Save size={14} />
                        <span>Save to Library</span>
                      </button>
                      <button
                        type="button"
                        className="glass-btn"
                        onClick={() => {
                          onSavePersonalizedLayout(personalizedLayout);
                          onCompare(personalizedLayout.id, currentLayout.id);
                        }}
                      >
                        <Sparkles size={14} />
                        <span>Compare vs {currentLayout.name}</span>
                      </button>
                      <button
                        type="button"
                        className="glass-btn"
                        onClick={() => onOpenExport(personalizedLayout)}
                      >
                        <Download size={14} />
                        <span>Export</span>
                      </button>
                      <button
                        type="button"
                        className="glass-btn"
                        onClick={() => {
                          onSavePersonalizedLayout(personalizedLayout);
                          onInspect(personalizedLayout.id);
                        }}
                      >
                        Inspect Deeply →
                      </button>
                    </div>
                  )}
                </div>

                <KeyboardVisualizer
                  keys={personalizedLayout?.keys ?? synthSnap!.bestKeys}
                  geometry={geometry}
                  metrics={personalMetrics}
                  heatmapMode="frequency"
                  lockedIndices={lockShortcuts ? [20, 21, 22, 23] : []}
                />
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
};
