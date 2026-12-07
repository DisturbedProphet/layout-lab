import { KeyboardLayout } from './types';
import { HARVESTED_CURATED_LAYOUTS } from './harvestedLayouts';

function parseRows(r0: string, r1: string, r2: string): string[] {
  const keys = [...r0.replace(/\s+/g, ''), ...r1.replace(/\s+/g, ''), ...r2.replace(/\s+/g, '')];
  if (keys.length !== 30) {
    throw new Error(`Expected 30 keys, got ${keys.length}`);
  }
  return keys.map((k) => k.toLowerCase());
}

export const BUILTIN_LAYOUTS: KeyboardLayout[] = [
  {
    id: 'qwerty',
    name: 'QWERTY',
    keys: parseRows(
      'q w e r t y u i o p',
      'a s d f g h j k l ;',
      'z x c v b n m , . /'
    ),
    author: 'Christopher Sholes',
    year: 1873,
    family: 'Historic',
    tagline: 'The universal 1873 typewriter baseline',
    description:
      'Designed to prevent mechanical typebar jams. Heavy left-hand bias, 6.5%+ SFBs, and low home-row residency make it the reference benchmark against which all ergonomic layouts are measured.',
  },
  {
    id: 'dvorak',
    name: 'Dvorak',
    keys: parseRows(
      "' , . p y f g c r l",
      'a o e u i d h t n s',
      '; q j k x b m w v z'
    ),
    author: 'August Dvorak & William Dealey',
    year: 1936,
    family: 'Alternation',
    tagline: 'Classic hand-alternation pioneer',
    description:
      'Places all five vowels on the left home row and top consonants on the right home row, delivering unmatched left-right alternation rhythm—at the expense of high right-pinky load (L/S) and weaker roll ratios.',
  },
  {
    id: 'colemak',
    name: 'Colemak',
    keys: parseRows(
      'q w f p g j l u y ;',
      'a r s t d h n e i o',
      'z x c v b k m , . /'
    ),
    author: 'Shai Coleman',
    year: 2006,
    family: 'Transitional',
    tagline: 'Low-friction ergonomic classic with ZXCV intact',
    description:
      'Changed 17 keys from QWERTY while preserving left-hand shortcuts (ZXCV). Huge leap in home-row residency and inward rolls, though center-column D/H lateral stretches motivated Colemak-DH.',
  },
  {
    id: 'colemak-dh',
    name: 'Colemak-DH',
    keys: parseRows(
      'q w f p b j l u y ;',
      'a r s t g m n e i o',
      'z x c d v k h , . /'
    ),
    author: 'SteveP & Community',
    year: 2014,
    family: 'Transitional',
    tagline: 'Curled D & H for effortless index comfort',
    description:
      'Refines Colemak by moving frequent D and H out of the strained center columns onto natural index curl positions. Exceptional inward rolls, very low pinky off-home load, and full shortcut ergonomics.',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    keys: parseRows(
      "b l d w z ' f o u j",
      'n r t s g y h a e i',
      'q x m c v k p , . /'
    ),
    author: 'StronglyTyped (AKL)',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Flagship modern all-rounder with sub-1% SFB',
    description:
      'One of the highest-rated post-2022 layouts in the AKL community. Pairs NRTS with HAEI, bridges vowels cleanly with H, slashes SFBs below 1%, and keeps redirects and scissors remarkably low.',
  },
  {
    id: 'gallium',
    name: 'Gallium v2',
    keys: parseRows(
      'b l d c v j f o u ,',
      'n r t s g y h a e i',
      "x q m w z k p ' ; ."
    ),
    author: 'GalileoBlues (AKL)',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Ultra-fluid sibling to Graphite with crisp rolls',
    description:
      'Close cousin of Graphite tuned for even cleaner index-middle harmony and top-tier inward roll balance. Excels on both ANSI row-stagger and column-staggered split boards.',
  },
  {
    id: 'canary',
    name: 'Canary',
    keys: parseRows(
      "w l y p b z f o u '",
      'c r s t g m n e i a',
      'q j v d k x h / , .'
    ),
    author: 'AKL Community',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Roll-maximalist descendant of Colemak-DH',
    description:
      'Built to push Colemak-DH’s signature rolling comfort to its theoretical ceiling. Places C on the left home pinky and A on right pinky for sensational inward roll cascades.',
  },
  {
    id: 'sturdy',
    name: 'Sturdy',
    keys: parseRows(
      'v m l c p x f o u j',
      's t r d y . n a e i',
      "z k q g w b h ' ; ,"
    ),
    author: 'Oxey',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Minimal travel & rock-solid finger balance',
    description:
      'Crafted by Oxey (author of Oxeylyzer) with STRD + NAEI home row. Delivers ultra-low finger travel, feather-light pinky off-home usage, and deeply composed, stable rolling feel.',
  },
  {
    id: 'hands-down-neu',
    name: 'Hands Down Neu',
    keys: parseRows(
      "w f m p v j . q ' /",
      'r s n t g , a e i h',
      'x c l d b z u o y k'
    ),
    author: 'R. Alan Reiser',
    year: 2021,
    family: 'Modern Roll',
    tagline: 'Biomechanical masterpiece prioritizing inward flow',
    description:
      'Engineered from hand-kinematics research to maximize inward rolls and minimize ulnar pinky strain. Pairs RSNT with AEIH and puts common punctuation on relaxed central index positions.',
  },
  {
    id: 'semimak',
    name: 'Semimak',
    keys: parseRows(
      "f l h v z ' w u o y",
      's r n t k c d e a i',
      'x j b m q p g , . /'
    ),
    author: 'semilin',
    year: 2021,
    family: 'Modern Roll',
    tagline: 'Ultra-low redirect pioneer with surgical SFB control',
    description:
      'Pioneered modern low-redirect design by pairing SRNT with DEAI and placing H on top-left middle, achieving sub-1% SFBs and remarkably smooth, redirect-free typing.',
  },
  {
    id: 'focal',
    name: 'Focal',
    keys: parseRows(
      'v l h g k q f o u j',
      's r n t b y c a e i',
      "z x m d p ' w . ; ,"
    ),
    author: 'Keyhabit / AKL',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Surgical low-SFB & low-scissor precision',
    description:
      'Optimizes fiercely against both SFBs and scissors while keeping home-row residency above 70% and preserving comfortable left-hand rolling geometry.',
  },
  {
    id: 'nerps',
    name: 'Nerps',
    keys: parseRows(
      "x l d p v z k o u '",
      'n r t s g y h e i a',
      'q j m c w b f , . /'
    ),
    author: 'Smudge (AKL)',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Ultra-low pinky stress & balanced rolls',
    description:
      'Designed specifically to baby weak pinky fingers while maintaining sub-1.1% SFB and remarkably clean inward rolls across prose and code.',
  },
  {
    id: 'aptv3',
    name: 'APTv3',
    keys: parseRows(
      'w g d f b q l u o y',
      'r s t h k j n e a i',
      "x c m p v z , . ' /"
    ),
    author: 'Apsu',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Crisp RSTH + NEAI roll-alternation balance',
    description:
      'Moves H directly onto the left home index for explosive TH/HE efficiency, blending strong inward rolls with low bad redirects.',
  },
  {
    id: 'engram',
    name: 'Engram 2.0',
    keys: parseRows(
      "b y o u ' ; l d w v",
      'c i e a , . h t s n',
      'g x j k q z r m f p'
    ),
    author: 'Arno Klein',
    year: 2021,
    family: 'Alternation',
    tagline: 'Data-driven alternation with center punctuation',
    description:
      'Relocates punctuation to the center columns so alphabetic letters never require lateral index stretching, achieving remarkably high hand alternation and low SFBs.',
  },
  {
    id: 'mtgap',
    name: 'MTGAP',
    keys: parseRows(
      'y p o u j k d l c w',
      'i n e a , m h t s r',
      "q z ' . ; b f g v x"
    ),
    author: 'Michael Dickens',
    year: 2012,
    family: 'Alternation',
    tagline: 'Early algorithmic landmark with minimal travel',
    description:
      'One of the earliest simulated-annealing layouts to rival hand-crafted designs. Puts high-frequency letters tightly on the home row for ultra-low finger travel.',
  },
  {
    id: 'workman',
    name: 'Workman',
    keys: parseRows(
      'q d r w b j f u p ;',
      'a s h t g y n e o i',
      'z x m c v k l , . /'
    ),
    author: 'OJ Bucao',
    year: 2010,
    family: 'Transitional',
    tagline: 'Center-column averse layout with high SFB trade-off',
    description:
      'Pioneered penalizing center columns and honoring natural finger curls, though later AKL research showed its high SFB rate (~2.8%) bottlenecks fast typing.',
  },
  {
    id: 'norman',
    name: 'Norman',
    keys: parseRows(
      'q w d f k j u r l ;',
      'a s e t g y n i o h',
      'z x c v b p m , . /'
    ),
    author: 'David Norman',
    year: 2012,
    family: 'Transitional',
    tagline: 'Minimal-relearning step up from QWERTY',
    description:
      'Retains 14 QWERTY keys in place to shorten the learning curve, boosting home-row usage over QWERTY while keeping familiar finger patterns.',
  },
  {
    id: 'asset',
    name: 'Asset',
    keys: parseRows(
      'q w j f g y p u l ;',
      'a s e t d h n i o r',
      'z x c v b k m , . /'
    ),
    author: 'David Piepgrass',
    year: 2006,
    family: 'Transitional',
    tagline: 'Gentle QWERTY evolution with strong alternation',
    description:
      'Preserves bottom-row shortcuts and many QWERTY anchors while relocating frequent vowels and consonants to the home row.',
  },
  {
    id: 'recurva',
    name: 'Recurva',
    keys: parseRows(
      'f r d p v q j u o y',
      's n t c b . h e a i',
      "z x k g w m l ; ' ,"
    ),
    author: 'GalileoBlues (AKL)',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Ultra-low SFS & cascading roll powerhouse',
    description:
      'Discovered via Oxey’s Layout Playground to push Same-Finger Skipgrams (SFS) to a new minimum. Pairs SNTC with HEAI for relentless inward rolls and remarkably clean alternating rhythm.',
  },
  {
    id: 'noctum',
    name: 'Noctum',
    keys: parseRows(
      'b f d l z j g o u ,',
      'n s t r k y c a e i',
      "q v m h x p w ' ; ."
    ),
    author: 'Oxey',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Oxey’s sleek successor to Sturdy with NSTR + CAEI',
    description:
      'Refines Sturdy’s low-travel foundation by smoothing awkward consonant transitions and balancing NSTR against CAEI for effortless, composed flow on split columnar boards.',
  },
  {
    id: 'pine-v4',
    name: 'Pine v4',
    keys: parseRows(
      "q l c m k ' f u o y",
      'n r s t w p h e a i',
      'j x z g v b d ; , .'
    ),
    author: 'ClemenPine (AKL)',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Crisp NRST + HEAI modern roll staple',
    description:
      'Fourth-generation refinement pairing NRST on the left home row with HEAI on the right. Celebrated for ultra-low SFBs, tidy index usage, and natural inward roll chains.',
  },
  {
    id: 'dhorf',
    name: 'Dhorf',
    keys: parseRows(
      'v l h k q j f o u ,',
      's r n t w y c a e i',
      "z x m d b p g ' ; ."
    ),
    author: 'Oxey',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Low-scissor, low-SFB refinement of Whorf',
    description:
      'Evolves the Whorf/SRNT archetype by tuning bottom-row comfort and index pairings to slash full scissors while retaining blazing inward-roll velocity.',
  },
  {
    id: 'whorf',
    name: 'Whorf',
    keys: parseRows(
      'f l h d m v w o u ,',
      's r n t k g y a e i',
      "x j b z q p c ' ; ."
    ),
    author: 'Whorf / Oxey (AKL)',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Influential SRNT + YAEI roll pioneer',
    description:
      'One of the breakthrough 2022 layouts that popularized putting Y on right index home alongside AEI, balancing ultra-low SFBs with lively same-hand rolls.',
  },
  {
    id: 'maya',
    name: 'Maya',
    keys: parseRows(
      'b l d g q j f o u ,',
      'n r t s v k h a e i',
      "x m c w z p y ' / ."
    ),
    author: 'AKL Community',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Angle-friendly NRTS + HAEI roll sibling',
    description:
      'Shares the elite NRTS + HAEI core of Graphite and Gallium while re-optimizing outer and bottom columns for smooth ANSI Angle-Mod and split-board comfort.',
  },
  {
    id: 'isrt',
    name: 'ISRT',
    keys: parseRows(
      "y c l m k z f u , '",
      'i s r t g p n e a o',
      'q v w d j b h / . x'
    ),
    author: 'NotGate',
    year: 2021,
    family: 'Modern Roll',
    tagline: 'Iconic low-SFB Colemak-DH challenger',
    description:
      'Moves I to the left home pinky to separate stubborn vowel bigrams, slashing Colemak-DH’s SFBs while preserving strong inward rolls and balanced hand workload.',
  },
  {
    id: 'boo',
    name: 'Boo',
    keys: parseRows(
      ', . u c v q f d l y',
      'a o e s g b n t r i',
      "; x ' w z p h m k j"
    ),
    author: 'Boo (AKL)',
    year: 2021,
    family: 'Alternation',
    tagline: 'Left-vowel ISRT rival with ultra-low index load',
    description:
      'Clusters A, O, E, U on the left hand and keeps I on the right pinky to minimize center-column stretching and drive crisp left-right alternation with low SFBs.',
  },
  {
    id: 'stronk',
    name: 'Stronk',
    keys: parseRows(
      'f d l b v j g o u ,',
      's t r n k y m a e i',
      "z q x h p w c ' ; ."
    ),
    author: 'Oxey',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Balanced STRN + MAEI with surgical SFB control',
    description:
      'Combines a rock-solid STRN consonant home row with MAEI on the right hand, achieving sub-1% SFBs and low lateral stretches across long English prose.',
  },
  {
    id: 'crest',
    name: 'Crest',
    keys: parseRows(
      'w l f d k z j u o y',
      'c r s t g p n e a i',
      "' x v m q b h , . ;"
    ),
    author: 'Oxey',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'CRST + NEAI roll-forward modern layout',
    description:
      'Places C on the left home pinky in the Canary lineage while tuning the top and bottom rows for cleaner redirects and lower pinky off-home travel.',
  },
  {
    id: 'rain',
    name: 'Rain',
    keys: parseRows(
      'f d l g v q r u o ,',
      's t h c y j n e a i',
      "z k m p w x b ; ' ."
    ),
    author: 'AKL Community',
    year: 2023,
    family: 'Modern Roll',
    tagline: 'Word-flow STHC + NEAI with effortless TH/HE',
    description:
      'Puts T and H side by side on the left home row (STHC) opposite NEAI so common English clusters roll smoothly without center-column reaches.',
  },
  {
    id: 'wreath',
    name: 'Wreath',
    keys: parseRows(
      'j g d f b q l u o y',
      'n s t h k w r e a i',
      "x c m p v z , . ' /"
    ),
    author: 'Apsu',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'APT-descended NSTH + REAI with feather-light pinkies',
    description:
      'Pairs NSTH with REAI to pair high-frequency digraphs into smooth inward rolls while keeping punctuation in familiar bottom-right territory.',
  },
  {
    id: 'sertain',
    name: 'Sertain',
    keys: parseRows(
      'x l d k v z w o u ;',
      's r t n f g y e i a',
      "q j m h b p c ' , ."
    ),
    author: 'AKL Community',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Pinky-friendly SRTN + YEIA roll specialist',
    description:
      'Minimizes pinky reaches by placing X and Q on the left pinky off-home slots while letting SRTN and YEIA carry the bulk of prose with crisp inward rolls.',
  },
  {
    id: 'hands-down-ref',
    name: 'Hands Down Ref',
    keys: parseRows(
      'q c h p v k y o j /',
      'r s n t g w u e i a',
      "x m l d b z f ' , ."
    ),
    author: 'R. Alan Reiser',
    year: 2020,
    family: 'Modern Roll',
    tagline: 'Original Hands Down Reference RSNT + UEIA layout',
    description:
      'The foundational Hands Down Reference layout that introduced RSNT + UEIA biomechanical symmetry and inspired the entire Hands Down family.',
  },
  {
    id: 'ctgap',
    name: 'CTGAP',
    keys: parseRows(
      'q p l c j x f o u /',
      'r n t s g y h e i a',
      "z b m w v k d ' , ."
    ),
    author: 'AKL Community',
    year: 2022,
    family: 'Modern Roll',
    tagline: 'Classic RNTS + HEIA low-redirect performer',
    description:
      'A sleek RNTS + HEIA modern layout recognized for very low redirect counts, strong inward rolling, and balanced finger strain across both hands.',
  },
  {
    id: 'beakl-15',
    name: 'BEAKL 15',
    keys: parseRows(
      'q h o u x g c r f z',
      'y i e a . d s t n b',
      "j / , k ' w m l p v"
    ),
    author: 'Xay Voong & Ian Douglas',
    year: 2018,
    family: 'Alternation',
    tagline: '3×3 home-block classic sparing both pinkies',
    description:
      'Rejects the flat home-row dogma in favor of strong 3×3 index-middle-ring blocks, keeping pinkies nearly idle while driving high hand alternation.',
  },
  {
    id: 'beakl-19',
    name: 'BEAKL 19',
    keys: parseRows(
      'q . o u j w d n m ,',
      'h a e i k g s r t p',
      "z ' / y x b c l f v"
    ),
    author: 'Ian Douglas',
    year: 2019,
    family: 'Alternation',
    tagline: 'Refined BEAKL evolution with HAEI + SRTP',
    description:
      'Iterates on BEAKL 15 by improving vowel-hand punctuation ergonomics and refining right-hand consonant rolls while preserving ultra-low pinky strain.',
  },
  {
    id: 'qgmlwy',
    name: 'Carpalx QGMLWY',
    keys: parseRows(
      'q g m l w y f u b ;',
      'd s t n r i a e o h',
      'z x c v j k p , . /'
    ),
    author: 'Martin Krzywinski',
    year: 2005,
    family: 'Alternation',
    tagline: 'Landmark Carpalx algorithmic effort-minimizer',
    description:
      'The flagship layout produced by the pioneering Carpalx quantitative typing-effort model. Preserves QWERTY ZXCV while cutting typing effort dramatically.',
  },
  {
    id: 'halmak',
    name: 'Halmak',
    keys: parseRows(
      'w l r b z ; q u d j',
      's h n t , . a e o i',
      'f m v c / g p x k y'
    ),
    author: 'Nikolay Nemshilov',
    year: 2016,
    family: 'Alternation',
    tagline: 'AI-evolved SHNT + AEOI with center punctuation',
    description:
      'Evolved algorithmically for modern web prose, placing punctuation in the center columns and pairing SHNT with AEOI for high alternation and home-row residency.',
  },
  {
    id: 'capewell-dvorak',
    name: 'Capewell-Dvorak',
    keys: parseRows(
      "' , . p y q f g r k",
      'o a e i u d h t n s',
      'z x c v j l m w b ;'
    ),
    author: 'Michael Capewell',
    year: 2008,
    family: 'Alternation',
    tagline: 'Modernized Dvorak preserving left-hand ZXCV',
    description:
      'Combines Dvorak’s crisp vowel/consonant hand alternation with restored ZXCV shortcuts and reduced right-pinky overload.',
  },
  {
    id: 'colemak-qi',
    name: 'Colemak-QI',
    keys: parseRows(
      "q l w m k j f u y '",
      'a r s t g p n e i o',
      'z x c d v b h , . /'
    ),
    author: 'Nyfee (AKL)',
    year: 2022,
    family: 'Transitional',
    tagline: 'Low-SFB refinement of Colemak-DH',
    description:
      'Swaps a handful of Colemak-DH top-row keys to slash stubborn SFBs and index reaches while preserving ARST + NEIO and full ZXCV shortcut compatibility.',
  },
  {
    id: 'soul',
    name: 'Soul',
    keys: parseRows(
      'q w l d p k m u y ;',
      'a s r t g f n e i o',
      'z x c v j b h , . /'
    ),
    author: 'Kennet Chaz',
    year: 2021,
    family: 'Transitional',
    tagline: 'Low-redirect Colemak cousin with ASRT + NEIO',
    description:
      'Keeps ZXCV, Q, W, and Colemak’s right-hand NEIO intact while rearranging left-hand consonants to cut redirects and improve inward rolling.',
  },
  {
    id: 'niro',
    name: 'NiRo',
    keys: parseRows(
      'q w u d p j f y l ;',
      'a s e t g h n i r o',
      'z x c v b k m , . /'
    ),
    author: 'Kennet Chaz',
    year: 2021,
    family: 'Transitional',
    tagline: 'Low-friction Asset/Colemak hybrid with ZXCV',
    description:
      'Draws from Asset and Colemak to deliver a gentle learning curve from QWERTY with high home-row residency and familiar bottom-row anchors.',
  },
  {
    id: 'middlemak-nh',
    name: 'Middlemak-NH',
    keys: parseRows(
      'q w l d g j f o u ;',
      'n s r t p y h e i a',
      'z x c v b k m , . /'
    ),
    author: 'AKL Community',
    year: 2022,
    family: 'Transitional',
    tagline: 'QWERTY-anchored ZXCV layout with NSRT + HEIA',
    description:
      'Bridges transitional practicality and modern AKL statistics—retaining Q, W, and full ZXCV while upgrading the home row to NSRT + HEIA.',
  },
  {
    id: 'minimak-12',
    name: 'Minimak 12',
    keys: parseRows(
      'q w d f k y u i l ;',
      'a s t r g h n e o p',
      'z x c v b j m , . /'
    ),
    author: 'Ted Lilley',
    year: 2012,
    family: 'Transitional',
    tagline: 'Only 12 keys moved from QWERTY',
    description:
      'The complete 12-key tier of the progressive Minimak family, capturing major travel and home-row gains while keeping 18 keys in their exact QWERTY positions.',
  },
  {
    id: 'azerty',
    name: 'AZERTY',
    keys: parseRows(
      'a z e r t y u i o p',
      'q s d f g h j k l m',
      'w x c v b n , . / ;'
    ),
    author: 'French Mechanical Standard',
    year: 1898,
    family: 'Historic',
    tagline: 'Classic Francophone typewriter baseline',
    description:
      'The traditional French national keyboard standard—useful as a historical baseline alongside QWERTY when benchmarking on the French corpus.',
  },
  ...HARVESTED_CURATED_LAYOUTS,
];

