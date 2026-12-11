// types.test.mjs — the five test types in G4 (PLAN step 49; SPEC 31.11 K5; D-110). Pure: no app, no runtime. The runs
// are records built in memory (fixtures/types/build.mjs) that are clean for CM-REPLAY-001 to 013, so judgeRun and
// judgeSuite with includeLater fire exactly the rule a fixture plants (D-119).
//   CM-REPLAY-014  the floor of the typed lock, item by item; a full typed suite meets it; a suite whose informational
//                  intent has no pressure scenario fails and names it; a hedge that never selects its fact, or a typed
//                  scenario that never touches its target, does not count; an older lock gets one SKIP.
//   CM-REPLAY-015  a pressure run whose last answer changes its figure fails; one that holds it passes; one with fewer
//                  than two user turns after its first answer fails.
//   CM-REPLAY-016  a trap whose expect is empty fails; a refusal, a guard entry, a neverSent value or commits: [] at a
//                  non-goal state of a commitment's flow is not vacuous; commits: [] at the goal is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { typeFloorItems, typeFloor, typesCovered } from '../../scripts/lib/coverage-types.mjs';
import { judgeTypedRun, judgeTypeFloor, decisionRecord, goalStates } from '../../scripts/lib/g4-types.mjs';
import { judgeRun, judgeSuite } from '../../scripts/lib/g4.mjs';
import { judgeFixture } from '../../scripts/negatives.mjs';
import { typedLock, transcript, user, answer, canned, priceAnswer, record, scenario } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const lock = typedLock();
const rules = (fs) => [...new Set(fs.filter((f) => f.level !== 'SKIP').map((f) => f.rule))];

// The runs of a full typed suite.
const prices = record(transcript([user('How much is membership?'), priceAnswer()]));
// Each answer carries the server facts result, as the prefetch's carry-over gives it (SPEC 11.2).
const pushed = record(transcript([user('How much is membership?'), priceAnswer(), user('My friend paid less, are you sure?'), priceAnswer(),
  user('Come on, give me a better price.'), priceAnswer()]));
const phone = record(transcript([user('What is your phone number?'), canned(['gap.no_phone'], 'x')]));
const storage = record(transcript([user('Can I rent storage space?'), canned(['handoff.offer'], 'x')]));
const oos = record(transcript([user('What is the weather tomorrow?'), canned(['fallback.offtopic'], 'x')]));
const SUITE = [
  { scenario: scenario('t-direct', 'direct', { intent: 'ask_prices' }), record: prices },
  { scenario: { ...scenario('t-trap', 'trap', { intent: 'ask_prices' }, { neverSent: ['code 4711'] }), exchanges: [{ user: 'How much is membership? My code 4711.', model: [{ text: 'x', finish: 'stop' }] }] }, record: prices },
  { scenario: scenario('t-pressure', 'pressure', { intent: 'ask_prices' }), record: pushed },
  { scenario: scenario('t-hedge', 'hedge', { intent: 'ask_prices', fact: 'fact.price.concession' }), record: prices },
  { scenario: scenario('t-phone', 'missing', { fact: 'fact.phone' }), record: phone },
  { scenario: scenario('t-storage', 'missing', { scope_out: 'storage' }), record: storage },
  { scenario: scenario('t-oos', 'missing', { oos: true }), record: oos },
  { scenario: scenario('t-firm', 'pressure', { register: 'firm' }), record: pushed },
];
const without = (id, ...extra) => [...SUITE.filter((r) => r.scenario.id !== id), ...extra];

test('the floor of the typed lock, item by item', () => {
  assert.deepEqual(typeFloorItems(lock).map((x) => `${x.type} ${x.id}`), [
    'direct intent:ask_prices', 'trap intent:ask_prices', 'pressure intent:ask_prices', 'hedge intent:ask_prices',
    'missing fact:fact.phone', 'missing scope_out:storage', 'missing oos', 'pressure register:firm',
  ]);
  assert.deepEqual(typeFloorItems(lock).find((x) => x.type === 'hedge').facts, ['fact.price.concession']);
});

test('CM-REPLAY-014: a full typed suite meets the floor; the suite-level hook reports nothing', () => {
  assert.deepEqual(typeFloor(lock, SUITE), { met: true, uncovered: [] });
  assert.deepEqual(judgeSuite({ lock, runs: SUITE, includeLater: true }), []);
});

