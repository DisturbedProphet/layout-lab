import { CompiledCorpus, CorpusCatalogItem, CorpusId, NGramEntry, WordEntry } from './types';

// Standard 30-character alphabet supported across all 30-key layouts
export const VALID_KEY_CHARS = new Set([
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
  'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
  ',', '.', "'", ';', '/',
]);

const PROSE_CORPUS_TEXT = `
The craft of typing quietly shapes almost every hour of modern knowledge work, yet most people spend decades using an arrangement of letters invented to stop brass typebars from colliding inside nineteenth-century mechanical typewriters. When you watch an experienced typist move through a dense paragraph, the difference between an effortless flow and a cramped struggle comes down to small anatomical truths: how often a single finger must bounce between rows, how cleanly consecutive letters roll inward toward the index finger, and whether the left and right hands share the rhythm of the language.

Good writing flows in natural phrases rather than isolated symbols. In everyday English, short structural words carry the cadence of thought from clause to clause. We speak about what could happen next, where people might go in the morning, and why certain ideas remain clear long after a conversation ends. When a keyboard honors the natural frequency of English, your fingers settle quietly onto the home row and barely leave their resting anchors. Instead of leaping across three rows to assemble ordinary words like there or their or through or because, your hands alternate with a steady pulse and glide through rolling clusters that feel closer to playing a familiar chord on a piano than hunting across a grid.

Across natural prose, the distribution of letters is remarkably consistent. A small core of vowels and consonants carries the overwhelming majority of every page you will ever write. Every sentence weaves together common endings and prefixes that recur hundreds of times in a single afternoon. Think about how often you write words ending in tion or ment or ing or able, or how constantly you reach for that and with and from and have and this and would and could and should and about and other and which and while and where and between and without and through. If those ordinary sequences force one finger to jump vertically across two rows, fatigue builds silently in the tendons of the forearm before lunch.

When researchers study comfortable typing over long sessions, three subtle motions matter far more than raw key count. First, same-finger bigrams force a single finger to release one key, travel to another row, and strike again before the joint has time to recover. On a traditional staggered board, ordinary words such as needed and decided and expected and hundred and minimum and number and follow and ceramic and sweater and greatly and brought and mystery force constant single-finger hops. Eliminating those collisions is the single fastest way to unlock higher sustained speed and lower strain.

Second, scissors happen whenever neighboring fingers that share connective tissue must stretch simultaneously toward opposite edges of the keyboard. Your ring finger and pinky are anatomically tethered by small fibrous bands across the back of the hand. Asking one of them to reach upward while the neighbor curls downward creates immediate mechanical resistance. Modern layouts inspect every frequent adjacent pair and carefully separate opposing vertical rows so the hand remains relaxed and neutral.

Third, directional redirects reverse the horizontal sweep of a single hand in the middle of a three-letter sequence. Rolling smoothly from the outer edge of the hand inward toward the index finger matches the natural flexion arc of human fingers. It feels crisp, rhythmic, and remarkably fast. Reversing direction mid-hand without letting the opposite hand intervene breaks momentum and forces a slight twist at the wrist. Even worse are weak redirects performed exclusively by the pinky, ring, and middle fingers without the index finger acting as a stable anchor.

By placing high-frequency vowels cleanly on one hand and coordinating common consonant pairings on the other, modern ergonomic designs transform typing from a scattered hunt into a calm, rhythmic dialogue between both hands. Some designers lean toward crisp hand alternation so that left and right hands take turns on nearly every letter. Others cultivate rich inward rolls where pairs and triplets cascade smoothly across adjacent strong fingers. The best post-2022 layouts blend both qualities: they keep same-finger bigrams below one percent, hold bad redirects near half a percent, protect the pinky from outer reaches, and still deliver over seventy percent home-row comfort.

Real sentences also depend on light punctuation. Commas, periods, and apostrophes don't merely decorate a page; they guide breathing and clarify meaning. We naturally write contractions like I'm and don't and can't and won't and it's and that's and there's and we're and they're and you've and I'll and wouldn't and couldn't. When the period and comma rest beneath steady fingers rather than awkward stretches, your cadence stays unbroken from the opening phrase to the final full stop.

Hardware geometry matters just as much as letter placement. Traditional laptop and desktop keyboards inherit a staggered horizontal offset from mechanical typewriters that tilts the left wrist outward when reaching the lower row. Applying angle-mod fingering relieves that twist on standard boards, while ortholinear grids align every column vertically so fingers travel straight up and down. Column-staggered split keyboards go one step further by matching the vertical height of each column to the natural length of each finger and separating the two halves to shoulder width.

Ultimately, there is no single layout that is universally optimal for every human being. Our hands differ in finger length, joint flexibility, dominant-hand precision, and natural typing rhythm. Some typists overlap keystrokes heavily like chorded musicians, while others strike with crisp staccato separation. Some write long analytical essays in English prose, while others spend ten hours a day writing structured TypeScript, Rust, or Python code. Measuring your real typing dynamics and pairing them with modern combinatorial search lets us move beyond one-size-fits-all heritage layouts toward keyboards sculpted specifically for the way you actually think and move.
`;

