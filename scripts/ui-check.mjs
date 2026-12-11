#!/usr/bin/env node
// ui-check.mjs — `cm ui-check`: G0 on the lock, then G2 and G3 on each transcript (SPEC 15, 20).
//
// Usage:
//   cm ui-check --bot <dir> --transcripts '<glob>' [--json]
//   --lock <path> may replace --bot. The glob is quoted and expanded by the engine relative to the bot folder.
// G3 runs on a transcript only when G2 judged it and found no ERROR. For a transcript that fails G2 the human
// output prints `G3=--` on that transcript's line and one SKIP finding ("G3 not run: G2 failed"); the run then
// exits 1 because of the G2 findings.
// Output: one `<file>: G2=<PASS|FAIL|SKIP> G3=<PASS|FAIL|-->` line per transcript, the findings and one RESULT
// line; or NDJSON (--json): every finding in order, then one summary. Reports go to
// <bot>/.report/g3/<transcript>.ndjson.
//
// Exit codes: 0 pass; 1 finding; 2 setup or usage error; 6 nothing judged (every transcript stale, or the glob
// matched nothing).
import './lib/crash.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { runG0 } from './lib/g0.mjs';
import { humanReport, ndjsonReport, summaryRecord, exitFor } from './lib/report.mjs';
import { RULES } from './lib/rules.mjs';
import { checkPins } from './lib/pins.mjs';
import { runUiFiles } from './lib/g3.mjs';

const fail = (m) => { process.stderr.write(`cm ui-check: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot', '--lock', '--transcripts'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> or --lock <path> is required');
if (!args.values['--transcripts']) fail("--transcripts '<glob>' is required");
const pins = checkPins();
if (pins) fail(pins);
const json = args.flags.has('--json');
const rulesOf = (...gates) => RULES.filter((r) => r.gates.some((g) => gates.includes(g)));

const g0 = runG0(paths);
const g0Exit = g0.setup ? 2 : exitFor(g0.findings);
if (g0Exit !== 0) {
  process.stderr.write('cm ui-check: G0 failed, so G2 and G3 did not run (G2=-- G3=--)\n');
  if (g0.setup) process.stderr.write(`cm ui-check: ${g0.setup}\n`);
  const summary = summaryRecord({ gate: 'G0', findings: g0.findings, exit: g0Exit, lock: g0.lockHash ?? null, files: 1, rules: rulesOf('G0') });
  process.stdout.write(json ? ndjsonReport(g0.findings, summary) : humanReport(g0.findings, { exit: g0Exit }));
  process.exit(g0Exit);
}

const ui = runUiFiles({ ...paths, lock: g0.lock, lockHash: g0.lockHash, glob: args.values['--transcripts'] });
const all = [...g0.findings, ...ui.findings];
const exit = exitFor(all, { judged: ui.judged });
for (const r of ui.perFile) {
  try {
    const p = join(paths.dir, '.report', 'g3', `${basename(r.file, '.json')}.ndjson`);
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, ndjsonReport(r.g3, summaryRecord({ gate: 'G3', findings: r.g3, lock: g0.lockHash, files: 1, rules: rulesOf('G3') })));
  } catch { /* a read-only bot folder still gets its verdict on stdout */ }
}
if (json) {
  const touched = Object.fromEntries(ui.perFile.map((r) => [r.file, r.touched]));
  process.stdout.write(ndjsonReport(all, summaryRecord({ gate: 'G3', findings: all, exit, lock: g0.lockHash, files: ui.perFile.length, rules: rulesOf('G0', 'G2', 'G3'), touched })));
} else {
  const word = (fs, ran) => (!ran ? '--' : fs.some((f) => f.level === 'ERROR') ? 'FAIL' : 'PASS');
  const lines = ui.perFile.map((r) => `${r.file}: G2=${!r.judged ? 'SKIP' : r.g2.some((f) => f.level === 'ERROR') ? 'FAIL' : 'PASS'} G3=${word(r.g3, r.ran)}`);
  process.stdout.write((lines.length ? `${lines.join('\n')}\n` : '') + humanReport(all, { exit }));
}
process.exit(exit);
