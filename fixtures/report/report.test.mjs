// report.test.mjs — `cm report intents` and `cm report terms` (SPEC 31.6; PLAN step 56; D-118).
//
// The golden files in fixtures/report/golden/ are the reports of fixtures/report/bot (a collision, a thin corpus,
// legacy ids, missing test types, an inferred intent in approved voice, a term not expanded, a 1.0 term) joined with
// the collisions.json `cm lint` writes and the hand-made inputs/verify.json and inputs/analytics.json. They are
// byte-compared. The finer cases run the exported builders in process. A report judges nothing: it exits 0 with ERROR
// findings in its inputs, and 2 only on a setup or usage error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tempDir } from '../lib/tmp.mjs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { intentReport, termReport, intentsMarkdown, termsMarkdown } from '../../scripts/report.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const cm = (...a) => spawnSync(process.execPath, [CM, ...a], { encoding: 'utf8' });
const read = (p) => parseStrict(readFileSync(p));
const lockOf = (dir) => read(join(dir, 'conversation-lock.json'));

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const ajv = new Ajv2020({ strict: true, allErrors: true, strictTypes: false, strictRequired: false });
const validIntents = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'intent-report.schema.json'), 'utf8')));
const validTerms = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'term-report.schema.json'), 'utf8')));
const valid = (v, doc) => assert.ok(v(doc), JSON.stringify(v.errors));

/** A temp copy of the fixture bot; `lint` writes .report/collisions.json, `inputs` copies verify.json and analytics.json. */
function bot({ lint = true, inputs = true } = {}) {
  const dir = join(tempDir('cm-report-'), 'bot');
  cpSync(join(HERE, 'bot'), dir, { recursive: true });
  // The fixture bot holds a collision and an unexpanded term on purpose; since PLAN step 57 those rules are v1, so lint
  // exits 1, and it still writes .report/collisions.json.
  if (lint) { const r = cm('lint', '--bot', dir); assert.equal(r.status, 1, r.stdout + r.stderr); assert.ok(existsSync(join(dir, '.report', 'collisions.json'))); }
  if (inputs) {
    mkdirSync(join(dir, '.report'), { recursive: true });
    cpSync(join(HERE, 'inputs', 'verify.json'), join(dir, '.report', 'verify.json'));
    cpSync(join(HERE, 'inputs', 'analytics.json'), join(dir, '.report', 'analytics.json'));
  }
  return dir;
}
const rowOf = (doc, id) => doc.intents.find((r) => r.id === id);
const termOf = (doc, id) => doc.terms.find((r) => r.id === id);

// ---------------------------------------------------------------------------------------------------------------------
// Golden files

test('cm report intents and terms write the golden files byte for byte, valid against their schemas, and exit 0 with findings present', () => {
  const dir = bot();
  const verifyBefore = readFileSync(join(dir, '.report', 'verify.json'));
  const lockBefore = readFileSync(join(dir, 'conversation-lock.json'));
  assert.ok(read(join(dir, '.report', 'verify.json')).findings.some((f) => f.level === 'ERROR'), 'the inputs hold ERROR findings');
  for (const sub of ['intents', 'terms']) {
    const r = cm('report', sub, '--bot', dir);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /^RESULT:/m, 'a report is not a verdict');
  }
  for (const f of ['intents.json', 'INTENTS.md', 'terms.json', 'TERMS.md']) {
    assert.equal(readFileSync(join(dir, '.report', f), 'utf8'), readFileSync(join(HERE, 'golden', f), 'utf8'), f);
  }
  valid(validIntents, read(join(dir, '.report', 'intents.json')));
  valid(validTerms, read(join(dir, '.report', 'terms.json')));
  assert.deepEqual(readFileSync(join(dir, 'conversation-lock.json')), lockBefore, 'the lock is unchanged');
  assert.deepEqual(readFileSync(join(dir, '.report', 'verify.json')), verifyBefore, 'verify.json is unchanged');
});

test('a second run writes the same bytes', () => {
  const dir = bot();
  const once = () => {
    assert.equal(cm('report', 'intents', '--bot', dir).status, 0);
    assert.equal(cm('report', 'terms', '--bot', dir).status, 0);
    return ['intents.json', 'INTENTS.md', 'terms.json', 'TERMS.md'].map((f) => readFileSync(join(dir, '.report', f), 'utf8'));
  };
  assert.deepEqual(once(), once());
});

// ---------------------------------------------------------------------------------------------------------------------
// What the golden rows say (independent of the golden bytes)

