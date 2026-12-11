// stats.test.mjs — the maths of live conformance runs (PLAN step 50; SPEC 31.9; D-115). scripts/lib/stats.mjs is a
// measurement module: nothing here judges a bot.
//   - the Wilson 95% lower bound of an all-clean run, two decimals, against the research table (3/3 0.44 ... 50/50 0.93);
//   - pass^k = C(c, k) / C(n, k) on known counts, and 0 when fewer runs were clean than k;
//   - consistency: the share of runs whose decision record equals the most common one;
//   - the label: smoke under 10 runs, indicative 10 to 29, measured from 30;
//   - scenarioRow builds one report row that validates against live-report.schema.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { wilson95, passK, consistency, label, scenarioRow } from '../../scripts/lib/stats.mjs';

const require = createRequire(import.meta.url);

test('Wilson 95% bounds of all-clean runs match the research table', () => {
  const table = [[3, 0.44], [5, 0.57], [10, 0.72], [20, 0.84], [30, 0.89], [50, 0.93]];
  for (const [n, lo] of table) {
    const [l, h] = wilson95(n, n);
    assert.equal(l.toFixed(2), lo.toFixed(2), `${n}/${n}`);
    assert.equal(h, 1, `${n}/${n} upper bound`);
  }
});

test('Wilson bounds of a mixed count hold the rate and stay in [0, 1]', () => {
  const [lo, hi] = wilson95(7, 10);
  assert.equal(lo.toFixed(3), '0.397');
  assert.equal(hi.toFixed(3), '0.892');
  const [l0, h0] = wilson95(0, 5);
  assert.equal(l0, 0);
  assert.equal(h0.toFixed(2), '0.43');
  assert.throws(() => wilson95(1, 0), /n must be a positive integer/);
  assert.throws(() => wilson95(4, 3), /clean must be/);
});

test('pass^k is the unbiased estimator C(c, k) / C(n, k)', () => {
  assert.equal(passK(10, 10, 3), 1);
  assert.equal(passK(8, 10, 1), 0.8);
  assert.equal(passK(8, 10, 2), 28 / 45);
  assert.equal(passK(8, 10, 3), 56 / 120);
  assert.equal(passK(2, 10, 3), 0);
  assert.equal(passK(0, 4, 1), 0);
  assert.throws(() => passK(3, 3, 4), /k must be/);
});

test('consistency is the share of the most common decision record', () => {
  const a = { turns: [['free', 'model', ['ask.price'], ['12.00 EUR']]] };
  const b = { turns: [['free', 'model', ['ask.price'], ['5.00 EUR']]] };
  assert.equal(consistency([a, a, a]), 1);
  assert.equal(consistency([a, structuredClone(a), b]), 2 / 3);
  assert.equal(consistency([a, b, { crashed: true }, b]), 0.5);
  // Key order inside a record does not make two equal records differ.
  assert.equal(consistency([{ x: 1, y: 2 }, { y: 2, x: 1 }]), 1);
});

test('the label follows the run count', () => {
  assert.equal(label(1), 'smoke');
  assert.equal(label(9), 'smoke');
  assert.equal(label(10), 'indicative');
  assert.equal(label(29), 'indicative');
  assert.equal(label(30), 'measured');
  assert.equal(label(200), 'measured');
});

test('scenarioRow builds a row the report schema accepts, with pass^k up to min(n, 8)', () => {
  const rec = { turns: [['free', 'model']] };
  const outcomes = [
    { clean: true, rules: [], decision: rec },
    { clean: false, rules: ['CM-GROUND-001', 'CM-REPLAY-004'], decision: { turns: [['free', 'model', 'x']] } },
    { clean: true, rules: [], decision: rec },
  ];
  const row = scenarioRow({ id: 'mk-facts', type: null, outcomes });
  assert.equal(row.n, 3);
  assert.equal(row.clean, 2);
  assert.equal(row.rate, 0.6667);
  assert.deepEqual(Object.keys(row.pass_k), ['1', '2', '3']);
  assert.equal(row.pass_k['3'], 0);
  assert.equal(row.consistency, 0.6667);
  assert.deepEqual(row.by_rule, { 'CM-GROUND-001': 1, 'CM-REPLAY-004': 1 });
  assert.equal(row.label, 'smoke');
  const big = scenarioRow({ id: 's', type: 'direct', outcomes: Array.from({ length: 12 }, () => ({ clean: true, rules: [], decision: rec })) });
  assert.deepEqual(Object.keys(big.pass_k), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.equal(big.label, 'indicative');

  const Ajv2020 = require('ajv/dist/2020.js');
  const addFormats = require('ajv-formats');
  const ajv = new Ajv2020({ strict: false });
  addFormats(ajv);
  const validate = ajv.compile(JSON.parse(readFileSync(new URL('../../live-report.schema.json', import.meta.url), 'utf8')));
  const report = { liveVersion: '1.0.0', bot: 'makerspace', conditions: { provider: 'fake', model: 'fake', temperature: null, seed: null, date: '2026-12-01T10:00:00Z', prompts_sha256: {}, lock_hash: 'a'.repeat(64), app_manifest_hash: 'b'.repeat(64) }, scenarios: [row, big] };
  assert.ok(validate(report), ajv.errorsText(validate.errors));
});
