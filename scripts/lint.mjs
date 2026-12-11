#!/usr/bin/env node
// lint.mjs — `cm lint`: G0 on the lock, then G2 on each transcript when --transcripts is given
// (SPEC 10, 13, 20).
//
// Usage:
//   cm lint --bot <dir> [--json]
//   cm lint --bot <dir> --transcripts '<glob>' [--json]
//   --lock <path> may replace --bot. The glob is passed quoted and expanded by the engine relative to the
//   bot folder, sorted by UTF-16 code unit.
// Output: human lines and one RESULT line, or NDJSON (--json): findings in order, then one summary.
// Reports are also written to <bot>/.report/g0.ndjson and <bot>/.report/g2/<transcript>.ndjson, and any report a G0 part
// returns (1.8.0: .report/collisions.json from g0-intents.mjs, SPEC 31.5) to <bot>/.report/<file>.
//
// Exit codes: 0 pass; 1 finding; 2 setup or usage error (bad arguments, missing or unparseable lock,
// hash mismatch, missing text profile, wrong Node or Unicode version); 6 nothing judged (every given
// transcript stale, or the glob matched nothing).
import './lib/crash.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { runG0 } from './lib/g0.mjs';
import { humanReport, ndjsonReport, summaryRecord, exitFor } from './lib/report.mjs';
import { RULES } from './lib/rules.mjs';
import { checkPins } from './lib/pins.mjs';

const fail = (m) => { process.stderr.write(`cm lint: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot', '--lock', '--transcripts'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> or --lock <path> is required');
const pins = checkPins();
if (pins) fail(pins);
const json = args.flags.has('--json');

const writeReport = (rel, text) => {
  try {
    const p = join(paths.dir, '.report', rel);
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, text);
  } catch { /* a read-only bot folder still gets its verdict on stdout */ }
};

const g0 = runG0(paths);
const g0Rules = RULES.filter((r) => r.gates.includes('G0'));
const g0Exit = g0.setup ? 2 : exitFor(g0.findings);
const g0Summary = summaryRecord({ gate: 'G0', findings: g0.findings, exit: g0Exit, lock: g0.lockHash ?? null, files: 1, rules: g0Rules });
writeReport('g0.ndjson', ndjsonReport(g0.findings, g0Summary));
for (const [name, doc] of Object.entries(g0.reports ?? {})) writeReport(name, `${JSON.stringify(doc, null, 2)}\n`);

if (!args.values['--transcripts'] || g0Exit !== 0) {
  if (args.values['--transcripts']) process.stderr.write('cm lint: G0 failed, so G2 did not run (G2=--)\n');
  if (json) process.stdout.write(ndjsonReport(g0.findings, g0Summary));
  else {
    if (g0.setup) process.stderr.write(`cm lint: ${g0.setup}\n`);
    process.stdout.write(humanReport(g0.findings, { exit: g0Exit }));
  }
  process.exit(g0Exit);
}

const { runG2Files } = await import('./lib/g2.mjs');
const g2 = runG2Files({ ...paths, lock: g0.lock, lockHash: g0.lockHash, glob: args.values['--transcripts'] });
if (g2.setup) fail(g2.setup);
for (const r of g2.perFile) writeReport(join('g2', `${basename(r.file, '.json')}.ndjson`), ndjsonReport(r.findings, summaryRecord({ gate: 'G2', findings: r.findings, lock: g0.lockHash, files: 1, rules: RULES.filter((x) => x.gates.includes('G2')), touched: { [r.file]: r.touched }, attribution: { [r.file]: r.attribution } })));
const all = [...g0.findings, ...g2.findings];
const exit = exitFor(all, { judged: g2.judged });
if (json) {
  const touched = Object.fromEntries(g2.perFile.map((r) => [r.file, r.touched]));
  const attribution = Object.fromEntries(g2.perFile.map((r) => [r.file, r.attribution]));
  process.stdout.write(ndjsonReport(all, summaryRecord({ gate: 'G2', findings: all, exit, lock: g0.lockHash, files: g2.perFile.length, rules: RULES.filter((x) => x.gates.includes('G0') || x.gates.includes('G2')), touched, attribution })));
} else process.stdout.write(humanReport(all, { exit }));
process.exit(exit);
