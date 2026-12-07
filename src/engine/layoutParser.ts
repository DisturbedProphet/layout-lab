import { KeyboardLayout, LayoutFamily } from './types';
import { validateLayoutKeys } from './layouts';

export type DetectedImportFormat =
  | 'grid'
  | 'cmini-json'
  | 'oxey-json'
  | 'dof-json'
  | 'layout-lab-json'
  | 'keycraft-klf'
  | 'genkey'
  | 'kanata'
  | 'qmk'
  | 'zmk'
  | 'batch-json'
  | 'unknown';

export interface ParsedCustomLayoutCandidate {
  name?: string;
  author?: string;
  year?: number;
  family?: LayoutFamily;
  tagline?: string;
  description?: string;
  keys: string[];
  format: DetectedImportFormat;
  valid: boolean;
  errors: string[];
}

export interface MultiFormatParseResult {
  format: DetectedImportFormat;
  candidates: ParsedCustomLayoutCandidate[];
}

const KEYCODE_MAP: Record<string, string> = {
  // Single chars map to themselves; aliases for Kanata / QMK / ZMK:
  scln: ';',
  semi: ';',
  semicolon: ';',
  comm: ',',
  comma: ',',
  dot: '.',
  period: '.',
  slsh: '/',
  fslh: '/',
  slash: '/',
  apos: "'",
  quot: "'",
  quote: "'",
  sqt: "'",
  mins: '-',
  min: '-',
  minus: '-',
  lbrc: '[',
  lbkt: '[',
  lbrack: '[',
  rbrc: ']',
  rbkt: ']',
  rbrack: ']',
  bsls: '\\',
  bslh: '\\',
  bksl: '\\',
  eql: '=',
  equal: '=',
  grv: "'",
};

function normalizeKeyToken(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/^kc_/, '');
  if (!clean || clean === '~' || clean === '_' || clean === 'xxx' || clean === 'trns' || clean === 'none' || clean === 'trans') {
    return null;
  }
  if (clean.length === 1) return clean;
  if (KEYCODE_MAP[clean]) return KEYCODE_MAP[clean];
  return null;
}

function makeCandidate(
  keys: string[],
  format: DetectedImportFormat,
  meta?: Partial<Omit<ParsedCustomLayoutCandidate, 'keys' | 'format' | 'valid' | 'errors'>>
): ParsedCustomLayoutCandidate {
  const check = validateLayoutKeys(keys);
  return {
    ...meta,
    keys,
    format,
    valid: check.valid,
    errors: check.errors,
  };
}