const MONKEYTYPE_CORPUS_TEXT = `
the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been being had has did does doing done should must might may shall will can could would need feel become leave put mean keep let begin seem help talk turn start show hear play run move live believe hold bring happen write provide sit stand lose pay meet include continue set learn change lead understand watch follow stop create speak read allow add spend grow open walk win offer remember love consider appear buy wait serve die send expect build stay fall cut reach kill remain suggest raise pass sell require report decide pull break hope develop carry drive wear choose return explain catch draw plan form support produce receive agree listen notice pick save describe compare imagine connect focus design test check measure rank score find place hand finger key row home roll flow fast smooth clean light dark soft warm cool calm clear sharp quick slow easy hard high low long short wide narrow deep near far left right top bottom center edge point line curve wave spark pulse drift glow glass mist bloom shade tone hue tint ring arc grid list card view tab page tool mode state value count rate speed time cost load weight balance rhythm cadence comfort strain stretch reach jump shift tap press hold release swap lock seed run step loop path tree node leaf root branch stream graph chart plot table cell column row header footer title label badge icon button toggle slider switch search filter sort group order
the quick brown fox jumps over the lazy dog while another patient typist practices smooth rolling chords across the home row every morning before work starts. people often wonder whether switching to a modern keyboard layout really makes a noticeable difference in daily comfort and typing rhythm. after a few weeks of steady practice most typists notice that their fingers barely move away from the center of the board and their wrists stay completely relaxed. everyday words like through and thought and people and number and little and different and because and between and around and another and without and something and nothing and everything begin to flow naturally. when you type a long message to a friend or write notes during a meeting you stop noticing the keyboard beneath your hands and stay completely immersed in your thoughts. over months and years of daily writing that quiet reduction in finger travel and tension adds up to a calmer more enjoyable way to work at a computer every single day.
`;

