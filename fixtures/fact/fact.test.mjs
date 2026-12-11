// fact.test.mjs — PLAN step 52: facts that know their validity, version, certainty and caveats in G0 (SPEC 31.1 A1 to
// A6; D-097, D-100 to D-104), and what facts_lookup gives (A1, the 1.8.0 row).
//
//   - g0-facts.mjs: every row of fixtures/fact/manifest.json fires exactly its rule through the negatives library with
//     later rules included (D-119); the clean base fires nothing; every ERROR carries a fix and every patch holds
//     (CM-META-007); CM-FACT-003 patches only when every span still resolves by its quote; the key is required from
//     1.5.0 only; disjoint dates resolve a conflict; a range display carries its approximator; an attributed fact
//     needs its source in the statement; a firm statement may not hedge its figure; an approved decision excuses an
//     ambiguous repair; findings carry `payload` and `criticality` (D-142); a v1-only run reports none of them;
//   - facts.mjs: a superseded fact is never in facts_lookup, selectFacts or the server rows; a non-firm fact's row
//     carries `certainty`, a firm one none; the generated output schema allows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir, copyTree } from '../lib/tmp.mjs';
import { judgeFixture, readManifests, checkFixes } from '../../scripts/negatives.mjs';
import { runG0, atLeast } from '../../scripts/lib/g0.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { checkFacts, RULE_IDS } from '../../scripts/lib/g0-facts.mjs';
import { factsLookup, selectFacts, serverRows, FACTS_LOOKUP_OUTPUT_SCHEMA } from '../../scripts/lib/facts.mjs';
import { candidatesWithParagraphs, resolveSpan } from '../../scripts/lib/spans.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const BASE = join(HERE, 'base');
const readLock = (dir) => JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'));
const paths = (dir) => ({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
const runDir = (dir, opts = { includeLater: true }) => runG0(paths(dir), opts);
const firing = (fs) => fs.filter((f) => f.level !== 'SKIP');
const rulesOf = (fs) => [...new Set(firing(fs).map((f) => f.rule))].sort();
const fact = (l, id) => l.facts.find((f) => f.id === id);

/** A temp copy of the base with `mutate(lock)` applied and the hash rewritten. */
function variant(mutate, from = BASE) {
  const dir = copyTree(from, tempDir('cm-fact-'));
  const lock = readLock(dir);
  mutate(lock, dir);
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return dir;
}

// ---------------------------------------------------------------------------------------------------------------------
// g0-facts.mjs

test('RULE_IDS are CM-FACT-001 to 008', () => {
  assert.deepEqual([...RULE_IDS], ['CM-FACT-001', 'CM-FACT-002', 'CM-FACT-003', 'CM-FACT-004', 'CM-FACT-005', 'CM-FACT-006', 'CM-FACT-007', 'CM-FACT-008']);
});

test('the clean base fires nothing, later rules included', () => {
  const r = runDir(BASE);
  assert.equal(r.setup, undefined);
  assert.deepEqual(firing(r.findings).map((f) => `${f.rule} ${f.pointer} ${f.detail}`), []);
});

test('every fact fixture fires exactly its rule (judgeFixture, later rules included)', async () => {
  const rows = readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'fact');
  assert.equal(rows.length, 12);
  // CM-LOCK-025-duplicate (PLAN step 59) is a G0 row on the 1.5.0 fact base; every CM-FACT rule has a row.
  assert.deepEqual([...new Set(rows.map((r) => r.rule))].filter((r) => r.startsWith('CM-FACT')).sort(), [...RULE_IDS]);
  for (const row of rows) assert.equal(await judgeFixture(row, { includeLater: true }), null, row.id);
});

test('since PLAN step 57 a v1 run reports each fixture\'s CM-FACT rule without includeLater', () => {
  for (const row of readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'fact')) {
    assert.deepEqual([...new Set(runDir(join(HERE, row.id), {}).findings.filter((f) => (f.rule.startsWith('CM-FACT') || f.rule === row.rule) && f.level !== 'SKIP').map((f) => f.rule))], [row.rule], row.id);
  }
});

test('every ERROR carries a fix, and every patch removes its finding and adds none (CM-META-007)', () => {
  for (const row of readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'fact')) {
    const dir = join(HERE, row.id);
    const run = (p) => runG0(p, { includeLater: true });
    for (const f of run(paths(dir)).findings.filter((x) => x.level === 'ERROR')) assert.ok(f.fix?.text, `${row.id}: ${f.rule} has no fix`);
    assert.deepEqual(checkFixes({ dir, runG0: run }), [], row.id);
  }
});

