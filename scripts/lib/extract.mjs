// extract.mjs — the capture extractor that G0 re-runs on the hashed snapshot (SPEC 7.3, 10).
//
// extractCandidates(text) -> [{ pointer, text, line, endLine }] from a Markdown or plain-text file, with no parser
// dependency: a heading, a paragraph (consecutive non-blank lines joined by one space), a list item
// ("- ", "* ", "1. ") or a pipe-table row (cells joined by " | ", separator rows skipped). Heading
// marks and list markers are removed; control and format characters are stripped. `pointer` is the
// heading path plus the block index ("Opening hours#0"). `line` and `endLine` are the 1-based lines the candidate
// spans, counted after CRLF is read as LF (SPEC 6.3 `Span`), so spans can select candidates (scripts/lib/spans.mjs).
// sourceText(dir, source) -> the snapshot file's text (UTF-8).
// annotateCandidate(text, languages, { terms, allow }?) -> { repairs, repaired, certainty_hint? } (1.8.0, SPEC 31.1 A2
//   and A4; PLAN step 52): what capture writes for one candidate, for every language of the draft.
//   `repairs`: [{ earlier: { kind, canonical, text }, later: { kind, canonical, text }, marker, ambiguous }] from
//   repairs.mjs (the detector G0 re-runs), each repair once; `repaired`: the "<kind>|<canonical>" keys of the figures
//   whose every occurrence an unambiguous repair corrects (capture marks them `repaired: true`; an ambiguous repair
//   marks nothing, D-103);
//   `certainty_hint`: approximate, hedged or attributed, the first class (in that order, figure by figure) with a marker
//   in a figure's claim window (31.1 A4); absent when there is none (firm, the default). A proposal for the author,
//   never a class: the owner confirms it (q08).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadProfile, prepare } from './text.mjs';
import { extractFigures } from './figures.mjs';
import { markersIn, claimWindow } from './markers.mjs';
import { findRepairs, markRepairs } from './repairs.mjs';

const HINTS = [['approximate', 'approximators'], ['hedged', 'hedges'], ['attributed', 'evidentials']];

export function extractCandidates(text) {
  const out = [];
  const path = [];
  let para = [];
  let paraStart = 0;
  let index = 0;
  let n = 0;
  const where = () => `${path.join(' > ')}#${index++}`;
  const flush = () => {
    if (para.length) out.push({ pointer: where(), text: para.join(' '), line: paraStart, endLine: paraStart + para.length - 1 });
    para = [];
  };
  for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    n++;
    const line = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
    if (!line) { flush(); continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      path.length = h[1].length - 1;
      path[h[1].length - 1] = h[2];
      index = 0;
      out.push({ pointer: where(), text: h[2], line: n, endLine: n });
      continue;
    }
    const li = /^(?:[-*+]|\d{1,3}[.)])\s+(.*)$/.exec(line);
    if (li) { flush(); out.push({ pointer: where(), text: li[1], line: n, endLine: n }); continue; }
    if (line.startsWith('|')) {
      flush();
      const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      out.push({ pointer: where(), text: cells.join(' | '), line: n, endLine: n });
      continue;
    }
    if (!para.length) paraStart = n;
    para.push(line);
  }
  flush();
  return out;
}

export function sourceText(dir, source) {
  return readFileSync(join(dir, 'sources', source.locator), 'utf8');
}

export function annotateCandidate(text, languages, opts = {}) {
  const repairs = [];
  const seen = new Set();
  const repaired = new Set();
  const plain = new Set();
  let hint = null;
  const part = ({ kind, canonical, text: t }) => ({ kind, canonical, text: t });
  for (const lang of languages) {
    const profile = loadProfile(lang);
    if (!profile) continue;
    for (const r of findRepairs(text, profile, opts)) {
      const key = `${r.earlier.start}:${r.later.start}`;
      if (seen.has(key)) continue;
      seen.add(key);
      repairs.push({ earlier: part(r.earlier), later: part(r.later), marker: r.marker, ambiguous: r.ambiguous });
      if (!r.ambiguous) repaired.add(`${r.earlier.kind}|${r.earlier.canonical}`);
    }
    for (const f of markRepairs(text, profile, opts)) if (!f.repaired) plain.add(`${f.kind}|${f.canonical}`);
    if (hint) continue;
    const P = prepare(text);
    const ex = extractFigures(P, { profile, terms: opts.terms ?? [], allow: opts.allow ?? null });
    for (const f of ex.figures) {
      const fig = { start: ex.map[f.start], end: ex.map[f.end] };
      hint = HINTS.find(([, list]) => markersIn(P, profile, list, claimWindow(P, fig, list, profile)).length)?.[0] ?? null;
      if (hint) break;
    }
  }
  return { repairs, repaired: [...repaired].filter((k) => !plain.has(k)), ...(hint ? { certainty_hint: hint } : {}) };
}
