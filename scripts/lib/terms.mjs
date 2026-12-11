// terms.mjs — the SKOS-shaped term vocabulary (SPEC 31.4; D-095, D-096). Built by PLAN step 45. Pure; shared by G0
// (g0-terms.mjs, CM-TERM-001 to 006), G2 and G3 (g2-terms.mjs, CM-TERM-007), `cm terms expand` and `cm report terms`.
//
//   isConcept(term)                       -> boolean: an entry with `pref_label` (31.4); without it, an entry is the 1.0
//                                            digit-bearing name and has no labels.
//   labelsOf(term, lang, classes)         -> [{ label, cls }] the labels of `classes` ('pref', 'alt', 'hidden',
//                                            'forbidden') in `lang`, in that class order, then lock order. [] for a
//                                            term that is not a concept.
//   labelHits(text, lock, lang, classes)  -> [{ term, label, cls, start, end }] labels of `classes` found in `text` on the
//                                            match fold (matchFold with the language's style folds) at word boundaries.
//                                            start and end are offsets in the match-folded text, not in `text` (the
//                                            fold can change lengths). Ordered by start, then term order.
//   narrowerOf(lock, termId)              -> string[] the ids of the terms whose `broader` lists termId, in lock order;
//                                            derived, never stored (D-095).
//   expandProposal(lock)                  -> RFC 6902 operations adding every missing label of a recogniser's listed
//                                            classes to its phrases, for every language of the lock (`cm terms
//                                            expand`, D-096). A label counts as present when a phrase equals it on the
//                                            match fold. An entry naming a term that is not a concept proposes nothing
//                                            (CM-TERM-006 reports it). [] when nothing is missing.
//   recognisersWithTerms(lock)            -> [[pointer, recogniser]] every recogniser in the lock that lists `terms`, in
//                                            document order (intents, triggers, forbidden topics, anything else).
//   guardTerms(text, lock, lang)          -> { text, guard } the wire's term layer: forbidden and hidden labels become the
//                                            preferred label (1.8.1, E6-16).
//   figureTerms(lock, lang)               -> string[] the figure-exempt names of `lang` (13.4): every entry's `text`, plus
//                                            every label of a concept that contains a digit (31.4). For the gates that
//                                            today read `t.text[lang]`, which a concept may leave out.
import { matchFold, findPhrase } from './text.mjs';
import { foldsFor } from './recognise.mjs';

export const CLASSES = Object.freeze(['pref', 'alt', 'hidden', 'forbidden']);
const FIELD = { pref: 'pref_label', alt: 'alt_labels', hidden: 'hidden_labels', forbidden: 'forbidden_labels' };

export function isConcept(term) {
  return Boolean(term && term.pref_label);
}

export function labelsOf(term, lang, classes = CLASSES) {
  if (!isConcept(term)) return [];
  const out = [];
  for (const cls of CLASSES) {
    if (!classes.includes(cls)) continue;
    const v = term[FIELD[cls]]?.[lang];
    if (v === undefined) continue;
    for (const label of Array.isArray(v) ? v : [v]) out.push({ label, cls });
  }
  return out;
}

// A forbidden or hidden label is matched loosely (1.8.1, M6-EVAL E6-16): a space or a dash of the label matches any run
// of spaces and dashes (U+2010 to U+2015, U+2212, "-"), or none, so "3D-printer", "3Dprinter" and "co‐op" are the
// labels "3D printer" and "co-op"; the match fold has already removed soft hyphens and other format characters.
const SEP = /[\s\u2010-\u2015\u2212-]/u;
const LOOSE = new Set(['forbidden', 'hidden']);
const escRe = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The loose pattern of a folded label, between word boundaries; `cf` also skips format characters between letters
 *  (for raw text, which the match fold has not cleaned). */
