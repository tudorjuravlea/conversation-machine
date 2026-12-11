// guard.mjs — the wire guard on whole sentences (SPEC 16.5, layer 2). Pure; the runtime streams through it and the
// engine tests judge it against whole-text judgement. It runs the engine's own figure, link and claim code
// (figures.mjs, links.mjs, claims.mjs), so it cannot disagree with G2 about what is unlicensed.
//
//   segments(text, profile) -> [{ start, end }]
//     The text cut at its sentence starts (sentences() with figures and links protected), so the segments cover the
//     whole text and each holds one sentence and the whitespace after it.
//   stableCut(text, profile) -> offset
//     The start of the last sentence (0 when there is at most one): a streaming caller may judge and emit
//     text[0, cut) now and must hold the rest back, because the last sentence may still grow.
//   guardText(text, g) -> { text, guard: [{ kind, original, replacedWith }] }
//     Judges each segment on its own and replaces, in it:
//       a completion claim (findClaim, with the commitments committed in this exchange): the whole sentence becomes
//         g.pointers.claim (its trailing whitespace is kept);
//       otherwise every unlicensed or mislabelled figure becomes g.pointers.figure and every URL, domain or e-mail
//         address that is not allow-listed becomes g.pointers.link. When the prepared text differs in length from
//         the raw text (a non-ASCII digit, a compatibility character), offsets cannot be mapped back, so the whole
//         sentence becomes the pointer of its first hit. Nothing is dropped silently: every replacement is an entry.
//     g: { lock, lang, ctx, committed: Set<string>, pointers: { figure, link, claim } }, `ctx` being the
//     textrules.mjs context of the turn (licence.mjs licenceContext).
import { sentences, tokenSpans, prepare } from './text.mjs';
import { judgeFigures, extractFigures, foreignWordFigures } from './figures.mjs';
import { findLinks, isAllowedLink, blankPhones } from './links.mjs';
import { findClaim } from './claims.mjs';
import { linkDigest } from './textrules.mjs';

export function segments(text, profile) {
  const s = String(text);
  if (!s) return [];
  const ss = sentences(s, profile, { protect: tokenSpans(s, profile) });
  if (!ss.length) return [{ start: 0, end: s.length }];
  return ss.map((x, k) => ({ start: k === 0 ? 0 : x.start, end: k + 1 < ss.length ? ss[k + 1].start : s.length }));
}

export function stableCut(text, profile) {
  const segs = segments(text, profile);
  return segs.length >= 2 ? segs[segs.length - 1].start : 0;
}

function judgeSegment(seg, g) {
  const { ctx, lock, lang } = g;
  const claim = findClaim(lock, seg, lang, g.committed ?? new Set());
  if (claim) return { claim };
  const p = prepare(seg);
  const hits = [];
  const allow = { links: ctx.links ?? [], addresses: ctx.addresses ?? [] };
  // Phone tokens are no figures (SPEC 31.1 A7; D-225): they are blanked, same length, before the figure code reads the
  // sentence. The phone layer (certainty.mjs guardPhones) judges them before this one.
  const fseg = blankPhones(seg, ctx.profile);
  const j = judgeFigures(fseg, { ...ctx, allow });
  // Figures are found on the prepared, folded text; extractFigures (deterministic, the one judgeFigures ran) gives the
  // map back to prepared offsets.
  const { map } = j.figures.length ? extractFigures(fseg, { ...ctx, allow }) : { map: [] };
  for (const f of [...j.unlicensed, ...j.mislabelled]) hits.push({ kind: 'figure', a: map[f.start], b: map[f.end] });
  // Number words of another language of the bot: no offset map in this profile, so the whole sentence goes (E3-09).
  if (foreignWordFigures(fseg, { ...ctx, allow }).length) hits.push({ kind: 'figure', a: undefined, b: undefined });
  for (const l of findLinks(p, ctx.profile)) {
    if (isAllowedLink(l, { ...allow, maskedOk: ctx.maskedOk })) continue;
    if (ctx.skipDigests?.has(linkDigest(l.value))) continue;
    hits.push({ kind: 'link', a: l.start, b: l.end });
  }
  return { hits, mappable: p.length === seg.length };
}

export function guardText(text, g) {
  const s = String(text);
  const out = [];
  const guard = [];
  for (const { start, end } of segments(s, g.ctx.profile)) {
    const seg = s.slice(start, end);
    const body = seg.trimEnd();
    const tail = seg.slice(body.length);
    const r = judgeSegment(body, g);
    if (r.claim) {
      guard.push({ kind: 'claim', original: body, replacedWith: g.pointers.claim });
      out.push(g.pointers.claim + tail);
      continue;
    }
    if (!r.hits.length) { out.push(seg); continue; }
    if (!r.mappable || r.hits.some((h) => h.a === undefined || h.b === undefined)) {
      const kind = r.hits[0].kind;
      guard.push({ kind, original: body, replacedWith: g.pointers[kind] });
      out.push(g.pointers[kind] + tail);
      continue;
    }
    // Merge overlapping hits (a link that holds digits is one link), then replace right to left.
    const hs = r.hits.sort((x, y) => x.a - y.a || y.b - x.b);
    const merged = [];
    for (const h of hs) {
      const last = merged[merged.length - 1];
      if (last && h.a < last.b) { if (h.b > last.b) last.b = h.b; if (h.kind === 'link') last.kind = 'link'; continue; }
      merged.push({ ...h });
    }
    let t = body;
    const entries = [];
    for (const h of [...merged].reverse()) {
      entries.unshift({ kind: h.kind, original: body.slice(h.a, h.b), replacedWith: g.pointers[h.kind] });
      t = t.slice(0, h.a) + g.pointers[h.kind] + t.slice(h.b);
    }
    guard.push(...entries);
    out.push(t + tail);
  }
  return { text: out.join(''), guard };
}
