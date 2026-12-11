// text.mjs — shared text processing for capture, G0, G2, G3 and the runtime (SPEC 13.2).
//
// Pure and locale-free: NFC/NFKC, String#toLowerCase (Unicode default case mapping, never a locale),
// no Intl, no localeCompare. Digit values come from profiles/digits.json, never from the runtime.
//
//   loadProfile(lang)            the text profile of a language: the one built-in (en) or a registered external one
//   setExternalProfiles(map)     register the validated external profiles of the lock being judged (13.6)
//   detectLanguage(text, inForce, lock, getProfile?)  the reply language under match_user (13.5)
//   prepare(text)                NFKC, Cf removed, every \p{Nd} digit mapped to ASCII through the pinned table
//   foldWithMap(prepared)        per-code-point fold (diacritics removed, lower case) and an index map back
//   matchFold(text, folds)       the match fold: NFKC, Cf removed, case fold, diacritics removed, display fold
//   displayFold(text, folds)     the language's style folds, then whitespace collapse and no space before , . ? ; :
//   stripEmoji(text)             removes emoji (the `emoji: strip` rule)
//   findPhrase(hay, needle)      start offsets of needle in hay between Unicode word boundaries
//   containsPhrase(text, phrase, folds)   both sides match-folded, then findPhrase
//   sentences(text, profile, { protect })  sentence spans; splits only before whitespace or end of text,
//                                 never inside an abbreviation or a protected span
//   isQuestion / countQuestions / lastIsQuestion
//   countWords(text, profile)    runs of letters, digits and marks; a figure, URL or e-mail is one word
//   scriptViolations(text, profile)  letters outside the profile's scripts and non-ASCII digits
import { extractFigures } from './figures.mjs';
import { findLinks } from './links.mjs';
import { displayFold, stripEmoji } from './fold.mjs';

export { displayFold, stripEmoji };

// Static JSON imports, not file reads, so the runtime's bundler ships the profiles with the copied module (SPEC 11.1:
// the runtime and the gates run the same code and the same profiles).
import enProfile from './profiles/en.json' with { type: 'json' };
import digitTable from './profiles/digits.json' with { type: 'json' };

// One built-in profile (D-091, SPEC 13.6): every other language is an external profile under meta.profiles_path.
const BUILT_IN = { en: enProfile };
export const BUILT_IN_LANGUAGES = Object.freeze(['en']);
const profileCache = new Map();
const external = new Map();

/** The built-in profile of a language, or null. */
export function loadBuiltInProfile(lang) {
  if (typeof lang !== 'string' || !BUILT_IN_LANGUAGES.includes(lang)) return null;
  if (profileCache.has(lang)) return profileCache.get(lang);
  const p = structuredClone(BUILT_IN[lang]) ?? null;
  profileCache.set(lang, p);
  return p;
}

/** The text profile of a language: a built-in one, or an external one the loaded lock declared (SPEC 13.6). */
export function loadProfile(lang) {
  if (typeof lang !== 'string' || !/^[a-z]{2,3}$/.test(lang)) return null;
  return loadBuiltInProfile(lang) ?? external.get(lang) ?? null;
}

/**
 * Register the external profiles of the lock being judged (scripts/lib/profiles.mjs loadExternalProfiles, after
 * validation). A built-in language can never be registered. Replaces every earlier registration, so one process
 * never judges a lock with another lock's profiles.
 */
export function setExternalProfiles(map) {
  external.clear();
  for (const [lang, p] of map ?? []) if (!BUILT_IN_LANGUAGES.includes(lang)) external.set(lang, p);
}

const DIGIT_RANGES = digitTable.ranges;

export function digitValue(cp) {
  for (const [a, b] of DIGIT_RANGES) if (cp >= a && cp <= b) return cp - a;
  return -1;
}

export function prepare(text) {
  const s = String(text).normalize('NFKC').replace(/\p{Cf}/gu, '');
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp > 0x7f && /\p{Nd}/u.test(ch)) {
      const v = digitValue(cp);
      out += v >= 0 ? String(v) : ch;
    } else out += ch;
  }
  return out;
}

