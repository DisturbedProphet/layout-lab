import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Columns2,
  Keyboard,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CompiledCorpus,
  GeometrySpec,
  KeyboardLayout,
} from '../engine/types';
import { FINGER_COLORS, FINGER_NAMES } from '../engine/geometry';
import { PHYSICAL_CODES_30, SHIFTED_MAP } from '../engine/exporters';
import { GlassSegmented, PageHeader } from '../components/FathomUI';
import { KeyboardVisualizer } from '../components/KeyboardVisualizer';

type DrillMode = 'corpus' | 'home' | 'flow' | 'stress' | 'code' | 'free';

interface SessionRunRecord {
  id: string;
  layoutId: string;
  layoutName: string;
  drillMode: DrillMode;
  wpm: number;
  accuracy: number;
  inRolls: number;
  alts: number;
  sfbs: number;
}

const COMPARE_COLORS = ['#7399C6', '#D2A86E', '#6EB59A'];

const COMMON_WORD_BANK = [
  'the', 'and', 'that', 'have', 'for', 'not', 'with', 'you', 'this', 'but', 'his', 'from', 'they',
  'say', 'her', 'she', 'will', 'one', 'all', 'would', 'there', 'their', 'what', 'out', 'about',
  'who', 'get', 'which', 'when', 'make', 'can', 'like', 'time', 'just', 'him', 'know', 'take',
  'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now',
  'look', 'only', 'come', 'over', 'think', 'also', 'back', 'after', 'use', 'two', 'how', 'our',
  'work', 'first', 'well', 'way', 'even', 'new', 'want', 'because', 'any', 'these', 'give', 'day',
  'most', 'are', 'star', 'rain', 'train', 'heart', 'earth', 'share', 'near', 'rest', 'seat',
  'heat', 'neat', 'rate', 'late', 'state', 'stone', 'store', 'shore', 'north', 'short', 'shine',
  'ratio', 'raise', 'noise', 'notes', 'tones', 'inert', 'snare', 'stare', 'tears', 'hears',
  'haste', 'taste', 'arise', 'stair', 'stain', 'saint', 'siren', 'rinse', 'resin', 'enter',
  'inter', 'inner', 'three', 'their', 'there', 'where', 'night', 'light', 'right', 'sight',
  'might', 'sound', 'found', 'round', 'house', 'river', 'stone', 'quiet', 'clear', 'glass',
  'craft', 'flow', 'roll', 'hand', 'keys', 'type', 'fast', 'calm', 'smooth', 'steady',
];

const STRESS_DRILL =
  'needed decided expected minimum number follow ceramic sweater greatly brought mystery rhythm through thought between without around another something everything';

const CODE_DRILL =
  'const layout = analyze(keys, geometry); return scores.filter(item => item.sfb < 1.2).sort((a, b) => b.score - a.score);';

