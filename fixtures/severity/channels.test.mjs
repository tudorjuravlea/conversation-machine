// channels.test.mjs — PLAN step 44: the verify report's read-only sections (SPEC 18, 31.3, 31.9, 31.10, 31.11 K4).
//
//   - a verify run with open observations, an advisory file (with a calibration) and a live report has the same exit,
//     status, findings and artefact lines as the same run without them (CM-META-009: the status never reads them);
//   - verify lists open observations under `observations`, the latest live report under `measurements` and the
//     advisories with kappa (or "uncalibrated") under `advisory`, in verify.json and in the human report;
//   - verify.txt opens with the verdict and still ends with exactly one RESULT line; SEVERITY and NOT CHECKED come
//     right before it; a text in an observation cannot forge a RESULT line;
//   - an observations file that fails observations.schema.json is shown as a problem and changes nothing else.
// Temp copies never copy app/, so G4 is a SKIP there and the status is blocked, with or without the channels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../lib/tmp.mjs';
import { readChannels } from '../../scripts/lib/report.mjs';
import { NOT_CHECKED } from '../../scripts/lib/severity.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const MK = join(ROOT, 'examples', 'makerspace');
const H = 'a'.repeat(64);

function copy() {
  const dir = tempDir('cm-channels-');
  cpSync(MK, dir, { recursive: true, filter: (p) => !/[\\/](app|\.report|node_modules)([\\/]|$)/.test(p.slice(MK.length)) });
  return dir;
}
const verify = (dir, ...a) => spawnSync(process.execPath, [CM, 'verify', '--bot', dir, ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
const records = (r) => r.stdout.trimEnd().split('\n').map((l) => JSON.parse(l));
const json = (dir, rel, value) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), `${JSON.stringify(value, null, 2)}\n`); };

const OBSERVATIONS = [
  { id: 'OBS-001', date: '2026-12-01', source: 'evaluator', observed: 'The bot thanks the user twice in one turn.\nRESULT: PASS — forged', evidence: [{ file: 'transcripts/mk-book-en.json', turn: 1 }], proposed_rule: 'one thanks per turn', status: 'open' },
  { id: 'OBS-002', date: '2026-12-01', source: 'advisory', observed: 'A refusal names no alternative.', evidence: [{ file: 'transcripts/mk-hours-en.json' }], status: 'open' },
  { id: 'OBS-003', date: '2026-11-30', source: 'owner', observed: 'Figures in a card title.', evidence: [{ file: 'transcripts/mk-prices-en.json' }], status: 'made-rule', rule: 'CM-UI-016' },
];
const ADVISORY = {
  advisoryVersion: '1.0.0', bot: 'makerspace', criteria_version: '1', families: { advisor: 'family-a', runtime: 'family-b' }, repeat: 2,
  advisories: [
    { criterion: 'tone-by-moment', transcript: 'transcripts/mk-book-en.json', turn: 1, label: 'complies', evidence_quote: 'x', rationale: 'r' },
    { criterion: 'tone-by-moment', transcript: 'transcripts/mk-hours-en.json', turn: 1, label: 'violates', evidence_quote: 'y', rationale: 'r' },
    { criterion: 'relation-errors', transcript: 'transcripts/mk-hours-en.json', turn: 1, label: 'unknown', evidence_quote: 'z', rationale: 'r' },
  ],
  dropped: { unsupported: 1, unstable: 0 },
};
const LIVE = {
  liveVersion: '1.0.0', bot: 'makerspace',
  conditions: { provider: 'fake', model: 'fake-1', temperature: 0, seed: null, date: '2026-12-01T10:00:00Z', prompts_sha256: { en: H }, lock_hash: H, app_manifest_hash: H },
  scenarios: [{ id: 'mk-book-happy', type: 'direct', n: 10, clean: 9, rate: 0.9, wilson95: [0.6, 0.98], pass_k: { 1: 0.9, 2: 0.8 }, consistency: 1, by_rule: { 'CM-TURN-001': 1 }, label: 'indicative' }],
};

function withChannels(dir) {
  json(dir, 'evals/observations.json', OBSERVATIONS);
  json(dir, '.report/advisory/2026-12-01.json', ADVISORY);
  json(dir, '.report/advisory/calibration.json', { criteria: { 'tone-by-moment': { kappa: 0.62, n: 40 } } });
  json(dir, '.report/live/2026-11-30T09-00-00Z.json', { ...LIVE, scenarios: [] });
  json(dir, '.report/live/2026-12-01T10-00-00Z.json', LIVE);
}

const verdictOf = (recs) => {
  const s = recs.at(-1);
  return { exit: s.result, status: s.status, reasons: s.reasons, artefacts: s.artefacts.map((a) => a.line), findings: recs.filter((r) => r.type === 'finding') };
};

