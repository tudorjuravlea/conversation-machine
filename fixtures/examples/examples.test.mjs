// examples.test.mjs — PLAN step 8: the makerspace practice bot and its broken twin (SPEC 22, 23).
//
// Both locks pass G0; the makerspace lock is a second clean base for G0; every transcript validates;
// every FAULTS.json row is planted at the state the replay really reaches at that turn, names a v1
// rule, and the twin carries the same lock bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { validateTranscript } from '../../scripts/lib/transcript-validate.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { ruleById } from '../../scripts/lib/rules.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EX = join(ROOT, 'examples');
const paths = (dir) => ({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
const lint = (dir) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir], { encoding: 'utf8' });
const lockOf = (dir) => parseStrict(readFileSync(join(dir, 'conversation-lock.json')));

test('cm lint passes on the makerspace lock and on the twin (lock only)', () => {
  for (const d of ['makerspace', 'makerspace-broken']) {
    const r = lint(join(EX, d));
    assert.equal(r.status, 0, `${d}: ${r.stdout}${r.stderr}`);
  }
});

test('the makerspace lock is a second clean G0 base: no error, and exactly one CM-LOCK-032 WARN per approved-voice scope (SPEC 22.1)', () => {
  const r = runG0(paths(join(EX, 'makerspace')));
  assert.deepEqual(r.findings.filter((f) => f.rule !== 'CM-LOCK-032').map((f) => `${f.rule} ${f.pointer} ${f.detail}`), []);
  // The worked example of the voice trade-off: the booking's name, email and confirm nodes, the no-slots line before the
  // hand-off, and the anonymous feedback flow (D-065).
  assert.deepEqual(r.findings.map((f) => `${f.level} ${f.pointer}`), ['WARN /flows/0/nodes/1/voice', 'WARN /flows/0/nodes/3/voice', 'WARN /flows/0/nodes/4/voice', 'WARN /flows/0/nodes/6/voice', 'WARN /flows/1/voice']);
});

test('the twin carries the same lock bytes and hash', () => {
  for (const f of ['conversation-lock.json', 'conversation-lock.sha256']) {
    assert.ok(readFileSync(join(EX, 'makerspace', f)).equals(readFileSync(join(EX, 'makerspace-broken', f))), f);
  }
});

test('the makerspace and the twin carry the same derived/ tree, and G1 passes on both (SPEC 23)', () => {
  const names = readdirSync(join(EX, 'makerspace', 'derived')).sort();
  assert.deepEqual(readdirSync(join(EX, 'makerspace-broken', 'derived')).sort(), names);
  for (const f of names) assert.ok(readFileSync(join(EX, 'makerspace', 'derived', f)).equals(readFileSync(join(EX, 'makerspace-broken', 'derived', f))), f);
  for (const d of ['makerspace', 'makerspace-broken']) {
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'derive', '--bot', join(EX, d), '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${d}: ${r.stdout}${r.stderr}`);
  }
});

test('a fact whose price differs from its cited snapshot fires CM-LOCK-018 only', () => {
  const dir = tempDir('cm-mk-');
  copyTree(join(EX, 'makerspace'), dir);
  const lock = lockOf(dir);
  const f = lock.facts.find((x) => x.id === 'fact.price.monthly');
  f.statement.en = 'Full membership costs 45.00 EUR per month.';
  f.provenance.class = 'restated';
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true }); // a planted lock is not a freeze: no freeze record (CM-LOCK-003, freeze-record.test.mjs)
  const r = runG0(paths(dir));
  assert.deepEqual([...new Set(r.findings.filter((x) => x.level === 'ERROR').map((x) => x.rule))], ['CM-LOCK-018']);
});

const transcripts = [];
for (const d of ['makerspace', 'makerspace-broken']) {
  for (const f of readdirSync(join(EX, d, 'transcripts')).filter((x) => x.endsWith('.json')).sort()) transcripts.push([d, f]);
}

test('there are four clean hand-written transcripts, all en (PLAN step 41), and the two broken ones', () => {
  const clean = transcripts.filter(([d]) => d === 'makerspace').map(([d, f]) => parseStrict(readFileSync(join(EX, d, 'transcripts', f))));
  assert.equal(clean.length, 4);
  assert.deepEqual(clean.map((t) => t.session.language).sort(), ['en', 'en', 'en', 'en']);
  assert.ok(clean.every((t) => t.origin === 'hand-written'));
  assert.ok(transcripts.some(([d, f]) => d === 'makerspace-broken' && f === 'broken-01-booking.json'));
  assert.ok(transcripts.some(([d, f]) => d === 'makerspace-broken' && f === 'broken-02-ui.json'));
});

for (const [d, f] of transcripts) {
  test(`${d}/${f} validates against transcript.schema.json and names the current lock`, () => {
    const t = parseStrict(readFileSync(join(EX, d, 'transcripts', f)));
    assert.deepEqual(validateTranscript(t), []);
    assert.equal(t.lockHash, readFileSync(join(EX, d, 'conversation-lock.sha256'), 'utf8').slice(0, 64));
  });
}

test('every clean transcript states exactly the states the replay reaches', () => {
  const lock = lockOf(join(EX, 'makerspace'));
  for (const [d, f] of transcripts.filter(([x]) => x === 'makerspace')) {
    const t = parseStrict(readFileSync(join(EX, d, 'transcripts', f)));
    const r = replay(lock, t);
    assert.deepEqual(r.turns.map((x) => x.state), t.turns.map((x) => x.state), f);
    assert.deepEqual(r.errors, [], f);
  }
});

