import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Columns2,
  Cpu,
  Download,
  GitBranch,
  Keyboard,
  Lock,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Square,
  Timer,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
  MetricWeights,
  OptimizerAlgorithm,
  OptimizerConfig,
  OptimizerSnapshot,
  WeightProfile,
} from '../engine/types';
import { analyzeLayout } from '../engine/analyzer';
import { QWERTY_KEYS } from '../engine/layouts';
import { ExactSolverConfig, ExactSolverSnapshot } from '../engine/exactSolver';
import type { ExactWorkerInMessage, ExactWorkerOutMessage } from '../engine/exactSolver.worker';
import { SearchMethodId, SuperSearchConfig, SuperSearchSnapshot } from '../engine/superSearch';
import type { SuperWorkerInMessage, SuperWorkerOutMessage } from '../engine/superSearch.worker';
import type { WorkerInMessage, WorkerOutMessage } from '../engine/optimizer.worker';
import {
  GlassSegmented,
  GradeBadge,
  PageHeader,
  RingGauge,
} from '../components/FathomUI';
import { KeyboardVisualizer } from '../components/KeyboardVisualizer';
import { ConvergenceChart } from '../components/ConvergenceChart';

export type OptimizerMode = 'exact' | 'super' | 'forge';

interface OptimizerHubViewProps {
  layouts: KeyboardLayout[];
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  corpusRawText: string;
  weightProfiles: WeightProfile[];
  activeWeightProfileId: string;
  weights: MetricWeights;
  onSelectWeightProfile: (profile: WeightProfile) => void;
  onUpdateWeights: (weights: MetricWeights, profileId?: string) => void;
  onOpenObjectiveStudio: () => void;
  initialMode?: OptimizerMode;
  onSaveLayout: (layout: KeyboardLayout) => void;
  onInspect: (layoutId: string) => void;
  onCompare: (aId: string, bId: string) => void;
  onOpenTrainer: (layoutId: string) => void;
  onOpenExport: (layout: KeyboardLayout) => void;
  onToast: (msg: string) => void;
}

const STORAGE_KEY_SUPER_CHECKPOINT = 'layout-lab.super-search-checkpoint.v1';

const METHOD_COLORS: Record<SearchMethodId, string> = {
  'parallel-tempering': '#7399C6',
  'alns-sa': '#6BA8B2',
  'memetic-ga': '#6EB59A',
  'tabu-ils': '#8D94C7',
  lahc: '#D2A86E',
  'path-relinking': '#C97A82',
};

const WEIGHT_SLIDERS: { key: keyof MetricWeights; label: string; min: number; max: number; step: number; advanced?: boolean }[] = [
  { key: 'sfb', label: 'SFB Penalty', min: 0, max: 10, step: 0.25 },
  { key: 'sfs', label: 'Skipgram (SFS) Penalty', min: 0, max: 4, step: 0.1 },
  { key: 'fullScissors', label: 'Full Scissor Penalty', min: 0, max: 10, step: 0.25 },
  { key: 'halfScissors', label: 'Half Scissor Penalty', min: 0, max: 4, step: 0.1, advanced: true },
  { key: 'lsb', label: 'Lateral Stretch (LSB)', min: 0, max: 5, step: 0.1 },
  { key: 'badRedirects', label: 'Bad Redirect Penalty', min: 0, max: 10, step: 0.25 },
  { key: 'redirects', label: 'Total Redirects Penalty', min: 0, max: 3, step: 0.05, advanced: true },
  { key: 'inwardRolls', label: 'Inward Roll Reward', min: 0, max: 1.5, step: 0.05 },
  { key: 'outwardRolls', label: 'Outward Roll Reward', min: 0, max: 0.8, step: 0.02, advanced: true },
  { key: 'alternation', label: 'Alternation Reward', min: 0, max: 1.2, step: 0.05 },
  { key: 'homeRow', label: 'Home Row Reward', min: 0, max: 1.0, step: 0.02, advanced: true },
  { key: 'pinkyOffHome', label: 'Pinky Off-Home Shield', min: 0, max: 5, step: 0.1 },
  { key: 'travel', label: 'Travel Distance Penalty', min: 0, max: 20, step: 0.5 },
  { key: 'keyEffort', label: 'Carpalx Key Effort', min: 0, max: 25, step: 0.5, advanced: true },
  { key: 'handImbalance', label: 'Hand Imbalance Penalty', min: 0, max: 2.5, step: 0.05, advanced: true },
  { key: 'fingerBalance', label: 'Finger Load Balance', min: 0, max: 4.5, step: 0.1, advanced: true },
  { key: 'shortcuts', label: 'ZXCV Shortcut Priority', min: 0, max: 0.35, step: 0.01 },
];