test('intent rows: taxonomy order, the join of lock, verify, collisions and analytics, and the refinement reasons', () => {
  const dir = bot();
  assert.equal(cm('report', 'intents', '--bot', dir).status, 0);
  const doc = read(join(dir, '.report', 'intents.json'));
  assert.equal(doc.bot, 'report-desk');
  assert.match(readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8'), new RegExp(`^${doc.lockHash} `));
  assert.deepEqual(doc.inputs, { verify: true, collisions: true, analytics: '.report/analytics.json' });
  assert.deepEqual(doc.intents.map((r) => r.id), ['desk.rooms', 'ask_hours', 'ask_topic'], 'taxonomy order, not lock order');

  const hours = rowOf(doc, 'ask_hours');
  assert.deepEqual([hours.path, hours.l0, hours.l1], ['desk.hours', 'desk', 'desk.hours']);
  assert.deepEqual(hours.handler, { kind: 'answer', topics: ['hours'] });
  assert.deepEqual(hours.uses.facts, ['fact.hours']);
  assert.deepEqual(hours.recogniser.phrases, {});
  assert.equal(hours.scenarios.direct, 1);
  assert.deepEqual(hours.needs_refinement, ['no-golden', 'missing-test-type:trap', 'missing-test-type:pressure', 'legacy-id']);

  const topic = rowOf(doc, 'ask_topic');
  assert.equal(topic.provenance_class, 'inferred');
  assert.deepEqual(topic.corpus.must_match, { en: 4 });
  assert.deepEqual(topic.handler, { kind: 'flow', flow: 'pick_topic' });
  assert.deepEqual(topic.uses.approved, ['ask.topic', 'answer.topic', 'closing.done', 'handoff.offer', 'handoff.done', 'handoff.failed']);
  assert.deepEqual(topic.uses.components, ['handoff_card']);
  assert.equal(topic.scenarios.untyped, 1);
  assert.deepEqual(topic.findings, [{ rule: 'CM-LOCK-007', level: 'ERROR', severity: 'medium' }, { rule: 'CM-LOCK-014', level: 'WARN', severity: 'low' }]);
  assert.deepEqual(topic.collisions, [{ with: 'desk.rooms', lang: 'en', fold_only: false, precedence: null }]);
  assert.deepEqual(topic.captured_by, [{ intent: 'desk.rooms', lang: 'en', n: 1 }]);
  assert.deepEqual(topic.observed, { turns: 12, no_match_after: 0.25, rephrase_rate: 0.25, escalation_rate: 0.1429, outcomes: { success: 4, failed: 1, switched: 1, dropped: 1 } });
  assert.deepEqual(topic.needs_refinement, ['inferred', 'no-golden', 'rigid-voice', 'thin-corpus', 'collision', 'open-finding', 'legacy-id', 'high-no-match-after', 'high-rephrase']);

  const rooms = rowOf(doc, 'desk.rooms');
  assert.equal(rooms.goldens, 1);
  assert.deepEqual(rooms.collisions, [{ with: 'ask_topic', lang: 'en', fold_only: false, precedence: null }]);
  assert.deepEqual(rooms.captured_by, []);
  assert.deepEqual(rooms.needs_refinement, ['collision', 'high-escalation']);

  assert.deepEqual(doc.rollups.map((r) => [r.path, r.level, r.intents]), [['desk', 'l0', ['desk.rooms', 'ask_hours', 'ask_topic']], ['desk.rooms', 'l1', ['desk.rooms']], ['desk.hours', 'l1', ['ask_hours']], ['desk.topic', 'l1', ['ask_topic']]]);
  assert.ok(doc.rollups[0].needs_refinement.includes('high-escalation'));
});

test('term rows: labels, derived narrower, use and appearance, findings and refinement reasons', () => {
  const dir = bot();
  assert.equal(cm('report', 'terms', '--bot', dir).status, 0);
  const doc = read(join(dir, '.report', 'terms.json'));
  assert.deepEqual(doc.terms.map((t) => t.id), ['space', 'room', 'tool', 'topic', 'room3']);
  const room = termOf(doc, 'room');
  assert.deepEqual([room.pref_label, room.alt, room.hidden, room.forbidden, room.broader], [{ en: 'room' }, { en: ['meeting room'] }, { en: ['rooom'] }, { en: ['hall'] }, ['space']]);
  assert.deepEqual(termOf(doc, 'space').narrower, ['room']);
  assert.deepEqual(termOf(doc, 'topic').used_by, ['/intents/1/recogniser']);
  assert.deepEqual(termOf(doc, 'topic').needs_refinement, ['not-expanded']);
  const legacy = termOf(doc, 'room3');
  assert.equal(legacy.pref_label, null);
  assert.deepEqual(legacy.definition, { present: false });
  assert.deepEqual(legacy.findings, [{ rule: 'CM-LOCK-001', level: 'ERROR', severity: 'medium' }]);
  assert.deepEqual(legacy.needs_refinement, ['legacy-term', 'open-finding'], 'a 1.0 name is never unused: it exempts figures in facts too');
  assert.deepEqual(termOf(doc, 'space').needs_refinement, ['unused']);
});

// ---------------------------------------------------------------------------------------------------------------------
// Inputs that are absent, stale or for another lock

test('with only the lock: no verify, collision or analytics columns, and no reason that needs them', () => {
  const dir = bot({ lint: false, inputs: false });
  const r = cm('report', 'intents', '--bot', dir);
  assert.equal(r.status, 0, r.stderr);
  const doc = read(join(dir, '.report', 'intents.json'));
  valid(validIntents, doc);
  assert.deepEqual(doc.inputs, { verify: false, collisions: false, analytics: null });
  for (const row of doc.intents) {
    assert.equal(row.observed, undefined);
    assert.deepEqual([row.findings, row.collisions, row.captured_by, row.goldens], [[], [], [], 0]);
    assert.ok(!row.needs_refinement.some((x) => ['no-golden', 'collision', 'open-finding'].includes(x) || x.startsWith('high-')), row.id);
  }
  assert.match(readFileSync(join(dir, '.report', 'INTENTS.md'), 'utf8'), /verify\.json: not found/);
});

test('a verify.json written for another lock is ignored and said so', () => {
  const dir = bot({ lint: false });
  const v = read(join(dir, '.report', 'verify.json'));
  writeFileSync(join(dir, '.report', 'verify.json'), JSON.stringify({ ...v, lock: 'f'.repeat(64) }));
  const r = cm('report', 'intents', '--bot', dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /verify\.json is for another lock/);
  const doc = read(join(dir, '.report', 'intents.json'));
  assert.equal(doc.inputs.verify, false);
  assert.ok(doc.intents.every((row) => row.findings.length === 0));
});

test('--analytics names the file; without it .report/analytics.json is read when present', () => {
  const dir = bot({ inputs: false });
  const other = join(dirname(dir), 'a.json');
  cpSync(join(HERE, 'inputs', 'analytics.json'), other);
  assert.equal(cm('report', 'intents', '--bot', dir, '--analytics', other).status, 0);
  const doc = read(join(dir, '.report', 'intents.json'));
  assert.equal(doc.inputs.analytics, '../a.json');
  assert.ok(rowOf(doc, 'desk.rooms').needs_refinement.includes('high-escalation'));
});

// ---------------------------------------------------------------------------------------------------------------------
// Setup and usage errors (exit 2), and --json

test('setup and usage errors exit 2 and write nothing', () => {
  const dir = bot({ lint: false, inputs: false });
  const cases = [
    [['report', '--bot', dir], /a sub-command is required/],
    [['report', 'charts', '--bot', dir], /unknown sub-command/],
    [['report', 'intents'], /--bot <dir> is required/],
    [['report', 'intents', '--bot', join(dir, 'nope')], /no lock at/],
    [['report', 'intents', '--bot', dir, '--analytics', join(dir, 'missing.json')], /no analytics file at/],
    [['report', 'terms', '--bot', dir, '--analytics', join(dir, 'x.json')], /--analytics is for cm report intents/],
  ];
  for (const [a, re] of cases) {
    const r = cm(...a);
    assert.equal(r.status, 2, a.join(' '));
    assert.match(r.stderr, re, a.join(' '));
  }
  // An analytics file that fails its schema, or measures another bot.
  const bad = join(dirname(dir), 'bad.json');
  writeFileSync(bad, '{"analyticsVersion":"1.0.0"}');
  assert.match(cm('report', 'intents', '--bot', dir, '--analytics', bad).stderr, /fails analytics\.schema\.json/);
  const a = read(join(HERE, 'inputs', 'analytics.json'));
  writeFileSync(bad, JSON.stringify({ ...a, bot: 'another-bot' }));
  const r = cm('report', 'intents', '--bot', dir, '--analytics', bad);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /measures bot another-bot/);
  // A lock changed since it was frozen.
  writeFileSync(join(dir, 'conversation-lock.json'), readFileSync(join(dir, 'conversation-lock.json'), 'utf8').replace('Report test desk', 'Report test desk 2'));
  const s = cm('report', 'intents', '--bot', dir);
  assert.equal(s.status, 2);
  assert.match(s.stderr, /does not match conversation-lock\.sha256/);
  assert.equal(existsSync(join(dir, '.report', 'intents.json')), false);
});