export const QWERTY_KEYS = BUILTIN_LAYOUTS[0].keys;

const SUPPORTED_LAYOUT_CHARS = new Set([
  ...'abcdefghijklmnopqrstuvwxyz',
  ',', '.', ';', "'", '/', '-', '[', ']', '\\', '=',
]);

export function validateLayoutKeys(keys: string[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (keys.length !== 30) {
    errors.push(`Layout must contain exactly 30 keys (found ${keys.length}).`);
  }
  const seen = new Set<string>();
  for (const k of keys) {
    if (!SUPPORTED_LAYOUT_CHARS.has(k)) {
      errors.push(`Unsupported key character: "${k}"`);
    }
    if (seen.has(k)) {
      errors.push(`Duplicate key: "${k}"`);
    }
    seen.add(k);
  }
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  for (const ch of letters) {
    if (!seen.has(ch)) {
      errors.push(`Missing letter: "${ch}"`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function formatLayoutGrid(keys: string[]): string {
  const row = (start: number) =>
    `${keys.slice(start, start + 5).join(' ')}  ${keys.slice(start + 5, start + 10).join(' ')}`;
  return [row(0), row(10), row(20)].join('\n');
}

export function swapKeys(keys: string[], a: number, b: number): string[] {
  if (a === b || a < 0 || b < 0 || a >= 30 || b >= 30) return [...keys];
  const next = [...keys];
  const tmp = next[a];
  next[a] = next[b];
  next[b] = tmp;
  return next;
}