const CODE_CORPUS_TEXT = `
import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import type { KeyboardLayout, LayoutMetrics, GeometrySpec, MetricWeights } from './types';

export interface AnalysisResult {
  readonly layoutId: string;
  readonly score: number;
  readonly metrics: LayoutMetrics;
  readonly computedAt: number;
}

export function evaluateCandidate(
  keys: readonly string[],
  geometry: GeometrySpec,
  weights: MetricWeights,
  cache: Map<string, number>
): number {
  const signature = keys.join('');
  const cached = cache.get(signature);
  if (cached !== undefined) {
    return cached;
  }

  let totalCost = 0;
  let sameFingerCount = 0;
  let scissorCount = 0;
  let redirectCount = 0;
  let inwardRollCount = 0;
  let alternationCount = 0;

  for (let index = 0; index < keys.length; index += 1) {
    const slot = geometry.slots[index];
    const char = keys[index];
    if (!slot || !char) continue;
    totalCost += slot.baseEffort * slot.distanceFromHome;
  }

  const normalizedScore = Math.max(0, Math.min(100, 100 - totalCost * weights.keyEffort));
  cache.set(signature, normalizedScore);
  return normalizedScore;
}

export class LayoutOptimizerEngine {
  private bestKeys: string[];
  private currentKeys: string[];
  private temperature: number;
  private readonly lockedSet: Set<number>;

  constructor(seed: string[], lockedIndices: number[], initialTemperature = 12.5) {
    this.bestKeys = [...seed];
    this.currentKeys = [...seed];
    this.temperature = initialTemperature;
    this.lockedSet = new Set(lockedIndices);
  }

  public step(evaluate: (candidate: string[]) => number): { accepted: boolean; score: number } {
    const next = this.proposeNeighbor(this.currentKeys);
    const currentScore = evaluate(this.currentKeys);
    const nextScore = evaluate(next);
    const delta = nextScore - currentScore;

    if (delta >= 0 || Math.random() < Math.exp(delta / Math.max(this.temperature, 0.0001))) {
      this.currentKeys = next;
      if (nextScore > evaluate(this.bestKeys)) {
        this.bestKeys = [...next];
      }
      this.temperature *= 0.9992;
      return { accepted: true, score: nextScore };
    }

    this.temperature *= 0.9992;
    return { accepted: false, score: currentScore };
  }

  private proposeNeighbor(source: string[]): string[] {
    const mutable: number[] = [];
    for (let i = 0; i < source.length; i++) {
      if (!this.lockedSet.has(i)) mutable.push(i);
    }
    const copy = [...source];
    if (mutable.length < 2) return copy;
    const first = mutable[Math.floor(Math.random() * mutable.length)];
    let second = mutable[Math.floor(Math.random() * mutable.length)];
    while (second === first) {
      second = mutable[Math.floor(Math.random() * mutable.length)];
    }
    const temp = copy[first];
    copy[first] = copy[second];
    copy[second] = temp;
    return copy;
  }
}

async function fetchBenchmarkSuites(endpoint: string, signal?: AbortSignal): Promise<AnalysisResult[]> {
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error(\`Request failed with status \${response.status}: \${response.statusText}\`);
  }
  const payload = (await response.json()) as { results?: AnalysisResult[] };
  return (payload.results ?? [])
    .filter((item) => Number.isFinite(item.score))
    .sort((left, right) => right.score - left.score);
}

const DEFAULT_CONFIG = {
  maxIterations: 40000,
  populationSize: 64,
  eliteRatio: 0.15,
  mutationRate: 0.08,
  coolingFactor: 0.9994,
  enableLocalPolish: true,
  preserveShortcuts: true,
  geometry: 'colstag',
  corpus: 'code',
};
`;

const PYTHON_CORPUS_TEXT = `
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple
import math
import random

@dataclass
class LayoutEvaluation:
    name: str
    score: float
    sfb_rate: float
    skipgram_rate: float
    inward_roll_rate: float
    redirect_rate: float
    finger_loads: List[float] = field(default_factory=list)

class SimulatedAnnealingOptimizer:
    def __init__(self, initial_keys: List[str], locked: Optional[set] = None, temp: float = 8.0):
        self.current_keys = list(initial_keys)
        self.best_keys = list(initial_keys)
        self.locked = locked or set()
        self.temperature = temp
        self.history: List[Tuple[int, float]] = []

    def mutable_indices(self) -> List[int]:
        return [idx for idx in range(len(self.current_keys)) if idx not in self.locked]

    def propose_swap(self, indices: List[int]) -> Tuple[int, int]:
        first = random.choice(indices)
        second = random.choice(indices)
        while second == first:
            second = random.choice(indices)
        return first, second

    def optimize(self, scorer, iterations: int = 25000) -> LayoutEvaluation:
        indices = self.mutable_indices()
        current_score = scorer(self.current_keys)
        best_score = current_score
        decay = (0.01 / self.temperature) ** (1.0 / max(iterations, 1))

        for step in range(1, iterations + 1):
            a, b = self.propose_swap(indices)
            self.current_keys[a], self.current_keys[b] = self.current_keys[b], self.current_keys[a]
            candidate_score = scorer(self.current_keys)
            delta = candidate_score - current_score

            if delta >= 0 or random.random() < math.exp(delta / max(self.temperature, 1e-5)):
                current_score = candidate_score
                if candidate_score > best_score:
                    best_score = candidate_score
                    self.best_keys = list(self.current_keys)
            else:
                self.current_keys[a], self.current_keys[b] = self.current_keys[b], self.current_keys[a]

            self.temperature *= decay
            if step % 500 == 0:
                self.history.append((step, best_score))

        return LayoutEvaluation(
            name="annealed_result",
            score=best_score,
            sfb_rate=0.0,
            skipgram_rate=0.0,
            inward_roll_rate=0.0,
            redirect_rate=0.0,
        )

def compute_normalized_frequencies(text: str) -> Dict[str, float]:
    counts: Dict[str, int] = {}
    total = 0
    for ch in text.lower():
        if ch.isalpha() or ch in ",.';/":
            counts[ch] = counts.get(ch, 0) + 1
            total += 1
    if total == 0:
        return {}
    return {key: value / total for key, value in counts.items()}
`;