export function loosePattern(needle, { cf = false } = {}) {
  let body = '';
  let gap = false;
  for (const ch of needle) {
    if (SEP.test(ch)) { gap = true; continue; }
    if (body) body += gap ? '[\\s\\p{Cf}\\u2010-\\u2015\\u2212-]*' : cf ? '\\p{Cf}*' : '';
    body += escRe(ch);
    gap = false;
  }
  return new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${body}(?![\\p{L}\\p{N}\\p{M}])`, 'giu');
}

export function labelHits(text, lock, lang, classes) {
  const folds = foldsFor(lock, lang);
  const hay = matchFold(String(text ?? ''), folds);
  const out = [];
  (lock?.terms ?? []).forEach((term, order) => {
    for (const { label, cls } of labelsOf(term, lang, classes)) {
      const needle = matchFold(label, folds);
      if (LOOSE.has(cls) && needle) {
        for (const m of hay.matchAll(loosePattern(needle))) out.push({ term: term.id, label, cls, start: m.index, end: m.index + m[0].length, order });
        continue;
      }
      for (const start of findPhrase(hay, needle)) out.push({ term: term.id, label, cls, start, end: start + needle.length, order });
    }
  });
  out.sort((a, b) => a.start - b.start || a.order - b.order);
  return out.map(({ order, ...h }) => h);
}

export function narrowerOf(lock, termId) {
  return (lock?.terms ?? []).filter((t) => (t.broader ?? []).includes(termId)).map((t) => t.id);
}

/** Every object in the lock that is a recogniser listing terms: it has `phrases` and a `terms` array. */
export function recognisersWithTerms(lock) {
  const out = [];
  const walk = (v, ptr) => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${ptr}/${i}`)); return; }
    if (!v || typeof v !== 'object') return;
    if (v.phrases && typeof v.phrases === 'object' && Array.isArray(v.terms) && v.corpus) out.push([ptr, v]);
    for (const k of Object.keys(v)) walk(v[k], `${ptr}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`);
  };
  walk(lock, '');
  return out;
}

/** The labels a recogniser's `terms` entry asks for, in `lang`, that its phrases lack (on the match fold). */
export function missingLabels(lock, rec, entry, lang) {
  const term = (lock?.terms ?? []).find((t) => t.id === entry.term);
  if (!isConcept(term)) return [];
  const folds = foldsFor(lock, lang);
  const have = new Set((rec.phrases?.[lang] ?? []).map((p) => matchFold(p, folds)));
  const out = [];
  for (const { label } of labelsOf(term, lang, entry.classes ?? [])) {
    const f = matchFold(label, folds);
    if (have.has(f)) continue;
    have.add(f);
    out.push(label);
  }
  return out;
}

export function expandProposal(lock) {
  const ops = [];
  const langs = lock?.meta?.languages ?? [];
  for (const [ptr, rec] of recognisersWithTerms(lock)) {
    for (const lang of langs) {
      // Entries are taken in order, each against the phrases plus what earlier entries proposed, so no label twice.
      const missing = [];
      for (const entry of rec.terms) missing.push(...missingLabels(lock, { phrases: { [lang]: [...(rec.phrases[lang] ?? []), ...missing] } }, entry, lang));
      if (!missing.length) continue;
      if (rec.phrases[lang] === undefined) ops.push({ op: 'add', path: `${ptr}/phrases/${lang}`, value: missing });
      else for (const label of missing) ops.push({ op: 'add', path: `${ptr}/phrases/${lang}/-`, value: label });
    }
  }
  return ops;
}

export function figureTerms(lock, lang) {
  const out = [];
  for (const t of lock?.terms ?? []) {
    out.push(...(t.text?.[lang] ?? []));
    for (const { label } of labelsOf(t, lang)) if (/\p{N}/u.test(label)) out.push(label);
  }
  return out;
}

/**
 * The wire's term layer (1.8.1, M6-EVAL E6-16): every forbidden or hidden label of a concept in `text`, matched loosely
 * on the raw text (case, spaces, dashes and format characters; not diacritics, which G2's CM-TERM-007 still judges on
 * the match fold), becomes the concept's preferred label in `lang`. A label that is also a banned substitute's `wrong`
 * entry is left to the persona layer. -> { text, guard: [{ kind: 'term', original, replacedWith }] }
 */
export function guardTerms(text, lock, lang) {
  let s = String(text ?? '');
  const guard = [];
  const folds = foldsFor(lock, lang);
  const subs = new Set((lock?.banned?.substitutes ?? []).flatMap((b) => b.wrong?.[lang] ?? []).map((w) => matchFold(w, folds)));
  for (const term of lock?.terms ?? []) {
    const pref = term.pref_label?.[lang];
    if (!isConcept(term) || !pref) continue;
    for (const { label, cls } of labelsOf(term, lang, ['forbidden', 'hidden'])) {
      const folded = matchFold(label, folds);
      if (!folded || (cls === 'forbidden' && subs.has(folded))) continue;
      s = s.replace(loosePattern(folded, { cf: true }), (m) => { guard.push({ kind: 'term', original: m, replacedWith: pref }); return pref; });
    }
  }
  return { text: s, guard };
}
