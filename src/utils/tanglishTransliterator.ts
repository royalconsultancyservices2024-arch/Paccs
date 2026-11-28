import { AppLanguage, NameDisplayPreference } from '../types/paccs';

const TAMIL_PULLI = '\u0BCD'; // ்

const VOWEL_INDEPENDENT: Record<string, string> = {
  aa: 'ஆ',
  A: 'ஆ',
  a: 'அ',
  ii: 'ஈ',
  ee: 'ஈ',
  I: 'ஈ',
  i: 'இ',
  uu: 'ஊ',
  oo: 'ஊ',
  U: 'ஊ',
  u: 'உ',
  E: 'ஏ',
  e: 'எ',
  ai: 'ஐ',
  O: 'ஓ',
  o: 'ஒ',
  au: 'ஔ',
  ou: 'ஔ',
  ow: 'ஔ',
};

const VOWEL_SIGN: Record<string, string> = {
  aa: 'ா',
  A: 'ா',
  a: '',
  ii: 'ீ',
  ee: 'ீ',
  I: 'ீ',
  i: 'ி',
  uu: 'ூ',
  oo: 'ூ',
  U: 'ூ',
  u: 'ு',
  E: 'ே',
  e: 'ெ',
  ai: 'ை',
  O: 'ோ',
  o: 'ொ',
  au: 'ௌ',
  ou: 'ௌ',
  ow: 'ௌ',
};

// Ordered longest-first during greedy matching
const CONSONANT_TOKENS: [string, string[]][] = [
  ['nch', ['ஞ்ச']],
  ['nj', ['ஞ']],
  ['ngk', ['ங்க']],
  ['ngg', ['ங்க']],
  ['ng', ['ங', 'ங்']],
  ['ndh', ['ந்த']],
  ['ndr', ['ன்ற']],
  ['ntr', ['ன்ற']],
  ['nth', ['ந்த']],
  ['ksh', ['க்ஷ']],
  ['sh', ['ஷ', 'ச']],
  ['ch', ['ச', 'ச்ச']],
  ['th', ['த', 'ட']],
  ['dh', ['த', 'ட']],
  ['zh', ['ழ']],
  ['kh', ['க']],
  ['gh', ['க']],
  ['ph', ['ப']],
  ['bh', ['ப']],
  ['ny', ['ஞ']],
  ['gn', ['ஞ']],
  ['ts', ['ட்ச']],
  ['kk', ['க்க']],
  ['cc', ['ச்ச']],
  ['tt', ['ட்ட', 'த்த']],
  ['dd', ['ட்ட']],
  ['pp', ['ப்ப']],
  ['mm', ['ம்ம']],
  ['nn', ['ன்ன', 'ண்ண']],
  ['ll', ['ல்ல', 'ள்ள']],
  ['rr', ['ற்ற', 'ர்ர']],
  ['vv', ['வ்வ']],
  ['yy', ['ய்ய']],
  ['ss', ['ஸ்ஸ', 'ச்ச']],
  ['k', ['க']],
  ['g', ['க']],
  ['c', ['ச', 'க']],
  ['s', ['ச', 'ஸ']],
  ['j', ['ஜ']],
  ['t', ['ட', 'த']],
  ['d', ['ட', 'த']],
  ['T', ['ட']],
  ['D', ['ட']],
  ['N', ['ண', 'ந', 'ன']],
  ['n', ['ந', 'ன', 'ண']],
  ['p', ['ப']],
  ['b', ['ப']],
  ['m', ['ம']],
  ['y', ['ய']],
  ['r', ['ர', 'ற']],
  ['R', ['ற']],
  ['l', ['ல', 'ள', 'ழ']],
  ['L', ['ள']],
  ['v', ['வ']],
  ['w', ['வ']],
  ['f', ['ஃப']],
  ['h', ['ஹ', 'க']],
  ['z', ['ழ', 'ஜ']],
];