const CHAT_CORPUS_TEXT = `
hey are you around for a quick sync in ten minutes? yeah totally, just finishing up a small layout tweak and i'll hop right on. sounds good! by the way did you get a chance to check out the new build yet? i tried it earlier and honestly it feels way smoother than yesterday, zero lag when scrolling through the leaderboard now. oh nice, that's awesome to hear. i noticed the keyboards fit way better inside the cards too, especially when comparing three layouts side by side.

wait what layout are you actually thinking about trying first? i'm torn between graphite, gallium, and colemak-dh honestly. colemak-dh is super tempting because z x c v stay put for copy and paste, and i use shortcuts constantly all day. true, though if you use a split keyboard or kanata with layers you can put copy paste on a thumb layer anyway. yeah that's a fair point. i tried typing on graphite in the trainer for like five minutes and even though my brain was completely melted at first, the inward rolls on words like there, that, with, and should felt weirdly satisfying.

haha yeah the first week is always humbling when you drop down to twenty words per minute, then suddenly around week three your muscle memory clicks and you wonder why you ever bounced your middle finger up and down on e and d ten thousand times a day. did you run the biometric profiler yet? yeah it told me my right pinky is way slower than my index fingers and that i'm definitely more of a roller than an alternator. makes total sense, i'm always overlapping keys when i type fast. alright let's grab coffee first and then test out a few custom runs with locked shortcuts. see you in a bit!
`;

const TECHNICAL_CORPUS_TEXT = `
Biomechanical optimization of alphanumeric input interfaces lies at the intersection of human-computer interaction, combinatorial search, musculoskeletal physiology, and corpus linguistics. Traditional keyboard evaluation frameworks originally focused on unigram frequency and row residency; however, empirical keystroke-dynamics studies demonstrate that inter-key transitions—specifically same-finger bigrams, lateral interosseous stretches, vertical scissor oppositions, and directional trigram redirects—dominate both peak typing velocity and long-horizon repetitive strain risk.

From an anatomical perspective, the extrinsic flexor digitorum profundus and extensor digitorum communis muscles exhibit substantial inter-digit mechanical coupling, particularly between the ulnar digits (the fourth ring finger and fifth pinky finger) connected by juncturae tendinum. Consequently, placing high-frequency bigrams across adjacent outer digits in opposing vertical rows generates measurable biomechanical resistance and elevated electromyographic activation. Conversely, inward sequential cascades moving radially from ulnar to index digits exploit natural flexion synergies, consistently producing inter-key intervals thirty to forty-five percent shorter than same-finger transitions or outward directional reversals.

Physical keyboard geometry introduces systematic coordinate transformations into the effort functional. On conventional ANSI row-staggered matrices, progressive horizontal offsets of minus zero point two five key units on the upper row and plus zero point five zero key units on the lower row induce asymmetric ulnar deviation on the left hand. Applying ergonomic angle-mod fingering or transitioning to ortholinear and column-staggered split architectures restores neutral wrist alignment, lowers Euclidean travel per stroke, and reduces outer-column extension penalties.

Because the permutation space of thirty alphanumeric and punctuation keys contains thirty factorial (approximately two point six five times ten to the thirty-second power) distinct configurations, exhaustive enumeration is computationally intractable. Stochastic metaheuristics—including simulated annealing with adaptive reheating, memetic genetic algorithms utilizing cycle crossover to preserve valid permutation bijections, and tabu-guided iterated local search—efficiently discover Pareto-optimal solutions across competing objectives such as hand alternation, inward rolling cadence, shortcut retention, and minimal finger travel.

Finally, individual typists exhibit distinct motor signatures observable through millisecond-resolution keystroke telemetry. Dwell duration, flight latency, rollover overlap ratio, hand dominance asymmetry, and per-finger error distributions vary systematically across users. Conditioning the optimization objective on an individual's empirical latency matrix and personal lexical corpus transforms static ergonomic theory into personalized human-centered interface synthesis.
`;