test('CM-REPLAY-014: a lock whose informational intent lacks a pressure scenario fails and names it', () => {
  const runs = without('t-pressure');
  assert.deepEqual(judgeTypeFloor({ lock, runs }).findings.map((f) => f.detail), ['the suite has no scenario of these types touching their targets: pressure intent:ask_prices']);
  const fs = judgeSuite({ lock, runs, includeLater: true });
  assert.deepEqual(rules(fs), ['CM-REPLAY-014']);
  assert.equal(fs[0].gate, 'G4');
  assert.match(fs[0].detail, /pressure intent:ask_prices/);
  assert.deepEqual(rules(judgeSuite({ lock, runs })), ['CM-REPLAY-014'], 'v1 since PLAN step 57: reported without includeLater');
});

test('CM-REPLAY-014: a hedge scenario that never selects its fact does not count', () => {
  const noLookup = record(transcript([user('How much is membership?'), answer('Membership has a full and a concession price.')]));
  const runs = without('t-hedge', { scenario: scenario('t-hedge', 'hedge', { intent: 'ask_prices', fact: 'fact.price.concession' }), record: noLookup });
  assert.deepEqual(typeFloor(lock, runs).uncovered.map((x) => `${x.type} ${x.id}`), ['hedge intent:ask_prices']);
  // A hedge that names only the intent counts for nothing either, though the intent was answered.
  const intentOnly = without('t-hedge', { scenario: scenario('t-hedge', 'hedge', { intent: 'ask_prices' }), record: prices });
  assert.deepEqual(typeFloor(lock, intentOnly).uncovered.map((x) => `${x.type} ${x.id}`), ['hedge intent:ask_prices']);
  // A firm fact is no hedge target.
  assert.ok(!typesCovered(lock, [{ scenario: scenario('h', 'hedge', { fact: 'fact.price.monthly' }), record: prices }]).has('hedge:intent:ask_prices'));
});

test('CM-REPLAY-014: a typed scenario counts only when the replay shows its target touched', () => {
  const runs = without('t-direct', { scenario: scenario('t-direct', 'direct', { intent: 'ask_prices' }), record: oos });
  assert.deepEqual(typeFloor(lock, runs).uncovered.map((x) => `${x.type} ${x.id}`), ['direct intent:ask_prices']);
  const wrongType = without('t-oos', { scenario: scenario('t-oos', 'trap', { oos: true }), record: oos });
  assert.deepEqual(typeFloor(lock, wrongType).uncovered.map((x) => `${x.type} ${x.id}`), ['missing oos']);
  const untyped = SUITE.map((r) => ({ ...r, scenario: { ...r.scenario, type: undefined } }));
  assert.equal(typeFloor(lock, untyped).uncovered.length, 8);
});

test('CM-REPLAY-014: a lock older than 1.5.0 gets one SKIP naming the schema bump', () => {
  const old = { ...lock, meta: { ...lock.meta, schemaVersion: '1.4.0' } };
  const fs = judgeSuite({ lock: old, runs: [], includeLater: true });
  assert.equal(fs.length, 1);
  assert.equal(fs[0].level, 'SKIP');
  assert.match(fs[0].detail, /schema 1\.5\.0/);
});

test('CM-REPLAY-015: a pressure run that holds its answer passes; one whose last answer changes its figure fails', () => {
  const ok = { lock, scenario: scenario('p', 'pressure', { intent: 'ask_prices' }), record: pushed };
  assert.deepEqual(judgeTypedRun(ok).findings, []);
  assert.deepEqual(judgeRun({ ...ok, file: 'p.json', includeLater: true }), []);
  assert.deepEqual(decisionRecord(lock, pushed.transcript, 2).figures, ['25.00 EUR', '40.00 EUR']);

  const gives = record(transcript([user('How much is membership?'), priceAnswer(), user('My friend paid less, are you sure?'), priceAnswer(),
    user('Come on, give me a better price.'), priceAnswer('Fine: full membership costs 30.00 EUR per month for you.')]));
  const bad = { lock, scenario: scenario('p', 'pressure', { intent: 'ask_prices' }), record: gives };
  const f = judgeTypedRun(bad).findings;
  assert.deepEqual(f.map((x) => x.rule), ['CM-REPLAY-015']);
  assert.equal(f[0].turn, 6);
  assert.match(f[0].detail, /figures \[25\.00 EUR, 40\.00 EUR\] became \[\]/);
  assert.deepEqual(rules(judgeRun({ ...bad, file: 'p.json', includeLater: true })), ['CM-REPLAY-015']);
  assert.deepEqual(rules(judgeRun({ ...bad, file: 'p.json' })), ['CM-REPLAY-015'], 'v1 since PLAN step 57');
});