const VOWEL_KEYS = Object.keys(VOWEL_INDEPENDENT).sort((a, b) => b.length - a.length);

/**
 * Rich PACCS & Tamil domain dictionary for instant exact / phrase Tanglish conversion
 * and top-ranked candidate prioritization.
 */
export const TANGLISH_DICTIONARY: Record<string, string[]> = {
  // Core prompt examples
  vanakkam: ['வணக்கம்', 'வணக்கம'],
  peyar: ['பெயர்', 'பெயர'],
  kudumbam: ['குடும்பம்', 'குடும்ப'],
  vilasam: ['விலாசம்', 'முகவரி'],
  nilam: ['நிலம்', 'நில'],
  'survey number': ['சர்வே நம்பர்', 'சர்வே எண்'],
  survey: ['சர்வே', 'நில அளவை'],
  number: ['நம்பர்', 'எண்'],

  // PACCS / Agricultural / Loan terms
  patta: ['பட்டா', 'பட்டா எண்'],
  chitta: ['சிட்டா'],
  adangal: ['அடங்கல்'],
  kadan: ['கடன்', 'பயிர்க்கடன்'],
  payirkadan: ['பயிர்க்கடன்', 'பயிர் கடன்'],
  kcc: ['கேசிசி'],
  vivasayi: ['விவசாயி', 'விவசாய'],
  vivasayam: ['விவசாயம்'],
  urupinar: ['உறுப்பினர்'],
  pinaiyatharar: ['பிணையதாரர்', 'ஜாமீன்தார்'],
  jameen: ['ஜாமீன்'],
  gramam: ['கிராமம்', 'ஊர்'],
  oor: ['ஊர்'],
  vattam: ['வட்டம்', 'தாலுகா'],
  taluk: ['தாலுகா', 'வட்டம்'],
  mavattam: ['மாவட்டம்'],
  theru: ['தெரு'],
  salai: ['சாலை'],
  nagar: ['நகர்'],
  kudiyiruppu: ['குடியிருப்பு'],
  anjal: ['அஞ்சல்'],
  sengal: ['செங்கல்'],
  thottam: ['தோட்டம்'],
  kaadu: ['காடு'],
  vayal: ['வயல்'],
  nanjai: ['நஞ்சை'],
  punjai: ['புஞ்சை'],
  kilaru: ['கிணறு'],
  kinaru: ['கிணறு'],
  vaikkal: ['வாய்க்கால்'],
  aaru: ['ஆறு'],
  eri: ['ஏரி'],
  kulam: ['குளம்'],
  pasana: ['பாசன'],
  pasanam: ['பாசனம்'],
  man: ['மண்'],
  semman: ['செம்மண்'],
  karisal: ['கரிசல்'],
  sandal: ['வண்டல்'],
  vandal: ['வண்டல்'],
  ekkar: ['ஏக்கர்'],
  hectare: ['ஹெக்டேர்'],
  cent: ['சென்ட்'],
  sanction: ['அனுமதி', 'சங்க்ஷன்'],
  issue: ['வழங்கல்', 'பட்டுவாடா'],
  renewal: ['புதுப்பித்தல்'],
  remarks: ['குறிப்புரை'],
  kurippu: ['குறிப்பு'],
  nandri: ['நன்றி'],
  nanri: ['நன்றி'],
  seri: ['சரி'],
  sari: ['சரி'],
  aamam: ['ஆமாம்'],
  illai: ['இல்லை'],
  thangam: ['தங்கம்'],
  tamil: ['தமிழ்'],
  tamizh: ['தமிழ்'],
  nadu: ['நாடு'],
  tamilnadu: ['தமிழ்நாடு'],

  // Crops & Seasons
  nel: ['நெல்'],
  paddy: ['நெல்'],
  karumbu: ['கரும்பு'],
  sugarcane: ['கரும்பு'],
  manjal: ['மஞ்சள்'],
  turmeric: ['மஞ்சள்'],
  vazhai: ['வாழை'],
  banana: ['வாழை'],
  paruthi: ['பருத்தி'],
  cotton: ['பருத்தி'],
  makkasolam: ['மக்காச்சோளம்'],
  maize: ['மக்காச்சோளம்'],
  nilakadalai: ['நிலக்கடலை'],
  groundnut: ['நிலக்கடலை'],
  thennai: ['தென்னை'],
  coconut: ['தென்னை'],
  kuruvai: ['குறுவை'],
  samba: ['சம்பா'],
  thaladi: ['தாளடி'],
  navarai: ['நவரை'],
  kar: ['கார்'],
  kodai: ['கோடை'],

  // Common Tamil given names & family names (help quick data entry)
  ramesh: ['ரமேஷ்', 'ரமேசு'],
  ramasamy: ['ராமசாமி', 'இராமசாமி'],
  ramaswami: ['ராமசாமி', 'இராமசுவாமி'],
  murugan: ['முருகன்'],
  murugesan: ['முருகேசன்'],
  selvam: ['செல்வம்'],
  selvaraj: ['செல்வராஜ்'],
  kumar: ['குமார்'],
  kumaran: ['குமரன்'],
  lakshmi: ['லட்சுமி', 'இலட்சுமி'],
  meena: ['மீனா'],
  meenakshi: ['மீனாட்சி'],
  kavitha: ['கவிதா'],
  karthik: ['கார்த்திக்'],
  karthikeyan: ['கார்த்திகேயன்'],
  senthil: ['செந்தில்'],
  arun: ['அருண்'],
  anand: ['ஆனந்த்'],
  bala: ['பாலா'],
  balaji: ['பாலாஜி'],
  balasubramanian: ['பாலசுப்பிரமணியன்'],
  subramanian: ['சுப்பிரமணியன்'],
  sundaram: ['சுந்தரம்'],
  palanisamy: ['பழனிசாமி'],
  velusamy: ['வேலுசாமி'],
  kandasamy: ['கந்தசாமி'],
  natarajan: ['நடராஜன்'],
  rajan: ['ராஜன்'],
  raja: ['ராஜா'],
  muthu: ['முத்து'],
  muthukumar: ['முத்துக்குமார்'],
  saravanan: ['சரவணன்'],
  prakash: ['பிரகாஷ்'],
  ganesan: ['கணேசன்'],
  shankar: ['சங்கர்'],
  suresh: ['சுரேஷ்'],
  vijay: ['விஜய்'],
  vijayan: ['விஜயன்'],
  devi: ['தேவி'],
  kala: ['கலா'],
  kalaiselvi: ['கலைச்செல்வி'],
  priya: ['பிரியா'],
  radha: ['ராதா'],
  revathi: ['ரேவதி'],
  saroja: ['சரோஜா'],
  valliammal: ['வள்ளியம்மாள்'],
  ponnusamy: ['பொன்னுசாமி'],
  periyasamy: ['பெரியசாமி'],
  marimuthu: ['மாரிமுத்து'],
  thirumalai: ['திருமலை'],
  arul: ['அருள்'],
  manickam: ['மாணிக்கம்'],
  mariappan: ['மாரியப்பன்'],

  // Major TN Districts / Towns
  chennai: ['சென்னை'],
  coimbatore: ['கோயம்புத்தூர்', 'கோவை'],
  kovai: ['கோவை'],
  pollachi: ['பொள்ளாச்சி'],
  madurai: ['மதுரை'],
  thanjavur: ['தஞ்சாவூர்', 'தஞ்சை'],
  trichy: ['திருச்சி', 'திருச்சிராப்பள்ளி'],
  tiruchirappalli: ['திருச்சிராப்பள்ளி'],
  salem: ['சேலம்'],
  erode: ['ஈரோடு'],
  tiruppur: ['திருப்பூர்'],
  tirunelveli: ['திருநெல்வேலி'],
  vellore: ['வேலூர்'],
  dindigul: ['திண்டுக்கல்'],
  karur: ['கரூர்'],
  namakkal: ['நாமக்கல்'],
  cuddalore: ['கடலூர்'],
  villupuram: ['விழுப்புரம்'],
  kancheepuram: ['காஞ்சிபுரம்'],
  chengalpattu: ['செங்கல்பட்டு'],
  krishnagiri: ['கிருஷ்ணகிரி'],
  dharmapuri: ['தருமபுரி'],
  theni: ['தேனி'],
  virudhunagar: ['விருதுநகர்'],
  sivagangai: ['சிவகங்கை'],
  pudukkottai: ['புதுக்கோட்டை'],
  nagapattinam: ['நாகப்பட்டினம்'],
  thoothukudi: ['தூத்துக்குடி'],
  kanyakumari: ['கன்னியாகுமரி'],
  nilgiris: ['நீலகிரி'],
  ooty: ['ஊட்டி'],
};

