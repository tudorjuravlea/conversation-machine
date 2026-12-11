// cli.test.mjs — `cm discover` end to end on a temp bot folder with a fixed analytics store (SPEC 31.8; PLAN step 55).
//   - the fixed store's proposal (proposed-corpus.json and PROPOSED-CORPUS.md) is byte-identical across two runs and
//     equal to the files in fixtures/discover/expected/; it is valid against corpus-diff.schema.json; the lock is never
//     edited; the human output says it is a proposal with no verdict;
//   - without --cluster only the n-grams are proposed;
//   - exit 6 with no no-match turn (nothing written), exit 2 with no store, no --bot or an unknown flag; never 1;
//   - naming: the fake is never called without both --name-clusters and CM_DISCOVER_MODEL; with CI set the run exits 2
//     and calls nothing; with both and no CI each cluster is named once, labelled named_by model, ops unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { lockHashOf, transcript } from '../analytics/lib.mjs';
import { tempDir } from '../lib/tmp.mjs';
import { storeBot, discoverLock } from './lib.mjs';

const require = createRequire(import.meta.url);
const ROOT = new URL('../../', import.meta.url).pathname;
const HERE = new URL('./', import.meta.url).pathname;
const FAKE = join(HERE, 'fake-namer.mjs');

/** A child environment without CI, the discovery variables or the test runner's context, plus `extra`. */
function envWith(extra = {}) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CI' && k !== 'NODE_TEST_CONTEXT' && !k.startsWith('CM_DISCOVER_') && !k.startsWith('CM_FAKE_')));
  return { ...base, ...extra };
}
const cm = (env, ...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'discover', ...a], { encoding: 'utf8', env });
const OUT = (dir) => join(dir, 'capture', 'discovery');
const files = (dir) => ['proposed-corpus.json', 'PROPOSED-CORPUS.md'].map((f) => readFileSync(join(OUT(dir), f), 'utf8'));

test('the fixed store: byte-identical across two runs, equal to the expected files, valid, the lock untouched', () => {
  const { dir } = storeBot();
  const lockBefore = readFileSync(join(dir, 'conversation-lock.json'), 'utf8');
  const r1 = cm(envWith(), '--bot', dir, '--cluster');
  assert.equal(r1.status, 0, r1.stderr);
  assert.match(r1.stdout.split('\n')[0], /^DISCOVERY: minimal-desk: 11 no-match turn\(s\) from 1 batch\(es\)/);
  assert.match(r1.stdout, /a proposal; nothing applied; no verdict/);
  const first = files(dir);
  const r2 = cm(envWith(), '--bot', dir, '--cluster');
  assert.equal(r2.status, 0, r2.stderr);
  assert.deepEqual(files(dir), first);
  assert.equal(r2.stdout, r1.stdout);
  assert.equal(first[0], readFileSync(join(HERE, 'expected', 'proposed-corpus.json'), 'utf8'));
  assert.equal(first[1], readFileSync(join(HERE, 'expected', 'PROPOSED-CORPUS.md'), 'utf8'));
  const Ajv2020 = require('ajv/dist/2020.js');
  const validate = new Ajv2020({ strict: true, allErrors: true }).compile(JSON.parse(readFileSync(join(ROOT, 'corpus-diff.schema.json'), 'utf8')));
  const doc = JSON.parse(first[0]);
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  assert.equal(doc.near_misses.length, 3);
  assert.equal(doc.clusters.length, 2);
  assert.equal(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'), lockBefore);
  const j = cm(envWith(), '--bot', dir, '--cluster', '--json');
  assert.equal(j.status, 0, j.stderr);
  assert.equal(j.stdout, first[0]);
});

test('without --cluster only the n-grams are proposed', () => {
  const { dir } = storeBot();
  const r = cm(envWith(), '--bot', dir);
  assert.equal(r.status, 0, r.stderr);
  const doc = JSON.parse(files(dir)[0]);
  assert.deepEqual([doc.near_misses, doc.clusters], [[], []]);
  assert.equal(doc.ngrams.en[1][0].gram, 'bike');
});

test('exit 6 with no no-match turn, exit 2 without a store, a --bot or with an unknown flag', () => {
  const lock = discoverLock();
  const hash = lockHashOf(lock);
  const { dir } = storeBot({ lock, sessions: [transcript('ok', hash, [['u', 'Can I book a room?'], ['a', 'You can book a room at the desk.', { route: 'canned', keys: ['answer.book'] }]])] });
  const six = cm(envWith(), '--bot', dir, '--cluster');
  assert.equal(six.status, 6, six.stderr);
  assert.ok(!existsSync(OUT(dir)));
  const bare = tempDir('cm-discover-');
  assert.equal(cm(envWith(), '--bot', bare).status, 2);
  const { dir: d2 } = storeBot();
  rmSync(join(d2, '.analytics'), { recursive: true });
  const none = cm(envWith(), '--bot', d2);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /no analytics store/);
  assert.equal(cm(envWith()).status, 2);
  assert.equal(cm(envWith(), '--bot', dir, '--frobnicate').status, 2);
});

test('naming: never without the flag and CM_DISCOVER_MODEL, never with CI; with both, once per cluster, labelled', () => {
  const { dir } = storeBot();
  const log = join(tempDir('cm-discover-log-'), 'calls.jsonl');
  // The variable alone, the flag absent: nothing is called.
  const plain = cm(envWith({ CM_DISCOVER_MODEL: FAKE, CM_FAKE_NAMER_LOG: log }), '--bot', dir, '--cluster');
  assert.equal(plain.status, 0, plain.stderr);
  assert.ok(!existsSync(log));
  const unnamed = JSON.parse(files(dir)[0]);
  // The flag without the variable: exit 2, nothing called.
  const noVar = cm(envWith({ CM_FAKE_NAMER_LOG: log }), '--bot', dir, '--cluster', '--name-clusters');
  assert.equal(noVar.status, 2);
  assert.match(noVar.stderr, /CM_DISCOVER_MODEL/);
  assert.ok(!existsSync(log));
  // CI set, any value: exit 2, nothing called, nothing written.
  rmSync(OUT(dir), { recursive: true });
  for (const ci of ['true', '1', 'false']) {
    const r = cm(envWith({ CI: ci, CM_DISCOVER_MODEL: FAKE, CM_FAKE_NAMER_LOG: log }), '--bot', dir, '--cluster', '--name-clusters');
    assert.equal(r.status, 2, ci);
    assert.match(r.stderr, /CI/);
  }
  assert.ok(!existsSync(log));
  assert.ok(!existsSync(OUT(dir)));
  // Both, no CI: one call per cluster with at most 10 redacted turns; labelled; the ops are the unnamed run's.
  const named = cm(envWith({ CM_DISCOVER_MODEL: FAKE, CM_FAKE_NAMER_LOG: log }), '--bot', dir, '--cluster', '--name-clusters');
  assert.equal(named.status, 0, named.stderr);
  const calls = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(calls.length, 2);
  for (const c of calls) assert.ok(c.turns.length <= 10);
  assert.deepEqual(calls[1].turns, ['I lost <NUM> keys.', 'I lost my keys.', 'lost keys']);
  const doc = JSON.parse(files(dir)[0]);
  assert.deepEqual(doc.clusters.map((c) => [c.name, c.named_by]), [['Fake name 3', 'model'], ['Fake name 3', 'model']]);
  assert.deepEqual(doc.clusters.map((c) => c.ops), unnamed.clusters.map((c) => c.ops));
  assert.match(files(dir)[1], /model-named/);
});
