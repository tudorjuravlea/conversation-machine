// shapes.mjs — personal-data shapes in user text (SPEC 12.2, 16.6), shared by the runtime's redaction and G2's
// CM-PRIV-006 so both see the same matches (M3-EVAL E3-10).
//
// shapeMatches(raw, profile, shapes) -> [{ shape, start, end }], spans in `raw`, sorted, never overlapping. The text is
// first folded per character with NFKC wherever that keeps its length (a full-width at sign or digit becomes ASCII),
// so spans stay those of the raw text. Besides the profile's shape patterns, an `email` shape also takes every
// unmasked e-mail address the link finder recognises, which reads obfuscated forms such as `sam(at)example(dot)net`.
// Every pattern is linear on long runs (fixtures/lib/shapes.test.mjs times 1 MB inputs).
import { findLinks } from './links.mjs';

/** NFKC per character where the result has the same length, so offsets are unchanged. */
export function prepareSameLength(raw) {
  let out = '';
  for (const ch of String(raw)) {
    const n = ch.normalize('NFKC');
    out += n.length === ch.length ? n : ch;
  }
  return out;
}

export function shapeMatches(raw, profile, shapes) {
  if (!profile) return [];
  const s = prepareSameLength(raw);
  const hits = [];
  const add = (shape, start, end) => { if (!hits.some((h) => start < h.end && end > h.start)) hits.push({ shape, start, end }); };
  for (const [shape, src] of Object.entries(profile.shapes ?? {})) {
    if (!shapes.includes(shape)) continue;
    for (const m of s.matchAll(new RegExp(src, 'gu'))) add(shape, m.index, m.index + m[0].length);
  }
  if (shapes.includes('email')) for (const l of findLinks(s, profile)) if (l.kind === 'email' && !l.masked) add('email', l.start, l.end);
  return hits.sort((a, b) => a.start - b.start);
}