function parseSingleJsonObject(obj: Record<string, unknown>): ParsedCustomLayoutCandidate | null {
  const name = typeof obj.name === 'string' ? obj.name.trim() : undefined;
  const author =
    typeof obj.author === 'string'
      ? obj.author.trim()
      : Array.isArray(obj.authors) && obj.authors.length > 0
      ? String(obj.authors[0]).trim()
      : undefined;
  const year = typeof obj.year === 'number' && obj.year >= 1870 && obj.year <= 2100 ? obj.year : undefined;
  const tagline = typeof obj.tagline === 'string' ? obj.tagline : undefined;
  const description = typeof obj.description === 'string' ? obj.description : undefined;

  // 1. Layout Lab JSON: { keys: string[] }
  if (Array.isArray(obj.keys)) {
    const keys = obj.keys.map((k) => String(k).trim().toLowerCase());
    return makeCandidate(keys, 'layout-lab-json', { name, author, year, tagline, description });
  }

  // 2. Oxey Playground / Archive compact string: { layout: "30chars" } or { keys: "30chars" }
  const strGrid = typeof obj.layout === 'string' ? obj.layout : typeof obj.keys === 'string' ? obj.keys : null;
  if (strGrid) {
    const keys = [...strGrid.replace(/\s+/g, '').toLowerCase()];
    return makeCandidate(keys, 'oxey-json', { name, author, year, tagline, description });
  }

  // 3. Apsu/cmini JSON: { keys: { "a": { row: 1, col: 7, finger: "RM" }, ... } }
  if (obj.keys && typeof obj.keys === 'object' && !Array.isArray(obj.keys)) {
    const grid = new Array<string>(30).fill('');
    let filled = 0;
    for (const [ch, posVal] of Object.entries(obj.keys as Record<string, unknown>)) {
      if (!posVal || typeof posVal !== 'object') continue;
      const pos = posVal as { row?: number; col?: number };
      if (
        typeof pos.row === 'number' &&
        typeof pos.col === 'number' &&
        pos.row >= 0 &&
        pos.row <= 2 &&
        pos.col >= 0 &&
        pos.col <= 9
      ) {
        grid[pos.row * 10 + pos.col] = ch.toLowerCase();
        filled++;
      }
    }
    if (filled > 0) {
      return makeCandidate(
        grid.filter((k) => k.length > 0),
        'cmini-json',
        { name, author, year, tagline, description }
      );
    }
  }

  // 4. DOF JSON: { layers: { main: ["q w e r t y u i o p", ...] } }
  if (obj.layers && typeof obj.layers === 'object') {
    const layers = obj.layers as Record<string, unknown>;
    const main = layers.main ?? Object.values(layers)[0];
    if (Array.isArray(main) && main.length >= 3) {
      const keys: string[] = [];
      for (const row of main.slice(0, 3)) {
        if (typeof row === 'string') {
          const toks = row.trim().split(/\s+/).filter(Boolean);
          for (const t of toks.slice(0, 10)) {
            const norm = normalizeKeyToken(t);
            if (norm) keys.push(norm);
          }
        } else if (Array.isArray(row)) {
          for (const t of row.slice(0, 10)) {
            const norm = normalizeKeyToken(String(t));
            if (norm) keys.push(norm);
          }
        }
      }
      if (keys.length > 0) {
        return makeCandidate(keys, 'dof-json', { name, author, year, tagline, description });
      }
    }
  }

  return null;
}

/**
 * Auto-detects and parses custom 30-key keyboard layouts from:
 *  - Plain 3×10 text grids (spaced or compact)
 *  - Apsu/cmini JSON, Oxey Playground JSON, DOF JSON, Layout Lab JSON, and batch JSON arrays
 *  - Keycraft `.klf` files and Genkey text layout files
 *  - Kanata `(deflayer ...)`, QMK `LAYOUT_...`, and ZMK `&kp ...` snippets
 */
