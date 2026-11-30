// intents.js -- turn a noisy transcript into one of five intents, or 'UNSURE'.
//
// Design: assume one word in three is misheard, so nothing is matched exactly.
// Both the transcript and every variant are reduced to a rough PHONETIC KEY (see
// phoneticKey) so Tamil script and romanised spellings land in the same space, then
// compared token by token with Damerau-Levenshtein distance.

export const INTENTS = ['electricity', 'gas', 'recharge', 'balance', 'family'];

// Variants per intent: strings, or [string, weight] for words that are weak evidence
// on their own (a bare "bill" or "booking" could belong to more than one task).
const VARIANTS = {
  electricity: [
    'karandu', 'karant', 'karandhu', 'current', 'current bill', 'EB', 'ee bee', 'light bill',
    'lightu', 'minsaaram', 'minsaram', 'power bill', 'bill kattanum', 'eb bill',
    ['bill', 0.85], ['bil', 0.85],
    // 'விளக்கு' (lamp) is weak on its own: it collapses close to "irukku",
    // the commonest verb in the language, and was pulling balance -> electricity.
    'கரண்ட்', 'கரன்ட்', 'கரண்டு', 'மின்சாரம்', ['விளக்கு', 0.85], 'ஈபி', 'இபி', ['பில்', 0.85],
  ],
  gas: [
    'gas', 'gaas', 'silinder', 'cylinder', 'sylinder', 'silendar', 'cilinder', 'gas booking',
    // No bare 'booking': on its own it collided with 'balans' and sent
    // "book pannanum" to the balance screen. 'gas booking' still matches.
    'சிலிண்டர்', 'சிலிண்டரு', 'காஸ்', 'கேஸ்',
  ],
  recharge: [
    'recharge', 'richarge', 'rechaarj', 'recharj', 'ricarj', 'mobile', 'phone money', 'talktime',
    'top up',
    'ரீசார்ஜ்', 'ரிசார்ஜ்', 'மொபைல்', 'டாக்டைம்',
  ],
  balance: [
    'balance', 'balens', 'balans', 'baaki', 'baki', 'how much', 'enna irukku', 'meethi', 'miti',
    ['account', 0.85],
    'பேலன்ஸ்', 'பாக்கி', 'மீதி', ['அக்கவுண்ட்', 0.85],
  ],
  family: [
    // 'pillai' is weak evidence on purpose: after the phonetic collapse it
    // sits one edit from 'bil', so a clear "bill" must not become "call my son".
    'peran', 'ponnu', 'magan', 'magal', ['pillai', 0.8], 'pillaingha', 'call pannu', 'phone pannu',
    'payyan', 'kudumbam', 'family', 'pethi',
    'பேரன்', 'பொண்ணு', 'மகன்', 'மகள்', 'பையன்', 'பிள்ளை', 'குடும்பம்', 'பேத்தி',
  ],
};

// When the first guess is rejected ("not that?"), the most plausible alternative.
// Pairs reflect confusion in speech and in task: the two household bills sit together,
// and recharge / balance are both "phone-money" requests.
const NEXT = {
  electricity: 'gas',
  gas: 'electricity',
  recharge: 'balance',
  balance: 'recharge',
  family: 'recharge',
};

export function nextLikely(intent) {
  return NEXT[intent] || 'electricity';
}

// ---------------------------------------------------------------- Tamil -> roman
// Minimal transliteration of Tamil script, just enough to compare with roman variants.
const T_VOWEL = { 'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ii', 'உ': 'u', 'ஊ': 'uu', 'எ': 'e',
  'ஏ': 'ee', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au' };
const T_SIGN = { 'ா': 'aa', 'ி': 'i', 'ீ': 'ii', 'ு': 'u', 'ூ': 'uu', 'ெ': 'e', 'ே': 'ee',
  'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au' };
// zh/L/l all sound close to "l" to an ASR; ற and ர both come out as "r"; ண ன ந as "n".
const T_CONS = { 'க': 'k', 'ங': 'ng', 'ச': 'ch', 'ஞ': 'ny', 'ட': 't', 'ண': 'n', 'த': 'th',
  'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r', 'ல': 'l', 'வ': 'v', 'ழ': 'l', 'ள': 'l',
  'ற': 'r', 'ன': 'n', 'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h' };
const PULLI = '்';

function tamilToRoman(s) {
  let out = '';
  const ch = Array.from(s);
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (T_CONS[c]) {
      const n = ch[i + 1];
      if (n === PULLI) { out += T_CONS[c]; i++; }          // pulli: bare consonant
      else if (T_SIGN[n]) { out += T_CONS[c] + T_SIGN[n]; i++; }
      else out += T_CONS[c] + 'a';                          // inherent vowel
    } else if (T_VOWEL[c]) out += T_VOWEL[c];
    else if (c !== PULLI && !T_SIGN[c]) out += c;           // latin letters, digits pass through
  }
  return out;
}