test('CM-FACT-003: a patch with the new hash when every span resolves by its quote; none for a paragraph span', () => {
  const stale = runDir(join(HERE, 'CM-FACT-003')).findings.find((f) => f.rule === 'CM-FACT-003');
  assert.match(stale.fix.text, /changed after/);
  const lock = readLock(BASE);
  const src = lock.sources.find((s) => s.id === 'src.site.fees');
  assert.deepEqual(stale.fix.patch, [{ op: 'replace', path: `${stale.pointer}`, value: src.sha256 }]);
  const dir = variant((l, d) => {
    const f = fact(l, 'fact.induction');
    const text = readFileSync(join(d, 'sources', 'website', 'fees.md'), 'utf8');
    const para = candidatesWithParagraphs(text).find((c) => c.text === 'The induction takes about 90 minutes.').paragraph;
    f.provenance.spans = [{ source_id: 'src.site.fees', paragraph: para }];
    f.provenance.bound[0].sha256 = 'b'.repeat(64);
  });
  const fs = runDir(dir).findings;
  assert.deepEqual(rulesOf(fs), ['CM-FACT-003']);
  assert.equal(fs.find((f) => f.rule === 'CM-FACT-003').fix.patch, undefined);
});

test('CM-FACT-003: a bound row naming no source fails', () => {
  const dir = variant((l) => { fact(l, 'fact.age').provenance.bound[0].source_id = 'src.site.gone'; });
  assert.ok(runDir(dir).findings.some((f) => f.rule === 'CM-FACT-003' && /src\.site\.gone/.test(f.detail)));
});

test('CM-FACT-001: a cycle between two superseded facts is found on its own', () => {
  const P = { class: 'default', decided: '2026-12-01' };
  const lock = { meta: { languages: ['en'], schemaVersion: '1.5.0' }, facts: [
    { id: 'a', topic: 't', status: 'superseded', key: 'k', supersedes: ['b'], provenance: P },
    { id: 'b', topic: 't', status: 'superseded', key: 'k', supersedes: ['a'], provenance: P },
  ] };
  const fs = checkFacts(lock, { atLeast: () => true, candidates: () => [], span: () => ({ ok: false }), answerSummary: () => null }).findings;
  assert.deepEqual(fs.map((f) => f.rule), ['CM-FACT-001']);
  assert.match(fs[0].detail, /cycle: a -> b -> a|cycle: b -> a -> b/);
});

test('CM-FACT-002: the key is required from schema 1.5.0 only', () => {
  const lock = readLock(join(HERE, 'CM-FACT-002-key'));
  const ctx = (v) => ({ ...ctxOf(join(HERE, 'CM-FACT-002-key')), atLeast: (min) => atLeast(v, min) });
  assert.ok(checkFacts(lock, ctx('1.5.0')).findings.some((f) => f.rule === 'CM-FACT-002'));
  assert.ok(!checkFacts(lock, ctx('1.4.0')).findings.some((f) => f.rule === 'CM-FACT-002'));
});

test('CM-FACT-002: disjoint validity dates resolve a conflict; overlapping ones and open bounds do not', () => {
  const add = (l, from, to) => {
    fact(l, 'fact.induction').valid_to = to;
    l.facts.push({ id: 'fact.induction.next', topic: 'fees', status: 'known', key: 'induction.length', valid_from: from,
      statement: { en: 'A refresher takes 60 minutes.' }, value: { type: 'duration', canonical: '60 min', display: { en: '60 minutes' } },
      labels: { en: ['refresher'] }, provenance: structuredClone(fact(l, 'fact.induction').provenance) });
    fact(l, 'fact.induction.next').provenance.class = 'verbatim';
    fact(l, 'fact.induction.next').provenance.spans[0].quote = 'A refresher takes 60 minutes.';
  };
  assert.deepEqual(rulesOf(runDir(variant((l) => add(l, '2027-01-01', '2026-12-31'))).findings), []);
  assert.deepEqual(rulesOf(runDir(variant((l) => add(l, '2026-06-01', '2026-12-31'))).findings), ['CM-FACT-002']);
  assert.deepEqual(rulesOf(runDir(variant((l) => { add(l, '2027-01-01', undefined); delete fact(l, 'fact.induction').valid_to; })).findings), ['CM-FACT-002']);
});

