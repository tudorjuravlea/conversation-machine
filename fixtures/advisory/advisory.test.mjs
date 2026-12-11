// advisory.test.mjs — PLAN step 51: the advisory verifier (SPEC 31.10; D-116). Never a real model: every run goes
// through fixtures/advisory/fake-provider.mjs, named by CM_ADVISOR_PROVIDER.
//
//   - refusal: a missing variable, equal families (case and spaces ignored), CI set, no --confirm-model: exit 2, the
//     provider never loaded, nothing written;
//   - supported: a quote that is not an exact substring of the transcript, or is blank, is dropped as unsupported;
//   - stable: a label that flips between repeats, or is missing from one repeat, is dropped as unstable;
//   - kappa: Cohen's kappa on a known 2x2 table (0.4, n 50), perfect agreement, one label only, no pairs;
//   - criteria: each tied to a declared blind spot or a registered rule; blind spots 8, 9, 13 and 17 covered;
//   - the run: one criterion per call, given only the criterion, the turn's facts and approved lines and the transcript;
//     the written file validates against advisory.schema.json; no verdict-like key anywhere in the file or on stdout;
//     a `violates` on a criterion without a rule is mirrored once in evals/observations.json;
//   - calibration: fewer than 30 labelled transcripts refused; kappa per criterion written; the run then shows kappa
//     beside a calibrated criterion and "uncalibrated" beside the others;
//   - no network code in the advisory modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tempDir, botTreeCopy } from '../lib/tmp.mjs';
import { loadCriteria, refusal, supported, stable } from '../../scripts/lib/advisory.mjs';
import { cohenKappa } from '../../scripts/lib/kappa.mjs';
import { ruleById } from '../../scripts/lib/rules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FAKE = join(ROOT, 'fixtures', 'advisory', 'fake-provider.mjs');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const VERDICT_LIKE = new Set(['verdict', 'status', 'result', 'pass', 'severity']);

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const ajv = new Ajv2020({ strict: true, strictTypes: false, strictRequired: false });
addFormats(ajv);
const validAdvisory = ajv.compile(read('advisory.schema.json'));
const validObservations = ajv.compile(read('observations.schema.json'));

const GOOD_ENV = { CM_ADVISOR_MODEL: 'fake-model-1', CM_ADVISOR_FAMILY: 'family-a', CM_RUNTIME_FAMILY: 'family-b', CM_ADVISOR_PROVIDER: FAKE };
/** A child environment without CI, the advisor variables or the test runner's context, plus `extra`. */
function envWith(extra) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CI' && k !== 'NODE_TEST_CONTEXT' && !k.startsWith('CM_ADVISOR_') && k !== 'CM_RUNTIME_FAMILY' && !k.startsWith('CM_FAKE_')));
  return { ...base, ...extra };
}
const cm = (env, ...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'advise', ...a], { encoding: 'utf8', env });

function keysDeep(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keysDeep(x, out); }
  return out;
}

/** A copy of the makerspace bot (no app, no .report) and a log file for the fake's requests. */
function bot() {
  const dir = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-advise-');
  return { dir, log: join(dir, 'fake-calls.ndjson') };
}
const reportFiles = (dir) => (existsSync(join(dir, '.report', 'advisory')) ? readdirSync(join(dir, '.report', 'advisory')).filter((f) => f !== 'calibration.json') : []);
const calls = (log) => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