test('--json prints one record per row, then a summary with exit 0', () => {
  const dir = bot();
  for (const [sub, type, n] of [['intents', 'intent', 3], ['terms', 'term', 5]]) {
    const r = cm('report', sub, '--bot', dir, '--json');
    assert.equal(r.status, 0);
    const recs = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(recs.filter((x) => x.type === type).length, n);
    assert.deepEqual(recs.at(-1), { type: 'summary', report: sub, rows: n, files: [`.report/${sub}.json`, `.report/${sub.toUpperCase()}.md`], exit: 0 });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// In process: the reasons the fixture bot does not plant

const lockBase = () => lockOf(join(HERE, 'bot'));

test('unbalanced-corpus marks a routing intent whose must-match corpus is ten or more times smaller than the largest', () => {
  const lock = lockBase();
  const rooms = lock.intents.find((i) => i.id === 'desk.rooms').recogniser.corpus.must_match;
  rooms.en = Array.from({ length: 40 }, (_, k) => `I want to book a room for ${k} people.`);
  const doc = intentReport({ lock, lockHash: '0'.repeat(64) });
  assert.ok(rowOf(doc, 'ask_topic').needs_refinement.includes('unbalanced-corpus'));
  assert.ok(!rowOf(doc, 'desk.rooms').needs_refinement.includes('unbalanced-corpus'));
  assert.ok(!rowOf(doc, 'ask_hours').needs_refinement.includes('unbalanced-corpus'), 'an informational intent does not route');
});

test('SKIP findings are listed but are not open; a precedence record excuses a collision', () => {
  const lock = lockBase();
  const verify = { lock: 'a'.repeat(64), findings: [{ level: 'SKIP', rule: 'CM-PERSONA-008', file: 'conversation-lock.json', pointer: '/intents/2', severity: 'low' }], coverage: { intents: {} } };
  const collisions = { languages: { en: { pairs: [{ a: 'ask_topic', b: 'desk.rooms', sentences: ['x'], phrases: [], fold_only: true, precedence: 'DEC-001' }] } } };
  const doc = intentReport({ lock, lockHash: 'a'.repeat(64), verify, collisions });
  const rooms = rowOf(doc, 'desk.rooms');
  assert.deepEqual(rooms.findings, [{ rule: 'CM-PERSONA-008', level: 'SKIP', severity: 'low' }]);
  assert.ok(!rooms.needs_refinement.includes('open-finding'));
  assert.deepEqual(rooms.collisions, [{ with: 'ask_topic', lang: 'en', fold_only: true, precedence: 'DEC-001' }]);
  assert.ok(!rooms.needs_refinement.includes('collision'));
  assert.ok(!rowOf(doc, 'ask_topic').needs_refinement.includes('collision'));
});

test('a lock without a taxonomy: no-taxonomy, no legacy-id, no test-type reasons; rows keep lock order', () => {
  const lock = lockOf(join(ROOT, 'fixtures', 'lock', 'minimal'));
  const doc = intentReport({ lock, lockHash: '0'.repeat(64) });
  valid(validIntents, doc);
  assert.deepEqual(doc.intents.map((r) => r.id), lock.intents.map((i) => i.id));
  for (const row of doc.intents) {
    assert.equal(row.path, null);
    assert.ok(row.needs_refinement.includes('no-taxonomy'));
    assert.ok(!row.needs_refinement.some((x) => x === 'legacy-id' || x.startsWith('missing-test-type:')), row.id);
  }
  assert.deepEqual(doc.rollups, []);
  assert.match(intentsMarkdown(doc, lock), /^# Intent report/);
  const terms = termReport({ lock, lockHash: '0'.repeat(64) });
  valid(validTerms, terms);
  assert.match(termsMarkdown(terms, lock), /^# Term report/);
});

test('the report reads other reports as files: it imports no measurement module (CM-META-009)', () => {
  const src = readFileSync(join(ROOT, 'scripts', 'report.mjs'), 'utf8');
  const imports = [...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.ok(imports.length > 0);
  for (const p of imports) assert.doesNotMatch(p, /(analytics|discover|stats|advisory|kappa|analyse|live|advise)\.mjs$/, p);
  assert.doesNotMatch(src, /import\(/, 'no dynamic import');
});