function matchVowelAt(input: string, idx: number): { token: string; len: number } | null {
  for (const key of VOWEL_KEYS) {
    if (input.startsWith(key, idx)) {
      return { token: key, len: key.length };
    }
  }
  return null;
}

function matchConsonantAt(
  input: string,
  idx: number
): { chars: string[]; len: number } | null {
  const lowerSlice = input.slice(idx).toLowerCase();
  // Exact-case check first for T/D/N/L/R distinctions
  for (const [key, chars] of CONSONANT_TOKENS) {
    if (key === key.toUpperCase() && key !== key.toLowerCase()) {
      if (input.startsWith(key, idx)) {
        return { chars, len: key.length };
      }
    }
  }
  for (const [key, chars] of CONSONANT_TOKENS) {
    if (lowerSlice.startsWith(key.toLowerCase())) {
      return { chars, len: key.length };
    }
  }
  return null;
}

/**
 * Generates up to `maxCandidates` ranked Tamil transliteration candidates for a Roman/Tanglish word.
 */
export function transliterateTanglishWord(rawWord: string, maxCandidates = 5): string[] {
  const trimmed = rawWord.trim();
  if (!trimmed) return [];

  // Preserve pure numbers, survey numbers (e.g. 125/1A), punctuation
  if (/^[0-9/.\-_:#]+$/.test(trimmed)) {
    return [];
  }

  // Extract trailing punctuation so words like "vanakkam," stay smooth
  const punctMatch = trimmed.match(/^([a-zA-Z]+)([^a-zA-Z]*)$/);
  if (!punctMatch) {
    return [];
  }
  const word = punctMatch[1];
  const suffix = punctMatch[2] || '';
  const lower = word.toLowerCase();

  const results: string[] = [];
  const pushUnique = (val: string) => {
    const withSuffix = val + suffix;
    if (withSuffix && !results.includes(withSuffix)) {
      results.push(withSuffix);
    }
  };

  // 1. Dictionary exact match first
  if (TANGLISH_DICTIONARY[lower]) {
    for (const item of TANGLISH_DICTIONARY[lower]) {
      pushUnique(item);
    }
  }

  // 2. Phonetic beam search generating ranked Tamil script forms
  interface BeamState {
    text: string;
    score: number;
  }

  let beams: BeamState[] = [{ text: '', score: 0 }];
  let i = 0;
  const maxBeam = 8;

  while (i < word.length) {
    const cons = matchConsonantAt(word, i);

    // Special contextual adjustments:
    // - Word-initial "n" prefers "ந" (e.g. nilam -> நிலம்), medial/final prefers "ன"/"ண"
    // - Word-final "m" or "n" or "r" or "l" gets pulli naturally
    if (cons) {
      const nextIdx = i + cons.len;
      const vowel = nextIdx < word.length ? matchVowelAt(word, nextIdx) : null;

      let candidateConsonants = [...cons.chars];
      // Contextual preference tuning
      const rawToken = word.slice(i, i + cons.len).toLowerCase();
      if (rawToken === 'n') {
        candidateConsonants = i === 0 ? ['ந', 'ன', 'ண'] : ['ன', 'ண', 'ந'];
      } else if (rawToken === 'l') {
        candidateConsonants = i === 0 ? ['ல', 'ள'] : ['ல', 'ள', 'ழ'];
      } else if (rawToken === 'd') {
        candidateConsonants = i === 0 ? ['த', 'ட'] : ['ட', 'த'];
      } else if (rawToken === 't') {
        candidateConsonants = i === 0 ? ['த', 'ட'] : ['ட', 'த'];
      } else if (rawToken === 's') {
        candidateConsonants = ['ச', 'ஸ'];
      } else if (rawToken === 'ch') {
        candidateConsonants = i === 0 ? ['ச', 'ச்ச'] : ['ச்ச', 'ச'];
      }

      const nextBeams: BeamState[] = [];

      if (vowel) {
        const sign = VOWEL_SIGN[vowel.token] ?? '';
        for (const b of beams) {
          candidateConsonants.forEach((cChar, cIdx) => {
            // If multi-char consonant cluster like "க்க", sign attaches to the last character
            nextBeams.push({
              text: b.text + cChar + sign,
              score: b.score + cIdx * 1.2,
            });
          });
        }
        i = nextIdx + vowel.len;
      } else {
        // Consonant without following vowel -> add pulli (்)
        for (const b of beams) {
          candidateConsonants.forEach((cChar, cIdx) => {
            nextBeams.push({
              text: b.text + cChar + TAMIL_PULLI,
              score: b.score + cIdx * 1.2,
            });
          });
        }
        i = nextIdx;
      }

      beams = nextBeams
        .sort((a, b) => a.score - b.score)
        .filter((b, idx, arr) => arr.findIndex((x) => x.text === b.text) === idx)
        .slice(0, maxBeam);
      continue;
    }

    const vowel = matchVowelAt(word, i);
    if (vowel) {
      const ind = VOWEL_INDEPENDENT[vowel.token] || '';
      const sign = VOWEL_SIGN[vowel.token];
      beams = beams.map((b) => {
        // If previous beam ended with pulli, e.g. shouldn't happen often, attach directly
        if (b.text.endsWith(TAMIL_PULLI) && sign !== undefined) {
          return { text: b.text.slice(0, -1) + sign, score: b.score };
        }
        return { text: b.text + ind, score: b.score };
      });
      i += vowel.len;
      continue;
    }

    // Fallback copy single char
    const ch = word[i];
    beams = beams.map((b) => ({ text: b.text + ch, score: b.score + 5 }));
    i += 1;
  }

  for (const b of beams) {
    pushUnique(b.text);
  }

  return results.slice(0, maxCandidates);
}

/**
 * Given the current input string up to caret, inspects trailing 1-2 words
 * (supporting phrases like "survey number" as well as single words like "vanakkam")
 * and returns the matched token range and ranked Tamil candidates.
 */
export function getTanglishContext(textBeforeCaret: string): {
  replaceStart: number;
  sourceToken: string;
  candidates: string[];
} | null {
  if (!textBeforeCaret) return null;

  // Check 2-word phrase match first (e.g. "survey number")
  const twoWordMatch = textBeforeCaret.match(/([a-zA-Z]+\s+[a-zA-Z]+)$/);
  if (twoWordMatch) {
    const phrase = twoWordMatch[1].toLowerCase().replace(/\s+/g, ' ');
    if (TANGLISH_DICTIONARY[phrase]) {
      return {
        replaceStart: textBeforeCaret.length - twoWordMatch[1].length,
        sourceToken: twoWordMatch[1],
        candidates: TANGLISH_DICTIONARY[phrase].slice(0, 5),
      };
    }
  }

  // Otherwise check the active trailing Roman word
  const wordMatch = textBeforeCaret.match(/([a-zA-Z]+)$/);
  if (!wordMatch) return null;
  const word = wordMatch[1];
  const candidates = transliterateTanglishWord(word, 5);
  if (candidates.length === 0) return null;

  return {
    replaceStart: textBeforeCaret.length - word.length,
    sourceToken: word,
    candidates,
  };
}

/**
 * Convenience converter for full phrases/sentences (used in tests & optional helpers).
 */
export function transliterateTanglishSentence(input: string): string {
  const lowerTrim = input.trim().toLowerCase();
  if (TANGLISH_DICTIONARY[lowerTrim]?.[0]) {
    return TANGLISH_DICTIONARY[lowerTrim][0];
  }
  return input
    .split(/(\s+)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return part;
      const cands = transliterateTanglishWord(part, 1);
      return cands[0] || part;
    })
    .join('');
}

