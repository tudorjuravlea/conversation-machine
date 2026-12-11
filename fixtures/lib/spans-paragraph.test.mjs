// spans-paragraph.test.mjs — PLAN step 27 (SPEC 1.4.0 item 5; 6.3 `Span` and the paragraph split; 10: CM-LOCK-018,
// CM-LOCK-025). A span names a source paragraph; the 1.3.0 `lines` form is deprecated and fails CM-LOCK-025 with a fix
// (a patch when one paragraph covers the lines).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { splitParagraphs, resolveSpan, normaliseSource, MAX_PARAGRAPH_LINES, MAX_PARAGRAPH_CHARS } from '../../scripts/lib/spans.mjs';
import { applyPatch } from '../../scripts/lib/json-patch.mjs';
import { runG0 as runG0Raw } from '../../scripts/lib/g0.mjs';
import { tempDir, copyTree } from './tmp.mjs';
import { withoutVersionSkips } from './skips.mjs';
const runG0 = (...a) => withoutVersionSkips(runG0Raw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');

// --- the paragraph split ----------------------------------------------------------------------------------------

test('the split reads CRLF, lone CR and LF alike, drops a BOM, and treats whitespace-only lines as blank', () => {
  const lf = 'One line.\nSecond line.\n\nTwo.\n';
  const crlf = '﻿One line.\r\nSecond line.\r\n \t \r\nTwo.\r\n';
  const cr = 'One line.\rSecond line.\r\rTwo.\r';
  for (const t of [lf, crlf, cr]) {
    const ps = splitParagraphs(t);
    assert.deepEqual(ps.map((p) => [p.n, p.from, p.to, p.text]), [[1, 1, 2, 'One line.\nSecond line.'], [2, 4, 4, 'Two.']], JSON.stringify(t));
  }
  assert.equal(normaliseSource(Buffer.from(crlf)).startsWith('One'), true);
});

test('trailing whitespace is stripped from every line; a heading glued to its text is one paragraph', () => {
  const ps = splitParagraphs('## Hours   \nThe desk opens at 10:00.\t\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');
  assert.deepEqual(ps.map((p) => p.text), ['## Hours\nThe desk opens at 10:00.', '| a | b |\n|---|---|\n| 1 | 2 |']);
});

test('NFD input is NFC-normalised before splitting, so a quote in NFC finds it', () => {
  const nfd = 'Café opens.\n\nInducción dura 90 minutos.\n'.normalize('NFD');
  const ps = splitParagraphs(nfd);
  assert.equal(ps[0].text, 'Café opens.');
  const r = resolveSpan({ source_id: 's', quote: 'Inducción dura 90 minutos.' }, nfd);
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.paragraph, 2);
});

// --- span forms ---------------------------------------------------------------------------------------------------

const DOC = ['# Prices', '', 'Monthly is 40 EUR.', 'A day pass is 12 EUR.', '', 'Inductions last 90 minutes.', 'Inductions last 90 minutes again.', ''].join('\n');

test('{ paragraph } names the paragraph; its candidates are the ones inside it', () => {
  const r = resolveSpan({ source_id: 's', paragraph: 2 }, DOC);
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.candidates.map((c) => c.text), ['Monthly is 40 EUR. A day pass is 12 EUR.']);
  assert.equal(resolveSpan({ source_id: 's', paragraph: 4 }, DOC).ok, false);
  assert.equal(resolveSpan({ source_id: 's', paragraph: 0 }, DOC).ok, false);
});

test('{ paragraph, quote }: the quote must occur exactly once inside the paragraph', () => {
  assert.equal(resolveSpan({ source_id: 's', paragraph: 2, quote: 'day pass is 12' }, DOC).ok, true);
  const twice = resolveSpan({ source_id: 's', paragraph: 3, quote: 'Inductions last 90 minutes' }, DOC);
  assert.equal(twice.ok, false);
  assert.match(twice.reason, /more than once in paragraph 3/);
  const outside = resolveSpan({ source_id: 's', paragraph: 2, quote: 'Inductions last' }, DOC);
  assert.equal(outside.ok, false);
  assert.match(outside.reason, /does not occur in paragraph 2/);
});

test('{ quote } names the paragraph holding its only occurrence in the file', () => {
  const r = resolveSpan({ source_id: 's', quote: 'Monthly is 40' }, DOC);
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.paragraph, 2);
  assert.deepEqual(r.candidates.map((c) => c.text), ['Monthly is 40 EUR. A day pass is 12 EUR.']);
  assert.equal(resolveSpan({ source_id: 's', quote: 'Inductions last 90 minutes' }, DOC).ok, false, 'twice in the file');
  assert.equal(resolveSpan({ source_id: 's', quote: 'Prices\n\nMonthly' }, DOC).ok, false, 'across two paragraphs');
});

test('the 1.3.0 lines form no longer resolves: it is deprecated, and names the paragraphs it falls in', () => {
  const one = resolveSpan({ source_id: 's', lines: [3, 4] }, DOC);
  assert.equal(one.ok, false);
  assert.equal(one.deprecated, true);
  assert.deepEqual(one.paragraphs, [2]);
  assert.deepEqual(resolveSpan({ source_id: 's', lines: [1, 3] }, DOC).paragraphs, [1, 2]);
});

