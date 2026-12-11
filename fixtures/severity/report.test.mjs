// report.test.mjs — PLAN step 44: severity in human and NDJSON output (SPEC 31.3; D-105).
//
//   - human output is stable-sorted by severity, critical first, and ends with SEVERITY, NOT CHECKED and one RESULT line;
//   - NDJSON keeps the gate's order; the summary carries severity counts (ERROR and WARN) and notChecked;
//   - a real G2 run on the broken twin's first transcript (in a temp copy): the human lines are the NDJSON findings in
//     severity order, so a critical finding is never printed after a low one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { finding } from '../../scripts/lib/findings.mjs';
import { humanReport, ndjsonReport, summaryRecord, bySeverity, severityCounts } from '../../scripts/lib/report.mjs';
import { SEVERITIES, NOT_CHECKED } from '../../scripts/lib/severity.mjs';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const mk = (rule, turn, level = 'ERROR', extra = {}) => finding({ level, rule, gate: 'G2', file: 't.json', pointer: `/turns/${turn}`, turn, detail: `d${turn}`, suggestion: 's', ...extra });
const rank = (s) => SEVERITIES.indexOf(s);

test('human output orders critical first, stable within a severity; NDJSON keeps the gate order', () => {
  const fs = [mk('CM-TURN-001', 1), mk('CM-DISC-001', 2), mk('CM-TURN-002', 3), mk('CM-COMMIT-001', 4), mk('CM-TRACE-001', 5)];
  assert.deepEqual(fs.map((x) => x.severity), ['low', 'high', 'low', 'critical', 'medium']);
  const human = humanReport(fs).split('\n');
  const order = human.filter((l) => l.startsWith('[')).map((l) => Number(l.match(/turn (\d+)/)[1]));
  assert.deepEqual(order, [4, 2, 5, 1, 3]);
  assert.deepEqual(bySeverity(fs).map((x) => x.turn), [4, 2, 5, 1, 3]);
  assert.deepEqual(fs.map((x) => x.turn), [1, 2, 3, 4, 5], 'bySeverity does not sort in place');
  const json = ndjsonReport(fs, { gate: 'G2' }).trimEnd().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(json.filter((r) => r.type === 'finding').map((r) => r.turn), [1, 2, 3, 4, 5]);
  assert.equal(json[3].severity, 'critical');
  assert.equal(typeof json[3].harm, 'string');
});

test('the human run ends with SEVERITY, NOT CHECKED and exactly one RESULT line', () => {
  const fs = [mk('CM-TURN-001', 1), mk('CM-COMMIT-001', 2), mk('CM-LOCK-014', 3, 'WARN'), mk('CM-TRACE-001', 4, 'SKIP')];
  const lines = humanReport(fs, { exit: 1 }).trimEnd().split('\n');
  assert.equal(lines.at(-3), 'SEVERITY: 1 critical, 0 high, 0 medium, 2 low', 'ERROR and WARN are counted; a SKIP judged nothing');
  assert.equal(lines.at(-2), NOT_CHECKED);
  assert.match(lines.at(-1), /^RESULT: FAIL — 2 error\(s\), 1 warning\(s\), 1 skipped \(exit 1: finding\)$/);
  assert.equal(lines.filter((l) => l.startsWith('RESULT:')).length, 1);
  const empty = humanReport([], { exit: 0 }).trimEnd().split('\n');
  assert.deepEqual(empty.slice(0, 2), ['SEVERITY: 0 critical, 0 high, 0 medium, 0 low', NOT_CHECKED]);
  assert.match(empty.at(-1), /^RESULT: PASS/);
});

test('the summary record carries severity counts and notChecked; the verdict stays binary', () => {
  const fs = [mk('CM-TURN-001', 1, 'WARN'), mk('CM-LOCK-014', 2, 'WARN', { criticality: 'safety' })];
  assert.deepEqual(severityCounts(fs), { critical: 1, high: 0, medium: 0, low: 1 });
  const s = summaryRecord({ gate: 'G2', findings: fs, exit: 0 });
  assert.deepEqual(s.severity, { critical: 1, high: 0, medium: 0, low: 1 });
  assert.equal(s.notChecked, NOT_CHECKED);
  assert.equal(s.result, 'PASS', 'a critical WARN never fails the run');
  assert.ok(!('score' in s));
});

test('a G2 run on the broken twin prints a critical finding before every low one, and NDJSON keeps the gate order', () => {
  const src = join(ROOT, 'examples', 'makerspace-broken');
  const dir = tempDir('cm-severity-');
  cpSync(src, dir, { recursive: true, filter: (p) => !/[\\/](app|\.report|node_modules)([\\/]|$)/.test(p.slice(src.length)) });
  const run = (...a) => spawnSync(process.execPath, [CM, 'lint', '--bot', dir, '--transcripts', 'transcripts/broken-01-booking.json', ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const j = run('--json');
  assert.equal(j.status, 1, j.stderr);
  const recs = j.stdout.trimEnd().split('\n').map((l) => JSON.parse(l));
  const errors = recs.filter((r) => r.type === 'finding');
  assert.ok(errors.some((r) => r.severity === 'critical') && errors.some((r) => r.severity === 'low'), JSON.stringify(errors.map((r) => [r.rule, r.severity])));
  const h = run();
  assert.equal(h.status, 1);
  const human = h.stdout.split('\n').filter((l) => /^\[(ERROR|WARN|SKIP)\]/.test(l));
  const want = [...errors].sort((a, b) => rank(a.severity) - rank(b.severity)).map((r) => `${r.rule} ${r.turn}`);
  assert.deepEqual(human.map((l) => `${l.match(/CM-[A-Z]+-\d{3}/)[0]} ${l.match(/turn (\d+)/)?.[1]}`), want);
  assert.notDeepEqual(want, errors.map((r) => `${r.rule} ${r.turn}`), 'the twin is a case where the orders differ');
  const summary = recs.at(-1);
  assert.equal(summary.type, 'summary');
  assert.equal(Object.values(summary.severity).reduce((a, b) => a + b, 0), errors.filter((r) => r.level !== 'SKIP').length);
  const lines = h.stdout.trimEnd().split('\n');
  assert.match(lines.at(-3), /^SEVERITY: \d+ critical, \d+ high, \d+ medium, \d+ low$/);
  assert.equal(lines.at(-2), NOT_CHECKED);
  assert.match(lines.at(-1), /^RESULT: FAIL/);
});