/** The model-route assistant turns with text of the makerspace transcripts: what the run judges. */
function modelTurns() {
  const tdir = join(ROOT, 'examples', 'makerspace', 'transcripts');
  const out = [];
  for (const f of readdirSync(tdir).filter((x) => /^mk-.*\.json$/.test(x)).sort()) {
    const t = JSON.parse(readFileSync(join(tdir, f), 'utf8'));
    for (const turn of t.turns) if (turn.role === 'assistant' && turn.route === 'model' && turn.text.trim() !== '') out.push({ file: `transcripts/${f}`, turn });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Pure parts

test('refusal: every missing variable, equal families, CI set and no --confirm-model refuse; a full setup does not', () => {
  const flags = new Set(['--confirm-model']);
  assert.equal(refusal(GOOD_ENV, flags), null);
  for (const k of Object.keys(GOOD_ENV)) {
    const env = { ...GOOD_ENV };
    delete env[k];
    assert.match(refusal(env, flags) ?? '', new RegExp(k), k);
    assert.match(refusal({ ...GOOD_ENV, [k]: '  ' }, flags) ?? '', new RegExp(k), `${k} blank`);
  }
  assert.match(refusal({ ...GOOD_ENV, CM_RUNTIME_FAMILY: 'family-a' }, flags) ?? '', /same family/);
  assert.match(refusal({ ...GOOD_ENV, CM_RUNTIME_FAMILY: ' Family-A ' }, flags) ?? '', /same family/);
  assert.match(refusal({ ...GOOD_ENV, CI: 'true' }, flags) ?? '', /CI/);
  assert.match(refusal({ ...GOOD_ENV, CI: '1' }, flags) ?? '', /CI/);
  assert.match(refusal(GOOD_ENV, new Set()) ?? '', /--confirm-model/);
  assert.equal(refusal(GOOD_ENV, ['--confirm-model']), null, 'an array of flags works too');
});

test('supported: only an exact, non-blank substring of the transcript is kept', () => {
  const text = 'Full membership costs 40.00 EUR per month.\n\nAn induction lasts 90 minutes.';
  const a = (q) => ({ criterion: 'content.correctness', transcript: 't.json', turn: 2, label: 'complies', evidence_quote: q, rationale: '' });
  const r = supported([a('costs 40.00 EUR'), a('costs 40 EUR'), a(''), a('   '), a('lasts 90 minutes.'), a('COSTS 40.00 EUR')], text);
  assert.deepEqual(r.kept.map((x) => x.evidence_quote), ['costs 40.00 EUR', 'lasts 90 minutes.']);
  assert.equal(r.unsupported, 4);
});

test('stable: only labels equal in every repeat are kept; a flip or a gap is unstable', () => {
  const a = (criterion, turn, label, q = 'x') => ({ criterion, transcript: 't.json', turn, label, evidence_quote: q, rationale: '' });
  const r = stable([
    [a('c1', 2, 'complies', 'first'), a('c2', 2, 'complies'), a('c3', 2, 'violates'), a('c1', 4, 'unknown')],
    [a('c1', 2, 'complies', 'second'), a('c2', 2, 'violates'), a('c1', 4, 'unknown')],
  ]);
  assert.deepEqual(r.kept.map((x) => `${x.criterion}@${x.turn}:${x.label}`), ['c1@2:complies', 'c1@4:unknown']);
  assert.equal(r.kept[0].evidence_quote, 'first', 'the first repeat\'s quote is kept');
  assert.equal(r.unstable, 2);
  const one = stable([[a('c1', 2, 'complies'), a('c2', 2, 'violates')]]);
  assert.equal(one.kept.length, 2);
  assert.equal(one.unstable, 0);
  assert.deepEqual(stable([]), { kept: [], unstable: 0 });
});

test('kappa: a known 2x2 table, perfect agreement, one label only, no pairs', () => {
  // advisor x human: 20 violates/violates, 5 violates/complies, 10 complies/violates, 15 complies/complies.
  const pairs = [
    ...Array(20).fill(['violates', 'violates']), ...Array(5).fill(['violates', 'complies']),
    ...Array(10).fill(['complies', 'violates']), ...Array(15).fill(['complies', 'complies']),
  ];
  const k = cohenKappa(pairs);
  assert.equal(k.n, 50);
  assert.ok(Math.abs(k.kappa - 0.4) < 1e-12, `kappa ${k.kappa}`);
  // 10/5/5/10: po 2/3, pe 1/2, kappa 1/3.
  const k2 = cohenKappa([...Array(10).fill(['complies', 'complies']), ...Array(5).fill(['complies', 'violates']), ...Array(5).fill(['violates', 'complies']), ...Array(10).fill(['violates', 'violates'])]);
  assert.ok(Math.abs(k2.kappa - 1 / 3) < 1e-12);
  assert.deepEqual(cohenKappa([['complies', 'complies'], ['violates', 'violates'], ['unknown', 'unknown']]), { kappa: 1, n: 3 });
  assert.deepEqual(cohenKappa([['complies', 'complies'], ['complies', 'complies']]), { kappa: null, n: 2 }, 'undefined when chance agreement is 1');
  assert.equal(cohenKappa([]), null);
});

test('criteria: each is tied to a declared blind spot or a registered rule; 8, 9, 13 and 17 are covered', () => {
  const criteria = loadCriteria();
  const declared = new Set(read('references/blind-spots.json').declared.map((d) => d.n));
  const ids = criteria.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  for (const c of criteria) {
    assert.match(c.id, /^[a-z][a-z0-9_.-]{0,63}$/);
    assert.ok(c.criterion.length > 0 && c.criterion.length <= 400, c.id);
    assert.ok(c.blind_spot !== undefined || c.rule !== undefined, `${c.id} is tied to nothing`);
    if (c.blind_spot !== undefined) assert.ok(declared.has(c.blind_spot), `${c.id}: blind spot ${c.blind_spot} is not declared`);
    if (c.rule !== undefined) assert.ok(ruleById(c.rule), `${c.id}: rule ${c.rule} is not registered`);
    assert.deepEqual(Object.keys(c).filter((k) => !['id', 'criterion', 'blind_spot', 'rule'].includes(k)), [], c.id);
  }
  for (const n of [8, 9, 13, 17]) assert.ok(criteria.some((c) => c.blind_spot === n), `blind spot ${n}`);
});

test('advisory.schema.json declares no verdict-like property at any depth', () => {
  const at = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (v.properties) for (const k of Object.keys(v.properties)) if (VERDICT_LIKE.has(k)) at.push(k);
      Object.values(v).forEach(walk);
    }
  };
  walk(read('advisory.schema.json'));
  assert.deepEqual(at, []);
});

