// m6eval.test.mjs — PLAN step 59 (docs/reviews/M6-EVAL.md): self-repair markers (E6-11, E6-23 in part) and a
// supersession that takes effect later (E6-12). Each test failed before its fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findRepairs } from '../../scripts/lib/repairs.mjs';
import { factsLookup } from '../../scripts/lib/facts.mjs';

const pairs = (t) => findRepairs(t, 'en').map((r) => [r.earlier.canonical, r.later.canonical, r.ambiguous]);

test('E6-11: "no" starting a noun phrase is no correction marker; standing alone it still is', () => {
  assert.deepEqual(pairs('Day pass 20 EUR, no deposit, week pass 25 EUR.'), []);
  assert.deepEqual(pairs('Kids 5 EUR, no ID needed, adults 10 EUR.'), []);
  assert.deepEqual(pairs('Adults pay 20 EUR, no exceptions; teams pay 25 EUR.'), []);
  assert.deepEqual(pairs('It costs 20 EUR, no, 25 EUR.'), [['20.00 EUR', '25.00 EUR', false]]);
  assert.deepEqual(pairs('It costs 20 EUR no 25 EUR.'), [['20.00 EUR', '25.00 EUR', false]]);
  assert.deepEqual(pairs('It costs 20 EUR, sorry, 25 EUR.'), [['20.00 EUR', '25.00 EUR', false]]);
});

test('E6-23: a struck marker does not count, and raw <del> marks a struck figure', () => {
  assert.deepEqual(pairs('Adults 20 EUR, ~~no~~ teams 25 EUR.'), []);
  assert.deepEqual(pairs('It costs <del>20 EUR</del> 25 EUR.'), [['20.00 EUR', '25.00 EUR', false]]);
});

test('E6-12: a superseded fact stays in force inside its own valid_to window', () => {
  const fee = (id, extra) => ({ id, topic: 'fees', status: 'known', statement: { en: `${id} statement` }, provenance: { source_ids: [] }, ...extra });
  const lock = { facts: [fee('fee.2026', { status: 'superseded', valid_to: '2026-12-31' }), fee('fee.2027', { valid_from: '2027-01-01', supersedes: ['fee.2026'] })], approved_content: [], switches: [] };
  assert.deepEqual(factsLookup(lock, 'fees', 'en', '2026-12-02').facts.map((f) => f.id), ['fee.2026']);
  assert.deepEqual(factsLookup(lock, 'fees', 'en', '2027-01-02').facts.map((f) => f.id), ['fee.2027']);
  const open = { ...lock, facts: [{ ...lock.facts[0], valid_to: undefined }, lock.facts[1]] };
  assert.deepEqual(factsLookup(open, 'fees', 'en', '2026-12-02').facts.map((f) => f.id), [], 'a superseded fact with no end date is out of force');
});
