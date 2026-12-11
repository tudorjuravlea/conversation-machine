// capture-freeze.test.mjs — PLAN step 52: what capture and freeze write for facts (SPEC 31.1 A2 to A4; D-103, D-104).
//
//   - `cm capture` writes capture/repairs.json, marks the corrected figure `repaired: true` in candidates.json, proposes
//     `certainty_hint` for a candidate whose figure has a marker in its claim window, and finds no repair in a range;
//   - extract.mjs annotateCandidate gives the same marks for one candidate;
//   - `cm freeze` writes `provenance.bound` on a schema 1.5.0 lock the first time an entry is frozen, keeps it while the
//     entry's spans and sources are unchanged (a stale hash then fails CM-FACT-003), rewrites it when they change, and
//     `cm freeze --reconfirm <id>` rewrites only the named entry's rows; an unknown id is exit 2; a lock older than
//     1.5.0 gets no rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { annotateCandidate } from '../../scripts/lib/extract.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const cm = (...args) => spawnSync(process.execPath, [CM, ...args], { encoding: 'utf8', cwd: ROOT });
const json = (dir, rel) => parseStrict(readFileSync(join(dir, rel)));
const fact = (l, id) => l.facts.find((f) => f.id === id);

// ---------------------------------------------------------------------------------------------------------------------
// Capture

const PAGE = [
  '# Prices',
  '',
  'It costs 20.00 EUR, no, 25.00 EUR.',
  '',
  'The induction takes 20 to 25 minutes.',
  '',
  'The tour takes about 90 minutes.',
  '',
  'The workshop fee is 15.00 EUR, sorry, the deposit is 30.00 EUR.',
  '',
].join('\n');

function captured() {
  const dir = join(tempDir('cm-fact-cap-'), 'desk');
  assert.equal(cm('new-bot', 'desk', '--dir', dir).status, 0);
  const src = join(tempDir('cm-fact-src-'), 'kb');
  mkdirSync(src);
  writeFileSync(join(src, 'prices.md'), PAGE);
  const r = cm('capture', '--bot', dir, '--from', `kb:${src}`, '--date', '2026-12-01');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return { dir, r };
}

test('capture writes repairs.json and marks the corrected figure repaired: true', () => {
  const { dir, r } = captured();
  assert.match(r.stdout, /capture\/repairs\.json/);
  const { repairs } = json(dir, 'capture/repairs.json');
  const { candidates } = json(dir, 'capture/candidates.json');
  const fee = candidates.find((c) => c.text === 'It costs 20.00 EUR, no, 25.00 EUR.');
  assert.deepEqual(repairs.find((x) => x.candidate_id === fee.candidate_id), {
    source_id: fee.source_id, paragraph: fee.paragraph, candidate_id: fee.candidate_id,
    earlier: { kind: 'money', canonical: '20.00 EUR', text: '20.00 EUR' }, later: { kind: 'money', canonical: '25.00 EUR', text: '25.00 EUR' },
    marker: 'no', ambiguous: false,
  });
  assert.deepEqual(fee.figures.map((f) => [f.canonical, f.repaired ?? false]), [['20.00 EUR', true], ['25.00 EUR', false]]);
  const ws = candidates.find((c) => c.text.startsWith('The workshop fee'));
  assert.equal(repairs.find((x) => x.candidate_id === ws.candidate_id).ambiguous, true);
  assert.ok(ws.figures.every((f) => !f.repaired), 'an ambiguous repair marks nothing: the owner decides');
});

test('"20 to 25" is no repair; a figure with an approximator in its window gets certainty_hint', () => {
  const { dir } = captured();
  const { repairs } = json(dir, 'capture/repairs.json');
  const { candidates } = json(dir, 'capture/candidates.json');
  const range = candidates.find((c) => c.text === 'The induction takes 20 to 25 minutes.');
  assert.ok(!repairs.some((x) => x.candidate_id === range.candidate_id));
  assert.ok(range.figures.every((f) => !f.repaired));
  assert.equal(candidates.find((c) => c.text === 'The tour takes about 90 minutes.').certainty_hint, 'approximate');
  assert.ok(!('certainty_hint' in candidates.find((c) => c.text === 'It costs 20.00 EUR, no, 25.00 EUR.')));
  assert.equal(repairs.length, 2);
});

test('annotateCandidate gives the marks capture writes', () => {
  const a = annotateCandidate('The tour takes about 90 minutes, sorry, 100 minutes.', ['en']);
  assert.equal(a.certainty_hint, 'approximate');
  assert.deepEqual(a.repairs.map((r) => [r.earlier.canonical, r.later.canonical, r.marker, r.ambiguous]), [['90 min', '100 min', 'sorry', false]]);
  assert.deepEqual(a.repaired, ['duration|90 min']);
  assert.deepEqual(annotateCandidate('Reportedly the hall seats 120.', ['en']).certainty_hint, 'attributed');
  assert.deepEqual(annotateCandidate('The hall seats 120.', ['en']), { repairs: [], repaired: [] });
});