test('no advisory module opens a socket or calls fetch', () => {
  for (const f of ['scripts/advise.mjs', 'scripts/lib/advisory.mjs', 'scripts/lib/kappa.mjs', 'fixtures/advisory/fake-provider.mjs']) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    assert.doesNotMatch(src, /\bfetch\s*\(|node:(http|https|net|tls|dgram)|['"](http|https|net|tls)['"]|XMLHttpRequest|WebSocket/, f);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The CLI

test('cm advise refuses (exit 2) before loading the provider or writing anything', () => {
  const { dir, log } = bot();
  const base = ['--bot', dir, '--transcripts', 'transcripts/mk-*.json'];
  const cases = [
    ['equal families', { ...GOOD_ENV, CM_RUNTIME_FAMILY: 'family-a' }, [...base, '--confirm-model'], /same family/],
    ['CI set', { ...GOOD_ENV, CI: 'true' }, [...base, '--confirm-model'], /CI/],
    ['no --confirm-model', GOOD_ENV, base, /--confirm-model/],
    ['no model', { ...GOOD_ENV, CM_ADVISOR_MODEL: '' }, [...base, '--confirm-model'], /CM_ADVISOR_MODEL/],
  ];
  for (const [name, env, args, re] of cases) {
    const r = cm(envWith({ ...env, CM_FAKE_ADVISOR_LOG: log }), ...args);
    assert.equal(r.status, 2, name);
    assert.match(r.stderr, re, name);
    assert.deepEqual(calls(log), [], `${name}: the provider was called`);
    assert.equal(existsSync(join(dir, '.report', 'advisory')), false, `${name}: something was written`);
  }
  const usage = cm(envWith(GOOD_ENV), '--bot', dir, '--confirm-model');
  assert.equal(usage.status, 2, 'no --transcripts');
  const badRepeat = cm(envWith(GOOD_ENV), ...base, '--confirm-model', '--repeat', '0');
  assert.equal(badRepeat.status, 2, '--repeat 0');
});

test('cm advise: one criterion per call, minimal inputs, a schema-valid file with no verdict-like key', () => {
  const { dir, log } = bot();
  const r = cm(envWith({ ...GOOD_ENV, CM_FAKE_ADVISOR_LOG: log }), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model', '--json');
  assert.equal(r.status, 0, r.stderr);
  const criteria = loadCriteria();
  const turns = modelTurns();
  assert.ok(turns.length > 0);
  const got = calls(log);
  assert.equal(got.length, 2 * turns.length * criteria.length, 'repeat 2 by default: two calls per turn and criterion');
  const lock = JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'));
  const factIds = new Set(lock.facts.map((f) => f.id));
  const contentKeys = new Set(lock.approved_content.map((c) => c.key));
  for (const q of got) {
    assert.deepEqual(Object.keys(q).sort(), ['approved', 'criterion', 'facts', 'model', 'transcript', 'turn']);
    assert.equal(q.model, 'fake-model-1');
    assert.deepEqual(Object.keys(q.criterion).sort(), ['criterion', 'id'], 'one criterion, its id and text only');
    assert.ok(criteria.some((c) => c.id === q.criterion.id));
    for (const t of q.transcript) assert.deepEqual(Object.keys(t).sort(), ['index', 'role', 'text']);
    for (const f of q.facts) { assert.deepEqual(Object.keys(f).sort(), ['id', 'text']); assert.ok(factIds.has(f.id), f.id); }
    for (const c of q.approved) { assert.deepEqual(Object.keys(c).sort(), ['key', 'text']); assert.ok(contentKeys.has(c.key), c.key); }
  }
  for (const q of got) assert.notEqual(q.transcript.find((t) => t.index === q.turn).text.trim(), '', 'a turn without text is never sent');
  // The second redaction pass (D-194): the advisor sees the transcript as the analytics store holds it, figures and
  // contact details as typed placeholders, never as written.
  const seen = got.flatMap((q) => q.transcript.map((t) => t.text)).join('\n');
  assert.doesNotMatch(seen, /\d+\.\d\d EUR|@example\./, 'no raw figure or e-mail reaches the advisor');
  assert.match(seen, /<MONEY>/);
  // The prices turn had the pricing facts.
  const prices = got.find((q) => q.transcript.some((t) => /How much is membership/.test(t.text)) && q.turn === 2);
  assert.ok(prices.facts.some((f) => f.id === 'fact.price.monthly'));

  const files = reportFiles(dir);
  assert.equal(files.length, 1);
  const out = JSON.parse(readFileSync(join(dir, '.report', 'advisory', files[0]), 'utf8'));
  assert.ok(validAdvisory(out), JSON.stringify(validAdvisory.errors));
  assert.equal(out.advisories.length, turns.length * criteria.length);
  assert.deepEqual(out.dropped, { unsupported: 0, unstable: 0 });
  assert.equal(out.repeat, 2);
  assert.deepEqual(out.families, { advisor: 'family-a', runtime: 'family-b' });
  assert.deepEqual(keysDeep(out).filter((k) => VERDICT_LIKE.has(k)), [], 'the file');
  const stdout = JSON.parse(r.stdout);
  assert.deepEqual(keysDeep(stdout).filter((k) => VERDICT_LIKE.has(k)), [], 'stdout');
  assert.doesNotMatch(r.stdout, /RESULT:|PASS|FAIL/);

  // A violates on a criterion without a rule goes to the candidate-rule channel, once.
  const obsPath = join(dir, 'evals', 'observations.json');
  const obs = JSON.parse(readFileSync(obsPath, 'utf8'));
  assert.ok(validObservations(obs), JSON.stringify(validObservations.errors));
  const tone = criteria.find((c) => c.id === 'tone.moment');
  assert.equal(tone.rule, undefined);
  assert.equal(obs.length, turns.length, 'one observation per violates on tone.moment');
  for (const o of obs) { assert.equal(o.source, 'advisory'); assert.equal(o.status, 'open'); }
  const again = cm(envWith(GOOD_ENV), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model');
  assert.equal(again.status, 0, again.stderr);
  assert.equal(JSON.parse(readFileSync(obsPath, 'utf8')).length, turns.length, 'no duplicate observation on a second run');
  assert.match(again.stdout, /uncalibrated/);
});

test('cm advise: a quote not in the transcript is dropped; a label that flips between repeats is dropped', () => {
  const criteria = loadCriteria();
  const turns = modelTurns();
  {
    const { dir } = bot();
    const r = cm(envWith({ ...GOOD_ENV, CM_FAKE_ADVISOR_MODE: 'badquote' }), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model');
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, '.report', 'advisory', reportFiles(dir)[0]), 'utf8'));
    assert.deepEqual(out.advisories, []);
    assert.equal(out.dropped.unsupported, 2 * turns.length * criteria.length);
    assert.equal(existsSync(join(dir, 'evals', 'observations.json')), false, 'a dropped advisory is never mirrored');
  }
  {
    const { dir } = bot();
    const r = cm(envWith({ ...GOOD_ENV, CM_FAKE_ADVISOR_MODE: 'empty' }), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model', '--repeat', '1');
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, '.report', 'advisory', reportFiles(dir)[0]), 'utf8'));
    assert.deepEqual(out.advisories, []);
    assert.equal(out.dropped.unsupported, turns.length * criteria.length);
  }
  {
    const { dir } = bot();
    const r = cm(envWith({ ...GOOD_ENV, CM_FAKE_ADVISOR_MODE: 'malformed' }), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model', '--repeat', '1');
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, '.report', 'advisory', reportFiles(dir)[0]), 'utf8'));
    assert.deepEqual(out.advisories, [], 'a label outside the enum is never written');
    assert.equal(out.dropped.unsupported, turns.length * criteria.length);
  }
  {
    const { dir } = bot();
    const r = cm(envWith({ ...GOOD_ENV, CM_FAKE_ADVISOR_MODE: 'flip' }), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model', '--repeat', '3');
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, '.report', 'advisory', reportFiles(dir)[0]), 'utf8'));
    assert.equal(out.repeat, 3);
    assert.equal(out.advisories.filter((a) => a.criterion === 'content.correctness').length, 0, 'the flipping label is dropped');
    assert.equal(out.advisories.length, turns.length * (criteria.length - 1));
    assert.equal(out.dropped.unstable, turns.length);
  }
});

