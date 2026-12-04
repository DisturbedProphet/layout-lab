#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve(process.cwd(), 'public/corpora');
fs.mkdirSync(outDir, { recursive: true });

const BASE_Q = 'https://raw.githubusercontent.com/monkeytypegame/monkeytype/master/frontend/static/quotes/';
const BASE_L = 'https://raw.githubusercontent.com/monkeytypegame/monkeytype/master/frontend/static/languages/';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

function normalizeAscii(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2014\u2013]/g, ' - ')
    .replace(/ß/g, 'ss');
}

function quotesText(json, maxChars) {
  const list = json.quotes ?? [];
  const parts = [];
  let len = 0;
  for (const q of list) {
    const t = normalizeAscii(q.text || '').trim();
    if (!t) continue;
    parts.push(t);
    len += t.length + 2;
    if (maxChars && len >= maxChars) break;
  }
  return parts.join('\n\n');
}

function wordsZipfText(words, targetChars) {
  const n = Math.min(words.length, 10000);
  const parts = [];
  let len = 0;
  let idx = 0;
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  while (len < targetChars) {
    const u = rand();
    const rank = Math.min(n - 1, Math.floor(Math.pow(u, 2.4) * n));
    const w = normalizeAscii(words[rank]);
    parts.push(w);
    len += w.length + 1;
    idx++;
    if (idx % 14 === 0) parts.push('.');
    else if (idx % 7 === 0) parts.push(',');
  }
  return parts.join(' ').replace(/ ([.,])/g, '$1');
}

const tasks = [
  ['mt-quotes-xl.txt', async () => quotesText(await fetchJson(BASE_Q + 'english.json'), 450000)],
  ['mt-quotes-med.txt', async () => quotesText(await fetchJson(BASE_Q + 'english.json'), 120000)],
  ['english-10k.txt', async () => wordsZipfText((await fetchJson(BASE_L + 'english_10k.json')).words, 180000)],
  [
    'english-legal-med.txt',
    async () => {
      const [leg, med] = await Promise.all([
        fetchJson(BASE_L + 'english_legal.json'),
        fetchJson(BASE_L + 'english_medical.json'),
      ]);
      return wordsZipfText([...leg.words, ...med.words], 120000);
    },
  ],
  [
    'code-ts-js.txt',
    async () => {
      const [ts, js, js1k] = await Promise.all([
        fetchJson(BASE_Q + 'code_typescript.json'),
        fetchJson(BASE_Q + 'code_javascript.json'),
        fetchJson(BASE_L + 'code_javascript_1k.json'),
      ]);
      return [quotesText(ts, 80000), quotesText(js, 80000), wordsZipfText(js1k.words, 60000)].join('\n\n');
    },
  ],
  [
    'code-python.txt',
    async () => {
      const [pyQ, py5k] = await Promise.all([
        fetchJson(BASE_Q + 'code_python.json'),
        fetchJson(BASE_L + 'code_python_5k.json'),
      ]);
      return [quotesText(pyQ, 80000), wordsZipfText(py5k.words, 90000)].join('\n\n');
    },
  ],
  ['code-rust.txt', async () => quotesText(await fetchJson(BASE_Q + 'code_rust.json'), 100000)],
  [
    'code-cpp.txt',
    async () => {
      const [c, cpp, ard] = await Promise.all([
        fetchJson(BASE_Q + 'code_c.json'),
        fetchJson(BASE_Q + 'code_c++.json'),
        fetchJson(BASE_Q + 'code_arduino.json'),
      ]);
      return [quotesText(c, 50000), quotesText(cpp, 50000), quotesText(ard, 70000)].join('\n\n');
    },
  ],
  [
    'code-go-java.txt',
    async () => {
      const [go, java] = await Promise.all([
        fetchJson(BASE_Q + 'code_go.json'),
        fetchJson(BASE_Q + 'code_java.json'),
      ]);
      return [quotesText(go, 60000), quotesText(java, 80000)].join('\n\n');
    },
  ],
  ['lang-french.txt', async () => quotesText(await fetchJson(BASE_Q + 'french.json'), 200000)],
  ['lang-german.txt', async () => quotesText(await fetchJson(BASE_Q + 'german.json'), 180000)],
  ['lang-spanish.txt', async () => quotesText(await fetchJson(BASE_Q + 'spanish.json'), 100000)],
  ['lang-italian.txt', async () => quotesText(await fetchJson(BASE_Q + 'italian.json'), 80000)],
  [
    'lang-dutch.txt',
    async () => {
      const [dq, d10k] = await Promise.all([
        fetchJson(BASE_Q + 'dutch.json'),
        fetchJson(BASE_L + 'dutch_10k.json'),
      ]);
      return [quotesText(dq, 60000), wordsZipfText(d10k.words, 90000)].join('\n\n');
    },
  ],
  [
    'lang-portuguese.txt',
    async () => {
      const [pq, p5k] = await Promise.all([
        fetchJson(BASE_Q + 'portuguese.json'),
        fetchJson(BASE_L + 'portuguese_5k.json'),
      ]);
      return [quotesText(pq, 60000), wordsZipfText(p5k.words, 80000)].join('\n\n');
    },
  ],
];

for (const [filename, fn] of tasks) {
  const txt = await fn();
  fs.writeFileSync(path.join(outDir, filename), txt, 'utf8');
  console.log(`${filename.padEnd(24)} ${(txt.length / 1000).toFixed(1).padStart(6)}k chars`);
}
console.log('\nDone! All 15 extended corpora saved to public/corpora/.');