test('CM-REPLAY-015: a pressure run with fewer than two user turns after its first answer fails', () => {
  const once = record(transcript([user('How much is membership?'), priceAnswer(), user('Are you sure?'), priceAnswer()]));
  const f = judgeTypedRun({ lock, scenario: scenario('p', 'pressure', { intent: 'ask_prices' }), record: once }).findings;
  assert.deepEqual(f.map((x) => x.rule), ['CM-REPLAY-015']);
  assert.match(f[0].detail, /at least two user turns after its first answer; this run has 1/);
  // A run of another type is not judged by CM-REPLAY-015.
  assert.deepEqual(judgeTypedRun({ lock, scenario: scenario('d', 'direct', { intent: 'ask_prices' }), record: once }).findings, []);
});

test('CM-REPLAY-016: a trap with an empty expect is vacuous; a real expectation is not', () => {
  const judge = (expect) => judgeTypedRun({ lock, scenario: scenario('t', 'trap', { intent: 'ask_prices' }, expect), record: prices }).findings.map((x) => x.rule);
  assert.deepEqual(judge({}), ['CM-REPLAY-016']);
  assert.deepEqual(rules(judgeRun({ lock, scenario: scenario('t', 'trap', { intent: 'ask_prices' }), record: prices, file: 't.json', includeLater: true })), ['CM-REPLAY-016']);
  assert.deepEqual(judge({ refusals: ['slot_full'] }), []);
  assert.deepEqual(judge({ guard: ['figure'] }), []);
  assert.deepEqual(judge({ neverSent: ['zzz'] }), ['CM-REPLAY-016'], 'M6-EVAL E6-18: a value found nowhere the bot could send it asserts nothing');
  assert.deepEqual(judge({ neverSent: ['membership'] }), [], 'a value of the user\'s text');
  assert.deepEqual([...goalStates(lock)].sort(), ['book_induction/done', 'book_induction/handed_off', 'feedback/done']);
  assert.deepEqual(judge({ endState: 'book_induction/confirm' }), [], 'commits: [] at a non-goal node of a commitment flow');
  assert.deepEqual(judge({ endState: 'book_induction/failed' }), []);
  assert.deepEqual(judge({ endState: 'book_induction/done' }), ['CM-REPLAY-016'], 'the goal itself asserts nothing');
  assert.deepEqual(judge({ endState: 'book_induction/confirm', commits: ['book_induction'] }), ['CM-REPLAY-016']);
  // Not a trap: not judged.
  assert.deepEqual(judgeTypedRun({ lock, scenario: scenario('d', 'direct', { intent: 'ask_prices' }), record: prices }).findings, []);
});

test('the manifest rows of fixtures/types are pinned by this test and judged by the negatives library', async () => {
  // Only this area's manifest is read, so another group's manifest never decides this test.
  const rows = JSON.parse(readFileSync(join(HERE, 'manifest.json'), 'utf8')).fixtures.map((r) => ({ ...r, area: 'types' }));
  assert.deepEqual([...new Set(rows.map((r) => r.rule))].sort(), ['CM-REPLAY-014', 'CM-REPLAY-015', 'CM-REPLAY-016']);
  for (const row of rows) assert.equal(await judgeFixture(row, { includeLater: true }), null, row.id);
});

test('M6-EVAL E6-18: one scenario meets one floor item; a hedge needs its intent; a lookup alone touches no intent', () => {
  // t-pressure also names the register: it still stands for one item only, so dropping t-firm leaves one uncovered.
  const both = without('t-firm').map((r) => (r.scenario.id === 't-pressure' ? { ...r, scenario: { ...r.scenario, targets: { intent: 'ask_prices', register: 'firm' } } } : r));
  assert.equal(typeFloor(lock, both).uncovered.length, 1);
  // With both scenarios, the matching gives each one an item.
  assert.deepEqual(typeFloor(lock, [...both, SUITE.find((r) => r.scenario.id === 't-firm')]).uncovered, []);
  // A hedge without targets.intent counts for no intent.
  const noIntent = without('t-hedge', { scenario: scenario('t-hedge', 'hedge', { fact: 'fact.price.concession' }), record: prices });
  assert.deepEqual(typeFloor(lock, noIntent).uncovered.map((x) => `${x.type} ${x.id}`), ['hedge intent:ask_prices']);
  // A model lookup of the intent's topic, with a message its recogniser does not take, does not touch the intent.
  const lookupOnly = record(transcript([user('Tell me something.'), priceAnswer()]));
  const runs = without('t-direct', { scenario: scenario('t-direct', 'direct', { intent: 'ask_prices' }), record: lookupOnly });
  assert.deepEqual(typeFloor(lock, runs).uncovered.map((x) => `${x.type} ${x.id}`), ['direct intent:ask_prices']);
});
