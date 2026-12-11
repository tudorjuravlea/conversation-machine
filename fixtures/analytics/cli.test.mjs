// cli.test.mjs — `cm analyse` end to end on a temp bot folder (SPEC 31.7; PLAN step 53).
//   - a run writes the redacted store batch, .report/analytics.json (valid against analytics.schema.json, no raw value),
//     the refinement queue and the release diff, and exits 0; the human output starts with ANALYTICS:, says it is a
//     measurement with no verdict, and prints containment only on the line that also prints abandonment;
//   - a transcript under an unknown lock is counted, not analysed; a folder with no transcript of a known lock exits 6;
//   - flags are recorded (retention, thresholds); bad flags and a missing folder exit 2; the verb never exits 1;
//   - --prune removes only the batches older than their turns_days, and a second run over the same logs adds nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { deskLock, lockHashOf, sessions, makeBot, transcript } from './lib.mjs';

const require = createRequire(import.meta.url);
const ROOT = new URL('../../', import.meta.url).pathname;
const cm = (...args) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'analyse', ...args], { encoding: 'utf8' });
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

function schemaValidator() {
  const Ajv2020 = require('ajv/dist/2020.js');
  return new Ajv2020({ strict: true, allErrors: true }).compile(read(join(ROOT, 'analytics.schema.json')));
}

function bot(extra = []) {
  const lock = deskLock();
  const hash = lockHashOf(lock);
  const withEmail = transcript('s5', hash, [['a', 'Hello.', { route: 'canned' }], ['u', 'Mail me at kim.roe@example.net about the opening hours.'], ['a', 'I will mail kim.roe@example.net.']]);
  return { lock, ...makeBot(lock, { transcripts: [...sessions(hash), withEmail, ...extra] }) };
}

test('a run writes the store, the report, the queue and the release diff; containment beside abandonment', () => {
  const stray = transcript('s9', 'f'.repeat(64), [['u', 'hello']]);
  const { dir, logs } = bot([stray]);
  const r = cm('--bot', dir, '--logs', logs);
  assert.equal(r.status, 0, r.stderr);
  const out = r.stdout.split('\n');
  assert.match(out[0], /^ANALYTICS: /);
  assert.match(r.stdout, /a measurement; no verdict/);
  const cont = out.filter((l) => /containment/.test(l));
  assert.ok(cont.length >= 1);
  for (const l of cont) assert.match(l, /abandonment/);
  const store = join(dir, '.analytics', 'store');
  const batches = readdirSync(store);
  assert.equal(batches.length, 1);
  const raw = readFileSync(join(store, batches[0]), 'utf8');
  assert.ok(!raw.includes('kim.roe') && !raw.includes('example.net'));
  // The facts noted at ingestion are stored beside the redacted transcripts, one record each, with no text (D-210).
  const b = JSON.parse(raw);
  assert.deepEqual(b.observed.map((o) => o.id), b.transcripts.map((t) => t.id));
  for (const o of b.observed) for (const x of o.turns) assert.equal(x.text, undefined);
  const doc = read(join(dir, '.report', 'analytics.json'));
  const validate = schemaValidator();
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  assert.equal(doc.ingested, 5);
  assert.equal(doc.unknown_lock, 1);
  assert.deepEqual(doc.metrics.containment, { numerator: 4, denominator: 5, value: 0.8, unit: 'sessions ÷ sessions' });
  assert.deepEqual(doc.thresholds, { no_match_after: 0.2, rephrase: 0.15, escalation: 0.3 });
  assert.ok(!JSON.stringify(doc).includes('kim.roe'));
  const q = read(join(dir, '.report', 'refinement-queue.json'));
  assert.equal(q.rows[0].kind, 'collision');
  assert.deepEqual(q.thresholds, doc.thresholds);
  const d = read(join(dir, '.report', 'release-diff.json'));
  assert.deepEqual(d.versions.map((v) => v.version), ['1.0.0']);
  assert.ok(existsSync(join(dir, '.report', 'release-diff.json')));
  // A second run over the same logs adds no transcript twice.
  const r2 = cm('--bot', dir, '--logs', logs, '--json');
  assert.equal(r2.status, 0, r2.stderr);
  assert.equal(JSON.parse(r2.stdout).ingested, 5);
});

test('--json prints the analytics document; containment is never printed without abandonment there either', () => {
  const { dir, logs } = bot();
  const r = cm('--bot', dir, '--logs', logs, '--json', '--rephrase', '0.5', '--turns-days', '7');
  assert.equal(r.status, 0, r.stderr);
  const doc = JSON.parse(r.stdout);
  assert.ok('containment' in doc.metrics && 'abandonment' in doc.metrics);
  assert.equal(doc.thresholds.rephrase, 0.5);
  assert.equal(doc.batches[0].retention.turns_days, 7);
});

test('no transcript of a known lock exits 6; setup errors exit 2', () => {
  const lock = deskLock();
  const { dir, logs } = makeBot(lock, { transcripts: [transcript('s9', 'f'.repeat(64), [['u', 'hello']])] });
  const r = cm('--bot', dir, '--logs', logs);
  assert.equal(r.status, 6, r.stderr);
  assert.match(r.stdout + r.stderr, /unknown_lock 1/);
  assert.equal(cm('--bot', dir, '--logs', join(dir, 'nope')).status, 2);
  assert.equal(cm('--bot', dir).status, 2);
  assert.equal(cm('--bot', dir, '--logs', logs, '--rephrase', '1.5').status, 2);
  assert.equal(cm('--bot', dir, '--logs', logs, '--turns-days', '0').status, 2);
  assert.equal(cm('--logs', logs).status, 2);
});

test('--prune removes only the batches past their turns_days', () => {
  const { dir } = bot();
  const store = join(dir, '.analytics', 'store');
  mkdirSync(store, { recursive: true });
  const batch = (name, created, turns_days) => writeFileSync(join(store, `${name}.json`), JSON.stringify({ batch: name, created, redaction: { engine_version: '0.1.0', profiles_sha256: 'a'.repeat(64) }, retention: { turns_days, aggregates_days: 365 }, unknown_lock: 0, transcripts: [] }));
  batch('2000-01-01-aaaaaaaaaaaa', '2000-01-01', 30);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  batch(`${today}-bbbbbbbbbbbb`, today, 30);
  writeFileSync(join(store, 'notes.txt'), 'not a batch');
  const r = cm('--bot', dir, '--prune');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readdirSync(store).sort(), [`${today}-bbbbbbbbbbbb.json`, 'notes.txt']);
  assert.match(r.stdout, /pruned 1 batch/);
});