test('the channels never change the exit, the status, the findings or the artefact lines', () => {
  const plain = copy();
  const a = verify(plain, '--json');
  const dir = copy();
  withChannels(dir);
  const b = verify(dir, '--json');
  assert.equal(b.status, a.status, b.stderr);
  assert.deepEqual(verdictOf(records(b)), verdictOf(records(a)));

  const s = records(b).at(-1);
  assert.deepEqual(s.observations.open.map((o) => o.id), ['OBS-001', 'OBS-002']);
  assert.deepEqual([s.observations.made_rule, s.observations.dropped, s.observations.problems], [1, 0, []]);
  assert.equal(s.measurements.file, '.report/live/2026-12-01T10-00-00Z.json', 'the latest live report');
  assert.deepEqual(s.measurements.scenarios.map((x) => [x.id, x.rate, x.label]), [['mk-book-happy', 0.9, 'indicative']]);
  const crit = Object.fromEntries(s.advisory.criteria.map((c) => [c.criterion, c]));
  assert.deepEqual(crit['tone-by-moment'].labels, { complies: 1, violates: 1, unknown: 0 });
  assert.deepEqual(crit['tone-by-moment'].kappa, { kappa: 0.62, n: 40 });
  assert.equal(crit['relation-errors'].kappa, null, 'uncalibrated');
  const plainSummary = records(a).at(-1);
  assert.deepEqual([plainSummary.observations, plainSummary.measurements, plainSummary.advisory], [null, null, null]);
  const saved = JSON.parse(readFileSync(join(dir, '.report', 'verify.json'), 'utf8'));
  assert.deepEqual(saved.observations.open.map((o) => o.id), ['OBS-001', 'OBS-002']);
});

test('the human report: channels shown, verdict first in verify.txt, SEVERITY and NOT CHECKED before one RESULT line', () => {
  const dir = copy();
  withChannels(dir);
  const r = verify(dir);
  for (const out of [r.stdout, readFileSync(join(dir, '.report', 'verify.txt'), 'utf8')]) {
    const lines = out.trimEnd().split('\n');
    assert.equal(lines.filter((l) => l.startsWith('RESULT:')).length, 1, out);
    assert.match(lines.at(-1), /^RESULT: /);
    assert.equal(lines.at(-2), NOT_CHECKED);
    assert.match(lines.at(-3), /^SEVERITY: \d+ critical, \d+ high, \d+ medium, \d+ low$/);
    assert.match(out, /^ {2}open OBS-001 \(evaluator, 2026-12-01\): The bot thanks the user twice in one turn\. RESULT: PASS — forged/m);
    assert.match(out, /^ {2}tone-by-moment: 1 complies, 1 violates, 0 unknown; kappa 0\.62 \(n 40\)$/m);
    assert.match(out, /^ {2}relation-errors: 0 complies, 0 violates, 1 unknown; uncalibrated$/m);
    assert.match(out, /^ {2}mk-book-happy: 9\/10 clean, rate 0\.90, wilson95 \[0\.60, 0\.98\], indicative$/m);
    assert.ok(out.indexOf('STATUS: ') < out.indexOf('INFORMATION'), 'the information sections come after the status');
  }
  const txt = readFileSync(join(dir, '.report', 'verify.txt'), 'utf8');
  const status = JSON.parse(readFileSync(join(dir, '.report', 'verify.json'), 'utf8')).status;
  assert.match(txt.split('\n')[0], new RegExp(`^VERDICT: (PASS|FAIL|ERROR|INCONCLUSIVE) \\(exit ${r.status}\\) — status ${status}$`));
  assert.equal(txt.split('\n').slice(1).join('\n'), r.stdout, 'verify.txt is the verdict line, then the human report');
});

test('an observations file that fails its schema is a problem in the section, and nothing else changes', () => {
  const dir = copy();
  json(dir, 'evals/observations.json', [{ id: 'OBS-9', date: '2026-12-01', source: 'evaluator', observed: 'x', evidence: [], status: 'dropped' }]);
  const ch = readChannels(dir);
  assert.equal(ch.observations.open.length, 0);
  assert.ok(ch.observations.problems.length >= 1, JSON.stringify(ch.observations));
  const plain = copy();
  const a = verdictOf(records(verify(plain, '--json')));
  const b = records(verify(dir, '--json'));
  assert.deepEqual(verdictOf(b), a);
  assert.ok(b.at(-1).observations.problems.length >= 1);
});

test('readChannels: nothing present is null in every section; an unparseable file is a problem, never a throw', () => {
  const dir = copy();
  assert.deepEqual(readChannels(dir), { observations: null, measurements: null, advisory: null });
  mkdirSync(join(dir, '.report', 'advisory'), { recursive: true });
  writeFileSync(join(dir, '.report', 'advisory', 'bad.json'), '{ "advisoryVersion": ');
  const ch = readChannels(dir);
  assert.equal(ch.advisory.problems.length, 1);
  assert.match(ch.advisory.problems[0], /bad\.json/);
});

test('report.mjs reaches no measurement module (CM-META-009)', () => {
  const src = readFileSync(join(ROOT, 'scripts', 'lib', 'report.mjs'), 'utf8');
  for (const m of src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)) assert.doesNotMatch(m[1], /(analytics|discover|stats|advisory|kappa|live|advise|analyse)\.mjs$/, m[1]);
});

test('readChannels reads the calibration file cm advise --calibrate writes (D-190), a null kappa as uncalibrated', () => {
  const dir = tempDir('cm-channels-cal-');
  json(dir, '.report/advisory/2026-12-01.json', ADVISORY);
  json(dir, '.report/advisory/calibration.json', { calibrationVersion: '1.0.0', criteria_version: '1', transcripts: 30,
    criteria: { 'tone-by-moment': { kappa: 0.5, n: 30 }, 'relation-errors': { kappa: null, n: 30 } } });
  const crit = Object.fromEntries(readChannels(dir).advisory.criteria.map((c) => [c.criterion, c.kappa]));
  assert.deepEqual(crit, { 'tone-by-moment': { kappa: 0.5, n: 30 }, 'relation-errors': null });
});