test('CM-FACT-006: a range display carries its approximator; attribution and the firm side', () => {
  const range = variant((l) => {
    const f = fact(l, 'fact.induction');
    f.certainty.range = { lo: '60 min', hi: '90 min' };
    f.value.display.en = '60 minutes to 90 minutes';
    f.provenance.spans.push({ source_id: 'src.site.fees', quote: 'A refresher takes 60 minutes.' });
  });
  assert.deepEqual(rulesOf(runDir(range).findings), [], 'a display that is the range');
  const noMarker = variant((l) => { fact(l, 'fact.induction').value.display.en = '90 minutes'; });
  assert.deepEqual(rulesOf(runDir(noMarker).findings), ['CM-FACT-006'], 'a display without the cue');
  const attributed = variant((l) => {
    const f = fact(l, 'fact.induction');
    f.certainty = { class: 'attributed', cue: { en: 'according to' }, attribution: { source: { en: 'the trainer' } } };
    f.statement.en = 'According to the trainer, the induction takes about 90 minutes.';
    f.value.display.en = 'about 90 minutes, according to the trainer';
    f.provenance.class = 'restated';
  });
  assert.deepEqual(rulesOf(runDir(attributed).findings), []);
  const noSource = variant((l) => {
    const f = fact(l, 'fact.induction');
    f.certainty = { class: 'attributed', cue: { en: 'according to' }, attribution: { source: { en: 'the website' } } };
    f.statement.en = 'According to the trainer, the induction takes about 90 minutes.';
    f.value.display.en = 'about 90 minutes, according to the trainer';
    f.provenance.class = 'restated';
  });
  assert.deepEqual(rulesOf(runDir(noSource).findings), ['CM-FACT-006']);
  const hedgedCue = variant((l) => {
    const f = fact(l, 'fact.induction');
    f.certainty = { class: 'hedged', cue: { en: 'about' } };
  });
  assert.deepEqual(rulesOf(runDir(hedgedCue).findings), ['CM-FACT-006'], '"about" is an approximator, not a hedge');
  const firmHedge = variant((l) => {
    const f = fact(l, 'fact.age');
    f.statement.en = 'Members under 16 usually need a guardian and a signed form.';
    f.provenance.class = 'restated';
  });
  assert.deepEqual(rulesOf(runDir(firmHedge).findings), ['CM-FACT-006'], 'a firm statement with a hedge in the figure\'s sentence');
});

test('CM-FACT-005: an approved decision named by the fact excuses the ambiguous repair', () => {
  const dir = variant((l) => {
    l.decisions.push({ id: 'DEC-052', date: '2026-12-01', scope: 'fact.deposit', decision: 'The deposit is 30.00 EUR; the fee is a separate figure.', status: 'approved', by: 'owner' });
    fact(l, 'fact.deposit').decision_id = 'DEC-052';
  }, join(HERE, 'CM-FACT-005'));
  assert.deepEqual(rulesOf(runDir(dir).findings), []);
});

test('CM-FACT-008: a named companion fact must be public, current and state the anchor', () => {
  const ok = variant((l) => { fact(l, 'fact.age').companions = [{ id: 'induction', anchors: { en: ['induction'] }, fact: 'fact.induction' }]; });
  assert.deepEqual(rulesOf(runDir(ok).findings), []);
  const superseded = variant((l) => { fact(l, 'fact.age').companions = [{ id: 'fee', anchors: { en: ['2025'] }, fact: 'fact.fee.2025' }]; });
  assert.deepEqual(rulesOf(runDir(superseded).findings), ['CM-FACT-008']);
  const missing = variant((l) => { fact(l, 'fact.age').companions = [{ id: 'x', anchors: { en: ['guardian'] }, fact: 'fact.none' }]; });
  assert.deepEqual(rulesOf(runDir(missing).findings), ['CM-FACT-008']);
  const empty = variant((l) => { fact(l, 'fact.age').companions[0].anchors.en = []; });
  assert.deepEqual(rulesOf(runDir(empty).findings), ['CM-FACT-008']);
});

test('CM-FACT-004 also judges approved content, and an interview answer with the figure is a second trace', () => {
  const content = variant((l) => {
    const c = l.approved_content.find((x) => x.key === 'answer.topic');
    c.text.en = 'Membership costs 20.00 EUR a month.';
    c.provenance = { class: 'restated', decided: '2026-12-01', source_ids: ['src.site.fees'], spans: [{ source_id: 'src.site.fees', quote: 'Membership costs 20.00 EUR, no, 25.00 EUR a month.' }] };
  });
  assert.deepEqual(rulesOf(runDir(content).findings), ['CM-FACT-004']);
  const dir = join(HERE, 'CM-FACT-004');
  const lock = readLock(dir);
  fact(lock, 'fact.fee').provenance.interview_ids = ['int-01#q08'];
  const answer = (summary) => ({ ...ctxOf(dir), answerSummary: (iid) => (iid === 'int-01#q08' ? summary : null) });
  assert.ok(!checkFacts(lock, answer('Membership is 20.00 EUR a month for students.')).findings.some((f) => f.rule === 'CM-FACT-004'), 'the owner states 20.00 EUR');
  assert.ok(checkFacts(lock, answer('Membership is 20.00 EUR, sorry, 25.00 EUR.')).findings.some((f) => f.rule === 'CM-FACT-004'), 'the owner corrects it too');
});