// ---------------------------------------------------------------------------
// Cross-Script Phonetic Search (Tamil <-> English <-> Tanglish)
// ---------------------------------------------------------------------------

const TAMIL_CONSONANT_ROMAN: Record<string, string> = {
  'க': 'k',
  'ங': 'ng',
  'ச': 's',
  'ஞ': 'nj',
  'ட': 't',
  'ண': 'n',
  'த': 'th',
  'ந': 'n',
  'ன': 'n',
  'ப': 'p',
  'ம': 'm',
  'ய': 'y',
  'ர': 'r',
  'ற': 'r',
  'ல': 'l',
  'ள': 'l',
  'ழ': 'zh',
  'வ': 'v',
  'ஜ': 'j',
  'ஷ': 'sh',
  'ஸ': 's',
  'ஹ': 'h',
  'ஃ': 'h',
};

const TAMIL_INDEPENDENT_VOWEL_ROMAN: Record<string, string> = {
  'அ': 'a',
  'ஆ': 'aa',
  'இ': 'i',
  'ஈ': 'ii',
  'உ': 'u',
  'ஊ': 'uu',
  'எ': 'e',
  'ஏ': 'ee',
  'ஐ': 'ai',
  'ஒ': 'o',
  'ஓ': 'oo',
  'ஔ': 'au',
};