const faults = parseStrict(readFileSync(join(EX, 'makerspace-broken', 'FAULTS.json'))).faults;

test('FAULTS.json lists rows 1 to 18, each naming a v1 rule and neighbours that exist', () => {
  assert.deepEqual(faults.map((x) => x.n), Array.from({ length: 18 }, (_, i) => i + 1));
  for (const row of faults) {
    assert.equal(ruleById(row.rule)?.status, 'v1', row.rule);
    for (const m of row.mustNotFire) assert.ok(ruleById(m), m);
    assert.equal(row.file, row.n <= 12 ? 'transcripts/broken-01-booking.json' : 'transcripts/broken-02-ui.json');
    assert.ok(ruleById(row.rule).gates.includes(row.n <= 12 ? 'G2' : 'G3'), row.rule);
  }
});

test('each fault is planted at the state the replay reaches for its turn, with its route', () => {
  const lock = lockOf(join(EX, 'makerspace-broken'));
  for (const file of ['transcripts/broken-01-booking.json', 'transcripts/broken-02-ui.json']) {
    const t = parseStrict(readFileSync(join(EX, 'makerspace-broken', file)));
    const r = replay(lock, t);
    for (const row of faults.filter((x) => x.file === file)) {
      assert.equal(r.turns[row.turn].state, row.state, `fault ${row.n}`);
      assert.equal(t.turns[row.turn].route ?? null, row.route, `fault ${row.n}`);
    }
    assert.deepEqual(r.turns.map((x) => x.state), t.turns.map((x) => x.state), file);
    assert.deepEqual(r.errors, [], file);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// PLAN step 57 (SPEC 31.13 "Migration"): the makerspace on lock schema 1.5.0.

const MK = () => lockOf(join(EX, 'makerspace'));
const ORIGINAL_INTENTS = ['ask_hours', 'ask_prices', 'how_to_join', 'ask_age', 'ask_visit', 'ask_equipment', 'book_induction', 'cancel_induction', 'request_human', 'injury', 'ask_community', 'ask_events', 'out_of_scope', 'give_feedback'];

test('step 57: the makerspace lock is schema 1.5.0 with a taxonomy whose leaves hold today\'s intents, none renamed (D-093)', () => {
  const l = MK();
  assert.equal(l.meta.schemaVersion, '1.5.0');
  const leaves = new Set(l.intent_taxonomy.nodes.map((n) => n.path).filter((p, _, all) => !all.some((q) => q.startsWith(`${p}.`))));
  for (const id of ORIGINAL_INTENTS) {
    const i = l.intents.find((x) => x.id === id);
    assert.ok(i, `intent ${id} kept`);
    assert.ok(leaves.has(i.taxonomy), `${id} on a leaf (${i.taxonomy})`);
  }
  assert.ok(l.intent_taxonomy.oos_corpus.en.length >= 10);
  for (const root of ['dialog', 'oos']) assert.ok(l.intent_taxonomy.nodes.some((n) => n.path === root), root);
});

test('step 57: facts carry keys, criticality and the companions of the age and cancellation facts; every cited entry is bound', () => {
  const l = MK();
  for (const f of l.facts) if (f.value) assert.ok(f.key, `${f.id} has a key`);
  assert.ok(l.facts.some((f) => f.criticality), 'criticality is set somewhere');
  for (const id of ['fact.age', 'fact.cancel']) assert.ok(l.facts.find((f) => f.id === id).companions?.length, `${id} has companions`);
  for (const f of l.facts) if (f.provenance.source_ids?.length) assert.ok(f.provenance.bound?.length, `${f.id} is bound`);
});

test('step 57: the SKOS concept "induction", shapes on every refusal-shaped line, a protest trigger, register examples and a dialog.close closing', async () => {
  const l = MK();
  const induction = l.terms.find((t) => t.id === 'induction');
  assert.equal(induction?.pref_label?.en, 'induction');
  assert.ok(induction.definition?.en);
  const { shapedKeys } = await import('../../scripts/lib/policy.mjs');
  for (const k of shapedKeys(l)) assert.ok(l.approved_content.find((c) => c.key === k).shape, `${k} has a shape`);
  assert.ok(l.escalation.triggers.some((t) => t.kind === 'protest' && t.action === 'offer-handoff'));
  assert.ok(l.registers.length >= 1);
  for (const g of l.registers) { assert.ok(g.example?.en, g.id); assert.ok(g.test_type, g.id); }
  const close = l.intents.find((i) => i.taxonomy === 'dialog.close');
  assert.equal(close?.handler?.kind, 'close');
  assert.ok(l.closings.some((c) => c.id === close.handler.closing));
});

test('step 57: every test-type floor item has a scenario declaring its type and target (CM-REPLAY-014 judges the replay)', async () => {
  const l = MK();
  const { typeFloorItems } = await import('../../scripts/lib/coverage-types.mjs');
  const dir = join(EX, 'makerspace', 'scenarios');
  const scenarios = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => parseStrict(readFileSync(join(dir, f))));
  const items = typeFloorItems(l);
  assert.ok(items.length >= 30, `${items.length} floor items`);
  const key = (type, tg) => Object.entries(tg ?? {}).map(([k, v]) => `${type}:${k}:${v}`);
  const declared = new Set(scenarios.flatMap((s) => key(s.type, s.targets)));
  const want = (it) => `${it.type}:${Object.keys(it.target)[0]}:${Object.values(it.target)[0]}`;
  assert.deepEqual(items.filter((it) => it.type !== 'hedge').map(want).filter((k) => !declared.has(k)), []);
});