test('findings carry payload and criticality for the severity table (D-142)', () => {
  const lock = readLock(join(HERE, 'CM-FACT-004'));
  const f = checkFacts(lock, ctxOf(join(HERE, 'CM-FACT-004'))).findings.find((x) => x.rule === 'CM-FACT-004');
  assert.equal(f.payload, 'money');
  assert.equal(f.criticality, 'financial');
  assert.match(f.fix.text, /25\.00 EUR/, 'the fix names the later value');
  const age = readLock(join(HERE, 'CM-FACT-008'));
  assert.equal(checkFacts(age, ctxOf(join(HERE, 'CM-FACT-008'))).findings.find((x) => x.rule === 'CM-FACT-008').criticality, 'legal');
});

test('runG0 passes a part finding\'s payload and criticality on to the finding (D-142, D-205)', () => {
  const f = runDir(join(HERE, 'CM-FACT-004')).findings.find((x) => x.rule === 'CM-FACT-004');
  assert.equal(f.payload, 'money');
  assert.equal(f.criticality, 'financial');
});

/** A G0 ctx over a bot folder, built as runG0 builds it (no interview answers). */
function ctxOf(dir) {
  const lock = readLock(dir);
  const texts = new Map();
  const text = (sid) => {
    if (!texts.has(sid)) { const s = lock.sources.find((x) => x.id === sid); texts.set(sid, s ? readFileSync(join(dir, 'sources', s.locator), 'utf8') : null); }
    return texts.get(sid);
  };
  return {
    text,
    span: (sp) => { const t = text(sp.source_id); return t === null ? { ok: false } : resolveSpan(sp, t); },
    candidates: (sid) => (text(sid) === null ? [] : candidatesWithParagraphs(text(sid))),
    bytes: (loc) => readFileSync(join(dir, 'sources', String(loc))),
    atLeast: (v) => atLeast(lock.meta.schemaVersion, v),
    answerSummary: () => null,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// facts.mjs

test('a superseded fact is absent from facts_lookup, selectFacts and the server rows', () => {
  const lock = readLock(BASE);
  const ids = (rows) => rows.map((r) => r.id);
  const look = ids(factsLookup(lock, { topic: 'fees' }, 'en', '2026-12-01').facts);
  assert.ok(look.includes('fact.fee'));
  assert.ok(!look.includes('fact.fee.2025'));
  assert.ok(!ids(selectFacts(lock, { previousTopics: ['fees'], language: 'en', date: '2026-12-01' }).facts).includes('fact.fee.2025'));
  assert.ok(!ids(serverRows(lock, { topics: ['fees'] }, 'en', '2026-12-01').facts).includes('fact.fee.2025'));
  // A tag carried only by the superseded fact narrows nothing.
  fact(lock, 'fact.fee.2025').tags = ['old'];
  assert.deepEqual(ids(serverRows(lock, { topics: ['fees'], tags: ['old'] }, 'en', '2026-12-01').facts), look);
});

test('a non-firm fact\'s row carries its certainty class; a firm fact\'s row has none', () => {
  const rows = factsLookup(readLock(BASE), { topic: 'fees' }, 'en', '2026-12-01').facts;
  assert.equal(rows.find((r) => r.id === 'fact.induction').certainty, 'approximate');
  assert.ok(!('certainty' in rows.find((r) => r.id === 'fact.fee')));
  const firm = readLock(BASE);
  fact(firm, 'fact.induction').certainty = { class: 'firm' };
  assert.ok(!('certainty' in factsLookup(firm, { topic: 'fees' }, 'en', '2026-12-01').facts.find((r) => r.id === 'fact.induction')));
});

test('the generated facts_lookup output schema allows the certainty of a row', () => {
  const row = FACTS_LOOKUP_OUTPUT_SCHEMA.properties.facts.items;
  assert.deepEqual(row.properties.certainty, { type: 'string', maxLength: 20, enum: ['firm', 'approximate', 'hedged', 'attributed'] });
  assert.deepEqual(row.required, ['id', 'text']);
});

test('CM-FACT-006 and 007 need the 1.5.0 certainty field: a lock of an older schema gets one SKIP each (D-092; PLAN step 57)', () => {
  // The CM-FACT-007 fixture: a firm fact whose cited source hedges its figure, and a statement that softens it.
  const dir = copyTree(join(HERE, 'CM-FACT-007'), tempDir('cm-fact-old-'));
  const lock = JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'));
  const old = structuredClone(lock);
  old.meta.schemaVersion = '1.3.0';
  const bytes = canonicalBytes(old);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  const fs = runDir(dir, {}).findings.filter((f) => f.rule === 'CM-FACT-006' || f.rule === 'CM-FACT-007');
  assert.deepEqual(fs.map((f) => [f.rule, f.level, f.pointer]), [['CM-FACT-006', 'SKIP', '/meta/schemaVersion'], ['CM-FACT-007', 'SKIP', '/meta/schemaVersion']]);
  assert.match(fs[0].detail, /schema 1\.5\.0/);
});
