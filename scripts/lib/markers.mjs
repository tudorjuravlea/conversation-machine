// markers.mjs — the closed, claim-scoped marker lists of a text profile (SPEC 31.2; D-106). Built by PLAN step 43.
// Pure; it imports only text.mjs, which the runtime copies with it (generate.mjs), so the wire guard (31.1 A7), G0
// (CM-FACT-006, 007), G2 (CM-GROUND-015 to 017, 019), capture (repairs.mjs) and `cm profile-check` share one matcher.
//
// A marker is a literal phrase of the profile's `markers.<class>` list, matched on the match fold at word boundaries,
// never a regular expression (6.3). Lists are used only inside a claim window or between two figures, never as a
// general hedge detector.
//
//   MARKER_CLASSES                       the six list names of profile.markers
//   markersIn(text, lang, cls, window)   -> [{ phrase, start, end }] the markers of class `cls` in `text` (inside
//                                           `window` { start, end } when given), in text order; `phrase` is the list
//                                           entry, start/end are offsets in `text` as written. Throws on an unknown
//                                           class; a profile without the class has none.
//   claimWindow(text, figure, cls, lang) -> { start, end } | null: the claim window of 31.1 A4 for a figure
//                                           { start, end } of `text`: for `approximators` the 3 word tokens before
//                                           and the 2 after it inside its sentence (fewer at the sentence's edge); for
//                                           `hedges`, `evidentials` and `boosters` its sentence. `corrections` and
//                                           `predicates` have none (null): they are judged between two figures (31.1 A2).
//   quotedSpans(text, lang)              -> [{ open, close, start, end, inner }] spans between a pair of the profile's
//                                           `quotes` (CM-GROUND-019); start/end include the marks, `inner` is the text
//                                           between them. An open mark with no close after it is no quote.
//   stopWords(lang)                      -> string[] the profile's stopWords (discovery only, 31.8).
// `lang` names a built-in or registered external profile, or is a profile object (so `cm profile-check` judges a
// profile before any lock registers it). An unknown language has no markers, quotes or stop words.
//
// The match fold here is the one of text.mjs (NFKC, format characters removed, case and diacritics folded, runs of
// white space collapsed) plus typographic apostrophes folded to "'", computed code point by code point so every match
// maps back to the text as written.
import { loadProfile, prepare, foldChar, findPhrase, sentences, tokenSpans } from './text.mjs';

export const MARKER_CLASSES = Object.freeze(['hedges', 'approximators', 'evidentials', 'boosters', 'corrections', 'predicates']);

const APOSTROPHES = /[‘’ʼ′]/g;
const WORD = /[\p{L}\p{N}\p{M}]+/gu;

const profileOf = (lang) => (lang && typeof lang === 'object' ? lang : loadProfile(lang));

/** The marker fold of `text`, with each folded character's source span [from, to) in `text`. */
function foldMapped(text) {
  const s = String(text);
  let out = '';
  const from = [];
  const to = [];
  let i = 0;
  let space = false;
  for (const ch of s) {
    const f = [...prepare(ch)].map(foldChar).join('').replace(APOSTROPHES, "'");
    for (const c of f) {
      if (/\s/u.test(c)) {
        if (space || out.length === 0) continue;
        space = true;
        out += ' ';
      } else {
        space = false;
        out += c;
      }
      from.push(i);
      to.push(i + ch.length);
    }
    i += ch.length;
  }
  return { s: out, from, to };
}

const foldList = (phrase) => foldMapped(phrase).s.trim();

export function markersIn(text, lang, cls, window = null) {
  if (!MARKER_CLASSES.includes(cls)) throw new Error(`unknown marker class ${cls}; the classes are ${MARKER_CLASSES.join(', ')}`);
  const list = profileOf(lang)?.markers?.[cls] ?? [];
  if (!list.length) return [];
  const { s, from, to } = foldMapped(text);
  const out = [];
  for (const phrase of list) {
    const needle = foldList(phrase);
    for (const at of findPhrase(s, needle)) {
      const start = from[at];
      const end = to[at + needle.length - 1];
      if (window && (start < window.start || end > window.end)) continue;
      out.push({ phrase, start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

/** The sentence span of `text` holding offset `at`, never split inside a figure or a link. */
function sentenceAt(text, at, profile) {
  const ss = sentences(text, profile, { protect: tokenSpans(text, profile) });
  return ss.find((x) => at >= x.start && at < x.end) ?? ss.find((x) => at <= x.end) ?? { start: 0, end: String(text).length };
}

export function claimWindow(text, figure, cls, lang) {
  if (!MARKER_CLASSES.includes(cls)) throw new Error(`unknown marker class ${cls}`);
  if (cls === 'corrections' || cls === 'predicates') return null;
  const profile = profileOf(lang);
  if (!profile) return null;
  const sent = sentenceAt(text, figure.start, profile);
  if (cls !== 'approximators') return { start: sent.start, end: sent.end };
  const words = [...String(text).slice(sent.start, sent.end).matchAll(WORD)].map((m) => ({ start: sent.start + m.index, end: sent.start + m.index + m[0].length }));
  const before = words.filter((w) => w.end <= figure.start).slice(-3);
  const after = words.filter((w) => w.start >= figure.end).slice(0, 2);
  return { start: before.length ? before[0].start : figure.start, end: after.length ? after[after.length - 1].end : figure.end };
}

export function quotedSpans(text, lang) {
  const pairs = profileOf(lang)?.quotes ?? [];
  const s = String(text);
  const out = [];
  let i = 0;
  while (i < s.length) {
    let hit = null;
    for (const [open, close] of pairs) {
      if (!s.startsWith(open, i)) continue;
      const end = s.indexOf(close, i + open.length);
      if (end >= 0 && (!hit || end < hit.closeAt)) hit = { open, close, closeAt: end };
    }
    if (!hit) { i += 1; continue; }
    // An empty pair is a doubled mark (`""…""`): skip the opening mark alone, so the real quotation pairs (1.8.1, E6-15).
    if (!s.slice(i + hit.open.length, hit.closeAt).trim()) { i += hit.open.length; continue; }
    const start = i;
    const stop = hit.closeAt + hit.close.length;
    out.push({ open: hit.open, close: hit.close, start, end: stop, inner: s.slice(start + hit.open.length, hit.closeAt) });
    i = stop;
  }
  return out;
}

export function stopWords(lang) {
  return [...(profileOf(lang)?.stopWords ?? [])];
}
