// spans.mjs — the paragraph split, span resolution and the candidate set inside a span (SPEC 6.3 `Span` and
// "Paragraph split", 10: CM-LOCK-018, 019, 025, 026). Pure: a function of the span and the snapshot text. Shared by
// capture (candidates carry their paragraph), G0 and the fixes `cm freeze` prints.
//
// normaliseSource(textOrBuffer)  decode UTF-8, drop a BOM, CRLF and lone CR to LF, NFC, strip trailing whitespace from
//                                every line. Line numbers are unchanged, so they match the extractor's (extract.mjs).
// splitParagraphs(text)          [{ n, from, to, text }]: maximal runs of non-blank lines (a blank line is empty after
//                                normalising), numbered from 1 in file order; `from`/`to` are 1-based lines; `text` is the
//                                run's lines joined with LF. Markdown gets no special treatment.
// resolveSpan(span, text)        { ok: true, paragraph, from, to, candidates } | { ok: false, reason, deprecated?, paragraphs? }
//   { paragraph: n }             paragraph n exists; a paragraph over MAX_PARAGRAPH_LINES lines or MAX_PARAGRAPH_CHARS
//                                characters needs a quote;
//   { paragraph: n, quote }      the quote (NFC) occurs exactly once inside paragraph n;
//   { quote }                    the quote occurs exactly once in the file, inside one paragraph, which the span names;
//   `candidates` are the extracted candidates (7.3) inside the paragraph, or, for an oversized paragraph, only the ones
//   the quote's lines touch (C-49: one huge paragraph must not license every figure of a digest);
//   { lines: [a, b] }            the 1.3.0 form: deprecated (6.2 migration). It never resolves; `paragraphs` lists the
//                                paragraphs the lines fall in, for CM-LOCK-025's fix.
// paragraphsOfLines(text, a, b)  the numbers of the paragraphs that lines a..b touch.
// candidatesWithParagraphs(text) the extractor's candidates, each with the `paragraph` its first line lies in (7.3).
import { extractCandidates } from './extract.mjs';

export const MAX_PARAGRAPH_LINES = 25;
export const MAX_PARAGRAPH_CHARS = 2000;

export function normaliseSource(input) {
  const s = Buffer.isBuffer(input) ? input.toString('utf8') : String(input);
  return s.replace(/^﻿/, '').replace(/\r\n?/g, '\n').normalize('NFC').split('\n').map((l) => l.replace(/\s+$/u, '')).join('\n');
}

export function splitParagraphs(input) {
  const lines = normaliseSource(input).split('\n');
  const out = [];
  let cur = null;
  lines.forEach((l, i) => {
    if (!l) { cur = null; return; }
    if (!cur) { cur = { n: out.length + 1, from: i + 1, to: i + 1, lines: [] }; out.push(cur); }
    cur.to = i + 1;
    cur.lines.push(l);
  });
  return out.map(({ n, from, to, lines: ls }) => ({ n, from, to, text: ls.join('\n') }));
}

export function paragraphsOfLines(input, a, b) {
  return splitParagraphs(input).filter((p) => p.to >= a && p.from <= b).map((p) => p.n);
}

const oversized = (p) => p.to - p.from + 1 > MAX_PARAGRAPH_LINES || p.text.length > MAX_PARAGRAPH_CHARS;
const once = (hay, needle) => {
  const i = hay.indexOf(needle);
  return i < 0 ? -1 : hay.indexOf(needle, i + 1) >= 0 ? -2 : i;
};

export function resolveSpan(span, input) {
  const text = normaliseSource(input);
  const ps = splitParagraphs(text);
  if (Array.isArray(span.lines)) {
    const [a, b] = span.lines;
    const paragraphs = Number.isInteger(a) && Number.isInteger(b) ? paragraphsOfLines(text, a, b) : [];
    return { ok: false, deprecated: true, paragraphs, reason: `the lines form [${span.lines.join(', ')}] is deprecated since 1.4.0; a span names a paragraph` };
  }
  const quote = span.quote === undefined ? null : String(span.quote).normalize('NFC');
  if (quote !== null && !quote) return { ok: false, reason: 'the quote is empty' };
  let p;
  let at = -1; // the quote's offset inside p.text
  if (span.paragraph !== undefined) {
    p = ps.find((x) => x.n === span.paragraph);
    if (!p) return { ok: false, reason: `paragraph ${span.paragraph} does not exist (the source has ${ps.length})` };
    if (quote !== null) {
      at = once(p.text, quote);
      if (at === -1) return { ok: false, reason: `the quote "${quote}" does not occur in paragraph ${p.n}` };
      if (at === -2) return { ok: false, reason: `the quote "${quote}" occurs more than once in paragraph ${p.n}` };
    }
  } else {
    if (quote === null) return { ok: false, reason: 'a span needs a paragraph or a quote' };
    const i = once(text, quote);
    if (i === -1) return { ok: false, reason: `the quote "${quote}" does not occur in the snapshot` };
    if (i === -2) return { ok: false, reason: `the quote "${quote}" occurs more than once in the snapshot` };
    const line = text.slice(0, i).split('\n').length;
    p = ps.find((x) => x.from <= line && line <= x.to);
    const lastLine = line + quote.split('\n').length - 1;
    if (!p || lastLine > p.to || quote.includes('\n\n')) return { ok: false, reason: `the quote "${quote}" crosses a paragraph boundary` };
    at = once(p.text, quote);
  }
  if (oversized(p) && quote === null) {
    const size = p.to - p.from + 1 > MAX_PARAGRAPH_LINES ? `${p.to - p.from + 1} lines` : `${p.text.length} characters`;
    return { ok: false, reason: `paragraph ${p.n} has ${size}, over ${MAX_PARAGRAPH_LINES} lines or ${MAX_PARAGRAPH_CHARS} characters, so its span needs a quote` };
  }
  let from = p.from;
  let to = p.to;
  if (oversized(p)) {
    from = p.from + p.text.slice(0, at).split('\n').length - 1;
    to = from + quote.split('\n').length - 1;
  }
  const candidates = extractCandidates(text).filter((c) => c.endLine >= from && c.line <= to);
  return { ok: true, paragraph: p.n, from, to, candidates };
}

export function candidatesWithParagraphs(input) {
  const ps = splitParagraphs(input);
  return extractCandidates(input).map((c) => ({ ...c, paragraph: ps.find((p) => p.from <= c.line && c.line <= p.to)?.n ?? null }));
}