test('the oversize limits are SPEC 6.3\'s: 25 lines or 2,000 characters', () => {
  assert.equal(MAX_PARAGRAPH_LINES, 25);
  assert.equal(MAX_PARAGRAPH_CHARS, 2000);
  const long = Array.from({ length: 26 }, (_, k) => `Row ${k + 1} of the list.`).join('\n');
  assert.match(resolveSpan({ source_id: 's', paragraph: 1 }, long).reason, /26 lines.*needs a quote/);
  assert.equal(resolveSpan({ source_id: 's', paragraph: 1 }, long.split('\n').slice(0, 25).join('\n')).ok, true);
  assert.match(resolveSpan({ source_id: 's', paragraph: 1 }, `${'x'.repeat(2001)}\n`).reason, /2001 characters.*needs a quote/);
});

// --- G0 on a temp bot -------------------------------------------------------------------------------------------

/** A temp copy of the minimal lock with source `website/notes.md` holding `text`, and fact.extra citing it with `span`. */
function bot(text, span, statement) {
  const dir = tempDir('cm-span-');
  copyTree(MINIMAL, dir);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true });
  const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  writeFileSync(join(dir, 'sources', 'website', 'notes.md'), text);
  const bytes = readFileSync(join(dir, 'sources', 'website', 'notes.md'));
  lock.sources.push({ id: 'src.notes', kind: 'kb', locator: 'website/notes.md', sha256: sha256(bytes), captured_at: '2026-12-01T00:00:00Z', rung: 3, visibility: 'internal' });
  lock.facts.push({ id: 'fact.extra', topic: 'hours', status: 'known', statement: { en: statement },
    provenance: { source_ids: ['src.notes'], spans: [span], decided: '2026-12-01', class: 'restated' } });
  writeLock(dir, lock);
  return dir;
}
function writeLock(dir, lock) {
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
}
const g0 = (dir) => runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
const errs = (r) => r.findings.filter((f) => f.level === 'ERROR');
const rules = (r) => errs(r).map((f) => f.rule);

// The R3 digest: one figure per paragraph, 45 paragraphs.
const DIGEST = ['# Digest', ...Array.from({ length: 44 }, (_, k) => (k === 38 ? 'Groups have 17 people.' : `Note ${k + 2} of the digest.`))].join('\n\n') + '\n';

test('R3 digest case: a figure in another paragraph fails CM-LOCK-018; its own paragraph passes', () => {
  assert.deepEqual(rules(g0(bot(DIGEST, { source_id: 'src.notes', paragraph: 1 }, 'Each group has 17 people.'))), ['CM-LOCK-018']);
  assert.deepEqual(rules(g0(bot(DIGEST, { source_id: 'src.notes', paragraph: 40 }, 'Each group has 17 people.'))), []);
  assert.deepEqual(rules(g0(bot(DIGEST, { source_id: 'src.notes', quote: 'Groups have 17' }, 'Each group has 17 people.'))), []);
});

// A 26-line paragraph (a list without blank lines): the figure 17 sits on row 20, 30 on row 3.
const BIG = ['Our groups:', ...Array.from({ length: 25 }, (_, k) => (k === 18 ? '- Evening groups have 17 people.' : k === 1 ? '- Day groups have 30 people.' : `- Group note ${k + 1}.`))].join('\n') + '\n';

test('a 26-line paragraph without a quote fails CM-LOCK-025; with a quote the trace narrows to the quote\'s candidates', () => {
  const none = g0(bot(BIG, { source_id: 'src.notes', paragraph: 1 }, 'Each group has 17 people.'));
  assert.deepEqual(rules(none), ['CM-LOCK-025']);
  assert.match(errs(none)[0].detail, /26 lines.*needs a quote/);
  assert.deepEqual(rules(g0(bot(BIG, { source_id: 'src.notes', paragraph: 1, quote: 'Evening groups have 17' }, 'Each group has 17 people.'))), []);
  // The quote names row 20 only, so the 30 on row 3, in the same paragraph, does not trace.
  assert.deepEqual(rules(g0(bot(BIG, { source_id: 'src.notes', paragraph: 1, quote: 'Evening groups have 17' }, 'Each group has 30 people.'))), ['CM-LOCK-018']);
});

test('a lines span fails CM-LOCK-025 with a fix.patch that, applied, gives a clean lint', () => {
  const dir = bot(DIGEST, { source_id: 'src.notes', lines: [79, 79] }, 'Each group has 17 people.');
  const r = g0(dir);
  assert.deepEqual(rules(r), ['CM-LOCK-025']);
  const f = errs(r)[0];
  assert.match(f.detail, /deprecated/);
  assert.match(f.fix.text, /paragraph 40/);
  assert.ok(f.fix.patch, 'one covering paragraph: a patch');
  const lock = applyPatch(parseStrict(readFileSync(join(dir, 'conversation-lock.json'))), f.fix.patch);
  assert.deepEqual(lock.facts.at(-1).provenance.spans, [{ source_id: 'src.notes', paragraph: 40 }]);
  writeLock(dir, lock);
  assert.deepEqual(errs(g0(dir)), []);
});

test('a lines span covering two paragraphs gets a fix text naming both and no patch', () => {
  const r = g0(bot(DIGEST, { source_id: 'src.notes', lines: [77, 79] }, 'Each group has 17 people.'));
  assert.deepEqual(rules(r), ['CM-LOCK-025']);
  const f = errs(r)[0];
  assert.match(f.fix.text, /paragraphs 39 and 40/);
  assert.equal(f.fix.patch, undefined);
});

test('a lines span over an oversized paragraph gets no patch (it would need a quote the owner picks)', () => {
  const r = g0(bot(BIG, { source_id: 'src.notes', lines: [20, 20] }, 'Each group has 17 people.'));
  const f = errs(r)[0];
  assert.equal(f.rule, 'CM-LOCK-025');
  assert.match(f.fix.text, /paragraph 1/);
  assert.match(f.fix.text, /quote/);
  assert.equal(f.fix.patch, undefined);
});
