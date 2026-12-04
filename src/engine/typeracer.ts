import {
  BiometricTypingProfile,
  FingerId,
  GeometrySpec,
  KeyboardLayout,
  KeystrokeSample,
} from './types';
import { buildBiometricProfile } from './biometrics';

export interface TypeRacerAccountInput {
  username: string;
  universe: string;
  layoutId: string;
}

export interface TypeRacerGameRecord {
  gn: number;
  tid: number;
  wpm: number;
  ac: number;
  t: number;
  pts?: number;
  sl?: string;
}

export interface TypeRacerUserInfo {
  username: string;
  universe: string;
  careerAvgWpm: number | null;
  recentAvgWpm: number | null;
  bestWpm: number | null;
  certWpm: number | null;
  totalRaces: number | null;
  country: string | null;
  isPrivate: boolean;
}

export interface ParsedTypeRacerEditTypo {
  textIndex: number;
  expected: string;
  typed: string;
  dtMs: number;
}

export interface ParsedTypeRacerLog {
  version: string;
  language: string;
  declaredLength: number;
  text: string;
  keypresses: { char: string; dtMs: number }[];
  typos: ParsedTypeRacerEditTypo[];
}

export type TransitionKind = 'sfb' | 'scissor' | 'in-roll' | 'out-roll' | 'alt' | 'other';

export interface BigramTimingStat {
  bigram: string;
  medianMs: number;
  count: number;
  kind: TransitionKind;
  ratioToGlobal: number;
}

export interface KeyErrorHotspot {
  char: string;
  errors: number;
  total: number;
  errorRate: number;
  finger: FingerId | null;
}

export interface TypeRacerAccountSummary {
  username: string;
  universe: string;
  layoutId: string;
  layoutName: string;
  racesFetched: number;
  replaysParsed: number;
  keystrokes: number;
  typos: number;
  avgWpm: number;
  peakWpm: number;
  avgAccuracy: number;
  careerGames: number | null;
  error?: string;
}

export interface TypeRacerAnalysisResult {
  profile: BiometricTypingProfile;
  accounts: TypeRacerAccountSummary[];
  slowestBigrams: BigramTimingStat[];
  fastestBigrams: BigramTimingStat[];
  errorHotspots: KeyErrorHotspot[];
  racedText: string;
  totalRacesFetched: number;
  totalReplaysParsed: number;
  totalKeystrokes: number;
  warnings: string[];
}

export interface TypeRacerProgress {
  phase: 'profile' | 'games' | 'replays' | 'analyzing';
  accountUsername: string;
  accountIdx: number;
  totalAccounts: number;
  completedReplays: number;
  totalReplays: number;
  message: string;
}

export interface ParsedImportPayload {
  logs: string[];
  games: TypeRacerGameRecord[];
  format: 'tlv1' | 'json' | 'csv' | 'unknown';
  detectedUsername?: string;
}

const API_BASE = '/api/typeracer';

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Normalizes a username input (supports raw username, "tr:username", or full profile URLs from
 * data.typeracer.com / typeracerdata.com).
 */
export function normalizeTypeRacerUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Support pasting profile URLs like:
  // https://data.typeracer.com/pit/profile?user=keegant
  // https://www.typeracerdata.com/profile?username=keegant
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const fromQuery =
        url.searchParams.get('user') ??
        url.searchParams.get('username') ??
        url.searchParams.get('id');
      if (fromQuery) {
        return fromQuery.replace(/^tr:/i, '').trim();
      }
    }
  } catch {
    // Fall through to plain string cleanup
  }

  return trimmed.replace(/^tr:/i, '').replace(/^@/, '').trim();
}

/**
 * Extracts and JS-unescapes `var typingLog = "TLv1,..."` from a TypeRacer replay HTML page.
 */