export function parseCustomLayoutInput(raw: string): MultiFormatParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { format: 'unknown', candidates: [] };
  }

  // 1. JSON (single layout object, batch array, or `{ layouts: [...] }`)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const candidates = parsed
          .map((item) => (item && typeof item === 'object' ? parseSingleJsonObject(item as Record<string, unknown>) : null))
          .filter((c): c is ParsedCustomLayoutCandidate => Boolean(c));
        if (candidates.length > 0) {
          return { format: candidates.length > 1 ? 'batch-json' : candidates[0].format, candidates };
        }
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.layouts)) {
          const candidates = obj.layouts
            .map((item) => (item && typeof item === 'object' ? parseSingleJsonObject(item as Record<string, unknown>) : null))
            .filter((c): c is ParsedCustomLayoutCandidate => Boolean(c));
          if (candidates.length > 0) {
            return { format: candidates.length > 1 ? 'batch-json' : candidates[0].format, candidates };
          }
        }
        const single = parseSingleJsonObject(obj);
        if (single) return { format: single.format, candidates: [single] };
      }
    } catch {
      // Not valid JSON; continue to firmware/text parsers
    }
  }

  // 2. ZMK `&kp X` snippet
  if (/&kp\s+[a-z0-9_]+/i.test(trimmed)) {
    const matches = [...trimmed.matchAll(/&kp\s+([a-z0-9_]+)/gi)];
    const keys = matches
      .map((m) => normalizeKeyToken(m[1]))
      .filter((k): k is string => Boolean(k));
    if (keys.length >= 26) {
      return {
        format: 'zmk',
        candidates: [makeCandidate(keys.slice(0, 30), 'zmk')],
      };
    }
  }

  // 3. QMK `KC_*` snippet
  if (/\bKC_[A-Z0-9_]+\b/i.test(trimmed)) {
    const matches = [...trimmed.matchAll(/\bKC_([A-Z0-9_]+)\b/gi)];
    const keys = matches
      .map((m) => normalizeKeyToken(m[1]))
      .filter((k): k is string => Boolean(k));
    if (keys.length >= 26) {
      return {
        format: 'qmk',
        candidates: [makeCandidate(keys.slice(0, 30), 'qmk')],
      };
    }
  }

  // 4. Kanata `(deflayer name ...)` snippet
  if (/\(\s*deflayer\b/i.test(trimmed)) {
    const body = trimmed
      .replace(/;;.*$/gm, '')
      .replace(/\(\s*deflayer\s+[^\s)]+/i, '')
      .replace(/[()]/g, ' ');
    const keys = body
      .trim()
      .split(/\s+/)
      .map((t) => normalizeKeyToken(t))
      .filter((k): k is string => Boolean(k));
    if (keys.length >= 26) {
      return {
        format: 'kanata',
        candidates: [makeCandidate(keys.slice(0, 30), 'kanata')],
      };
    }
  }

  // 5. Keycraft `.klf` or Genkey text layout (comments, board header, `~` padding, finger map lines)
  const rawLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  if (rawLines.length >= 3) {
    const isKlf = rawLines.some((l) => /^(rowstag|ortho|colstag|anglemod|ergo|ansi|iso|matrix)$/i.test(l) || l.includes('~'));
    const isGenkey = rawLines.length >= 6 && /^[0-7\s]+$/.test(rawLines[rawLines.length - 1]);

    if (isKlf || isGenkey) {
      let detectedName: string | undefined;
      const keyLines: string[] = [];
      for (const line of rawLines) {
        if (/^(rowstag|ortho|colstag|anglemod|ergo|ansi|iso|matrix)$/i.test(line)) continue;
        if (/^[0-7\s]+$/.test(line)) continue;
        const toks = line.split(/\s+/).filter((t) => t && t !== '~' && t !== '_');
        if (toks.length >= 10 && toks.slice(0, 10).every((t) => t.length === 1)) {
          keyLines.push(toks.slice(0, 10).join(' '));
        } else if (!detectedName && keyLines.length === 0 && line.length <= 36) {
          detectedName = line;
        }
      }
      if (keyLines.length >= 3) {
        const keys = keyLines
          .slice(0, 3)
          .join(' ')
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        return {
          format: isKlf ? 'keycraft-klf' : 'genkey',
          candidates: [makeCandidate(keys, isKlf ? 'keycraft-klf' : 'genkey', { name: detectedName })],
        };
      }
    }
  }

  // 6. Default: Plain 3×10 character grid (preserving full length so >30 chars are never silently truncated!)
  const plainKeys = trimmed
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*#.*$/, '').trim())
    .filter(Boolean)
    .join('')
    .toLowerCase()
    .replace(/\s+/g, '')
    .split('');

  return {
    format: 'grid',
    candidates: [makeCandidate(plainKeys, 'grid')],
  };
}

export function buildImportedKeyboardLayout(
  candidate: ParsedCustomLayoutCandidate,
  overrides?: { name?: string; author?: string; family?: LayoutFamily; tagline?: string }
): KeyboardLayout {
  const now = Date.now();
  const cleanName = (overrides?.name ?? candidate.name ?? 'Imported Layout').trim() || 'Imported Layout';
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return {
    id: `imported-${slug || 'custom'}-${now}-${Math.floor(Math.random() * 1000)}`,
    name: cleanName,
    keys: [...candidate.keys],
    author: (overrides?.author ?? candidate.author ?? 'Custom Import').trim() || 'Custom Import',
    year: candidate.year ?? new Date().getFullYear(),
    family: overrides?.family ?? candidate.family ?? 'Generated',
    tagline: overrides?.tagline ?? candidate.tagline ?? `Imported 30-key layout (${candidate.format})`,
    description:
      candidate.description ??
      `Imported into Layout Lab (${candidate.format}) for benchmarking, comparison, and optimization.`,
    isCustom: true,
    createdAt: now,
  };
}