export type InlineCorpusId = 'prose' | 'monkeytype' | 'chat' | 'code' | 'python' | 'technical';

export const BUILTIN_CORPUS_TEXTS: Record<InlineCorpusId, { name: string; description: string; text: string }> = {
  prose: {
    name: 'English Essays (Quick)',
    description: 'Compact natural English writing, essays, contractions & punctuation.',
    text: PROSE_CORPUS_TEXT,
  },
  monkeytype: {
    name: 'Monkeytype 1k (Quick)',
    description: 'High-frequency conversational English words.',
    text: MONKEYTYPE_CORPUS_TEXT,
  },
  chat: {
    name: 'Casual Chat',
    description: 'Everyday messaging, Slack/Discord cadence & contractions.',
    text: CHAT_CORPUS_TEXT,
  },
  code: {
    name: 'TypeScript & React (Quick)',
    description: 'TypeScript hooks, classes, identifiers & syntax.',
    text: CODE_CORPUS_TEXT,
  },
  python: {
    name: 'Python & Systems (Quick)',
    description: 'snake_case identifiers, keywords, dataclasses & scientific code.',
    text: PYTHON_CORPUS_TEXT,
  },
  technical: {
    name: 'Scientific & Technical',
    description: 'Dense academic, engineering & biomechanical vocabulary.',
    text: TECHNICAL_CORPUS_TEXT,
  },
};