export function extractTypingLogFromHtml(html: string): string | null {
  const assignIdx = html.indexOf('var typingLog');
  if (assignIdx === -1) return null;

  const quoteStart = html.indexOf('"', assignIdx);
  if (quoteStart === -1) return null;

  // Scan JS string literal honoring backslash escapes
  let i = quoteStart + 1;
  while (i < html.length) {
    const ch = html[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '"') {
      const literal = html.slice(quoteStart, i + 1);
      try {
        const parsed = JSON.parse(literal);
        if (typeof parsed === 'string' && parsed.startsWith('TLv1,')) {
          return parsed;
        }
      } catch {
        // Fallback manual unescape if non-JSON escape sequence appears
        const inner = literal
          .slice(1, -1)
          .replace(/\\b/g, '\b')
          .replace(/\\"/g, '"')
          .replace(/\\'/g, "'")
          .replace(/\\\\/g, '\\');
        if (inner.startsWith('TLv1,')) return inner;
      }
      return null;
    }
    i++;
  }
  return null;
}

function splitTopLevelTLv1(raw: string): {
  version: string;
  language: string;
  declaredLength: number;
  keypressStr: string;
  editsStr: string;
} | null {
  const cleaned = raw.trim().replace(/^["']|["']$/g, '');
  const idx0 = cleaned.indexOf('TLv1,');
  if (idx0 === -1) return null;
  const s = cleaned.slice(idx0);

  const c1 = s.indexOf(',');
  const c2 = s.indexOf(',', c1 + 1);
  const c3 = s.indexOf(',', c2 + 1);
  if (c1 === -1 || c2 === -1 || c3 === -1) return null;

  const version = s.slice(0, c1);
  const language = s.slice(c1 + 1, c2);
  const declaredLength = Number.parseInt(s.slice(c2 + 1, c3), 10);
  if (!Number.isFinite(declaredLength) || declaredLength <= 0) return null;

  const rest = s.slice(c3 + 1);
  // Find the pipe separating keypresses from edits.
  // Because '|' can theoretically appear inside quote text (followed by a digit timestamp),
  // match the last '|' followed by `<digits>,<digits>,<digits>,<digits>[+\-$]` (word edit header).
  let pipeIdx = -1;
  const editHeaderRe = /\|(\d+,\d+,-?\d+,\d+[+\-$])/g;
  let m: RegExpExecArray | null;
  while ((m = editHeaderRe.exec(rest)) !== null) {
    pipeIdx = m.index;
  }

  const keypressStr = pipeIdx >= 0 ? rest.slice(0, pipeIdx) : rest;
  const editsStr = pipeIdx >= 0 ? rest.slice(pipeIdx + 1) : '';
  return { version, language, declaredLength, keypressStr, editsStr };
}

/**
 * Parses a TypeRacer `TLv1` typing log string into exact per-character keypress timings,
 * reconstructed quote text, and cascade-free typo attributions from the edits stream.
 */
export function parseTypeRacerKeylog(raw: string): ParsedTypeRacerLog | null {
  const parts = splitTopLevelTLv1(raw);
  if (!parts) return null;

  // Support both actual backspace (\x08) and literal 2-char `\b` when pasted from raw JS
  const kp = parts.keypressStr.replace(/\\b/g, '\b');
  const keypresses: { char: string; dtMs: number }[] = [];

  let i = 0;
  while (i < kp.length) {
    let ch = kp[i++];
    if (ch === '\b') {
      if (i >= kp.length) break;
      ch = kp[i++];
    }

    // Read integer delta milliseconds (optionally negative in rare clock skews)
    const numStart = i;
    if (i < kp.length && kp[i] === '-') i++;
    while (i < kp.length && kp[i] >= '0' && kp[i] <= '9') {
      i++;
    }
    const numStr = kp.slice(numStart, i);
    const dtMs = numStr.length > 0 ? Number.parseInt(numStr, 10) : 0;
    if (!Number.isFinite(dtMs)) continue;

    keypresses.push({ char: ch, dtMs });
  }

  if (keypresses.length === 0) return null;
  const text = keypresses.map((k) => k.char).join('');
  const typos = parseEditsForTypos(parts.editsStr, text);

  return {
    version: parts.version,
    language: parts.language,
    declaredLength: parts.declaredLength,
    text,
    keypresses,
    typos,
  };
}

/**
 * Scans the TLv1 `|edits` stream character-by-character (safely handling literal commas inside edits)
 * and attributes each initial mistyped character to its intended target character without
 * double-counting cascading follow-up characters typed before noticing the mistake.
 */
function parseEditsForTypos(editsStr: string, fullText: string): ParsedTypeRacerEditTypo[] {
  if (!editsStr) return [];
  const typos: ParsedTypeRacerEditTypo[] = [];
  let pos = 0;
  const len = editsStr.length;

  const readInt = (): number | null => {
    const start = pos;
    if (pos < len && editsStr[pos] === '-') pos++;
    while (pos < len && editsStr[pos] >= '0' && editsStr[pos] <= '9') pos++;
    if (pos === start || (pos === start + 1 && editsStr[start] === '-')) return null;
    return Number.parseInt(editsStr.slice(start, pos), 10);
  };

  while (pos < len) {
    const textIndex = readInt();
    if (textIndex === null || editsStr[pos] !== ',') break;
    pos++; // skip ','

    const numEdits = readInt();
    if (numEdits === null || numEdits < 0) break;
    if (editsStr[pos] === ',') pos++;

    // Reconstruct the typist's live word buffer to avoid cascading typo double-counts
    let buf = '';
    for (let e = 0; e < numEdits && pos < len; e++) {
      const dtMs = readInt();
      if (dtMs === null || editsStr[pos] !== ',') {
        pos = len;
        break;
      }
      pos++; // skip ','

      const wordPos = readInt();
      if (wordPos === null || pos >= len) {
        pos = len;
        break;
      }

      const op = editsStr[pos++];
      if (op !== '+' && op !== '-' && op !== '$') {
        pos = len;
        break;
      }

      // Read payload char(s). Single-char edits are standard; handle literal ',' (followed by ',')
      // as well as rare multi-char deletions/substitutions cleanly.
      let payload = '';
      if (pos < len) {
        payload = editsStr[pos++];
        while (pos < len && editsStr[pos] !== ',') {
          payload += editsStr[pos++];
        }
      }
      if (pos < len && editsStr[pos] === ',') pos++;

      const isFinalEditOfBlock = e === numEdits - 1;
      void isFinalEditOfBlock;

      if (op === '+') {
        const prefixExpected = fullText.slice(textIndex, textIndex + wordPos);
        const prefixClean = buf.slice(0, wordPos) === prefixExpected;
        const expected = fullText[textIndex + wordPos];
        if (prefixClean && expected !== undefined && payload.length > 0 && payload[0] !== expected) {
          typos.push({
            textIndex: textIndex + wordPos,
            expected,
            typed: payload[0],
            dtMs,
          });
        }
        buf = buf.slice(0, wordPos) + payload + buf.slice(wordPos);
      } else if (op === '-') {
        buf = buf.slice(0, wordPos) + buf.slice(wordPos + Math.max(1, payload.length));
      } else if (op === '$') {
        const prefixExpected = fullText.slice(textIndex, textIndex + wordPos);
        const prefixClean = buf.slice(0, wordPos) === prefixExpected;
        const expected = fullText[textIndex + wordPos];
        if (prefixClean && expected !== undefined && payload.length > 0 && payload[0] !== expected) {
          typos.push({
            textIndex: textIndex + wordPos,
            expected,
            typed: payload[0],
            dtMs,
          });
        }
        buf = buf.slice(0, wordPos) + payload + buf.slice(wordPos + Math.max(1, payload.length));
      }
    }
  }

  return typos;
}

/**
 * Converts a parsed TLv1 race log into Layout Lab `KeystrokeSample[]` mapped through
 * the specific keyboard layout the user raced on and the active hardware geometry.
 */
export function keylogToSamples(
  parsed: ParsedTypeRacerLog,
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  startTimeMs = 1000
): { samples: KeystrokeSample[]; endTimeMs: number } {
  const charToSlot = new Map<string, number>();
  layout.keys.forEach((k, idx) => charToSlot.set(k, idx));

  const samples: KeystrokeSample[] = [];
  let t = startTimeMs;
  let prevFinger: FingerId | null = null;
  let prevSlotIndex: number | null = null;

  // Group typos by their target textIndex so they appear right before the corrected keypress
  const typosByIdx = new Map<number, ParsedTypeRacerEditTypo[]>();
  for (const typo of parsed.typos) {
    const list = typosByIdx.get(typo.textIndex) ?? [];
    list.push(typo);
    typosByIdx.set(typo.textIndex, list);
  }

  for (let idx = 0; idx < parsed.keypresses.length; idx++) {
    const kp = parsed.keypresses[idx];
    const dt = idx === 0 ? null : kp.dtMs;
    if (dt !== null && dt > 0 && dt < 5000) {
      t += dt;
    }

    // Emit any recorded typos targeting this text position first (so per-finger error rate is accurate!)
    const posTypos = typosByIdx.get(idx);
    if (posTypos) {
      for (const typo of posTypos) {
        const expLower = typo.expected.toLowerCase();
        const expSlot = charToSlot.get(expLower) ?? null;
        const expFinger: FingerId | null = expSlot !== null ? geometry.slots[expSlot].finger : null;
        samples.push({
          char: typo.typed,
          expected: typo.expected,
          correct: false,
          downAt: t,
          upAt: t + 75,
          dwellMs: 75,
          // Keep flightMs null on typo recovery bursts so they don't skew clean transition IKIs
          flightMs: null,
          overlapMs: null,
          finger: expFinger,
          prevFinger,
          slotIndex: expSlot,
          prevSlotIndex,
        });
      }
    }

    const chLower = kp.char.toLowerCase();
    const slotIndex = charToSlot.get(chLower) ?? null;
    const finger: FingerId | null = slotIndex !== null ? geometry.slots[slotIndex].finger : null;

    // If a typo occurred at this character, reset flightMs for the corrected keypress so
    // backspacing latency doesn't masquerade as raw bigram speed
    const hadTypoHere = Boolean(posTypos && posTypos.length > 0);
    const cleanFlight = hadTypoHere ? null : dt;

    samples.push({
      char: kp.char,
      expected: kp.char,
      correct: true,
      downAt: t,
      upAt: t + 75,
      dwellMs: 75,
      flightMs: cleanFlight,
      overlapMs: null,
      finger,
      prevFinger,
      slotIndex,
      prevSlotIndex,
    });

    if (slotIndex !== null) {
      prevFinger = finger;
      prevSlotIndex = slotIndex;
    } else {
      // Space / unmapped punctuation breaks intra-word bigram chains cleanly
      prevFinger = null;
      prevSlotIndex = null;
    }
  }

  return { samples, endTimeMs: t + 50 };
}

/**
 * Computes real slowest & fastest bigrams plus per-character error hotspots across all samples.
 */
export function analyzeBigramTimings(
  samples: KeystrokeSample[],
  geometry: GeometrySpec,
  minOccurrences = 3
): {
  slowestBigrams: BigramTimingStat[];
  fastestBigrams: BigramTimingStat[];
  errorHotspots: KeyErrorHotspot[];
} {
  const bigramTimes = new Map<string, { times: number[]; kind: TransitionKind }>();
  const allFlights: number[] = [];
  const charStats = new Map<string, { errors: number; total: number; finger: FingerId | null }>();

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const expLower = s.expected.toLowerCase();
    if (s.slotIndex !== null) {
      const entry = charStats.get(expLower) ?? { errors: 0, total: 0, finger: s.finger };
      entry.total++;
      if (!s.correct) entry.errors++;
      charStats.set(expLower, entry);
    }

    if (
      i > 0 &&
      s.correct &&
      samples[i - 1].correct &&
      s.flightMs !== null &&
      s.flightMs > 25 &&
      s.flightMs < 1200 &&
      s.slotIndex !== null &&
      s.prevSlotIndex !== null
    ) {
      const prevChar = samples[i - 1].expected.toLowerCase();
      const currChar = expLower;
      if (prevChar === currChar) continue; // skip double-letter repeats so bigram table highlights true transitions
      allFlights.push(s.flightMs);

      const cell = s.prevSlotIndex * 30 + s.slotIndex;
      const a = geometry.slots[s.prevSlotIndex];
      const b = geometry.slots[s.slotIndex];
      let kind: TransitionKind = 'other';
      if (geometry.sfbTable[cell]) kind = 'sfb';
      else if (geometry.fullScissorTable[cell] || geometry.halfScissorTable[cell]) kind = 'scissor';
      else if (a.hand !== b.hand) kind = 'alt';
      else if (geometry.inRollTable[cell]) kind = 'in-roll';
      else if (geometry.outRollTable[cell]) kind = 'out-roll';

      const key = `${prevChar}${currChar}`;
      const bucket = bigramTimes.get(key) ?? { times: [], kind };
      bucket.times.push(s.flightMs);
      bigramTimes.set(key, bucket);
    }
  }

  const globalMedian = median(allFlights, 110);
  const stats: BigramTimingStat[] = [];
  for (const [bigram, bucket] of bigramTimes.entries()) {
    if (bucket.times.length < minOccurrences) continue;
    const med = Math.round(median(bucket.times, globalMedian));
    stats.push({
      bigram,
      medianMs: med,
      count: bucket.times.length,
      kind: bucket.kind,
      ratioToGlobal: Number((med / Math.max(globalMedian, 30)).toFixed(2)),
    });
  }

  const slowestBigrams = [...stats]
    .sort((a, b) => b.medianMs - a.medianMs)
    .slice(0, 10);

  const fastestBigrams = [...stats]
    .sort((a, b) => a.medianMs - b.medianMs)
    .slice(0, 8);

  const errorHotspots: KeyErrorHotspot[] = Array.from(charStats.entries())
    .filter(([, st]) => st.errors > 0 && st.total >= 5)
    .map(([char, st]) => ({
      char,
      errors: st.errors,
      total: st.total,
      errorRate: st.errors / st.total,
      finger: st.finger,
    }))
    .sort((a, b) => b.errorRate - a.errorRate || b.errors - a.errors)
    .slice(0, 8);

  return { slowestBigrams, fastestBigrams, errorHotspots };
}

/**
 * Parses pasted or uploaded TypeRacer / TypeRacerData content:
 * - Raw `TLv1,...` keylogs (one per line, or embedded in replay HTML/JS)
 * - JSON arrays from `data.typeracer.com/games` or TypeRacerData exports
 * - CSV exports containing race history and/or typing log columns
 */
export function parseTypeRacerImportText(raw: string): ParsedImportPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { logs: [], games: [], format: 'unknown' };
  }

  // 1. Check for embedded HTML `var typingLog = "..."`
  if (trimmed.includes('var typingLog')) {
    const logs: string[] = [];
    const re = /var typingLog\s*=\s*"((?:\\.|[^"\\])*)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(trimmed)) !== null) {
      try {
        const unescaped = JSON.parse(`"${m[1]}"`);
        if (typeof unescaped === 'string' && unescaped.startsWith('TLv1,')) {
          logs.push(unescaped);
        }
      } catch {
        // ignore malformed match
      }
    }
    if (logs.length > 0) return { logs, games: [], format: 'tlv1' };
  }

  // 2. Try JSON (array of games, single object, or object with games/races/logs)
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.games)
        ? parsed.games
        : Array.isArray(parsed.races)
        ? parsed.races
        : Array.isArray(parsed.results)
        ? parsed.results
        : [parsed];

      const logs: string[] = [];
      const games: TypeRacerGameRecord[] = [];
      let detectedUsername: string | undefined;

      if (!Array.isArray(parsed) && typeof parsed.id === 'string') {
        detectedUsername = normalizeTypeRacerUsername(parsed.id);
      } else if (!Array.isArray(parsed) && typeof parsed.username === 'string') {
        detectedUsername = normalizeTypeRacerUsername(parsed.username);
      }

      for (const item of list) {
        if (typeof item === 'string' && item.includes('TLv1,')) {
          logs.push(item);
          continue;
        }
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const logCandidate = obj.typingLog ?? obj.tl ?? obj.keylog ?? obj.replay;
          if (typeof logCandidate === 'string' && logCandidate.includes('TLv1,')) {
            logs.push(logCandidate);
          }
          const gn = Number(obj.gn ?? obj.raceNumber ?? obj.race ?? obj.gameNumber);
          const tid = Number(obj.tid ?? obj.textId ?? obj.text_id ?? 0);
          const wpm = Number(obj.wpm ?? obj.speed ?? 0);
          const acRaw = Number(obj.ac ?? obj.accuracy ?? 1);
          const ac = acRaw > 1.01 ? acRaw / 100 : acRaw;
          const t = Number(obj.t ?? obj.timestamp ?? 0);
          if (Number.isFinite(gn) && gn > 0 && Number.isFinite(wpm) && wpm > 0) {
            games.push({ gn, tid: Number.isFinite(tid) ? tid : 0, wpm, ac: Number.isFinite(ac) ? ac : 1, t: Number.isFinite(t) ? t : 0 });
          }
        }
      }

      if (logs.length > 0 || games.length > 0) {
        return { logs, games, format: 'json', detectedUsername };
      }
    } catch {
      // Not valid JSON; continue to line/CSV parsing
    }
  }

  // 3. Direct TLv1 lines (one or multiple TLv1,... lines)
  const directLogs = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.includes('TLv1,'));
  if (directLogs.length > 0 && !trimmed.toLowerCase().startsWith('race')) {
    return { logs: directLogs, games: [], format: 'tlv1' };
  }

  // 4. CSV (TypeRacerData or TypeRacer Ultimate historical CSV export)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length >= 2 && lines[0].includes(',')) {
    const parseCsvLine = (line: string): string[] => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const idxGn = headers.findIndex((h) => ['gn', 'race', 'racenumber', 'gamenumber', 'raceno'].includes(h));
    const idxTid = headers.findIndex((h) => ['tid', 'textid', 'quoteid'].includes(h));
    const idxWpm = headers.findIndex((h) => ['wpm', 'speed', 'unlaggedwpm'].includes(h));
    const idxAcc = headers.findIndex((h) => ['ac', 'acc', 'accuracy'].includes(h));
    const idxLog = headers.findIndex((h) => ['tl', 'typinglog', 'keylog', 'log', 'replay'].includes(h));

    if (idxWpm !== -1 || idxLog !== -1 || idxGn !== -1) {
      const logs: string[] = [];
      const games: TypeRacerGameRecord[] = [];
      for (let r = 1; r < lines.length; r++) {
        const cols = parseCsvLine(lines[r]);
        if (idxLog !== -1 && cols[idxLog] && cols[idxLog].includes('TLv1,')) {
          logs.push(cols[idxLog]);
        }
        const gn = idxGn !== -1 ? Number.parseInt(cols[idxGn] ?? '', 10) : r;
        const tid = idxTid !== -1 ? Number.parseInt(cols[idxTid] ?? '0', 10) : 0;
        const wpm = idxWpm !== -1 ? Number.parseFloat(cols[idxWpm] ?? '0') : 0;
        let ac = idxAcc !== -1 ? Number.parseFloat((cols[idxAcc] ?? '1').replace('%', '')) : 1;
        if (ac > 1.01) ac /= 100;
        if (Number.isFinite(wpm) && wpm > 0) {
          games.push({
            gn: Number.isFinite(gn) ? gn : r,
            tid: Number.isFinite(tid) ? tid : 0,
            wpm,
            ac: Number.isFinite(ac) ? ac : 1,
            t: 0,
          });
        }
      }
      if (logs.length > 0 || games.length > 0) {
        return { logs, games, format: 'csv' };
      }
    }
  }

  return { logs: [], games: [], format: 'unknown' };
}