// ------------------------------------------------------------ phonetic key
// Collapse the distinctions Tamil speakers (and Tamil ASR) do not reliably make:
//   voiced/unvoiced pairs (k/g, t/d, p/b, s/ch/j), long/short vowels, e/i and o/u
//   drift, doubled consonants, th/dh, w/v, and the silent h of aspirates.
function phoneticKey(s) {
  let t = s.toLowerCase();
  t = t.replace(/zh/g, 'l').replace(/sh|ch/g, 's')
    .replace(/[tdkgpb]h/g, (m) => ({ t: 't', d: 't', k: 'k', g: 'k', p: 'p', b: 'p' })[m[0]])
    .replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/g(?=e)/g, 's')                 // "recharge" ends like "-rj"
    .replace(/x/g, 'ks').replace(/q/g, 'k').replace(/w/g, 'v').replace(/f/g, 'p')
    .replace(/z/g, 's').replace(/j/g, 's')
    .replace(/g/g, 'k').replace(/d/g, 't').replace(/b/g, 'p');
  t = t.replace(/ai|au/g, 'a').replace(/ou/g, 'u')
    .replace(/aa+/g, 'a').replace(/ee+|ii+/g, 'i').replace(/oo+|uu+/g, 'u')
    .replace(/e/g, 'i').replace(/o/g, 'u');
  t = t.replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');
  return t;
}

// ------------------------------------------------------------ normalisation
// Suffixes are tried as an ALTERNATIVE reading of the token, never a replacement:
// stripping the ending from பில் would destroy it, so both forms are scored.
const TA_SUFFIX = ['ுக்கு', 'க்கு', 'ிலே', 'ில்', 'ில', 'ோட', 'ைய', 'ை', 'ல', 'ும்'];
const RO_SUFFIX = ['ukku', 'kku', 'ila', 'ile', 'oda', 'ode', 'ku', 'la', 'le', 'ai'];

// ------------------------------------------------------------ function words
// Words that appear in almost every request and carry no intent at all. They
// were the single biggest source of CONFIDENT WRONG answers: "pannanum" ("need
// to do") lands one edit from "balans", so "book pannanum" and "recharge
// pannanum" both scored balance at 0.67 and started the wrong task.
//
// Dropping them costs nothing - no intent is identified by them - and it is
// safer than raising the floor, which would only trade wrong answers for
// UNSURE on the clear utterances too.
const STOPWORDS = [
  'pannanum', 'pannanom', 'panna', 'pannu', 'pannunga', 'panren',
  'venum', 'vendum', 'veenum', 'vanum',
  'pesanum', 'pesa', 'pesunga',
  'book', 'booking',
  'podanum', 'podu', 'podunga',
  'sollunga', 'sollu', 'kudunga', 'kudu',
  'naan', 'enakku', 'konjam', 'kastam',
  'பண்ணணும்', 'பண்ணு', 'பண்ணுங்க', 'வேணும்', 'வேண்டும்',
  'பேசணும்', 'போடுங்க', 'சொல்லுங்க', 'நான்', 'எனக்கு', 'கொஞ்சம்',
];

function tokenise(text) {
  const clean = String(text || '').normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  return clean ? clean.split(' ') : [];
}

function stripSuffix(tok) {
  const isTamil = /[஀-௿]/.test(tok);
  const list = isTamil ? TA_SUFFIX : RO_SUFFIX;
  const min = isTamil ? 3 : 4;
  for (const suf of list) {
    if (tok.endsWith(suf) && tok.length - suf.length >= min) return tok.slice(0, -suf.length);
  }
  return tok;
}

// Built once, in the same phonetic space the transcript is reduced to, so a
// spelling variant of a function word is dropped just as reliably.
//
// Both readings of each stopword go in. The transcript is scored as heard AND
// with suffixes stripped, and the stripped form has a different key - without
// it here, "பண்ணணும்" survives as "panana" and goes on matching "balans".
const STOP_KEYS = new Set();
for (const word of STOPWORDS) {
  STOP_KEYS.add(phoneticKey(tamilToRoman(word)));
  STOP_KEYS.add(phoneticKey(tamilToRoman(stripSuffix(word))));
}

/**
 * Is this token a function word, allowing for it being misheard?
 *
 * Exact matching is not enough: a corrupted "pannanum" ("pannanui") escapes
 * the set and still scores 0.71 against "balance". The transcript is matched
 * fuzzily everywhere else, so the filter has to be fuzzy too, on the same
 * length-scaled edit budget.
 */