export const CORPUS_CATALOG: CorpusCatalogItem[] = [
  // English — Large Real-World Corpora
  {
    id: 'mt-quotes-xl',
    name: 'MT-Quotes English XL',
    category: 'English',
    description: 'AKL gold-standard literature & natural prose quotes with full punctuation & contractions.',
    approxChars: '450k chars',
    file: 'mt-quotes-xl.txt',
  },
  {
    id: 'english-10k',
    name: 'English 10k (Zipfian)',
    category: 'English',
    description: 'Zipfian-weighted top 10,000 English vocabulary balancing everyday words & long-tail lexemes.',
    approxChars: '183k chars',
    file: 'english-10k.txt',
  },
  {
    id: 'mt-quotes-med',
    name: 'MT-Quotes English Medium',
    category: 'English',
    description: 'Focused 120k slice of Monkeytype English quotes for rapid benchmarking.',
    approxChars: '120k chars',
    file: 'mt-quotes-med.txt',
  },
  {
    id: 'english-legal-med',
    name: 'Legal & Medical English',
    category: 'English',
    description: 'Specialized Latinate, legal, clinical, and academic terminology.',
    approxChars: '120k chars',
    file: 'english-legal-med.txt',
  },
  {
    id: 'chat',
    name: 'Casual Chat & Messaging',
    category: 'English',
    description: 'Informal conversational English, contractions & fast messaging rhythm.',
    approxChars: '2k chars',
  },
  {
    id: 'technical',
    name: 'Scientific & Biomechanics',
    category: 'English',
    description: 'Technical research & HCI engineering prose.',
    approxChars: '3k chars',
  },
  // Programming — Large Real-World Code Corpora
  {
    id: 'code-python',
    name: 'Python Codebase XL',
    category: 'Programming',
    description: 'Real Python snippets + top 5k Python identifiers, snake_case & keywords.',
    approxChars: '119k chars',
    file: 'code-python.txt',
  },
  {
    id: 'code-ts-js',
    name: 'TypeScript & JavaScript XL',
    category: 'Programming',
    description: 'Real TypeScript, JavaScript & React code + 1k JS API identifiers.',
    approxChars: '82k chars',
    file: 'code-ts-js.txt',
  },
  {
    id: 'code-go-java',
    name: 'Go & Java Backend XL',
    category: 'Programming',
    description: 'Strongly-typed backend idioms, camelCase methods & package patterns.',
    approxChars: '69k chars',
    file: 'code-go-java.txt',
  },
  {
    id: 'code-cpp',
    name: 'C / C++ & Embedded XL',
    category: 'Programming',
    description: 'Systems C, C++, and Arduino embedded source code.',
    approxChars: '67k chars',
    file: 'code-cpp.txt',
  },
  {
    id: 'code-rust',
    name: 'Rust Systems Code',
    category: 'Programming',
    description: 'Real Rust code with traits, lifetimes, snake_case & macros.',
    approxChars: '23k chars',
    file: 'code-rust.txt',
  },
  // World Languages — Large Natural Prose Corpora
  {
    id: 'lang-french',
    name: 'French Prose XL',
    category: 'Languages',
    description: '200k characters of natural French literature & quotes (ASCII-normalized).',
    approxChars: '200k chars',
    file: 'lang-french.txt',
  },
  {
    id: 'lang-german',
    name: 'German Prose XL',
    category: 'Languages',
    description: '124k characters of German prose, compound nouns & quotes.',
    approxChars: '124k chars',
    file: 'lang-german.txt',
  },
  {
    id: 'lang-dutch',
    name: 'Dutch Prose & 10k',
    category: 'Languages',
    description: '105k characters of Dutch quotes and Zipfian top-10k vocabulary.',
    approxChars: '105k chars',
    file: 'lang-dutch.txt',
  },
  {
    id: 'lang-portuguese',
    name: 'Portuguese Prose & 5k',
    category: 'Languages',
    description: '104k characters of Portuguese prose and Zipfian top-5k words.',
    approxChars: '104k chars',
    file: 'lang-portuguese.txt',
  },
  {
    id: 'lang-spanish',
    name: 'Spanish Prose',
    category: 'Languages',
    description: '38k characters of Spanish literature & natural sentences.',
    approxChars: '38k chars',
    file: 'lang-spanish.txt',
  },
  {
    id: 'lang-italian',
    name: 'Italian Prose',
    category: 'Languages',
    description: '26k characters of vowel-rich Italian prose & quotes.',
    approxChars: '26k chars',
    file: 'lang-italian.txt',
  },
  // Quick Built-In Fallbacks
  {
    id: 'prose',
    name: 'English Essays (Quick)',
    category: 'Quick Built-In',
    description: 'Zero-latency inline English essay corpus.',
    approxChars: '5k chars',
  },
  {
    id: 'monkeytype',
    name: 'Monkeytype 1k (Quick)',
    category: 'Quick Built-In',
    description: 'Zero-latency inline conversational words.',
    approxChars: '3k chars',
  },
];

