// repairs.mjs — self-correction inside one candidate (SPEC 31.1 A2, SR-1; D-103). Built by PLAN step 52. Pure; it
// imports only the engine's text modules (text.mjs, figures.mjs, markers.mjs); shared by capture
// (capture/repairs.json, `repaired: true` in candidates.json) and G0 (CM-FACT-004, 005), which never trusts the capture
// file and re-runs this on the hashed snapshot. The runtime copies it (generate.mjs).
//
//   findRepairs(candidate, lang, { terms, allow }?) -> [{ earlier: { kind, canonical, text, start, end },
//                                                         later: { kind, canonical, text, start, end }, marker, ambiguous }]
//     `candidate` is one extracted candidate's text (a sentence, list item or table row, 7.3). For each figure, the next
//     figure of the same kind after it is a repair of it when
//       - a correction marker of the language (31.2 `markers.corrections`, the match fold, word boundaries) lies wholly
//         between them, and at most 4 word tokens separate them, the marker included; a one-word marker counts only
//         when it stands alone, before punctuation or the later figure ("no deposit" is no marker, 1.8.1), and a marker
//         inside a strike-through never counts; or
//       - the earlier figure is written strike-through (`~~20.00 EUR~~ 25.00 EUR`; the HTML converter keeps <del> and
//         <s> as `~~`; raw `<del>`/`<s>` tags count too, 1.8.1), the later one is not, and at most 4 word tokens separate the closing `~~` from it (marker `~~`).
//     Not a repair: a range or an alternative (no marker between), two kinds, a longer gap, or an earlier figure that is
//     negated, i.e. written right after (white space only) a phrase of the profile's `baseline.completionNegations` or a
//     correction marker ("no 20 EUR fee, sorry, 25 EUR"), unless that figure is itself the later figure of a repair.
//     A predicate of `markers.predicates` between the two figures makes the repair `ambiguous` (the owner decides,
//     CM-FACT-005; it marks nothing). `start`/`end` are offsets in the candidate after `prepare` (NFKC, format characters
//     removed: the same offsets as written for text without them); `text` is the figure as written there.
//   markRepairs(candidate, lang, opts?) -> the candidate's figures [{ kind, canonical, raw, start, end, repaired? }] in
//     text order, `repaired: true` on the earlier figure of every repair that is not ambiguous.
// `lang` names a built-in or registered external profile, or is a profile object; an unknown language finds nothing.
import { loadProfile, prepare, findPhrase } from './text.mjs';
import { extractFigures } from './figures.mjs';
import { markersIn } from './markers.mjs';

const WORD = /[\p{L}\p{N}\p{M}]+/gu;
const MAX_GAP = 4;
// Strike-through as the HTML converter writes it (`~~`), or raw <del>/<s> left in Markdown (M6-EVAL E6-23).
const STRIKE = /~~([^~]+?)~~|<(del|s)>(.+?)<\/\2>/g;

const profileOf = (lang) => (lang && typeof lang === 'object' ? lang : loadProfile(lang));
const words = (s) => (s.match(WORD) ?? []).length;

/** The candidate's figures with offsets in the prepared text, in text order. */
function figuresOf(P, profile, { terms = [], allow = null } = {}) {
  const ex = extractFigures(P, { profile, terms, allow });
  return ex.figures.map((f) => ({ kind: f.kind, canonical: f.canonical, raw: f.raw, start: ex.map[f.start], end: ex.map[f.end] }));
}

/** True when the text just before `at` (white space only between) ends with one of `phrases`, on the match fold. */
function rightAfter(P, at, phrases) {
  const before = P.slice(0, at).replace(/\s+$/u, '');
  if (before.length === P.slice(0, at).length) return false;
  for (const ph of phrases) {
    for (const i of findPhrase(before.toLowerCase(), String(ph).toLowerCase())) if (i + String(ph).length === before.length) return true;
  }
  return false;
}

/** After a marker ending at `end`: white space, then punctuation or the later figure at `next`. */
function standsAlone(P, end, next) {
  const rest = P.slice(end).replace(/^\s+/u, '');
  return end + (P.slice(end).length - rest.length) === next || /^[\p{P}\p{S}]/u.test(rest);
}

export function findRepairs(candidate, lang, opts = {}) {
  const profile = profileOf(lang);
  if (!profile) return [];
  const P = prepare(candidate);
  const figs = figuresOf(P, profile, opts);
  if (figs.length < 2) return [];
  const strikes = [...P.matchAll(STRIKE)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const struck = (f) => strikes.find((s) => f.start >= s.start && f.end <= s.end) ?? null;
  const negations = [...(profile.baseline?.completionNegations ?? []), ...(profile.markers?.corrections ?? [])];
  const out = [];
  const laters = new Set();
  const part = (f) => ({ kind: f.kind, canonical: f.canonical, text: P.slice(f.start, f.end), start: f.start, end: f.end });
  for (let i = 0; i < figs.length; i++) {
    const a = figs[i];
    const k = figs.findIndex((g, j) => j > i && g.kind === a.kind);
    if (k < 0) continue;
    const b = figs[k];
    const strike = struck(a);
    let marker = null;
    let from = a.end;
    if (strike && !struck(b) && b.start >= strike.end) {
      marker = '~~';
      from = strike.end;
    } else {
      if (strike || struck(b)) continue;
      if (!laters.has(i) && rightAfter(P, a.start, negations)) continue;
      // A marker struck through ("~~no~~") is no marker; a one-word marker counts only when it stands alone, before
      // punctuation or the later figure ("20 EUR, no, 25 EUR"), never when it starts a noun phrase ("no deposit",
      // "no ID"; M6-EVAL E6-11).
      const m = markersIn(P, profile, 'corrections', { start: a.end, end: b.start })
        .filter((x) => !strikes.some((st) => x.start >= st.start && x.end <= st.end))
        .filter((x) => words(x.phrase) > 1 || standsAlone(P, x.end, b.start));
      if (!m.length) continue;
      marker = m[0].phrase;
    }
    if (words(P.slice(from, b.start)) > MAX_GAP) continue;
    const ambiguous = markersIn(P, profile, 'predicates', { start: a.end, end: b.start }).length > 0;
    out.push({ earlier: part(a), later: part(b), marker, ambiguous });
    laters.add(k);
  }
  return out;
}

export function markRepairs(candidate, lang, opts = {}) {
  const profile = profileOf(lang);
  if (!profile) return [];
  const figs = figuresOf(prepare(candidate), profile, opts);
  const corrected = new Set(findRepairs(candidate, profile, opts).filter((r) => !r.ambiguous).map((r) => r.earlier.start));
  return figs.map((f) => (corrected.has(f.start) ? { ...f, repaired: true } : f));
}