function isStopword(key) {
  if (STOP_KEYS.has(key)) return true;
  if (key.length < 5) return false; // too short to corrupt safely
  const limit = allowedEdits(key.length);
  if (limit < 1) return false;
  for (const stop of STOP_KEYS) {
    if (Math.abs(stop.length - key.length) > limit) continue;
    if (editDistance(key, stop) <= limit) return true;
  }
  return false;
}

// Token keys for two readings of the transcript: as heard, and with suffixes
// stripped. Function words are removed from both; if that empties the
// sequence he said nothing but filler, and UNSURE is the correct answer.
function keySequences(text) {
  const toks = tokenise(text);
  const drop = (keys) => keys.filter((k) => k && !isStopword(k));
  const asHeard = drop(toks.map((t) => phoneticKey(tamilToRoman(t))));
  const stripped = drop(toks.map((t) => phoneticKey(tamilToRoman(stripSuffix(t)))));
  return [asHeard, stripped];
}

// -------------------------------------------------- Damerau-Levenshtein (OSA)
function editDistance(a, b) {
  const n = a.length, m = b.length;
  if (!n) return m;
  if (!m) return n;
  const d = [];
  for (let i = 0; i <= n; i++) { d.push(new Array(m + 1).fill(0)); d[i][0] = i; }
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);   // swapped neighbours
      }
    }
  }
  return d[n][m];
}

// Allowed edits grow with word length: short words must be exact (a 3-letter key with
// one slip matches far too much), longer words tolerate about a third being wrong.
function allowedEdits(len) {
  if (len <= 3) return 0;
  return Math.min(3, Math.floor(len * 0.34));
}

// ----------------------------------------------------------- variant table
const TABLE = [];
for (const intent of INTENTS) {
  for (const v of VARIANTS[intent]) {
    const [raw, weight] = Array.isArray(v) ? v : [v, 1];
    const words = tokenise(raw).map((w) => phoneticKey(tamilToRoman(w)));
    const joined = words.join('');
    if (joined) TABLE.push({ intent, raw, weight, size: words.length, joined });
  }
}

// Below this a match is rejected. 0.66 admits one slip in a 4-letter word or two in a
// 6-letter word, but not the accidental near-collisions of unrelated sentences.
const FLOOR = 0.66;

// Minimum gap between the best intent and the next best. Below this the
// transcript does not distinguish them and we ask again instead of guessing.
const MARGIN = 0.1;

// Best score for one variant against a key sequence, trying windows of 1..size tokens
// joined without spaces (so "ee bee" matches the single token "eb" and vice versa).
function scoreVariant(entry, seq) {
  let best = 0;
  const len = entry.joined.length;
  const limit = allowedEdits(len);
  for (let w = 1; w <= Math.min(entry.size, seq.length); w++) {
    for (let i = 0; i + w <= seq.length; i++) {
      const cand = seq.slice(i, i + w).join('');
      if (!cand || Math.abs(cand.length - len) > limit) continue;
      const d = editDistance(cand, entry.joined);
      if (d > limit) continue;
      const sim = 1 - d / Math.max(cand.length, len);
      if (sim > best) best = sim;
    }
  }
  return best * entry.weight;
}

export function classify(transcript) {
  const seqs = keySequences(transcript);
  const per = {};                        // intent -> {score, matched, hits}
  for (const intent of INTENTS) per[intent] = { score: 0, matched: null, hits: 0 };

  for (const entry of TABLE) {
    let s = 0;
    for (const seq of seqs) s = Math.max(s, scoreVariant(entry, seq));
    if (s <= 0) continue;
    const p = per[entry.intent];
    p.hits++;
    if (s > p.score) { p.score = s; p.matched = entry.raw; }
  }

  // Corroboration: several different variants hitting the same intent ("karandu bil")
  // nudges it up, which also breaks ties between intents sharing a weak word.
  const ranked = [];
  for (const intent of INTENTS) {
    const p = per[intent];
    if (!p.matched) continue;
    ranked.push({
      intent,
      score: Math.min(1, p.score + 0.04 * (p.hits - 1)),
      matched: p.matched,
    });
  }
  if (!ranked.length) return { intent: 'UNSURE', score: 0, matched: null };
  ranked.sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const runnerUp = ranked[1];
  const score = Math.round(top.score * 100) / 100;

  if (top.score < FLOOR) return { intent: 'UNSURE', score, matched: top.matched };

  // Margin. Two intents scoring within a hair of each other means the evidence
  // does not separate them, whatever the absolute number says. Asking him again
  // costs five seconds; starting the wrong task costs the whole interaction and
  // his confidence in the thing. UNSURE is the cheap error, so prefer it.
  if (runnerUp && top.score - runnerUp.score < MARGIN) {
    return { intent: 'UNSURE', score, matched: top.matched };
  }
  return { intent: top.intent, score, matched: top.matched };
}
