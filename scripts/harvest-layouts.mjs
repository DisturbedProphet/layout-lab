#!/usr/bin/env node
/**
 * Harvests, validates, deduplicates, and classifies 30-key keyboard layouts from:
 *  - Apsu/cmini (AKL Discord database + likes.json + authors.json + links.json)
 *  - O-X-E-Y/layouts (Oxey Playground stored_layouts)
 *  - rbscholtus/keycraft (curated .klf layouts)
 *  - semilin/genkey (classic AKL layouts)
 *
 * Outputs:
 *  1. src/engine/harvestedLayouts.ts        (~240+ curated notable Tier-1 layouts to merge into BUILTIN_LAYOUTS)
 *  2. public/layouts/community-archive.json (ALL ~1,800+ unique valid 30-key layouts for instant search/import)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HARVEST_DIR = process.env.AKL_HARVEST_DIR || '/tmp/akl-harvest';

const SUPPORTED = new Set([
  ...'abcdefghijklmnopqrstuvwxyz',
  ',', '.', ';', "'", '/', '-', '[', ']', '\\', '=',
]);
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];

function isValid30(keys) {
  if (!Array.isArray(keys) || keys.length !== 30) return false;
  const seen = new Set();
  for (const k of keys) {
    if (typeof k !== 'string' || k.length !== 1 || !SUPPORTED.has(k) || seen.has(k)) {
      return false;
    }
    seen.add(k);
  }
  return LETTERS.every((l) => seen.has(l));
}

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'layout';
}

function prettifyName(raw) {
  const clean = String(raw || '').trim().replace(/_/g, ' ');
  if (!clean) return 'Unnamed';
  // Preserve already styled names (e.g., "MTGAP", "BEAKL 15", "Colemak-DH")
  if (/[A-Z]/.test(clean)) return clean;
  // Title-case all-lowercase slugs nicely
  return clean
    .split(/(\s+|-)/)
    .map((part) => {
      if (!part || /^[\s-]+$/.test(part)) return part;
      if (/^(v\d+|dh|dhk|qi|mod|neu|ref|xl|st|hd|apt|rtna|isrt|irst|mtgap|ctgap|qgmlwy|qwerf|rstlne|beakl)$/i.test(part)) {
        return part.length <= 4 && !/^v\d+$/i.test(part) ? part.toUpperCase() : part;
      }
      return part[0].toUpperCase() + part.slice(1);
    })
    .join('');
}

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const QWERTY_STR = 'qwertyuiopasdfghjkl;zxcvbnm,./';

function classifyFamily(keys, name, year) {
  const lowerName = name.toLowerCase();
  if (year && year < 1995) return 'Historic';
  if (/qwerty|azerty|qwertz|dvorak|asset|minimak|norman|workman|colemak|tarmak|soul|niro|capewell|qgmlw/.test(lowerName)) {
    if (/dvorak/.test(lowerName)) return 'Alternation';
    if (/qwerty|azerty|qwertz/.test(lowerName)) return 'Historic';
    return 'Transitional';
  }
  // Check QWERTY similarity
  let sameSlot = 0;
  for (let i = 0; i < 30; i++) {
    if (keys[i] === QWERTY_STR[i]) sameSlot++;
  }
  if (sameSlot >= 11) return 'Transitional';

  // Count vowels on left vs right hand
  let leftVowels = 0;
  let rightVowels = 0;
  for (let i = 0; i < 30; i++) {
    if (VOWELS.has(keys[i])) {
      if (i % 10 < 5) leftVowels++;
      else rightVowels++;
    }
  }
  const vowelSplit = Math.max(leftVowels, rightVowels);
  // Check home row common consonants/vowels
  const home = keys.slice(10, 20).join('');
  if (vowelSplit === 5 && /[aeiou]{4,}/.test(home.replace(/[^aeiou]/g, ''))) {
    // Classic 5-vowel single-hand alternation vs modern roll
    if (/dvorak|engram|beakl|boo|semimak|isrt|irst|mtgap|halmak|snth|arensito/.test(lowerName)) {
      return 'Alternation';
    }
  }
  if (vowelSplit >= 4) return 'Modern Roll';
  return 'Experimental';
}

function isCleanNotableName(name) {
  const n = name.trim();
  if (!n || n.length > 32) return false;
  // Filter obvious memes / sentences / test spam in cmini
  if (/^[-_0-9]+$/.test(n)) return false;
  if ((n.match(/\s/g) || []).length >= 4) return false;
  if (/test|temp|draft|meme|shit|fuck|crap|lmao|bruh|asdf|random|unnamed|untitled/i.test(n)) return false;
  return true;
}

// Read existing hand-curated layouts from src/engine/layouts.ts so we never duplicate their grids or IDs
const existingLayoutsSrc = fs.readFileSync(path.join(ROOT, 'src/engine/layouts.ts'), 'utf8');
const existingIds = new Set([...existingLayoutsSrc.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]));
const existingSigs = new Set();
const strArg = `(?:(?:'([^']*)')|(?:"([^"]*)"))`;
const parseRowsRe = new RegExp(`parseRows\\(\\s*${strArg}\\s*,\\s*${strArg}\\s*,\\s*${strArg}\\s*\\)`, 'g');
for (const m of existingLayoutsSrc.matchAll(parseRowsRe)) {
  const r0 = m[1] ?? m[2] ?? '';
  const r1 = m[3] ?? m[4] ?? '';
  const r2 = m[5] ?? m[6] ?? '';
  const sig = (r0 + r1 + r2).replace(/\s+/g, '').toLowerCase();
  if (sig.length === 30) existingSigs.add(sig);
}
console.log(`Found ${existingIds.size} existing hand-curated IDs and ${existingSigs.size} unique grids in layouts.ts`);

// Map of sig -> best merged record
const bySig = new Map();

function upsertLayout(rec) {
  const sig = rec.keys.join('');
  const prev = bySig.get(sig);
  if (!prev) {
    bySig.set(sig, {
      ...rec,
      sources: new Set([rec.source]),
    });
    return;
  }
  prev.sources.add(rec.source);
  if (rec.likes > prev.likes) prev.likes = rec.likes;
  if (!prev.link && rec.link) prev.link = rec.link;
  if ((!prev.author || prev.author === 'AKL Community') && rec.author && rec.author !== 'AKL Community') {
    prev.author = rec.author;
  }
  if (!prev.year && rec.year) prev.year = rec.year;
  // Prefer cleaner/higher-priority source naming (oxey > keycraft > genkey > cmini)
  const rank = { oxey: 4, keycraft: 3, genkey: 2, cmini: 1 };
  if ((rank[rec.source] || 0) > (rank[prev.source] || 0)) {
    if (isCleanNotableName(rec.name)) prev.name = rec.name;
    prev.source = rec.source;
  }
  prev.curated = prev.curated || rec.curated;
}

// 1. Load cmini metadata (likes, authors, links)
const cminiRoot = path.join(HARVEST_DIR, 'cmini');
const likesJson = JSON.parse(fs.readFileSync(path.join(cminiRoot, 'likes.json'), 'utf8'));
const authorsJson = JSON.parse(fs.readFileSync(path.join(cminiRoot, 'authors.json'), 'utf8'));
const linksJson = JSON.parse(fs.readFileSync(path.join(cminiRoot, 'links.json'), 'utf8'));

const likesByLower = new Map();
for (const [k, v] of Object.entries(likesJson)) {
  likesByLower.set(k.toLowerCase(), Array.isArray(v) ? v.length : 0);
}
const authorByUserId = new Map();
for (const [authorName, uid] of Object.entries(authorsJson)) {
  authorByUserId.set(String(uid), authorName);
}
const linkByLower = new Map();
for (const [k, v] of Object.entries(linksJson)) {
  if (typeof v === 'string' && /^https?:\/\//i.test(v)) {
    linkByLower.set(k.toLowerCase(), v);
  }
}

// 2. Harvest O-X-E-Y/layouts (curated English layouts)
const oxeyDir = path.join(HARVEST_DIR, 'oxey-layouts/playground/stored_layouts');
let oxeyCount = 0;
for (const f of fs.readdirSync(oxeyDir).sort()) {
  if (!f.endsWith('.json')) continue;
  try {
    const obj = JSON.parse(fs.readFileSync(path.join(oxeyDir, f), 'utf8'));
    if (obj.for_language && !/english/i.test(obj.for_language)) continue;
    const keys = typeof obj.layout === 'string' ? [...obj.layout.toLowerCase()] : null;
    if (!isValid30(keys)) continue;
    const rawName = obj.name || f.replace(/\.json$/, '');
    const lower = rawName.toLowerCase();
    oxeyCount++;
    upsertLayout({
      name: prettifyName(rawName),
      keys,
      author: (obj.author && String(obj.author).trim()) || 'AKL Community',
      year: typeof obj.year === 'number' && obj.year >= 1870 && obj.year <= 2026 ? obj.year : 2023,
      link: (obj.link && /^https?:\/\//i.test(obj.link) ? obj.link : '') || linkByLower.get(lower) || '',
      likes: likesByLower.get(lower) || 0,
      source: 'oxey',
      curated: true,
    });
  } catch {
    // skip invalid
  }
}

// 3. Harvest rbscholtus/keycraft (.klf curated layouts)
const kcDir = path.join(HARVEST_DIR, 'keycraft/data/layouts');
let kcCount = 0;
for (const f of fs.readdirSync(kcDir).sort()) {
  if (!f.endsWith('.klf')) continue;
  const content = fs.readFileSync(path.join(kcDir, f), 'utf8');
  const rawLines = content.split(/\r?\n/);
  let link = '';
  for (const l of rawLines) {
    const urlMatch = l.match(/https?:\/\/\S+/);
    if (urlMatch) {
      link = urlMatch[0];
      break;
    }
  }
  const lines = rawLines.map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const gridLines = lines.filter((l) => !/^(rowstag|ortho|colstag|anglemod|ergo|ansi|iso|matrix)/i.test(l));
  if (gridLines.length < 3) continue;
  const rows = gridLines.slice(0, 3).map((line) => line.split(/\s+/).filter((t) => t && t !== '~' && t !== '_'));
  if (!rows.every((r) => r.length >= 10)) continue;
  const keys = [...rows[0].slice(0, 10), ...rows[1].slice(0, 10), ...rows[2].slice(0, 10)].map((k) => k.toLowerCase());
  if (!isValid30(keys)) continue;
  const rawName = f.replace(/\.klf$/, '');
  const lower = rawName.toLowerCase();
  kcCount++;
  upsertLayout({
    name: prettifyName(rawName),
    keys,
    author: 'AKL Community',
    year: 2023,
    link: link || linkByLower.get(lower) || '',
    likes: likesByLower.get(lower) || 0,
    source: 'keycraft',
    curated: true,
  });
}

// 4. Harvest semilin/genkey layouts
const gkDir = path.join(HARVEST_DIR, 'genkey/layouts');
let gkCount = 0;
for (const f of fs.readdirSync(gkDir).sort()) {
  if (f.startsWith('_')) continue;
  const full = path.join(gkDir, f);
  if (!fs.statSync(full).isFile()) continue;
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 4) continue;
  const rows = lines.slice(1, 4).map((l) => l.split(/\s+/).filter(Boolean));
  if (!rows.every((r) => r.length >= 10)) continue;
  const keys = [...rows[0].slice(0, 10), ...rows[1].slice(0, 10), ...rows[2].slice(0, 10)].map((k) => k.toLowerCase());
  if (!isValid30(keys)) continue;
  const rawName = lines[0] || f;
  const lower = rawName.toLowerCase();
  gkCount++;
  upsertLayout({
    name: prettifyName(rawName),
    keys,
    author: 'AKL Community',
    year: 2022,
    link: linkByLower.get(lower) || '',
    likes: likesByLower.get(lower) || 0,
    source: 'genkey',
    curated: true,
  });
}

// 5. Harvest ALL Apsu/cmini layouts
const cminiDir = path.join(cminiRoot, 'layouts');
let cminiCount = 0;
for (const f of fs.readdirSync(cminiDir).sort()) {
  if (!f.endsWith('.json')) continue;
  try {
    const obj = JSON.parse(fs.readFileSync(path.join(cminiDir, f), 'utf8'));
    if (!obj.keys || typeof obj.keys !== 'object') continue;
    const grid = new Array(30).fill(null);
    for (const [ch, pos] of Object.entries(obj.keys)) {
      if (pos && pos.row >= 0 && pos.row <= 2 && pos.col >= 0 && pos.col <= 9) {
        grid[pos.row * 10 + pos.col] = ch.toLowerCase();
      }
    }
    if (!isValid30(grid)) continue;
    const rawName = String(obj.name || f.replace(/\.json$/, '')).trim();
    const lower = rawName.toLowerCase();
    const likes = likesByLower.get(lower) || 0;
    const link = linkByLower.get(lower) || '';
    const author = authorByUserId.get(String(obj.user)) || 'AKL Community';
    const isNotable = (likes >= 2 || Boolean(link)) && isCleanNotableName(rawName);
    cminiCount++;
    upsertLayout({
      name: prettifyName(rawName),
      keys: grid,
      author,
      year: 2023,
      link,
      likes,
      source: 'cmini',
      curated: isNotable,
    });
  } catch {
    // skip invalid
  }
}

console.log(`Harvested raw valid 30-key layouts: oxey=${oxeyCount}, keycraft=${kcCount}, genkey=${gkCount}, cmini=${cminiCount}`);
console.log(`Total unique 30-key grids across all 4 sources: ${bySig.size}`);

// Build Tier-1 (curated notable layouts NOT already in the 44 hand-crafted layouts.ts)
// and Tier-2 (ALL unique layouts for public/layouts/community-archive.json)
const usedIds = new Set(existingIds);
const tier1 = [];
const archive = [];

const allEntries = Array.from(bySig.entries())
  .map(([sig, rec]) => ({ sig, ...rec, sources: Array.from(rec.sources) }))
  .sort((a, b) => {
    if (b.likes !== a.likes) return b.likes - a.likes;
    if (a.curated !== b.curated) return a.curated ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

for (const entry of allEntries) {
  const family = classifyFamily(entry.keys, entry.name, entry.year);
  let id = slugify(entry.name);
  if (usedIds.has(id)) {
    let n = 2;
    while (usedIds.has(`${id}-${n}`)) n++;
    id = `${id}-${n}`;
  }

  // Always include in full community archive (with `inMain` flag if already in Tier 1 or existing 44)
  const inExisting44 = existingSigs.has(entry.sig);
  const includeInTier1 = !inExisting44 && entry.curated && isCleanNotableName(entry.name);

  if (includeInTier1) {
    usedIds.add(id);
    const homeRow = entry.keys.slice(10, 20).join('').toUpperCase();
    const srcLabel = entry.sources
      .map((s) => (s === 'oxey' ? 'Oxey' : s === 'keycraft' ? 'Keycraft' : s === 'genkey' ? 'Genkey' : 'cmini'))
      .join(' · ');
    tier1.push({
      id,
      name: entry.name,
      keys: entry.keys.join(''),
      author: entry.author,
      year: entry.year || 2023,
      family,
      tagline: `${homeRow.slice(0, 5)} ${homeRow.slice(5)} · ${srcLabel}${entry.likes > 0 ? ` · ${entry.likes} AKL likes` : ''}`,
      link: entry.link || undefined,
      likes: entry.likes || undefined,
    });
  }

  archive.push({
    id: inExisting44 ? `arch-${slugify(entry.name)}` : id,
    name: entry.name,
    keys: entry.keys.join(''),
    author: entry.author,
    year: entry.year || 2023,
    family,
    likes: entry.likes,
    link: entry.link || undefined,
    sources: entry.sources,
    inBuiltin: inExisting44 || includeInTier1,
  });
}

console.log(`Tier-1 new curated layouts to add to BUILTIN_LAYOUTS: ${tier1.length} (total BUILTIN_LAYOUTS = ${existingIds.size + tier1.length})`);
console.log(`Tier-2 full community archive layouts: ${archive.length}`);

// Write src/engine/harvestedLayouts.ts (compact, strongly typed, zero runtime overhead)
const tsLines = [
  `import { KeyboardLayout, LayoutFamily } from './types';`,
  ``,
  `interface CompactHarvestedLayout {`,
  `  id: string;`,
  `  name: string;`,
  `  keys: string;`,
  `  author: string;`,
  `  year: number;`,
  `  family: LayoutFamily;`,
  `  tagline: string;`,
  `  link?: string;`,
  `  likes?: number;`,
  `}`,
  ``,
  `/**`,
  ` * ${tier1.length} curated, verified 30-key community layouts harvested from`,
  ` * O-X-E-Y/layouts, rbscholtus/keycraft, semilin/genkey, and Apsu/cmini.`,
  ` * Generated by scripts/harvest-layouts.mjs.`,
  ` */`,
  `const COMPACT_HARVESTED: CompactHarvestedLayout[] = ${JSON.stringify(tier1, null, 2)};`,
  ``,
  `export const HARVESTED_CURATED_LAYOUTS: KeyboardLayout[] = COMPACT_HARVESTED.map((item) => ({`,
  `  id: item.id,`,
  `  name: item.name,`,
  `  keys: [...item.keys],`,
  `  author: item.author,`,
  `  year: item.year,`,
  `  family: item.family,`,
  `  tagline: item.tagline,`,
  `  description: item.link`,
  `    ? \`Verified community 30-key layout (\${item.tagline}). Reference: \${item.link}\``,
  `    : \`Verified community 30-key layout (\${item.tagline}) harvested from AKL open-source layout databases.\`,`,
  `}));`,
  ``,
];

fs.writeFileSync(path.join(ROOT, 'src/engine/harvestedLayouts.ts'), tsLines.join('\n'), 'utf8');

// Write public/layouts/community-archive.json (compact minified JSON for fast GitHub Pages load!)
fs.mkdirSync(path.join(ROOT, 'public/layouts'), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, 'public/layouts/community-archive.json'),
  JSON.stringify({
    version: 1,
    totalCount: archive.length,
    sources: ['Apsu/cmini', 'O-X-E-Y/layouts', 'rbscholtus/keycraft', 'semilin/genkey'],
    layouts: archive,
  }),
  'utf8'
);

const archSizeKb = (fs.statSync(path.join(ROOT, 'public/layouts/community-archive.json')).size / 1024).toFixed(1);
const tsSizeKb = (fs.statSync(path.join(ROOT, 'src/engine/harvestedLayouts.ts')).size / 1024).toFixed(1);
console.log(`Wrote src/engine/harvestedLayouts.ts (${tsSizeKb} KB) and public/layouts/community-archive.json (${archSizeKb} KB)`);