const ZERO_WEIGHTS: MetricWeights = {
  sfb: 0,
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

const ENGINE_META: {
  id: OptimizerMode;
  label: string;
  tag: string;
  desc: string;
  accent: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'exact',
    label: 'Exact Core-16',
    tag: 'Deterministic B&B',
    desc: 'Uncapped 8-column B&B + all-30 3-opt polish',
    accent: '#6EB59A',
    icon: <GitBranch size={15} />,
  },
  {
    id: 'super',
    label: 'Super Search',
    tag: '6-Method UCB1',
    desc: 'Long-horizon adaptive multi-island campaign',
    accent: '#87ABD6',
    icon: <Zap size={15} />,
  },
  {
    id: 'forge',
    label: 'Single-Run',
    tag: 'SA · GA · Tabu',
    desc: 'Fast targeted run with direct algorithm control',
    accent: '#D2A86E',
    icon: <Cpu size={15} />,
  },
];

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${String(rem).padStart(2, '0')}s`;
  return `${rem}s`;
}

function loadSuperCheckpoint(): SuperSearchSnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SUPER_CHECKPOINT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SuperSearchSnapshot;
    if (!parsed || !Array.isArray(parsed.globalBestKeys) || parsed.globalBestKeys.length !== 30) {
      return null;
    }
    return { ...parsed, done: true };
  } catch {
    return null;
  }
}

export const OptimizerHubView: React.FC<OptimizerHubViewProps> = ({
  layouts,
  geometry,
  corpus,
  corpusRawText,
  weightProfiles,
  activeWeightProfileId,
  weights,
  onSelectWeightProfile,
  onUpdateWeights,
  onOpenObjectiveStudio,
  initialMode = 'exact',
  onSaveLayout,
  onInspect,
  onCompare,
  onOpenTrainer,
  onOpenExport,
  onToast,
}) => {
  // Unified Studio State (shared across all 3 engines!)
  const [mode, setMode] = useState<OptimizerMode>(initialMode);
  const [seedId, setSeedId] = useState<string>('qwerty');
  const [lockedIndices, setLockedIndices] = useState<number[]>([]);
  const [layoutName, setLayoutName] = useState<string>('Optimized Alpha');
  const [selectedCandidateIdx, setSelectedCandidateIdx] = useState<number>(0);

  // Engine-specific settings
  const [maxCoreSfb, setMaxCoreSfb] = useState<number>(0.75);
  const [topBasins, setTopBasins] = useState<number>(160);

  const [durationSec, setDurationSec] = useState<number>(120);
  const [seedWithBenchmarks, setSeedWithBenchmarks] = useState<boolean>(false);

  const [singleAlgo, setSingleAlgo] = useState<OptimizerAlgorithm>('annealing');
  const [singleIterations, setSingleIterations] = useState<number>(35000);
  const [showAllWeights, setShowAllWeights] = useState<boolean>(false);

  // Live Worker & Snapshots
  const [running, setRunning] = useState<boolean>(false);
  const [exactSnap, setExactSnap] = useState<ExactSolverSnapshot | null>(null);
  const [superSnap, setSuperSnap] = useState<SuperSearchSnapshot | null>(() => loadSuperCheckpoint());
  const [forgeSnap, setForgeSnap] = useState<OptimizerSnapshot | null>(null);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  const seedKeys = useMemo(() => {
    if (seedId === 'random') return null;
    return layouts.find((l) => l.id === seedId)?.keys ?? QWERTY_KEYS;
  }, [seedId, layouts]);

  // Active keys displayed on the single unified keyboard
  const resolveKeysForMode = (
    targetMode: OptimizerMode,
    candIdx: number
  ): string[] => {
    if (targetMode === 'exact' && exactSnap) {
      if (exactSnap.hasSolution && exactSnap.solutions[candIdx]) {
        return exactSnap.solutions[candIdx].keys;
      }
      if (exactSnap.hasSolution && exactSnap.bestKeys.length === 30) {
        return exactSnap.bestKeys;
      }
      return seedKeys ?? QWERTY_KEYS;
    }
    if (targetMode === 'super' && superSnap) {
      if (superSnap.archive[candIdx]) {
        return superSnap.archive[candIdx].keys;
      }
      return superSnap.globalBestKeys;
    }
    if (targetMode === 'forge' && forgeSnap) {
      return forgeSnap.bestKeys;
    }
    return seedKeys ?? QWERTY_KEYS;
  };

  const displayedKeys = useMemo(
    () => resolveKeysForMode(mode, selectedCandidateIdx),
    [mode, exactSnap, superSnap, forgeSnap, selectedCandidateIdx, seedKeys]
  );

  const exactNoSolution = mode === 'exact' && exactSnap !== null && !exactSnap.hasSolution;
  const actionsDisabled = running || exactNoSolution;

  // Reference keys used to resolve locked slots (always matches what the user sees & clicks!)
  const lockReferenceKeys = useMemo(() => displayedKeys, [displayedKeys]);

  const displayedLayout: KeyboardLayout = useMemo(
    () => ({
      id: `opt-preview-${mode}-${selectedCandidateIdx}`,
      name: layoutName.trim() || 'Optimized Layout',
      keys: displayedKeys,
      author:
        mode === 'exact'
          ? 'Exhaustive Core-16 Exact B&B'
          : mode === 'super'
          ? 'Super Search 6-Method UCB1'
          : `Single-Run (${singleAlgo.toUpperCase()})`,
      year: new Date().getFullYear(),
      family: 'Generated',
      tagline: `Optimized on ${geometry.shortName} · ${corpus.name}${lockedIndices.length ? ` · ${lockedIndices.length} locked` : ''}`,
      description: `Synthesized in Layout Optimizer Studio on ${geometry.name} (${corpus.name}).`,
    }),
    [mode, selectedCandidateIdx, layoutName, displayedKeys, singleAlgo, geometry.shortName, geometry.name, corpus.name, lockedIndices.length]
  );

  const liveMetrics = useMemo(
    () => analyzeLayout(displayedLayout, geometry, corpus, weights),
    [displayedLayout, geometry, corpus, weights]
  );

  const handleSelectProfile = (id: string) => {
    const prof = weightProfiles.find((p) => p.id === id);
    if (prof) onSelectWeightProfile(prof);
  };

  const handleWeightChange = (key: keyof MetricWeights, value: number) => {
    onUpdateWeights({ ...weights, [key]: value }, 'custom');
  };

  const handleSwitchMode = (next: OptimizerMode) => {
    if (running) return;
    if (lockedIndices.length > 0) {
      const nextKeys = resolveKeysForMode(next, 0);
      const mismatch = lockedIndices.some((idx) => nextKeys[idx] !== displayedKeys[idx]);
      if (mismatch) {
        const count = lockedIndices.length;
        setLockedIndices([]);
        onToast(`Cleared ${count} key lock${count === 1 ? '' : 's'} because the ${next} board holds different keys`);
      }
    }
    setMode(next);
    setSelectedCandidateIdx(0);
  };

  const toggleLock = (idx: number) => {
    if (running) return;
    setLockedIndices((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  const pinZxcv = () => {
    if (running) return;
    setSeedId('qwerty');
    setExactSnap(null);
    setSuperSnap(null);
    setForgeSnap(null);
    setSelectedCandidateIdx(0);
    setLockedIndices([20, 21, 22, 23]);
    onToast('Pinned QWERTY Z X C V on bottom-left');
  };

  const pinHomeRow = () => {
    if (running) return;
    setLockedIndices([10, 11, 12, 13, 16, 17, 18, 19]);
    onToast('Pinned the 8 primary home-row positions');
  };

  const attachWorkerErrorHandlers = (worker: Worker, engineLabel: string) => {
    worker.onerror = (ev: ErrorEvent) => {
      setRunning(false);
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      onToast(`${engineLabel} worker failed: ${ev.message || 'unexpected error'}`);
    };
    worker.onmessageerror = () => {
      setRunning(false);
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      onToast(`${engineLabel} worker message error`);
    };
  };

  const startOptimization = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setRunning(true);
    setSelectedCandidateIdx(0);

    const activeLockRef = lockedIndices.length > 0 ? [...lockReferenceKeys] : seedKeys ? [...seedKeys] : null;

    try {
      if (mode === 'exact') {
        setExactSnap(null);
        const worker = new Worker(new URL('../engine/exactSolver.worker.ts', import.meta.url), { type: 'module' });
        workerRef.current = worker;
        attachWorkerErrorHandlers(worker, 'Exact Core-16');

        const config: ExactSolverConfig = {
          geometryId: geometry.id,
          weights,
          maxCoreSfbPct: maxCoreSfb,
          topSkeletonsStage3: topBasins,
          lockedIndices: [...lockedIndices],
          seedKeys: activeLockRef,
        };

        worker.onmessage = (e: MessageEvent<ExactWorkerOutMessage>) => {
          const msg = e.data;
          if ((msg.type === 'progress' || msg.type === 'done') && msg.snapshot) {
            setExactSnap(msg.snapshot);
            if (msg.type === 'done') {
              setRunning(false);
              worker.terminate();
              if (workerRef.current === worker) workerRef.current = null;
              if (!msg.snapshot.hasSolution) {
                onToast('Exact Core-16 found 0 valid solutions — raise Max Core-16 SFB or relax key locks');
              } else {
                const sc = analyzeLayout({ ...displayedLayout, keys: msg.snapshot.bestKeys }, geometry, corpus, weights).overallScore;
                onToast(`Exact Core-16 finished in ${msg.snapshot.elapsedSec}s — Champion scored ${sc.toFixed(1)}!`);
              }
            }
          } else if (msg.type === 'error') {
            setRunning(false);
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
            onToast(`Exact Solver error: ${msg.error}`);
          }
        };

        worker.postMessage({
          type: 'start',
          config,
          corpusId: corpus.id,
          corpusName: corpus.name,
          corpusText: corpusRawText,
        } satisfies ExactWorkerInMessage);
        return;
      }

      if (mode === 'super') {
        const worker = new Worker(new URL('../engine/superSearch.worker.ts', import.meta.url), { type: 'module' });
        workerRef.current = worker;
        attachWorkerErrorHandlers(worker, 'Super Search');

        const config: SuperSearchConfig = {
          geometryId: geometry.id,
          weights,
          lockedIndices: [...lockedIndices],
          seedKeys: activeLockRef,
          durationSeconds: durationSec,
          seedWithBenchmarks: seedWithBenchmarks && lockedIndices.length === 0,
        };

        worker.onmessage = (e: MessageEvent<SuperWorkerOutMessage>) => {
          const msg = e.data;
          if ((msg.type === 'progress' || msg.type === 'done') && msg.snapshot) {
            setSuperSnap(msg.snapshot);
            if (msg.type === 'done') {
              setRunning(false);
              worker.terminate();
              if (workerRef.current === worker) workerRef.current = null;
              try {
                localStorage.setItem(STORAGE_KEY_SUPER_CHECKPOINT, JSON.stringify(msg.snapshot));
              } catch {
                // ignore quota
              }
              const sc = analyzeLayout({ ...displayedLayout, keys: msg.snapshot.globalBestKeys }, geometry, corpus, weights).overallScore;
              onToast(`Super Search complete (${msg.snapshot.totalEvals.toLocaleString()} evals) — Champion scored ${sc.toFixed(1)}!`);
            }
          } else if (msg.type === 'error') {
            setRunning(false);
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
            onToast(`Super Search error: ${msg.error}`);
          }
        };

        worker.postMessage({
          type: 'start',
          config,
          corpusId: corpus.id,
          corpusName: corpus.name,
          corpusText: corpusRawText,
        } satisfies SuperWorkerInMessage);
        return;
      }

      // Single-Run Forge (SA / GA / Tabu)
      setForgeSnap(null);
      const worker = new Worker(new URL('../engine/optimizer.worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = worker;
      attachWorkerErrorHandlers(worker, 'Single-Run Forge');

      const config: OptimizerConfig = {
        algorithm: singleAlgo,
        geometryId: geometry.id,
        weights,
        lockedIndices: [...lockedIndices],
        seedKeys: activeLockRef,
        iterations: singleIterations,
        populationSize: 48,
        initialTemp: 8.5,
        tabuTenure: 14,
      };

      worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
        const msg = e.data;
        if ((msg.type === 'progress' || msg.type === 'done') && msg.snapshot) {
          setForgeSnap(msg.snapshot);
          if (msg.type === 'done') {
            setRunning(false);
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
            const sc = analyzeLayout({ ...displayedLayout, keys: msg.snapshot.bestKeys }, geometry, corpus, weights).overallScore;
            onToast(`Optimization finished — Champion scored ${sc.toFixed(1)}!`);
          }
        } else if (msg.type === 'error') {
          setRunning(false);
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
          onToast(`Optimizer error: ${msg.error}`);
        }
      };

      worker.postMessage({
        type: 'start',
        config,
        corpusId: corpus.id,
        corpusName: corpus.name,
        corpusText: corpusRawText,
      } satisfies WorkerInMessage);
    } catch (err) {
      setRunning(false);
      workerRef.current?.terminate();
      workerRef.current = null;
      onToast(`Failed to launch optimizer worker: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const stopOptimization = () => {
    // Web Workers run synchronous tight loops, so postMessage('stop') cannot preempt them —
    // terminate immediately and preserve the latest best snapshot streamed to the main thread!
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setRunning(false);

    if (mode === 'exact') {
      setExactSnap((prev) =>
        prev
          ? {
              ...prev,
              done: true,
              stage: 'done',
              stageLabel: prev.hasSolution
                ? 'Stopped early — kept best layout found'
                : 'Stopped early before finding a valid solution',
            }
          : null
      );
    } else if (mode === 'super') {
      setSuperSnap((prev) => {
        if (!prev) return null;
        const stopped = { ...prev, done: true };
        try {
          localStorage.setItem(STORAGE_KEY_SUPER_CHECKPOINT, JSON.stringify(stopped));
        } catch {
          // ignore quota
        }
        return stopped;
      });
    } else {
      setForgeSnap((prev) => (prev ? { ...prev, done: true } : null));
    }

    onToast('Stopped optimization — kept best layout found so far');
  };

  const saveChampion = (after?: 'inspect' | 'compare' | 'train') => {
    const engineLabel =
      mode === 'exact' ? 'Exact Core-16' : mode === 'super' ? 'Super Search' : `Forge ${singleAlgo.toUpperCase()}`;
    const saved: KeyboardLayout = {
      id: `opt-${mode}-${Date.now()}`,
      name: `${layoutName.trim() || engineLabel} (${liveMetrics.overallScore.toFixed(1)})`,
      keys: [...displayedKeys],
      author: `Layout Optimizer Studio (${engineLabel})`,
      year: new Date().getFullYear(),
      family: 'Generated',
      tagline: `${engineLabel} · ${geometry.shortName} · ${corpus.name}${lockedIndices.length ? ` · ${lockedIndices.length} locked` : ''}`,
      description: `Synthesized via ${engineLabel} on ${geometry.name} using ${corpus.name}.`,
      isCustom: true,
      createdAt: Date.now(),
    };
    onSaveLayout(saved);
    onToast(`Saved "${saved.name}" to your library & rankings`);
    if (after === 'inspect') onInspect(saved.id);
    if (after === 'compare') onCompare(saved.id, 'graphite');
    if (after === 'train') onOpenTrainer(saved.id);
  };

  const superConvergence = useMemo(
    () =>
      superSnap
        ? superSnap.history.map((h) => ({ iter: h.evals, best: h.best, current: h.activeBest }))
        : [],
    [superSnap]
  );

  const forgeConvergence = useMemo(
    () => (forgeSnap ? forgeSnap.history : []),
    [forgeSnap]
  );

  const activeRunLabel =
    mode === 'exact'
      ? 'Run Exhaustive Core-16'
      : mode === 'super'
      ? 'Launch Super Search'
      : 'Run Single-Run Forge';

  const progressInfo = useMemo(() => {
    if (mode === 'exact' && exactSnap) {
      return {
        label: exactSnap.stageLabel,
        right: `${exactSnap.progressPct.toFixed(0)}% · ${exactSnap.elapsedSec.toFixed(2)}s`,
        pct: exactSnap.progressPct,
        done: exactSnap.done,
      };
    }
    if (mode === 'super' && superSnap) {
      const pct = durationSec > 0 ? Math.min(100, (superSnap.elapsedSec / durationSec) * 100) : 100;
      const activeName = superSnap.methods.find((m) => m.id === superSnap.activeMethod)?.name ?? '';
      return {
        label: running
          ? `Epoch #${superSnap.epoch} · Active: ${activeName}`
          : `Completed ${superSnap.epoch} adaptive epochs in ${formatDuration(superSnap.elapsedSec)}`,
        right: `${superSnap.totalEvals.toLocaleString()} evals · ${superSnap.evalsPerSec.toLocaleString()}/s`,
        pct,
        done: superSnap.done && !running,
      };
    }
    if (mode === 'forge' && forgeSnap) {
      const pct = Math.min(100, (forgeSnap.iteration / Math.max(1, forgeSnap.totalIterations)) * 100);
      return {
        label: running
          ? `Optimizing… ${forgeSnap.iteration.toLocaleString()} / ${forgeSnap.totalIterations.toLocaleString()}`
          : `Converged (${forgeSnap.iteration.toLocaleString()} evals)`,
        right: `${forgeSnap.evalsPerSec.toLocaleString()}/s${forgeSnap.temperature !== undefined ? ` · T=${forgeSnap.temperature.toFixed(2)}` : ''}${forgeSnap.generation !== undefined ? ` · Gen ${forgeSnap.generation}` : ''}`,
        pct: running ? Math.max(4, pct) : 100,
        done: forgeSnap.done && !running,
      };
    }
    return null;
  }, [mode, exactSnap, superSnap, forgeSnap, durationSec, running]);

  return (
    <>
      <PageHeader
        title="Layout Optimizer Studio"
        subtitle={`Unified workspace combining Exhaustive Core-16 B&B, 6-Method Super Search, and Single-Run metaheuristics with shared custom objectives & key locking on ${geometry.name}.`}
        icon={<Cpu size={22} />}
        colors={['#467363', '#354C68']}
        trailing={
          running ? (
            <button type="button" className="glow-btn danger large" onClick={stopOptimization}>
              <Square size={15} />
              <span>Stop &amp; Keep Best</span>
            </button>
          ) : (
            <button type="button" className="glow-btn fresh large" onClick={startOptimization}>
              <Play size={15} />
              <span>{activeRunLabel}</span>
            </button>
          )
        }
      />

      {/* Unified Engine, Settings & Constraints Control Card */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        {/* Row 1: Engine Picker */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
            gap: 8,
          }}
          role="tablist"
          aria-label="Optimization engine"
        >
          {ENGINE_META.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={running && !active}
                onClick={() => handleSwitchMode(m.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 12px',
                  borderRadius: 11,
                  border: active ? `1px solid ${m.accent}60` : '1px solid var(--stroke)',
                  background: active ? 'rgba(115, 153, 198, 0.14)' : 'var(--bg-well)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  cursor: running && !active ? 'not-allowed' : 'pointer',
                  opacity: running && !active ? 0.55 : 1,
                  textAlign: 'left',
                  transition: 'background 0.14s ease, border-color 0.14s ease',
                }}
              >
                <span
                  style={{
                    width: 29,
                    height: 29,
                    borderRadius: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    background: active ? `${m.accent}22` : 'rgba(255,255,255,0.03)',
                    color: active ? m.accent : 'var(--text-tertiary)',
                    border: `1px solid ${active ? `${m.accent}44` : 'var(--stroke)'}`,
                  }}
                >
                  {m.icon}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 650 }}>{m.label}</span>
                    <span
                      className="mono-num"
                      style={{
                        fontSize: 9.5,
                        fontWeight: 600,
                        padding: '1px 6px',
                        borderRadius: 99,
                        background: active ? `${m.accent}20` : 'rgba(255,255,255,0.04)',
                        color: active ? m.accent : 'var(--text-tertiary)',
                      }}
                    >
                      {m.tag}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--text-tertiary)',
                      marginTop: 1,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {m.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Row 2: Contextual Engine Settings + Shared Seed & Key Locks */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            paddingTop: 2,
          }}
        >
          {/* Left side: Engine-specific tuning */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {mode === 'exact' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Max Core-16 SFB:</span>
                  <input
                    type="range"
                    className="fathom-slider"
                    style={{ width: 100 }}
                    disabled={running}
                    min={0.55}
                    max={0.95}
                    step={0.05}
                    value={maxCoreSfb}
                    onChange={(e) => setMaxCoreSfb(Number(e.target.value))}
                  />
                  <span className="mono-num" style={{ color: '#6EB59A', fontWeight: 700, minWidth: 42 }}>
                    {maxCoreSfb.toFixed(2)}%
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Basins:</span>
                  <GlassSegmented
                    value={String(topBasins)}
                    onChange={(v) => !running && setTopBasins(Number(v))}
                    options={[
                      { value: '80', label: '80' },
                      { value: '160', label: '160' },
                      { value: '260', label: '260' },
                    ]}
                  />
                </div>
              </>
            )}

            {mode === 'super' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Timer size={14} style={{ color: '#7399C6' }} />
                  <GlassSegmented
                    value={String(durationSec)}
                    onChange={(v) => !running && setDurationSec(Number(v))}
                    options={[
                      { value: '30', label: '30s' },
                      { value: '120', label: '2m' },
                      { value: '600', label: '10m' },
                      { value: '1800', label: '30m' },
                      { value: '0', label: '∞' },
                    ]}
                  />
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    cursor: running || lockedIndices.length > 0 ? 'not-allowed' : 'pointer',
                    opacity: lockedIndices.length > 0 ? 0.5 : 1,
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={running || lockedIndices.length > 0}
                    checked={seedWithBenchmarks && lockedIndices.length === 0}
                    onChange={(e) => setSeedWithBenchmarks(e.target.checked)}
                  />
                  <span>Warm-seed benchmarks</span>
                </label>
              </>
            )}

            {mode === 'forge' && (
              <>
                <GlassSegmented
                  value={singleAlgo}
                  onChange={(a) => !running && setSingleAlgo(a)}
                  options={[
                    { value: 'annealing', label: 'Annealing' },
                    { value: 'genetic', label: 'Genetic (GA)' },
                    { value: 'tabu', label: 'Tabu (ILS)' },
                  ]}
                />
                <select
                  className="glass-select"
                  value={singleIterations}
                  disabled={running}
                  onChange={(e) => setSingleIterations(Number(e.target.value))}
                >
                  <option value={15000}>15k evals (Fast)</option>
                  <option value={35000}>35k evals (Balanced)</option>
                  <option value={75000}>75k evals (Deep)</option>
                  <option value={140000}>140k evals (Ultra)</option>
                </select>
              </>
            )}
          </div>

          {/* Right side: Shared Seed Reference & Key Locks (works across ALL 3 engines!) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <select
              className="glass-select"
              value={seedId}
              disabled={running}
              onChange={(e) => {
                const nextId = e.target.value;
                setSeedId(nextId);
                setExactSnap(null);
                setSuperSnap(null);
                setForgeSnap(null);
                if (lockedIndices.length > 0) {
                  const count = lockedIndices.length;
                  setLockedIndices([]);
                  onToast(`Cleared ${count} key lock${count === 1 ? '' : 's'} after switching reference layout`);
                }
              }}
              aria-label="Seed or lock reference layout"
            >
              <option value="random">Seed: Random</option>
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  Ref: {l.name}
                </option>
              ))}
            </select>

            <button type="button" className="glass-btn compact" disabled={running} onClick={pinZxcv}>
              <Lock size={12} />
              <span>Pin ZXCV</span>
            </button>
            <button type="button" className="glass-btn compact" disabled={running} onClick={pinHomeRow}>
              <Lock size={12} />
              <span>Pin Home</span>
            </button>
            {lockedIndices.length > 0 && (
              <button
                type="button"
                className="glass-btn compact"
                disabled={running}
                onClick={() => setLockedIndices([])}
              >
                <Unlock size={12} />
                <span>Clear ({lockedIndices.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Shared Live Progress Bar */}
        {progressInfo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12 }} className="mono-num">
              <span style={{ color: progressInfo.done ? '#6EB59A' : '#6BA8B2', fontWeight: 600 }}>
                {progressInfo.label}
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>{progressInfo.right}</span>
            </div>
            <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-well)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressInfo.pct}%`,
                  height: '100%',
                  borderRadius: 99,
                  background: 'linear-gradient(90deg, #5B7FA8, #6BA8B2, #6EB59A)',
                  transition: 'width 0.18s ease',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Unified Two-Column Main Workspace */}
      <div className="grid-inspector">
        {/* LEFT COLUMN: Interactive Keyboard + Live Engine Telemetry */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Interactive Champion Keyboard Card */}
          <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <RingGauge
                  value={liveMetrics.overallScore}
                  size={74}
                  strokeWidth={7.5}
                  label={liveMetrics.overallScore.toFixed(1)}
                  colors={['#6EB59A', '#6BA8B2', '#7399C6']}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      className="glass-input"
                      style={{ width: 190, padding: '5px 10px', fontWeight: 600, fontSize: 14 }}
                      value={layoutName}
                      onChange={(e) => setLayoutName(e.target.value)}
                      placeholder="Name layout…"
                    />
                    <GradeBadge grade={liveMetrics.grade} />
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                    {running
                      ? 'Optimizing live… key locking pauses until finished'
                      : `Click any key below to lock/unlock it (${lockedIndices.length} pinned across all engines)`}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="glow-btn fresh"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  disabled={actionsDisabled}
                  onClick={() => saveChampion()}
                >
                  <Save size={13} />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={actionsDisabled}
                  onClick={() => saveChampion('compare')}
                >
                  <Columns2 size={13} />
                  <span>vs Graphite</span>
                </button>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={actionsDisabled}
                  onClick={() => saveChampion('train')}
                >
                  <Keyboard size={13} />
                  <span>Train</span>
                </button>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={actionsDisabled}
                  onClick={() => onOpenExport(displayedLayout)}
                >
                  <Download size={13} />
                  <span>Export</span>
                </button>
              </div>
            </div>

            <KeyboardVisualizer
              keys={displayedKeys}
              geometry={geometry}
              metrics={liveMetrics}
              heatmapMode="frequency"
              interactionMode={running ? 'none' : 'lock'}
              lockedIndices={lockedIndices}
              onKeyClick={running ? undefined : toggleLock}
            />

            <div className="grid-4">
              {[
                { label: 'SFB', val: `${liveMetrics.sfb.toFixed(2)}%`, color: liveMetrics.sfb < 1.1 ? '#6EB59A' : '#C97A82' },
                { label: 'fSpeed', val: liveMetrics.fspeed.toFixed(2), color: '#7399C6' },
                { label: 'Inward Rolls', val: `${liveMetrics.inwardRolls.toFixed(1)}%`, color: '#6BA8B2' },
                { label: 'Bad Redirects', val: `${liveMetrics.badRedirects.toFixed(2)}%`, color: liveMetrics.badRedirects < 0.4 ? '#6EB59A' : '#D2A86E' },
                { label: 'Full Scissors', val: `${liveMetrics.fullScissors.toFixed(2)}%`, color: '#8D94C7' },
                { label: 'Alternation', val: `${liveMetrics.alternation.toFixed(1)}%`, color: '#6BA8B2' },
                { label: 'Home Row', val: `${liveMetrics.homeRow.toFixed(1)}%`, color: '#6EB59A' },
                { label: 'Pinky Off', val: `${liveMetrics.pinkyOffHome.toFixed(2)}%`, color: '#D2A86E' },
              ].map((k) => (
                <div
                  key={k.label}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--bg-well)',
                    border: '1px solid var(--stroke)',
                  }}
                >
                  <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>{k.label}</div>
                  <div className="mono-num display-title" style={{ fontSize: 15, color: k.color, marginTop: 2 }}>
                    {k.val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Engine-Specific Telemetry Panel */}
          {mode === 'exact' && (
            <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="section-label">Exact 3-Stage Pruning Funnel</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    100% deterministic · bounded 12M-node Stage 1 · exhaustive all-30 3-opt + column swaps
                  </div>
                </div>
              </div>

              {exactSnap?.done && !exactSnap.hasSolution && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(201, 122, 130, 0.14)',
                    border: '1px solid rgba(201, 122, 130, 0.38)',
                    color: '#E8A5AC',
                    fontSize: 12,
                  }}
                >
                  <strong>No valid solution found</strong> under the current Max Core-16 SFB ceiling ({maxCoreSfb.toFixed(2)}%) and {lockedIndices.length} locked key{lockedIndices.length === 1 ? '' : 's'}. Increase the SFB ceiling or unlock conflicting slots.
                </div>
              )}

              {exactSnap?.truncatedStage1 && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'rgba(210, 168, 110, 0.14)',
                    border: '1px solid rgba(210, 168, 110, 0.36)',
                    color: '#E5C392',
                    fontSize: 12,
                  }}
                >
                  Stage 1 hit the 12,000,000 DFS node cap on this sparse/loose corpus — results are best-found within budget rather than an exhaustive proof.
                </div>
              )}

              <div className="grid-3">
                <div
                  style={{
                    padding: '11px 13px',
                    borderRadius: 11,
                    background: 'var(--bg-well)',
                    border: exactSnap?.stage === 'stage1' ? '1px solid #6BA8B2' : '1px solid var(--stroke)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="section-label" style={{ color: '#6BA8B2' }}>Stage 1 · B&amp;B</span>
                    {exactSnap && exactSnap.stage !== 'stage1' && <CheckCircle2 size={13} style={{ color: '#6EB59A' }} />}
                  </div>
                  <div className="mono-num display-title" style={{ fontSize: 18, marginTop: 4 }}>
                    {exactSnap ? exactSnap.stage1Partitions.toLocaleString() : '—'}
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', marginLeft: 5 }}>sets</span>
                  </div>
                  <div className="mono-num" style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
                    {exactSnap ? `${exactSnap.stage1Nodes.toLocaleString()} DFS nodes` : 'Core-16 8-column sets'}
                  </div>
                </div>

                <div
                  style={{
                    padding: '11px 13px',
                    borderRadius: 11,
                    background: 'var(--bg-well)',
                    border: exactSnap?.stage === 'stage2' ? '1px solid #7399C6' : '1px solid var(--stroke)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="section-label" style={{ color: '#7399C6' }}>Stage 2 · 100%</span>
                    {exactSnap && (exactSnap.stage === 'stage3' || exactSnap.stage === 'done') && (
                      <CheckCircle2 size={13} style={{ color: '#6EB59A' }} />
                    )}
                  </div>
                  <div className="mono-num display-title" style={{ fontSize: 18, marginTop: 4 }}>
                    {exactSnap ? exactSnap.stage2OrderingsEvaluated.toLocaleString() : '—'}
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', marginLeft: 5 }}>orders</span>
                  </div>
                  <div className="mono-num" style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
                    {exactSnap
                      ? `${exactSnap.stage2PartitionsProcessed.toLocaleString()}/${exactSnap.stage2PartitionsTotal.toLocaleString()} partitions`
                      : 'LUT separable hand orders'}
                  </div>
                </div>

                <div
                  style={{
                    padding: '11px 13px',
                    borderRadius: 11,
                    background: 'var(--bg-well)',
                    border: exactSnap?.stage === 'stage3' ? '1px solid #6EB59A' : '1px solid var(--stroke)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="section-label" style={{ color: '#6EB59A' }}>Stage 3 · 3-Opt</span>
                    {exactSnap?.done && <CheckCircle2 size={13} style={{ color: '#6EB59A' }} />}
                  </div>
                  <div className="mono-num display-title" style={{ fontSize: 18, marginTop: 4 }}>
                    {exactSnap ? `${exactSnap.stage3Completed} / ${exactSnap.stage3Total}` : '—'}
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', marginLeft: 5 }}>basins</span>
                  </div>
                  <div className="mono-num" style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
                    {exactSnap ? `${exactSnap.stage3PolishEvals.toLocaleString()} evals · ${exactSnap.elapsedSec}s` : '2-opt + col swaps + 3-opt'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === 'super' && (
            <>
              {superConvergence.length > 1 && (
                <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="section-label">Super Search Convergence</div>
                  <ConvergenceChart history={superConvergence} height={160} />
                </div>
              )}

              {superSnap && (
                <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="section-label">UCB1 Meta-Scheduler · 6 Competing Methods</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Dynamically shifts compute to whichever algorithm is discovering breakthroughs right now
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {superSnap.methods.map((m) => (
                      <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }} className="mono-num">
                          <span style={{ color: m.isActive ? '#fff' : 'var(--text-secondary)', fontWeight: m.isActive ? 700 : 500 }}>
                            {m.isActive ? '● ' : ''}
                            {m.name}
                          </span>
                          <span style={{ color: 'var(--text-tertiary)' }}>
                            {(m.budgetShare * 100).toFixed(0)}% budget · {m.breakthroughs} records · {m.totalEvals.toLocaleString()} evals
                          </span>
                        </div>
                        <div style={{ height: 5, borderRadius: 99, background: 'var(--bg-well)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.max(2, m.budgetShare * 100)}%`,
                              height: '100%',
                              background: METHOD_COLORS[m.id],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 5 Adaptive Move Operators */}
                  <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="section-label">Adaptive Move Operators</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 6 }}>
                      {superSnap.operators.map((op) => (
                        <div
                          key={op.id}
                          style={{
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--bg-well)',
                            border: '1px solid var(--stroke)',
                          }}
                        >
                          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{op.label}</div>
                          <div className="mono-num" style={{ fontSize: 13, fontWeight: 700, color: '#87ABD6', marginTop: 1 }}>
                            {(op.weight * 100).toFixed(0)}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'forge' && forgeConvergence.length > 1 && (
            <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="section-label">Live Convergence Curve</div>
              <ConvergenceChart history={forgeConvergence} height={180} />
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Shared Objective Weight Designer + Discovered Solutions Archive */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Shared Objective Weight Designer (applies to ALL 3 engines!) */}
          <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Sliders size={14} style={{ color: '#7399C6' }} />
                <div>
                  <div className="section-label">Objective Weight Designer</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    Shared live across Exact Core-16, Super Search &amp; Single-Run
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={running}
                  onClick={onOpenObjectiveStudio}
                  title="Open Custom Objective Profile Studio to save or manage profiles"
                >
                  <Save size={12} />
                  <span>Studio</span>
                </button>
                <button
                  type="button"
                  className="glass-btn compact"
                  disabled={running}
                  onClick={() => handleSelectProfile('balanced')}
                  title="Reset weights to AKL Balanced"
                >
                  <RotateCcw size={12} />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <select
              className="glass-select"
              value={activeWeightProfileId}
              disabled={running}
              onChange={(e) => {
                if (e.target.value !== 'custom') handleSelectProfile(e.target.value);
              }}
              aria-label="Objective preset profile"
            >
              {weightProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isCustom ? '★ ' : 'Preset: '}
                  {p.name}
                </option>
              ))}
              {activeWeightProfileId === 'custom' && <option value="custom">Custom Tuned Objective (Unsaved)</option>}
            </select>

            {/* 1-Click Solo Single-Metric Focus Pills (zeroes ALL 16 other weights cleanly!) */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
              <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginRight: 2 }}>Solo focus:</span>
              {[
                { label: 'Pure SFB', patch: { sfb: 10 } },
                { label: 'Zero Scissors', patch: { fullScissors: 10, halfScissors: 4 } },
                { label: 'Max Rolls', patch: { inwardRolls: 1.5 } },
                { label: 'Max Alt', patch: { alternation: 1.2 } },
                { label: 'Zero All', patch: {} },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="glass-btn compact"
                  style={{ fontSize: 10.5, padding: '3px 8px' }}
                  disabled={running}
                  onClick={() => {
                    onUpdateWeights({ ...ZERO_WEIGHTS, ...preset.patch }, 'custom');
                    onToast(
                      preset.label === 'Zero All'
                        ? 'Zeroed all 17 objective weights'
                        : `Focused 100% on ${preset.label} (all other weights = 0)`
                    );
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {WEIGHT_SLIDERS.filter((s) => showAllWeights || !s.advanced).map((s) => {
                const val = Number(weights[s.key] ?? 0);
                return (
                  <div key={s.key} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
                      <span className="mono-num" style={{ color: '#87ABD6', fontWeight: 600 }}>
                        {val.toFixed(s.step < 0.05 ? 2 : s.step < 0.5 ? 2 : 1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="fathom-slider"
                      disabled={running}
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={val}
                      onChange={(e) => handleWeightChange(s.key, Number(e.target.value))}
                    />
                  </div>
                );
              })}

              {(() => {
                const hiddenActiveCount = WEIGHT_SLIDERS.filter(
                  (s) => s.advanced && Number(weights[s.key] ?? 0) > 0
                ).length;
                return (
                  <button
                    type="button"
                    className="glass-btn compact"
                    style={{ alignSelf: 'flex-start', fontSize: 11, marginTop: 2 }}
                    onClick={() => setShowAllWeights((v) => !v)}
                  >
                    <span>
                      {showAllWeights
                        ? 'Hide advanced weights (show core 10)'
                        : `Show all 17 weights${hiddenActiveCount > 0 ? ` (${hiddenActiveCount} non-zero active)` : ''}`}
                    </span>
                  </button>
                );
              })()}
            </div>
          </div>

          {/* Diverse Discovered Solutions / Hall-of-Fame Archive */}
          {mode === 'exact' && exactSnap && exactSnap.solutions.length > 0 && (
            <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={15} style={{ color: '#6EB59A' }} />
                <div>
                  <div className="section-label">Top Diverse Exact Solutions</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    Click any distinct global basin (Hamming ≥ 6) to inspect
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
                {exactSnap.solutions.map((sol, idx) => {
                  const m = analyzeLayout({ ...displayedLayout, keys: sol.keys }, geometry, corpus, weights);
                  const isSel = selectedCandidateIdx === idx;
                  return (
                    <div
                      key={sol.id}
                      onClick={() => setSelectedCandidateIdx(idx)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: isSel ? 'rgba(115, 153, 198, 0.16)' : 'var(--bg-well)',
                        border: isSel ? '1px solid rgba(115, 153, 198, 0.45)' : '1px solid var(--stroke)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono-num" style={{ fontWeight: 700, color: idx === 0 ? '#6EB59A' : 'var(--text-tertiary)' }}>
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="mono-num" style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '0.06em' }}>
                            {sol.keys.slice(10, 20).join('').toUpperCase()}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>
                            Core SFB {sol.coreSfbPct.toFixed(2)}% · Basin #{sol.skeletonRank}
                          </div>
                        </div>
                      </div>
                      <div className="mono-num" style={{ textAlign: 'right', fontSize: 11.5 }}>
                        <div style={{ fontWeight: 700, color: '#6EB59A' }}>{m.overallScore.toFixed(1)}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                          SFB {m.sfb.toFixed(2)}% · Roll {m.inwardRolls.toFixed(0)}%
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'super' && superSnap && superSnap.archive.length > 0 && (
            <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={15} style={{ color: '#87ABD6' }} />
                <div>
                  <div className="section-label">Hall-of-Fame Archive</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    Distinct elite layouts discovered across all 6 algorithms
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
                {superSnap.archive.map((entry, idx) => {
                  const m = analyzeLayout({ ...displayedLayout, keys: entry.keys }, geometry, corpus, weights);
                  const isSel = selectedCandidateIdx === idx;
                  return (
                    <div
                      key={entry.id}
                      onClick={() => setSelectedCandidateIdx(idx)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: isSel ? 'rgba(115, 153, 198, 0.16)' : 'var(--bg-well)',
                        border: isSel ? '1px solid rgba(115, 153, 198, 0.45)' : '1px solid var(--stroke)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono-num" style={{ fontWeight: 700, color: idx === 0 ? '#6EB59A' : 'var(--text-tertiary)' }}>
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="mono-num" style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '0.06em' }}>
                            {entry.keys.slice(10, 20).join('').toUpperCase()}
                          </div>
                          <div style={{ fontSize: 10, color: METHOD_COLORS[entry.foundBy] }}>
                            {entry.foundBy} · {formatDuration(entry.foundAtSec)}
                          </div>
                        </div>
                      </div>
                      <div className="mono-num" style={{ textAlign: 'right', fontSize: 11.5 }}>
                        <div style={{ fontWeight: 700, color: '#6EB59A' }}>{m.overallScore.toFixed(1)}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                          SFB {m.sfb.toFixed(2)}% · Roll {m.inwardRolls.toFixed(0)}%
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