export function compileCorpus(id: CorpusId, name: string, description: string, rawText: string): CompiledCorpus {
  const unigramCounts = new Map<string, number>();
  const bigramCounts = new Map<string, number>();
  const skipgramCounts = new Map<string, number>();
  const skip2Counts = new Map<string, number>();
  const trigramCounts = new Map<string, number>();
  const wordCounts = new Map<string, number>();
  const exampleWords = new Map<string, Set<string>>();

  const lower = rawText.toLowerCase();

  // Single fast linear pass for words + character n-grams (handles 500k+ chars in ~15ms!)
  let charCount = 0;
  let bigramCount = 0;
  let skipgramCount = 0;
  let skip2Count = 0;
  let trigramCount = 0;

  let prev3: string | null = null;
  let prev2: string | null = null;
  let prev1: string | null = null;
  let wordBuf = '';

  const flushWord = () => {
    if (wordBuf.length >= 2 && wordBuf.length <= 18) {
      wordCounts.set(wordBuf, (wordCounts.get(wordBuf) ?? 0) + 1);
    }
    wordBuf = '';
  };

  for (let i = 0; i < lower.length; i++) {
    const code = lower.charCodeAt(i);
    const ch = lower[i];

    // Accumulate alpha/apostrophe words
    if ((code >= 97 && code <= 122) || code === 39) {
      wordBuf += ch;
    } else if (wordBuf.length > 0) {
      flushWord();
    }

    if (!VALID_KEY_CHARS.has(ch)) {
      prev3 = null;
      prev2 = null;
      prev1 = null;
      continue;
    }

    charCount++;
    unigramCounts.set(ch, (unigramCounts.get(ch) ?? 0) + 1);

    if (prev1 !== null) {
      const bg = prev1 + ch;
      bigramCounts.set(bg, (bigramCounts.get(bg) ?? 0) + 1);
      bigramCount++;
    }

    if (prev2 !== null && prev1 !== null) {
      const sg = prev2 + ch;
      skipgramCounts.set(sg, (skipgramCounts.get(sg) ?? 0) + 1);
      skipgramCount++;

      const tg = prev2 + prev1 + ch;
      trigramCounts.set(tg, (trigramCounts.get(tg) ?? 0) + 1);
      trigramCount++;
    }

    if (prev3 !== null && prev2 !== null && prev1 !== null) {
      const s2 = prev3 + ch;
      skip2Counts.set(s2, (skip2Counts.get(s2) ?? 0) + 1);
      skip2Count++;
    }

    prev3 = prev2;
    prev2 = prev1;
    prev1 = ch;
  }
  if (wordBuf.length > 0) flushWord();

  const safeCharTotal = Math.max(charCount, 1);
  const safeBigramTotal = Math.max(bigramCount, 1);
  const safeSkipTotal = Math.max(skipgramCount, 1);
  const safeSkip2Total = Math.max(skip2Count, 1);
  const safeTrigramTotal = Math.max(trigramCount, 1);

  const unigrams = new Map<string, number>();
  for (const [ch, cnt] of unigramCounts.entries()) {
    unigrams.set(ch, cnt / safeCharTotal);
  }

  const toSorted = (map: Map<string, number>, total: number): NGramEntry[] =>
    Array.from(map.entries())
      .map(([seq, count]) => ({ seq, count, freq: count / total }))
      .sort((a, b) => b.count - a.count);

  const words: WordEntry[] = Array.from(wordCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count);

  // Extract example words from top 2,500 most common words (fast + high quality real examples)
  for (let wIdx = 0; wIdx < Math.min(words.length, 2500); wIdx++) {
    const word = words[wIdx].word;
    for (let i = 0; i < word.length - 1; i++) {
      const bg = word.slice(i, i + 2);
      let set = exampleWords.get(bg);
      if (!set) {
        set = new Set();
        exampleWords.set(bg, set);
      }
      if (set.size < 5) set.add(word);
    }
    for (let i = 0; i < word.length - 2; i++) {
      const tg = word.slice(i, i + 3);
      let set = exampleWords.get(tg);
      if (!set) {
        set = new Set();
        exampleWords.set(tg, set);
      }
      if (set.size < 4) set.add(word);
    }
  }

  const exampleWordsArray = new Map<string, string[]>();
  for (const [k, set] of exampleWords.entries()) {
    exampleWordsArray.set(k, Array.from(set));
  }

  return {
    id,
    name,
    description,
    rawLength: rawText.length,
    charCount,
    bigramCount,
    skipgramCount,
    skip2Count,
    trigramCount,
    unigrams,
    bigrams: toSorted(bigramCounts, safeBigramTotal),
    skipgrams: toSorted(skipgramCounts, safeSkipTotal),
    skip2grams: toSorted(skip2Counts, safeSkip2Total),
    trigrams: toSorted(trigramCounts, safeTrigramTotal),
    words,
    exampleWords: exampleWordsArray,
  };
}