// ---------------------------------------------------------------------------------------------------------------------
// Freeze

/** A temp copy of the fact base with a freeze history, so `cm freeze` finds the previous final lock. */
function frozenBase(mutate) {
  const dir = copyTree(join(HERE, 'base'), tempDir('cm-fact-frz-'));
  const lock = json(dir, 'conversation-lock.json');
  if (mutate) mutate(lock);
  const bytes = canonicalBytes(lock);
  const hash = sha256(bytes);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${hash}  conversation-lock.json\n`);
  mkdirSync(join(dir, '.lock-history'));
  writeFileSync(join(dir, '.lock-history', `${hash}.json`), bytes);
  return dir;
}
const editLock = (dir, fn) => { const l = json(dir, 'conversation-lock.json'); fn(l); writeFileSync(join(dir, 'conversation-lock.json'), canonicalBytes(l)); };
/** Change fees.md and its SOURCES.json row, as a re-capture would. */
function changeSource(dir) {
  const p = join(dir, 'sources', 'website', 'fees.md');
  const text = `${readFileSync(p, 'utf8')}\nNew: a locker costs 5.00 EUR.\n`;
  writeFileSync(p, text);
  const s = json(dir, 'sources/SOURCES.json');
  const row = s.sources.find((x) => x.id === 'src.site.fees');
  row.sha256 = sha256(Buffer.from(text));
  row.bytes = Buffer.byteLength(text);
  writeFileSync(join(dir, 'sources', 'SOURCES.json'), `${JSON.stringify(s, null, 2)}\n`);
  return row.sha256;
}

test('freeze keeps a bound row while the entry is unchanged, even when it was deleted by hand', () => {
  const dir = frozenBase();
  const before = fact(json(dir, 'conversation-lock.json'), 'fact.fee').provenance.bound;
  editLock(dir, (l) => { delete fact(l, 'fact.fee').provenance.bound; });
  const r = cm('freeze', '--bot', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(fact(json(dir, 'conversation-lock.json'), 'fact.fee').provenance.bound, before);
});

test('freeze writes bound rows for a new entry and rewrites them when its spans change', () => {
  const dir = frozenBase((l) => { delete fact(l, 'fact.age').provenance.bound; delete fact(l, 'fact.induction').provenance.bound; });
  const sha = json(dir, 'sources/SOURCES.json').sources.find((x) => x.id === 'src.site.fees').sha256;
  editLock(dir, (l) => { fact(l, 'fact.induction').provenance.spans[0].quote = 'The induction takes about 90 minutes.'; });
  const r = cm('freeze', '--bot', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lock = json(dir, 'conversation-lock.json');
  assert.deepEqual(fact(lock, 'fact.age').provenance.bound, [{ source_id: 'src.site.fees', sha256: sha }], 'first freeze of the entry');
  assert.deepEqual(fact(lock, 'fact.induction').provenance.bound, [{ source_id: 'src.site.fees', sha256: sha }]);
  assert.equal(lock.facts.find((f) => f.id === 'fact.hours').provenance.bound.length, 1, 'every fact citing a source');
});

test('a changed source keeps the old hash, so CM-FACT-003 fires; --reconfirm rewrites only the named entry', () => {
  const dir = frozenBase();
  const old = fact(json(dir, 'conversation-lock.json'), 'fact.fee').provenance.bound[0].sha256;
  const fresh = changeSource(dir);
  // CM-FACT-003 is v1 since PLAN step 57: a final freeze stops while other entries still bind the old hash and saves
  // nothing; --draft saves the re-confirmed entry so the owner can go on entry by entry.
  const before = readFileSync(join(dir, 'conversation-lock.json'));
  const refused = cm('freeze', '--bot', dir, '--reconfirm', 'fact.induction');
  assert.equal(refused.status, 1, refused.stdout + refused.stderr);
  assert.match(refused.stdout, /CM-FACT-003/);
  assert.deepEqual(readFileSync(join(dir, 'conversation-lock.json')), before, 'nothing was saved');
  const r = cm('freeze', '--bot', dir, '--draft', '--reconfirm', 'fact.induction');
  assert.ok([0, 1].includes(r.status), r.stdout + r.stderr);
  const lock = json(dir, 'conversation-lock.json');
  assert.equal(fact(lock, 'fact.induction').provenance.bound[0].sha256, fresh);
  for (const id of ['fact.fee', 'fact.fee.2025', 'fact.age']) assert.equal(fact(lock, id).provenance.bound[0].sha256, old, id);
  assert.equal(lock.sources.find((s) => s.id === 'src.site.fees').sha256, fresh);
  const g0 = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }, { includeLater: true });
  const stale = g0.findings.filter((f) => f.rule === 'CM-FACT-003').map((f) => f.pointer.split('/').slice(0, 3).join('/'));
  const at = (id) => `/facts/${lock.facts.findIndex((f) => f.id === id)}`;
  assert.deepEqual(stale.sort(), [at('fact.fee'), at('fact.fee.2025'), at('fact.age')].sort());
});

test('--reconfirm of an unknown id, or of an entry citing no source, is exit 2 and writes nothing', () => {
  const dir = frozenBase();
  const before = readFileSync(join(dir, 'conversation-lock.json'));
  const r = cm('freeze', '--bot', dir, '--reconfirm', 'fact.none');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /fact\.none/);
  const c = cm('freeze', '--bot', dir, '--reconfirm', 'role');
  assert.equal(c.status, 2);
  assert.deepEqual(readFileSync(join(dir, 'conversation-lock.json')), before);
});

test('a lock older than schema 1.5.0 gets no bound rows', () => {
  const dir = frozenBase((l) => {
    l.meta.schemaVersion = '1.4.0';
    for (const f of l.facts) delete f.provenance.bound;
  });
  const r = cm('freeze', '--bot', dir, '--draft');
  assert.notEqual(r.status, 2, r.stdout + r.stderr);
  const lock = json(dir, 'conversation-lock.json');
  assert.equal(lock.meta.status, 'draft', 'the draft was saved');
  assert.ok(lock.facts.every((f) => f.provenance.bound === undefined));
});

// ---------------------------------------------------------------------------------------------------------------------
// M6-EVAL E6-06 and F-085: confirmations carry through drafts, and a provenance edit that changes nothing never rebinds.

const FEES = ['fact.fee', 'fact.fee.2025', 'fact.induction', 'fact.age'];
const staleIds = (dir) => {
  const lock = json(dir, 'conversation-lock.json');
  const g0 = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  return [...new Set(g0.findings.filter((f) => f.rule === 'CM-FACT-003').map((f) => lock.facts[Number(f.pointer.split('/')[2])].id))].sort();
};

test('F-085: each draft re-confirmation carries into the next freeze, and the final freeze then passes', () => {
  const dir = frozenBase();
  const fresh = changeSource(dir);
  for (const id of FEES) {
    const r = cm('freeze', '--bot', dir, '--draft', '--reconfirm', id);
    assert.ok([0, 1].includes(r.status), r.stdout + r.stderr);
  }
  const fin = cm('freeze', '--bot', dir);
  assert.equal(fin.status, 0, fin.stdout + fin.stderr);
  const lock = json(dir, 'conversation-lock.json');
  for (const id of FEES) assert.equal(fact(lock, id).provenance.bound[0].sha256, fresh, id);
});

test('F-085: --reconfirm takes several ids, comma-separated', () => {
  const dir = frozenBase();
  const fresh = changeSource(dir);
  const r = cm('freeze', '--bot', dir, '--reconfirm', FEES.join(','));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const id of FEES) assert.equal(fact(json(dir, 'conversation-lock.json'), id).provenance.bound[0].sha256, fresh, id);
  const bad = cm('freeze', '--bot', dir, '--reconfirm', 'fact.fee,fact.none');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /fact\.none/);
});

test('E6-06: reordering source_ids, duplicating or re-anchoring a span, or adding a new entry never re-confirms a changed source', () => {
  const dir = frozenBase((l) => { fact(l, 'fact.fee').provenance.source_ids.push('src.site.faq'); });
  changeSource(dir);
  editLock(dir, (l) => {
    fact(l, 'fact.fee').provenance.source_ids.reverse();
    const ind = fact(l, 'fact.induction').provenance;
    ind.spans.push(structuredClone(ind.spans[0]));
    fact(l, 'fact.age').provenance.spans[0].quote = 'under 16 need a guardian';
    l.facts.push({ ...structuredClone(fact(l, 'fact.fee.2025')), id: 'fact.fee.2025b' });
  });
  const r = cm('freeze', '--bot', dir, '--draft');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.deepEqual(staleIds(dir), [...FEES, 'fact.fee.2025b'].sort());
  // A second draft that drops the source and a third that cites it again do not launder the old row either.
  editLock(dir, (l) => { fact(l, 'fact.fee').provenance.source_ids = ['src.site.faq']; fact(l, 'fact.fee').provenance.spans = []; });
  cm('freeze', '--bot', dir, '--draft');
  editLock(dir, (l) => {
    const base = json(join(HERE, 'base'), 'conversation-lock.json');
    fact(l, 'fact.fee').provenance = { ...structuredClone(fact(base, 'fact.fee').provenance), source_ids: ['src.site.fees', 'src.site.faq'] };
    delete fact(l, 'fact.fee').provenance.bound;
  });
  cm('freeze', '--bot', dir, '--draft');
  assert.ok(staleIds(dir).includes('fact.fee'));
  assert.equal(cm('freeze', '--bot', dir).status, 1, 'the final freeze still refuses');
});