export function foldChar(ch) {
  return ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

export function foldWithMap(prepared) {
  let s = '';
  const map = [];
  let i = 0;
  for (const ch of prepared) {
    const f = foldChar(ch);
    for (let k = 0; k < f.length; k++) map.push(i);
    s += f;
    i += ch.length;
  }
  map.push(i);
  return { s, map };
}

/** The fold every phrase list uses: prepared, then folded code point by code point, whitespace collapsed. */
export function foldPhrase(text) {
  return foldWithMap(prepare(text)).s.replace(/\s+/g, ' ').trim();
}


export function matchFold(text, folds = []) {
  let s = String(text).normalize('NFKC').replace(/\p{Cf}/gu, '');
  s = s.toLowerCase();
  s = s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
  s = displayFold(s, folds);
  return s.replace(/\s+/g, ' ').trim();
}

/** The match fold without its diacritic step: NFKC, format characters removed, lower case, the display folds, white space
 * collapsed (D-153: a collision that holds under matchFold and not here is fold-only). */
export function exactFold(text, folds = []) {
  const s = String(text).normalize('NFKC').replace(/\p{Cf}/gu, '').toLowerCase();
  return displayFold(s, folds).replace(/\s+/g, ' ').trim();
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findPhrase(hay, needle) {
  if (!needle) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${escapeRe(needle)}(?![\\p{L}\\p{N}\\p{M}])`, 'gu');
  return [...hay.matchAll(re)].map((m) => m.index);
}

/** A phrase occurrence at `i` of folded `f` that a baseline negation stands right before (white space only between). */
export function negatedAt(f, i, negs) {
  const head = f.slice(0, i);
  const before = head.replace(/\s+$/u, '');
  if (!i || before.length === head.length) return false;
  return negs.some((n) => before.endsWith(n) && !/[\p{L}\p{N}\p{M}]/u.test(before[before.length - n.length - 1] ?? ' '));
}

/**
 * The first self-claim of `claims` the text makes (D-322), or undefined. An occurrence right after one of the profile's
 * baseline negations (`completionNegations`: "nu", "not", "never", "if", "when"…) is no claim: "nu sunt mentor" denies
 * what "sunt mentor" claims. A claim phrase that holds its own negation ("i'm not a bot") still counts as written.
 */
export function selfClaimIn(text, claims, lang, folds = []) {
  const profile = loadProfile(lang);
  const negs = (profile?.baseline?.completionNegations ?? []).map((n) => matchFold(n, folds)).filter(Boolean);
  const f = matchFold(String(text ?? ''), folds);
  return claims.find((c) => { const p = matchFold(c, folds); return p && findPhrase(f, p).some((i) => !negatedAt(f, i, negs)); });
}

export function containsPhrase(text, phrase, folds = []) {
  return findPhrase(matchFold(text, folds), matchFold(phrase, folds)).length > 0;
}

function abbreviationSpans(text, profile) {
  const lower = text.toLowerCase();
  const spans = [];
  for (const a of profile.abbreviations ?? []) {
    let from = 0;
    for (;;) {
      const at = lower.indexOf(a, from);
      if (at < 0) break;
      const before = at === 0 ? '' : lower[at - 1];
      if (!/[\p{L}\p{N}]/u.test(before)) spans.push([at, at + a.length]);
      from = at + 1;
    }
  }
  return spans;
}

export function sentences(text, profile, { protect = [] } = {}) {
  const s = String(text);
  const guarded = new Uint8Array(s.length + 1);
  for (const [a, b] of [...protect, ...abbreviationSpans(s, profile)]) for (let k = a; k < b; k++) guarded[k] = 1;
  const terms = new Set(profile.terminators);
  const closers = new Set(profile.closers ?? []);
  const out = [];
  let start = 0;
  const push = (end) => {
    const raw = s.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    if (t) out.push({ text: t, start: start + lead, end: start + lead + t.length });
    start = end;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\n' || c === '\r') { push(i); continue; }
    if (!terms.has(c) || guarded[i]) continue;
    let j = i + 1;
    while (j < s.length && (terms.has(s[j]) || closers.has(s[j]))) j++;
    if (j >= s.length || /\s/.test(s[j])) { push(j); i = j - 1; }
  }
  push(s.length);
  return out;
}

export function isQuestion(sentence, profile) {
  const t = sentence.trim();
  return t.length > 0 && profile.questionMarks.includes(t[t.length - 1]);
}

/** Spans of figures and links, so a sentence never splits inside one. */
export function tokenSpans(text, profile) {
  const p = prepare(text);
  if (p.length !== String(text).length) return [];
  const spans = findLinks(p, profile).map((l) => [l.start, l.end]);
  const ex = extractFigures(p, { profile });
  for (const f of ex.figures) spans.push([ex.map[f.start], ex.map[f.end]]);
  return spans;
}

export function countQuestions(text, profile) {
  return sentences(text, profile, { protect: tokenSpans(text, profile) }).filter((x) => isQuestion(x.text, profile)).length;
}

export function lastIsQuestion(text, profile) {
  const ss = sentences(text, profile, { protect: tokenSpans(text, profile) });
  return ss.length > 0 && isQuestion(ss[ss.length - 1].text, profile);
}

export function countWords(text, profile) {
  const p = prepare(text);
  const spans = findLinks(p, profile).map((l) => [l.start, l.end]);
  const ex = extractFigures(p, { profile });
  for (const f of ex.figures) spans.push([ex.map[f.start], ex.map[f.end]]);
  spans.sort((a, b) => a[0] - b[0]);
  let rest = '';
  let at = 0;
  for (const [a, b] of spans) {
    if (a < at) continue;
    rest += p.slice(at, a) + ' W ';
    at = b;
  }
  rest += p.slice(at);
  return (rest.replace(/\p{P}/gu, '').match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).length;
}

export function scriptViolations(text, profile) {
  const s = String(text).normalize('NFKC');
  const scripts = profile.scripts.map((x) => new RegExp(`\\p{Script=${x}}`, 'u'));
  const out = [];
  let i = 0;
  for (const ch of s) {
    if (/\p{L}/u.test(ch) && !scripts.some((re) => re.test(ch))) out.push({ char: ch, index: i, kind: 'letter' });
    else if (/\p{Nd}/u.test(ch) && !/[0-9]/.test(ch)) out.push({ char: ch, index: i, kind: 'digit' });
    i += ch.length;
  }
  return out;
}

const PLACEHOLDER = /\[[a-z][a-z0-9_.-]*#\d+\]/gu;

/**
 * The language of a user message (SPEC 13.5): pure, no model, no statistics, no host locale.
 *   1. clean: placeholders, URLs, e-mail addresses, figures and `terms` removed, match fold applied;
 *   2. scripts: the candidates are the languages of meta.languages whose profile allows every script seen;
 *      no letter or no candidate gives `inForce`, one candidate wins;
 *   3. cue words: per candidate, the word tokens that are its cue words (profile `cueWords` plus
 *      language_policy.cues) and no other candidate's; the highest count wins when it is at least 1 and strictly
 *      higher than every other candidate's;
 *   4. otherwise `inForce`.
 */
export function detectLanguage(text, inForce, lock, getProfile = loadProfile) {
  const langs = lock?.meta?.languages ?? [];
  const forced = getProfile(inForce);
  let s = String(text ?? '').replace(PLACEHOLDER, ' ');
  if (forced) {
    let p = prepare(s);
    for (const l of findLinks(p, forced)) p = p.slice(0, l.start) + ' '.repeat(l.end - l.start) + p.slice(l.end);
    const ex = extractFigures(p, { profile: forced });
    s = p;
    for (const f of [...ex.figures].reverse()) { const a = ex.map[f.start]; const b = ex.map[f.end]; s = s.slice(0, a) + ' '.repeat(b - a) + s.slice(b); }
  }
  let f = matchFold(s);
  for (const t of (lock?.terms ?? []).flatMap((x) => Object.values(x.text ?? {}).flat())) {
    const n = matchFold(t);
    if (n) for (const at of findPhrase(f, n).reverse()) f = f.slice(0, at) + ' '.repeat(n.length) + f.slice(at + n.length);
  }
  const letters = [...f].filter((ch) => /\p{L}/u.test(ch));
  if (!letters.length) return inForce;
  const cands = langs.filter((l) => {
    const pr = getProfile(l);
    if (!pr) return false;
    const res = pr.scripts.map((x) => new RegExp(`\\p{Script=${x}}`, 'u'));
    return letters.every((ch) => res.some((re) => re.test(ch)));
  });
  if (!cands.length) return inForce;
  if (cands.length === 1) return cands[0];
  const words = f.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? [];
  const cueSet = new Map(cands.map((l) => [l, new Set([...(getProfile(l).cueWords ?? []), ...(lock?.meta?.language_policy?.cues?.[l] ?? [])].map((w) => matchFold(w)))]));
  const counts = cands.map((l) => [l, words.filter((w) => cueSet.get(l).has(w) && cands.every((o) => o === l || !cueSet.get(o).has(w))).length]);
  counts.sort((a, b) => b[1] - a[1]);
  if (counts[0][1] >= 1 && counts[0][1] > counts[1][1]) return counts[0][0];
  return inForce;
}