const corpusCache = new Map<string, { corpus: CompiledCorpus; rawText: string }>();

export function getBuiltinCorpus(id: InlineCorpusId): CompiledCorpus {
  let cached = corpusCache.get(id);
  if (!cached) {
    const def = BUILTIN_CORPUS_TEXTS[id];
    cached = {
      corpus: compileCorpus(id, def.name, def.description, def.text),
      rawText: def.text,
    };
    corpusCache.set(id, cached);
  }
  return cached.corpus;
}

export async function loadCatalogCorpus(
  id: Exclude<CorpusId, 'custom'>
): Promise<{ corpus: CompiledCorpus; rawText: string }> {
  const existing = corpusCache.get(id);
  if (existing) return existing;

  const meta = CORPUS_CATALOG.find((c) => c.id === id);
  if (meta?.file) {
    const base = import.meta.env.BASE_URL || '/';
    const res = await fetch(`${base}corpora/${meta.file}`);
    if (!res.ok) {
      throw new Error(`Failed to load corpus ${meta.file} (${res.status})`);
    }
    const rawText = await res.text();
    const compiled = compileCorpus(id, meta.name, meta.description, rawText);
    const entry = { corpus: compiled, rawText };
    corpusCache.set(id, entry);
    return entry;
  }

  const inlineId = (id in BUILTIN_CORPUS_TEXTS ? id : 'prose') as InlineCorpusId;
  const def = BUILTIN_CORPUS_TEXTS[inlineId];
  const compiled = compileCorpus(inlineId, def.name, def.description, def.text);
  const entry = { corpus: compiled, rawText: def.text };
  corpusCache.set(id, entry);
  return entry;
}

export function blendCorpusTexts(
  textA: string,
  textB: string,
  ratioA: number, // 0..1
  labelA: string,
  labelB: string
): { corpus: CompiledCorpus; rawText: string } {
  const clampedRatio = Math.max(0, Math.min(1, ratioA));
  const targetLen = 140000;
  const lenA = clampedRatio === 0 ? 0 : clampedRatio === 1 ? targetLen : Math.max(1000, Math.round(targetLen * clampedRatio));
  const lenB = targetLen - lenA;

  const sampleText = (txt: string, want: number) => {
    if (!txt || want <= 0) return '';
    if (txt.length >= want) return txt.slice(0, want);
    const reps = Math.ceil(want / txt.length);
    return Array.from({ length: reps }, () => txt).join('\n\n').slice(0, want);
  };

  const parts = [sampleText(textA, lenA), sampleText(textB, lenB)].filter(Boolean);
  const combined = parts.join('\n\n');
  const pctA = Math.round(clampedRatio * 100);
  const pctB = 100 - pctA;
  const name = `Blend: ${pctA}% ${labelA} + ${pctB}% ${labelB}`;
  const corpus = compileCorpus('custom', name, `Weighted blend of ${labelA} and ${labelB}.`, combined);
  return { corpus, rawText: combined };
}

export function buildBlendedCorpus(baseText: string, extraText: string, extraWeight = 2): CompiledCorpus {
  const repeatedExtra = Array.from({ length: Math.max(1, Math.round(extraWeight)) })
    .map(() => extraText)
    .join('\n\n');
  return compileCorpus(
    'custom',
    'Personalized Corpus',
    'Blended from your writing samples and balanced English prose.',
    `${baseText}\n\n${repeatedExtra}`
  );
}