async function fetchJsonSafe<T>(url: string, signal?: AbortSignal): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetch(url, { signal });
  if (!res.ok) return { ok: false, status: res.status, data: null };
  const text = await res.text();
  if (!text || text.trim().startsWith('<')) return { ok: false, status: res.status, data: null };
  try {
    return { ok: true, status: res.status, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, status: res.status, data: null };
  }
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  const runOne = async () => {
    while (cursor < items.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => runOne());
  await Promise.all(workers);
  return results;
}

/**
 * Fetches one or more TypeRacer accounts via the local Vite proxy (`/api/typeracer`),
 * downloads their recent races + exact millisecond `TLv1` replay keylogs, maps each account's
 * keystrokes through that account's layout, and merges them into a unified BiometricTypingProfile.
 */
export async function fetchTypeRacerAccounts(
  accounts: TypeRacerAccountInput[],
  options: {
    racesPerAccount: number;
    layouts: KeyboardLayout[];
    geometry: GeometrySpec;
    signal?: AbortSignal;
    onProgress?: (p: TypeRacerProgress) => void;
  }
): Promise<TypeRacerAnalysisResult> {
  const { racesPerAccount, layouts, geometry, signal, onProgress } = options;
  const cleanedAccounts = accounts
    .map((a) => ({
      username: normalizeTypeRacerUsername(a.username),
      universe: a.universe.trim() || 'play',
      layoutId: a.layoutId,
    }))
    .filter((a) => a.username.length > 0);

  if (cleanedAccounts.length === 0) {
    throw new Error('Enter at least one TypeRacer username to analyze.');
  }

  const allSamples: KeystrokeSample[] = [];
  const accountSummaries: TypeRacerAccountSummary[] = [];
  const uniqueQuotes = new Map<string, string>();
  const warnings: string[] = [];
  let timelineMs = 1000;
  let totalRacesFetched = 0;
  let totalReplaysParsed = 0;
  let weightedWpmSum = 0;
  let weightedWpmCount = 0;

  for (let aIdx = 0; aIdx < cleanedAccounts.length; aIdx++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const acc = cleanedAccounts[aIdx];
    const layout = layouts.find((l) => l.id === acc.layoutId) ?? layouts[0];

    onProgress?.({
      phase: 'profile',
      accountUsername: acc.username,
      accountIdx: aIdx,
      totalAccounts: cleanedAccounts.length,
      completedReplays: 0,
      totalReplays: racesPerAccount,
      message: `Looking up @${acc.username} (${acc.universe})…`,
    });

    // 1. Fetch user profile metadata (non-fatal if unavailable)
    let careerGames: number | null = null;
    try {
      const userUrl = `${API_BASE}/users?id=tr:${encodeURIComponent(acc.username)}&universe=${encodeURIComponent(acc.universe)}`;
      const userRes = await fetchJsonSafe<{ tstats?: { cg?: number }; private?: boolean }>(userUrl, signal);
      if (userRes.ok && userRes.data) {
        if (userRes.data.private) {
          warnings.push(`@${acc.username} is marked private on TypeRacer — race history may be unavailable.`);
        }
        if (typeof userRes.data.tstats?.cg === 'number') {
          careerGames = userRes.data.tstats.cg;
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
    }

    // 2. Fetch recent races list
    onProgress?.({
      phase: 'games',
      accountUsername: acc.username,
      accountIdx: aIdx,
      totalAccounts: cleanedAccounts.length,
      completedReplays: 0,
      totalReplays: racesPerAccount,
      message: `Fetching last ${racesPerAccount} races for @${acc.username}…`,
    });

    const gamesUrl = `${API_BASE}/games?playerId=tr:${encodeURIComponent(acc.username)}&universe=${encodeURIComponent(acc.universe)}&n=${racesPerAccount}`;
    const gamesRes = await fetchJsonSafe<TypeRacerGameRecord[]>(gamesUrl, signal);

    if (!gamesRes.ok || !Array.isArray(gamesRes.data) || gamesRes.data.length === 0) {
      const isStaticHost =
        typeof window !== 'undefined' &&
        window.location.hostname.endsWith('github.io');
      const reason = isStaticHost
        ? `Live TypeRacer fetching requires running Layout Lab locally (npm run dev proxies TypeRacer's CORS-restricted API). On GitHub Pages, click "Paste CSV / JSON / TLv1" or use the Live Typing Test.`
        : gamesRes.status === 404
        ? `Account "@${acc.username}" was not found (or has 0 races in universe "${acc.universe}").`
        : `Could not fetch races for "@${acc.username}" (HTTP ${gamesRes.status || 'network error'}).`;
      warnings.push(reason);
      accountSummaries.push({
        username: acc.username,
        universe: acc.universe,
        layoutId: layout.id,
        layoutName: layout.name,
        racesFetched: 0,
        replaysParsed: 0,
        keystrokes: 0,
        typos: 0,
        avgWpm: 0,
        peakWpm: 0,
        avgAccuracy: 0,
        careerGames,
        error: reason,
      });
      continue;
    }

    const games = gamesRes.data;
    totalRacesFetched += games.length;

    // 3. Fetch millisecond replay keylogs for each race in parallel (concurrency 4)
    let completed = 0;
    let parsedCount = 0;
    let accKeystrokes = 0;
    let accTypos = 0;
    const wpmValues: number[] = [];
    const accValues: number[] = [];

    const replayLogs = await runPool(
      games,
      4,
      async (g) => {
        const idParam = `${acc.universe === 'play' ? '' : acc.universe}|tr:${acc.username}|${g.gn}`;
        const replayUrl = `${API_BASE}/pit/result?id=${encodeURIComponent(idParam)}`;
        try {
          const res = await fetch(replayUrl, { signal });
          completed++;
          onProgress?.({
            phase: 'replays',
            accountUsername: acc.username,
            accountIdx: aIdx,
            totalAccounts: cleanedAccounts.length,
            completedReplays: completed,
            totalReplays: games.length,
            message: `@${acc.username}: downloaded ${completed}/${games.length} race keylogs…`,
          });
          if (!res.ok) return null;
          const html = await res.text();
          const rawLog = extractTypingLogFromHtml(html);
          if (!rawLog) return null;
          return { game: g, parsed: parseTypeRacerKeylog(rawLog) };
        } catch (err) {
          if ((err as Error).name === 'AbortError') throw err;
          completed++;
          return null;
        }
      },
      signal
    );

    for (const item of replayLogs) {
      if (!item || !item.parsed) continue;
      parsedCount++;
      totalReplaysParsed++;
      wpmValues.push(item.game.wpm);
      accValues.push(item.game.ac * 100);
      weightedWpmSum += item.game.wpm * item.parsed.keypresses.length;
      weightedWpmCount += item.parsed.keypresses.length;

      const quoteKey = item.game.tid > 0 ? String(item.game.tid) : item.parsed.text.slice(0, 48);
      if (!uniqueQuotes.has(quoteKey) && item.parsed.text.trim().length > 15) {
        uniqueQuotes.set(quoteKey, item.parsed.text.trim());
      }

      const conv = keylogToSamples(item.parsed, layout, geometry, timelineMs);
      timelineMs = conv.endTimeMs;
      accKeystrokes += item.parsed.keypresses.length;
      accTypos += item.parsed.typos.length;
      for (const s of conv.samples) {
        allSamples.push(s);
      }
    }

    if (parsedCount === 0) {
      warnings.push(
        `Fetched ${games.length} races for @${acc.username}, but none included public TLv1 replay keylogs (TypeRacer only stores keylogs for newer races or races with replay logging enabled).`
      );
    }

    const fallbackWpms = games.map((g) => g.wpm).filter((w) => w > 0);
    const fallbackAccs = games.map((g) => g.ac * 100).filter((a) => a > 0);
    const activeWpms = wpmValues.length > 0 ? wpmValues : fallbackWpms;
    const activeAccs = accValues.length > 0 ? accValues : fallbackAccs;

    accountSummaries.push({
      username: acc.username,
      universe: acc.universe,
      layoutId: layout.id,
      layoutName: layout.name,
      racesFetched: games.length,
      replaysParsed: parsedCount,
      keystrokes: accKeystrokes,
      typos: accTypos,
      avgWpm: activeWpms.length > 0 ? Math.round(activeWpms.reduce((a, b) => a + b, 0) / activeWpms.length) : 0,
      peakWpm: activeWpms.length > 0 ? Math.round(Math.max(...activeWpms)) : 0,
      avgAccuracy:
        activeAccs.length > 0 ? Number((activeAccs.reduce((a, b) => a + b, 0) / activeAccs.length).toFixed(1)) : 0,
      careerGames,
    });
  }

  if (allSamples.length < 20) {
    throw new Error(
      warnings[0] ??
        'No replay keylogs with enough keystrokes were found for the specified account(s). Try increasing races or pasting TLv1 keylogs manually.'
    );
  }

  onProgress?.({
    phase: 'analyzing',
    accountUsername: cleanedAccounts.map((a) => a.username).join(', '),
    accountIdx: cleanedAccounts.length - 1,
    totalAccounts: cleanedAccounts.length,
    completedReplays: totalReplaysParsed,
    totalReplays: totalRacesFetched,
    message: `Analyzing ${allSamples.length.toLocaleString()} keystrokes across ${totalReplaysParsed} races…`,
  });

  const primaryLayout = layouts.find((l) => l.id === cleanedAccounts[0].layoutId) ?? layouts[0];
  const racedText = Array.from(uniqueQuotes.values()).join('\n\n');
  const combinedWpm =
    weightedWpmCount > 0 ? Math.round(weightedWpmSum / weightedWpmCount) : undefined;
  const labelNames = cleanedAccounts.map((a) => `@${a.username}`).join(' + ');

  const profile = buildBiometricProfile(allSamples, primaryLayout, geometry, racedText, {
    label: `TypeRacer (${labelNames} · ${totalReplaysParsed} races)`,
    source: 'typeracer',
    wpmOverride: combinedWpm,
  });

  const { slowestBigrams, fastestBigrams, errorHotspots } = analyzeBigramTimings(allSamples, geometry);

  return {
    profile,
    accounts: accountSummaries,
    slowestBigrams,
    fastestBigrams,
    errorHotspots,
    racedText,
    totalRacesFetched,
    totalReplaysParsed,
    totalKeystrokes: allSamples.length,
    warnings,
  };
}

/**
 * Analyzes offline/pasted/uploaded TypeRacer or TypeRacerData replay logs directly in the browser.
 */
export function analyzeManualTypeRacerLogs(
  logs: string[],
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  label = 'Imported TypeRacer Logs'
): TypeRacerAnalysisResult {
  const allSamples: KeystrokeSample[] = [];
  const uniqueQuotes = new Set<string>();
  let timelineMs = 1000;
  let parsedCount = 0;
  let totalTypos = 0;

  for (const raw of logs) {
    const parsed = parseTypeRacerKeylog(raw);
    if (!parsed) continue;
    parsedCount++;
    totalTypos += parsed.typos.length;
    if (parsed.text.trim().length > 15) {
      uniqueQuotes.add(parsed.text.trim());
    }
    const conv = keylogToSamples(parsed, layout, geometry, timelineMs);
    timelineMs = conv.endTimeMs;
    for (const s of conv.samples) {
      allSamples.push(s);
    }
  }

  if (allSamples.length < 20) {
    throw new Error('Could not parse at least 20 keystrokes from the provided TLv1 replay logs.');
  }

  const racedText = Array.from(uniqueQuotes).join('\n\n');
  const profile = buildBiometricProfile(allSamples, layout, geometry, racedText, {
    label: `${label} (${parsedCount} races)`,
    source: 'typeracer',
  });
  const { slowestBigrams, fastestBigrams, errorHotspots } = analyzeBigramTimings(allSamples, geometry);

  return {
    profile,
    accounts: [
      {
        username: label,
        universe: 'imported',
        layoutId: layout.id,
        layoutName: layout.name,
        racesFetched: logs.length,
        replaysParsed: parsedCount,
        keystrokes: allSamples.length,
        typos: totalTypos,
        avgWpm: profile.wpm,
        peakWpm: profile.wpm,
        avgAccuracy: profile.accuracy,
        careerGames: null,
      },
    ],
    slowestBigrams,
    fastestBigrams,
    errorHotspots,
    racedText,
    totalRacesFetched: logs.length,
    totalReplaysParsed: parsedCount,
    totalKeystrokes: allSamples.length,
    warnings: [],
  };
}

/**
 * Hydrates a list of imported TypeRacer / TypeRacerData game records (`gn` race numbers)
 * by fetching their public TLv1 replay keylogs for the specified username & universe.
 */
export async function fetchReplaysForImportedGames(
  username: string,
  universe: string,
  games: TypeRacerGameRecord[],
  layout: KeyboardLayout,
  geometry: GeometrySpec,
  options: {
    maxRaces?: number;
    signal?: AbortSignal;
    onProgress?: (p: TypeRacerProgress) => void;
  } = {}
): Promise<TypeRacerAnalysisResult> {
  const cleanUser = normalizeTypeRacerUsername(username);
  if (!cleanUser) {
    throw new Error('Enter the TypeRacer username for these imported races so Layout Lab can pull their TLv1 replay keylogs.');
  }
  const cleanUni = universe.trim() || 'play';
  const slice = games.slice(0, options.maxRaces ?? 60);
  let completed = 0;

  const replayLogs = await runPool(
    slice,
    4,
    async (g) => {
      const idParam = `${cleanUni === 'play' ? '' : cleanUni}|tr:${cleanUser}|${g.gn}`;
      const replayUrl = `${API_BASE}/pit/result?id=${encodeURIComponent(idParam)}`;
      try {
        const res = await fetch(replayUrl, { signal: options.signal });
        completed++;
        options.onProgress?.({
          phase: 'replays',
          accountUsername: cleanUser,
          accountIdx: 0,
          totalAccounts: 1,
          completedReplays: completed,
          totalReplays: slice.length,
          message: `Hydrating ${completed}/${slice.length} imported races for @${cleanUser}…`,
        });
        if (!res.ok) return null;
        const html = await res.text();
        return extractTypingLogFromHtml(html);
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
        completed++;
        return null;
      }
    },
    options.signal
  );

  const validLogs = replayLogs.filter((l): l is string => Boolean(l));
  if (validLogs.length === 0) {
    throw new Error(`No public TLv1 replay keylogs were available for @${cleanUser}'s imported races.`);
  }
  return analyzeManualTypeRacerLogs(validLogs, layout, geometry, `@${cleanUser} (CSV/JSON)`);
}