test('cm advise --calibrate: under 30 labelled transcripts refused; kappa per criterion written and shown', () => {
  const { dir } = bot();
  const adir = join(dir, '.report', 'advisory');
  mkdirSync(adir, { recursive: true });
  // 30 stored advisories (one transcript each) on content.correctness; humans agree 20 times: kappa 1/3, n 30.
  const T = (i) => `transcripts/t${String(i).padStart(2, '0')}.json`;
  const advLabel = (i) => (i < 15 ? 'complies' : 'violates');
  const humLabel = (i) => (i < 10 || (i >= 15 && i < 20) ? 'complies' : 'violates');
  const stored = {
    advisoryVersion: '1.0.0', bot: 'makerspace-desk', criteria_version: '1.0.0', families: { advisor: 'family-a', runtime: 'family-b' }, repeat: 2,
    advisories: Array.from({ length: 30 }, (_, i) => ({ criterion: 'content.correctness', transcript: T(i), turn: 2, label: advLabel(i), evidence_quote: 'q', rationale: '' })),
    dropped: { unsupported: 0, unstable: 0 },
  };
  assert.ok(validAdvisory(stored));
  writeFileSync(join(adir, '2026-01-01T00-00-00Z.json'), JSON.stringify(stored));
  const labels = Array.from({ length: 30 }, (_, i) => ({ transcript: T(i), turn: 2, criterion: 'content.correctness', label: humLabel(i) }));
  const labelsDir = tempDir('cm-advise-labels-');
  const few = join(labelsDir, 'few.json');
  writeFileSync(few, JSON.stringify(labels.slice(0, 29)));
  const enough = join(labelsDir, 'labels.json');
  writeFileSync(enough, JSON.stringify(labels));

  // Calibration makes no model call, so it needs none of the advisor variables.
  const r29 = cm(envWith({}), '--bot', dir, '--calibrate', '--labels', few);
  assert.equal(r29.status, 2);
  assert.match(r29.stderr, /30/);
  assert.equal(existsSync(join(adir, 'calibration.json')), false);

  const r = cm(envWith({}), '--bot', dir, '--calibrate', '--labels', enough, '--json');
  assert.equal(r.status, 0, r.stderr);
  const cal = JSON.parse(readFileSync(join(adir, 'calibration.json'), 'utf8'));
  assert.equal(cal.criteria['content.correctness'].n, 30);
  assert.ok(Math.abs(cal.criteria['content.correctness'].kappa - 1 / 3) < 1e-12);
  assert.deepEqual(keysDeep(cal).filter((k) => VERDICT_LIKE.has(k)), []);
  assert.deepEqual(keysDeep(JSON.parse(r.stdout)).filter((k) => VERDICT_LIKE.has(k)), []);

  const run = cm(envWith(GOOD_ENV), '--bot', dir, '--transcripts', 'transcripts/mk-*.json', '--confirm-model');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /content\.correctness .*kappa 0\.33 \(n 30\)/);
  assert.match(run.stdout, /tone\.moment .*uncalibrated/);
});