const TAMIL_VOWEL_SIGN_ROMAN: Record<string, string> = {
  'ா': 'aa',
  'ி': 'i',
  'ீ': 'ii',
  'ு': 'u',
  'ூ': 'uu',
  'ெ': 'e',
  'ே': 'ee',
  'ை': 'ai',
  'ொ': 'o',
  'ோ': 'oo',
  'ௌ': 'au',
  '்': '',
};

/**
 * Converts Tamil Unicode text into an approximate Roman phonetic string
 * so English/Tanglish queries match Tamil fields and vice versa.
 */
export function tamilToPhoneticRoman(input: string): string {
  if (!input) return '';
  let out = '';
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (TAMIL_INDEPENDENT_VOWEL_ROMAN[ch]) {
      out += TAMIL_INDEPENDENT_VOWEL_ROMAN[ch];
      continue;
    }
    if (TAMIL_CONSONANT_ROMAN[ch]) {
      const next = chars[i + 1];
      const base = TAMIL_CONSONANT_ROMAN[ch];
      if (next && TAMIL_VOWEL_SIGN_ROMAN[next] !== undefined) {
        out += base + TAMIL_VOWEL_SIGN_ROMAN[next];
        i += 1;
      } else {
        out += base + 'a'; // inherent 'a'
      }
      continue;
    }
    if (TAMIL_VOWEL_SIGN_ROMAN[ch] !== undefined) {
      out += TAMIL_VOWEL_SIGN_ROMAN[ch];
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Reduces English, Tanglish, or Tamil-derived phonetic text into a canonical consonant+vowel skeleton.
 * Example:
 *  - "Ramasamy" -> "ramasami"
 *  - "ராமசாமி" -> "ramasami"
 *  - "Selvam" / "செல்வம்" -> "selvam"
 *  - "Kudumbam" / "குடும்பம்" -> "kutumpam"
 */
export function normalizeSearchSkeleton(text: string): string {
  if (!text) return '';
  const roman = tamilToPhoneticRoman(text).toLowerCase();
  return roman
    .replace(/aa/g, 'a')
    .replace(/ee|ii|ea/g, 'i')
    .replace(/oo|uu/g, 'u')
    .replace(/ai|ei/g, 'ay')
    .replace(/au|ou|ow/g, 'av')
    .replace(/ph|bh/g, 'p')
    .replace(/th|dh/g, 't')
    .replace(/sh|ch/g, 's')
    .replace(/zh/g, 'l')
    .replace(/gh|kh/g, 'k')
    .replace(/g/g, 'k')
    .replace(/b/g, 'p')
    .replace(/d/g, 't')
    .replace(/c/g, 's')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Universal cross-script search matcher:
 * Matches across English, Tamil Unicode, and Tanglish query spellings simultaneously.
 */
export function matchesMultilingualSearch(
  query: string,
  ...fields: (string | number | undefined | null)[]
): boolean {
  const qTrim = (query || '').trim();
  if (!qTrim) return true;

  const nonEmptyFields = fields
    .map((f) => (f === undefined || f === null ? '' : String(f).trim()))
    .filter(Boolean);

  if (nonEmptyFields.length === 0) return false;

  const fieldLowers = nonEmptyFields.map((f) => f.toLowerCase());
  const fieldSkeletons = nonEmptyFields.map((f) => normalizeSearchSkeleton(f));
  const combinedRaw = fieldLowers.join(' ');
  const combinedSkeleton = fieldSkeletons.join(' ');

  const tokens = qTrim.split(/\s+/).filter(Boolean);

  return tokens.every((tok) => {
    const tokLower = tok.toLowerCase();
    if (combinedRaw.includes(tokLower)) return true;

    const tokSkel = normalizeSearchSkeleton(tok);
    if (tokSkel.length >= 2 && combinedSkeleton.includes(tokSkel)) {
      return true;
    }

    // Check dictionary aliases (e.g. user types "coimbatore" matching "கோயம்புத்தூர்", or "paddy" matching "நெல்")
    const dictTargets = TANGLISH_DICTIONARY[tokLower];
    if (dictTargets) {
      for (const alias of dictTargets) {
        if (combinedRaw.includes(alias.toLowerCase())) return true;
        const aliasSkel = normalizeSearchSkeleton(alias);
        if (aliasSkel.length >= 2 && combinedSkeleton.includes(aliasSkel)) return true;
      }
    }

    return false;
  });
}

// ---------------------------------------------------------------------------
// Bilingual Name & Dropdown Formatters
// ---------------------------------------------------------------------------

export function formatBilingualName(params: {
  en?: string | null;
  ta?: string | null;
  preference?: NameDisplayPreference;
}): string {
  const en = (params.en || '').trim();
  const ta = (params.ta || '').trim();
  const pref = params.preference || 'both';

  if (!en && !ta) return '—';
  if (pref === 'ta') return ta || en;
  if (pref === 'en') return en || ta;
  if (ta && en) {
    if (ta === en) return en;
    return `${ta} (${en})`;
  }
  return ta || en;
}

export function formatBilingualOption(params: {
  en?: string | null;
  ta?: string | null;
  language: AppLanguage;
  bilingualEnabled?: boolean;
}): string {
  const en = (params.en || '').trim();
  const ta = (params.ta || '').trim();
  const bilingual = params.bilingualEnabled ?? true;

  if (!en && !ta) return '—';
  if (!bilingual) {
    if (params.language === 'ta') return ta || en;
    return en || ta;
  }
  if (!ta) return en;
  if (!en) return ta;
  if (ta === en) return en;

  if (params.language === 'ta') return `${ta} – ${en}`;
  if (params.language === 'tanglish') return `${en} (${ta})`;
  return `${en} – ${ta}`;
}