function extractCorpusExcerpt(rawText: string, seed: number): string {
  const cleaned = rawText
    .replace(/\s+/g, ' ')
    .replace(/[^a-zA-Z0-9 ,.';:/-]/g, '')
    .trim();
  const words = cleaned.split(' ').filter((w) => w.length > 0);
  if (words.length < 18) {
    return 'the quiet rhythm of modern layouts turns typing from scattered finger jumps into calm inward rolls across the home row where both hands share the load evenly.';
  }
  const start = (seed * 23) % Math.max(1, words.length - 26);
  return words.slice(start, start + 26).join(' ');
}

function buildDrillText(mode: DrillMode, layout: KeyboardLayout, corpusRawText: string, drillSeed: number): string {
  if (mode === 'free') return '';
  if (mode === 'corpus') return extractCorpusExcerpt(corpusRawText, drillSeed);
  if (mode === 'stress') return STRESS_DRILL;
  if (mode === 'code') return CODE_DRILL;
  if (mode === 'home') {
    const homeChars = new Set(layout.keys.slice(10, 20));
    const exactHome = COMMON_WORD_BANK.filter((w) => w.split('').every((ch) => homeChars.has(ch)));
    const partialHome = COMMON_WORD_BANK.filter(
      (w) => w.split('').filter((ch) => homeChars.has(ch)).length / w.length >= 0.78
    );
    const pool =
      exactHome.length >= 12
        ? exactHome
        : partialHome.length >= 12
        ? partialHome
        : COMMON_WORD_BANK;
    const chosen: string[] = [];
    for (let i = 0; i < 24; i++) {
      chosen.push(pool[(i * 7 + 3 + drillSeed * 5) % pool.length]);
    }
    return chosen.join(' ');
  }
  const base =
    'the quiet rhythm of modern layouts turns typing from scattered finger jumps into calm inward rolls across the home row where both hands share the load evenly.';
  if (drillSeed === 0) return base;
  const words = base.split(' ');
  const shift = (drillSeed * 5) % words.length;
  return [...words.slice(shift), ...words.slice(0, shift)].join(' ');
}

const CODE_TO_SLOT = new Map<string, number>();
PHYSICAL_CODES_30.forEach((code, idx) => CODE_TO_SLOT.set(code, idx));

interface TrainerViewProps {
  layouts: KeyboardLayout[];
  selectedLayoutId: string;
  compareIds: string[];
  onSelectLayout: (id: string) => void;
  onOpenCompare: () => void;
  geometry: GeometrySpec;
  corpus: CompiledCorpus;
  corpusRawText: string;
}

export const TrainerView: React.FC<TrainerViewProps> = ({
  layouts,
  selectedLayoutId,
  compareIds,
  onSelectLayout,
  onOpenCompare,
  geometry,
  corpus,
  corpusRawText,
}) => {
  const layout = layouts.find((l) => l.id === selectedLayoutId) ?? layouts[0];

  const [drillMode, setDrillMode] = useState<DrillMode>('corpus');
  const [emulateFromQwerty, setEmulateFromQwerty] = useState<boolean>(true);
  const [showQwertyLegend, setShowQwertyLegend] = useState<boolean>(true);
  const [drillSeed, setDrillSeed] = useState<number>(0);

  const [typed, setTyped] = useState<string>('');
  const [errors, setErrors] = useState<number>(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [feedbackSlot, setFeedbackSlot] = useState<{ slot: number; ok: boolean } | null>(null);
  const [stats, setStats] = useState({ inRolls: 0, alts: 0, sfbs: 0 });
  const [sessionRuns, setSessionRuns] = useState<SessionRunRecord[]>([]);

  const prevSlotRef = useRef<number | null>(null);
  const historyStackRef = useRef<{ ok: boolean; prevSlot: number | null; dSfb: number; dRoll: number; dAlt: number }[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const compareTrayLayouts = useMemo(() => {
    const uniqueIds = Array.from(new Set(compareIds));
    const resolved = uniqueIds
      .map((id) => layouts.find((l) => l.id === id))
      .filter((l): l is KeyboardLayout => Boolean(l));
    if (resolved.length >= 2) return resolved;
    if (resolved.length === 1) {
      const partner = layouts.find((l) => l.id !== resolved[0].id && (l.id === 'graphite' || l.id === 'qwerty')) ?? layouts[0];
      return partner && partner.id !== resolved[0].id ? [resolved[0], partner] : resolved;
    }
    return [layouts[4] ?? layouts[0], layouts[0]].filter(Boolean);
  }, [compareIds, layouts]);

  const targetText = useMemo(
    () => buildDrillText(drillMode, layout, corpusRawText, drillSeed),
    [drillMode, layout, corpusRawText, drillSeed]
  );

  const charToSlot = useMemo(() => {
    const m = new Map<string, number>();
    layout.keys.forEach((k, idx) => m.set(k, idx));
    return m;
  }, [layout]);

  const resetSession = () => {
    setTyped('');
    setErrors(0);
    setStartedAt(null);
    setFinishedAt(null);
    setFeedbackSlot(null);
    setStats({ inRolls: 0, alts: 0, sfbs: 0 });
    prevSlotRef.current = null;
    historyStackRef.current = [];
    inputRef.current?.focus();
  };

  useEffect(() => {
    resetSession();
  }, [selectedLayoutId, drillMode, drillSeed, corpusRawText]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const isFree = drillMode === 'free';
  const nextExpectedChar = !isFree ? (targetText[typed.length] ?? '') : '';
  const targetSlot = nextExpectedChar ? (charToSlot.get(nextExpectedChar.toLowerCase()) ?? null) : null;
  const targetFinger = targetSlot !== null ? geometry.slots[targetSlot].finger : null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (!isFree && finishedAt !== null) return;
      if (typed.length === 0) return;
      const popped = historyStackRef.current.pop();
      setTyped((t) => t.slice(0, -1));
      if (popped) {
        if (!popped.ok) setErrors((c) => Math.max(0, c - 1));
        setStats((s) => ({
          sfbs: Math.max(0, s.sfbs - popped.dSfb),
          inRolls: Math.max(0, s.inRolls - popped.dRoll),
          alts: Math.max(0, s.alts - popped.dAlt),
        }));
        prevSlotRef.current = popped.prevSlot;
      }
      return;
    }
    if (e.key.length !== 1) return;
    e.preventDefault();
    if (!isFree && finishedAt !== null) return;

    const now = performance.now();
    const effectiveStart = startedAt ?? now;
    if (startedAt === null) setStartedAt(now);

    let producedChar = e.key;
    let pressedSlot: number | null = null;

    if (emulateFromQwerty) {
      const physicalSlot = CODE_TO_SLOT.get(e.code);
      if (physicalSlot !== undefined) {
        pressedSlot = physicalSlot;
        const mapped = layout.keys[physicalSlot];
        producedChar = e.shiftKey ? (SHIFTED_MAP[mapped] ?? mapped.toUpperCase()) : mapped;
      } else {
        producedChar = e.key;
      }
    } else {
      pressedSlot = charToSlot.get(e.key.toLowerCase()) ?? null;
    }

    const expected = !isFree ? targetText[typed.length] : producedChar;
    const ok = isFree || producedChar === expected;
    const nextErrors = ok ? errors : errors + 1;
    if (!ok) setErrors(nextErrors);

    let dSfb = 0;
    let dRoll = 0;
    let dAlt = 0;
    const priorSlot = prevSlotRef.current;
    if (pressedSlot !== null && priorSlot !== null && pressedSlot !== priorSlot) {
      const cell = priorSlot * 30 + pressedSlot;
      const a = geometry.slots[priorSlot];
      const b = geometry.slots[pressedSlot];
      if (geometry.sfbTable[cell]) dSfb = 1;
      if (geometry.inRollTable[cell]) dRoll = 1;
      if (a.hand !== b.hand) dAlt = 1;
    }
    const nextStats = {
      sfbs: stats.sfbs + dSfb,
      inRolls: stats.inRolls + dRoll,
      alts: stats.alts + dAlt,
    };
    if (dSfb || dRoll || dAlt) setStats(nextStats);
    historyStackRef.current.push({ ok, prevSlot: priorSlot, dSfb, dRoll, dAlt });
    prevSlotRef.current = pressedSlot;

    if (pressedSlot !== null) {
      setFeedbackSlot({ slot: pressedSlot, ok });
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => setFeedbackSlot(null), 190);
    }

    const nextTyped = typed + producedChar;
    setTyped(nextTyped);

    if (!isFree && nextTyped.length >= targetText.length) {
      setFinishedAt(now);
      const mins = Math.max((now - effectiveStart) / 60000, 0.015);
      const correctCnt = nextTyped.split('').filter((ch, i) => ch === targetText[i]).length;
      const finalWpm = Math.round(correctCnt / 5 / mins);
      const finalAcc = Math.max(0, ((nextTyped.length - nextErrors) / nextTyped.length) * 100);
      setSessionRuns((prev) => [
        {
          id: `run-${Date.now()}`,
          layoutId: layout.id,
          layoutName: layout.name,
          drillMode,
          wpm: finalWpm,
          accuracy: finalAcc,
          inRolls: nextStats.inRolls,
          alts: nextStats.alts,
          sfbs: nextStats.sfbs,
        },
        ...prev.slice(0, 11),
      ]);
    }
  };

  const elapsedMin = startedAt
    ? Math.max(((finishedAt ?? performance.now()) - startedAt) / 60000, 0.015)
    : 0;
  const correctChars = isFree
    ? typed.length
    : typed.split('').filter((ch, i) => ch === targetText[i]).length;
  const wpm = elapsedMin > 0 ? Math.round(correctChars / 5 / elapsedMin) : 0;
  const accuracy =
    isFree || typed.length === 0
      ? 100
      : Math.max(0, ((typed.length - errors) / typed.length) * 100);

  return (
    <>
      <PageHeader
        title="Try & Train Sandbox"
        subtitle={`Feel any layout live on your QWERTY keyboard — A/B test your Compare Tray layouts on the exact same passage from ${corpus.name}.`}
        icon={<Keyboard size={22} />}
        colors={['#467363', '#315448']}
        trailing={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="glass-select"
              value={layout.id}
              onChange={(e) => onSelectLayout(e.target.value)}
              aria-label="Choose layout to practice"
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  Practice: {l.name}
                </option>
              ))}
            </select>
            <button type="button" className="glass-btn compact" onClick={() => setDrillSeed((s) => s + 1)}>
              <RefreshCw size={12} />
              <span>New Passage</span>
            </button>
            <button type="button" className="glass-btn compact" onClick={resetSession}>
              <RotateCcw size={12} />
              <span>Restart</span>
            </button>
          </div>
        }
      />

      {/* Quick A/B Compare Tray Switcher Bar */}
      <div
        className="glass glass-compact"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="section-label">A/B Feel-Test Switcher</span>
          {compareTrayLayouts.map((cl, idx) => {
            const active = cl.id === layout.id;
            const color = COMPARE_COLORS[idx % COMPARE_COLORS.length];
            return (
              <button
                key={cl.id}
                type="button"
                className={active ? 'glow-btn' : 'glass-btn compact'}
                style={
                  active
                    ? { padding: '5px 12px', fontSize: 12 }
                    : { borderColor: `${color}55` }
                }
                onClick={() => onSelectLayout(cl.id)}
              >
                <span className="mono-num" style={{ fontWeight: 700, color: active ? '#fff' : color }}>
                  {['A', 'B', 'C'][idx]}
                </span>
                <span>{cl.name}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="glass-btn compact" onClick={onOpenCompare}>
          <Columns2 size={12} />
          <span>Edit Compare Tray</span>
        </button>
      </div>

      {/* Mode & Emulation Bar */}
      <div className="glass" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <GlassSegmented
          value={drillMode}
          onChange={setDrillMode}
          options={[
            { value: 'corpus', label: 'Active Corpus' },
            { value: 'home', label: 'Home Row' },
            { value: 'flow', label: 'Everyday Flow' },
            { value: 'stress', label: 'SFB Stress' },
            { value: 'code', label: 'Code' },
            { value: 'free', label: 'Free Type' },
          ]}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 12.5 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', color: 'var(--text-primary)' }}>
            <input
              type="checkbox"
              checked={emulateFromQwerty}
              onChange={(e) => setEmulateFromQwerty(e.target.checked)}
            />
            <span>Emulate {layout.name} from QWERTY</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={showQwertyLegend}
              onChange={(e) => setShowQwertyLegend(e.target.checked)}
            />
            <span>QWERTY sub-legends</span>
          </label>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid-4">
        <div className="glass glass-compact">
          <div className="section-label">Live Speed</div>
          <div className="display-title mono-num" style={{ fontSize: 24, color: '#7399C6', marginTop: 3 }}>
            {wpm} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>WPM</span>
          </div>
        </div>
        <div className="glass glass-compact">
          <div className="section-label">Accuracy</div>
          <div className="display-title mono-num" style={{ fontSize: 24, color: '#6EB59A', marginTop: 3 }}>
            {accuracy.toFixed(1)}%
          </div>
        </div>
        <div className="glass glass-compact">
          <div className="section-label">Flow Feel (Rolls / Alt)</div>
          <div className="display-title mono-num" style={{ fontSize: 20, color: '#6BA8B2', marginTop: 5 }}>
            {stats.inRolls} rolls · {stats.alts} alt
          </div>
        </div>
        <div className="glass glass-compact">
          <div className="section-label">Same-Finger Hops Hit</div>
          <div className="display-title mono-num" style={{ fontSize: 24, color: stats.sfbs <= 2 ? '#6EB59A' : '#C97A82', marginTop: 3 }}>
            {stats.sfbs}
          </div>
        </div>
      </div>

      {/* Typing Prompt Arena */}
      <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={15} style={{ color: '#7399C6' }} />
            <span className="section-label">
              {isFree
                ? `Free-Type Sandbox (${layout.name}) — click below & type anything`
                : finishedAt
                ? 'Drill Complete! Switch to Layout B above to compare on the exact same passage'
                : 'Click the box below and start typing'}
            </span>
          </div>
          {targetFinger !== null && nextExpectedChar && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Next key:{' '}
              <strong className="mono-num" style={{ color: 'var(--text-primary)' }}>
                {nextExpectedChar === ' ' ? 'SPACE' : nextExpectedChar.toUpperCase()}
              </strong>{' '}
              with{' '}
              <strong style={{ color: FINGER_COLORS[targetFinger] }}>
                {FINGER_NAMES[targetFinger]}
              </strong>
            </div>
          )}
        </div>

        <div
          onClick={() => inputRef.current?.focus()}
          style={{
            position: 'relative',
            padding: '18px 20px',
            borderRadius: 12,
            background: 'var(--bg-well)',
            border: '1px solid rgba(115, 153, 198, 0.28)',
            cursor: 'text',
            fontFamily: 'var(--font-mono)',
            fontSize: 17,
            lineHeight: 1.8,
            letterSpacing: '0.015em',
            minHeight: 74,
          }}
        >
          <input
            ref={inputRef}
            value=""
            onChange={() => {}}
            onKeyDown={handleKeyDown}
            aria-label="Emulated layout trainer input"
            style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 1, height: 1 }}
          />
          {isFree ? (
            typed.length > 0 ? (
              <span style={{ color: '#EDF2FA' }}>
                {typed}
                <span style={{ background: 'rgba(115, 153, 198, 0.5)', borderRadius: 2 }}>&nbsp;</span>
              </span>
            ) : (
              <span style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>
                Start typing any words or sentences to test {layout.name} live…
              </span>
            )
          ) : (
            targetText.split('').map((ch, idx) => {
              let color = 'rgba(186, 206, 232, 0.34)';
              let bg = 'transparent';
              if (idx < typed.length) {
                const ok = typed[idx] === ch;
                color = ok ? '#6EB59A' : '#C97A82';
                bg = ok ? 'transparent' : 'rgba(201, 122, 130, 0.22)';
              } else if (idx === typed.length) {
                color = '#F4F8FD';
                bg = 'rgba(115, 153, 198, 0.42)';
              }
              return (
                <span key={idx} style={{ color, background: bg, borderRadius: 3 }}>
                  {ch}
                </span>
              );
            })
          )}
        </div>

        {/* Guided Interactive Keyboard */}
        <div style={{ paddingTop: 4 }}>
          <KeyboardVisualizer
            keys={layout.keys}
            geometry={geometry}
            heatmapMode="fingers"
            targetSlot={targetSlot}
            feedbackSlot={feedbackSlot}
            showQwertyLegend={showQwertyLegend}
          />
        </div>
      </div>

      {/* Session A/B Feel-Test Scorecard */}
      {sessionRuns.length > 0 && (
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Award size={15} style={{ color: '#6EB59A' }} />
              <div>
                <div className="section-label">Session Feel-Test Scorecard</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Completed runs logged side-by-side so you can compare your real fingers across candidate layouts
                </div>
              </div>
            </div>
            <button type="button" className="glass-btn compact" onClick={() => setSessionRuns([])}>
              <Trash2 size={12} />
              <span>Clear Log</span>
            </button>
          </div>
          <div className="fathom-table-wrap">
            <table className="fathom-table">
              <thead>
                <tr>
                  <th>Layout</th>
                  <th>Drill</th>
                  <th>WPM</th>
                  <th>Accuracy</th>
                  <th>Inward Rolls</th>
                  <th>Alternations</th>
                  <th>SFB Hops</th>
                </tr>
              </thead>
              <tbody>
                {sessionRuns.map((r) => (
                  <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => onSelectLayout(r.layoutId)}>
                    <td style={{ fontWeight: 600, color: '#fff' }}>{r.layoutName}</td>
                    <td style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{r.drillMode}</td>
                    <td className="mono-num" style={{ fontWeight: 700, color: '#7399C6' }}>{r.wpm}</td>
                    <td className="mono-num" style={{ color: '#6EB59A' }}>{r.accuracy.toFixed(1)}%</td>
                    <td className="mono-num" style={{ color: '#6BA8B2' }}>{r.inRolls}</td>
                    <td className="mono-num">{r.alts}</td>
                    <td className="mono-num" style={{ color: r.sfbs <= 2 ? '#6EB59A' : '#C97A82' }}>{r.sfbs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
