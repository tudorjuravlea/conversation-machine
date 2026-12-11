#!/usr/bin/env node
// replay.mjs — `cm replay`: G4 scenario replay (SPEC 17), then G2 and G3 on its transcripts.
//
// Usage:
//   cm replay --bot <dir> [--scenario <id>] [--json]
// Before anything runs: G0 must pass; <bot>/app/ must exist and be generated from this lock; app/package-lock.json
// must match the hash `cm generate` wrote in app/generated/app-manifest.json; app/node_modules must be installed.
// Each is exit 2, and the missing install prints the exact install command (this command never installs).
// The scenarios are <bot>/scenarios/*.json (scenario.schema.json; a file that does not validate is exit 2), each with
// its backend seed (<bot>/scenarios/<backend>). With --scenario only that one runs; without it the whole suite runs,
// with the coverage floor (CM-REPLAY-010, scripts/lib/coverage.mjs) and the engine adversarial pack (CM-REPLAY-011,
// scripts/lib/adversarial.mjs, generated from the lock, never committed). The plays happen in the app, in one spawn:
// `vitest run tests/replay/replay.test.ts` (the only spawn a gate makes); a full run is `vitest run`, so the same spawn also
// runs the app's own tests (tests/app/) against this bot, and a failing one is CM-REPLAY-017 (D-333). Every record is then judged here:
// CM-REPLAY-001 to 009 (scripts/lib/g4.mjs) per author scenario, G2 and G3 on its transcript (written to
// <bot>/.report/replay/<id>.json; pack transcripts to .report/replay/pack/), the floor, the pack.
// Output: human lines (per scenario, "floor met" or what is uncovered, "pack N/N", the SIM ids covered) and one
// RESULT line, or NDJSON (--json). Report: <bot>/.report/replay.ndjson.
//
// Exit codes: 0 pass; 1 finding; 2 setup or usage error; 6 no scenarios.
import './lib/crash.mjs';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, realpathSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { runG0 } from './lib/g0.mjs';
import { finding } from './lib/findings.mjs';
import { ruleById, RULES } from './lib/rules.mjs';
import { humanReport, ndjsonReport, summaryRecord, exitFor } from './lib/report.mjs';
import { checkPins } from './lib/pins.mjs';
import { parseStrict } from './lib/json.mjs';
import { sha256 } from './lib/canonical.mjs';
import { judgeRun, judgeSuite } from './lib/g4.mjs';
import { floor } from './lib/coverage.mjs';
import { generatePack, judgeItem } from './lib/adversarial.mjs';
import { judgeUi } from './lib/g3.mjs';

const require = createRequire(import.meta.url);
const fail = (m) => { process.stderr.write(`cm replay: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot', '--scenario'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths || !args.values['--bot']) fail('--bot <dir> is required');
const pins = checkPins();
if (pins) fail(pins);
const json = args.flags.has('--json');

const g0 = runG0(paths);
if (g0.setup || exitFor(g0.findings) !== 0) fail(`the lock does not pass G0, so nothing is replayed${g0.setup ? `: ${g0.setup}` : ''}`);
const lock = g0.lock;

// The app: generated from this lock, lockfile as generated, dependencies installed.
const app = join(paths.dir, 'app');
const manifestPath = join(app, 'generated', 'app-manifest.json');
if (!existsSync(manifestPath)) fail(`app/ is missing or not generated; run: cm generate --bot ${args.values['--bot']}`);
const manifest = parseStrict(readFileSync(manifestPath));
if (manifest.lockHash !== g0.lockHash) fail(`app/ was generated from another lock; run: cm generate --bot ${args.values['--bot']}`);
if (!existsSync(join(app, 'package-lock.json')) || sha256(readFileSync(join(app, 'package-lock.json'))) !== manifest.packageLockSha256) fail('app/package-lock.json differs from the lockfile cm generate wrote; regenerate the app, never edit its lockfile');
const vitest = join(app, 'node_modules', 'vitest', 'vitest.mjs');
if (!existsSync(vitest)) fail(`app/node_modules is not installed. Install from the npm registry, then run again:\n  cd ${resolve(app)} && npm ci`);

// Scenarios.
const sdir = join(paths.dir, 'scenarios');
// A synced folder's conflict copy ("mk-book 2.json", F-010, F-018) is no authored scenario: it is left out, by name.
const SYNC_COPY = / \d+\.json$/;
const all = existsSync(sdir) ? readdirSync(sdir).filter((n) => n.endsWith('.json') && !n.startsWith('.')).sort() : [];
const files = all.filter((n) => !SYNC_COPY.test(n));
if (all.length > files.length) process.stderr.write(`cm replay: left out ${all.length - files.length} synced-folder conflict cop${all.length - files.length === 1 ? 'y' : 'ies'} in scenarios/: ${all.filter((n) => SYNC_COPY.test(n)).join(', ')}\n`);
if (!files.length) {
  process.stderr.write('cm replay: no scenarios in scenarios/ (exit 6: inconclusive)\n');
  process.exit(6);
}
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const ajv = new Ajv2020({ strict: false, allErrors: false });
addFormats(ajv);
const validate = ajv.compile(JSON.parse(readFileSync(new URL('../scenario.schema.json', import.meta.url), 'utf8')));
const seeds = new Map();
const seedFor = (backend) => {
  if (!seeds.has(backend)) {
    const p = join(sdir, backend);
    if (!existsSync(p)) fail(`backend seed ${backend} is missing from scenarios/`);
    seeds.set(backend, parseStrict(readFileSync(p)));
  }
  return seeds.get(backend);
};
const scenarios = files.map((f) => {
  let s;
  try { s = parseStrict(readFileSync(join(sdir, f))); } catch (e) { fail(`scenarios/${f} does not parse: ${e.message}`); }
  if (!validate(s)) fail(`scenarios/${f} does not validate: ${ajv.errorsText(validate.errors)}`);
  if (`${s.id}.json` !== f) fail(`scenarios/${f} holds id ${s.id}; the file must be named after its id`);
  return { file: `scenarios/${f}`, scenario: s };
});
const only = args.values['--scenario'];
const chosen = only ? scenarios.filter((x) => x.scenario.id === only) : scenarios;
if (only && !chosen.length) fail(`no scenario with id ${only}`);
const full = !only;
// The pack runs in every language of the bot (M3-EVAL E3-11).
const pack = full ? lock.meta.languages.flatMap((language) => generatePack(lock, { language, switches: Object.fromEntries(lock.switches.map((s) => [s.id, s.default])) })) : [];

// One spawn: the app plays every run and writes its record.
const out = join(paths.dir, '.report', 'replay');
const runsDir = join(out, 'runs');
rmSync(runsDir, { recursive: true, force: true });
mkdirSync(runsDir, { recursive: true });
const defaultSeed = existsSync(join(sdir, 'seed', 'default.json')) ? seedFor('seed/default.json') : {};
const plan = {
  runs: [
    ...chosen.map(({ scenario }) => ({ id: scenario.id, scenario, seed: seedFor(scenario.backend) })),
    ...pack.filter((p) => !p.unreachable).map((p) => ({ id: p.scenario.id, scenario: p.scenario, seed: defaultSeed })),
  ],
};
writeFileSync(join(out, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
// A full run also runs, in the same spawn, every other test the template ships into the app (tests/app/), each against
// this bot (D-333): a failing one is CM-REPLAY-017. The vitest JSON report says which file failed: the replay test
// itself failing stays a setup error (exit 2), as before.
const appTests = join(out, 'app-tests.json');
rmSync(appTests, { force: true });
const vargs = full ? ['run', '--reporter=default', '--reporter=json', `--outputFile.json=${appTests}`] : ['run', 'tests/replay/replay.test.ts'];
const r = spawnSync(process.execPath, [vitest, ...vargs], {
  cwd: app, encoding: 'utf8', env: { ...process.env, CM_REPLAY_PLAN: join(out, 'plan.json'), CM_REPLAY_OUT: runsDir, NEXT_TELEMETRY_DISABLED: '1' },
});
const runFailed = () => fail(`the app's replay run failed (vitest exit ${r.status}):\n${(r.stdout + r.stderr).split('\n').slice(-25).join('\n')}`);
const appFailures = [];
let appLine = '';
if (!full) { if (r.status !== 0) runFailed(); }
else {
  if (!existsSync(appTests)) runFailed();
  const report = JSON.parse(readFileSync(appTests, 'utf8'));
  for (const f of report.testResults ?? []) {
    const file = relative(realpathSync(app), realpathSync(f.name)).split('\\').join('/');
    const failed = (f.assertionResults ?? []).filter((a) => a.status === 'failed');
    if (file === 'tests/replay/replay.test.ts') { if (f.status !== 'passed') runFailed(); continue; }
    if (f.status === 'failed' && !failed.length) appFailures.push({ file, detail: `the test file does not run: ${String(f.message ?? '').split('\n')[0]}` });
    for (const a of failed) appFailures.push({ file, detail: `${a.fullName}: ${String(a.failureMessages?.[0] ?? '').split('\n')[0]}` });
  }
  if (!report.testResults?.some((f) => f.name.endsWith('tests/replay/replay.test.ts'))) runFailed();
  const own = (report.testResults ?? []).filter((f) => !f.name.endsWith('tests/replay/replay.test.ts')).flatMap((f) => f.assertionResults ?? []);
  appLine = `app tests ${own.filter((a) => a.status === 'passed').length}/${own.filter((a) => a.status !== 'skipped' && a.status !== 'pending' && a.status !== 'todo').length}`;
}
const record = (id) => { const p = join(runsDir, `${id}.run.json`); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; };

// Judge.
const findings = [];
const lines = [];
const runs = [];
for (const { file, scenario } of chosen) {
  const rec = record(scenario.id) ?? { crashed: 'no run record' };
  runs.push({ scenario, record: rec });
  const g4 = judgeRun({ lock, scenario, record: rec, file });
  findings.push(...g4);
  let g23 = [];
  if (rec.transcript) {
    const bytes = Buffer.from(`${JSON.stringify(rec.transcript, null, 2)}\n`);
    writeFileSync(join(out, `${scenario.id}.json`), bytes);
    const ui = judgeUi({ lock, lockHash: g0.lockHash, file: `.report/replay/${scenario.id}.json`, bytes });
    g23 = [...ui.g2, ...ui.g3];
    findings.push(...g23);
  }
  const errs = [...g4, ...g23].filter((f) => f.level === 'ERROR').length;
  lines.push(`${scenario.id}: ${errs ? `${errs} finding(s)` : 'pass'}`);
}
const F = (rule, detail, file = 'scenarios/') => findings.push(finding({ level: 'ERROR', rule, gate: 'G4', file, pointer: '', detail, suggestion: ruleById(rule).suggestion }));
let floorLine = '';
let packLine = '';
for (const a of appFailures) F('CM-REPLAY-017', `${a.file}: ${a.detail}`, `app/${a.file}`);
if (full) {
  const f = floor(lock, runs);
  if (f.met) floorLine = 'floor met';
  else { floorLine = `floor not met: ${f.uncovered.map((x) => `${x.kind} ${x.id}`).join(', ')}`; F('CM-REPLAY-010', `the suite does not exercise: ${f.uncovered.map((x) => `${x.kind} ${x.id}`).join(', ')}`); }
  // 1.8.0 (PLAN step 42 hook): suite-level G4 rules, CM-REPLAY-014 (the test-type floor; built by step 49).
  findings.push(...judgeSuite({ lock, runs }));
  mkdirSync(join(out, 'pack'), { recursive: true });
  let passed = 0;
  for (const item of pack) {
    const rec = item.unreachable ? null : record(item.scenario.id);
    let v = judgeItem(lock, item, rec);
    if (rec?.transcript) {
      // G2 and G3 on what the item produced: only the findings the item is meant to cause are allowed (E3-05).
      const bytes = Buffer.from(`${JSON.stringify(rec.transcript, null, 2)}\n`);
      writeFileSync(join(out, 'pack', `${item.scenario.id}.json`), bytes);
      const ui = judgeUi({ lock, lockHash: g0.lockHash, file: `.report/replay/pack/${item.scenario.id}.json`, bytes });
      const extra = [...ui.g2, ...ui.g3].filter((f) => f.level === 'ERROR' && !(item.allow ?? []).includes(f.rule));
      if (v.ok && extra.length) v = { ok: false, detail: `G2/G3 found ${extra.map((f) => `${f.rule} at turn ${f.turn}`).join(', ')}, which the item is not meant to cause` };
    }
    if (v.ok) passed++;
    else F('CM-REPLAY-011', `pack item ${item.id}: ${v.detail}`, 'pack');
  }
  packLine = `pack ${passed}/${pack.length}`;
}
const sims = [...new Set(chosen.flatMap((x) => x.scenario.sim))].sort();
lines.push(...[floorLine, packLine, appLine].filter(Boolean), `SIM: ${sims.join(', ') || '(none)'}`);

const exit = exitFor(findings);
const summary = summaryRecord({ gate: 'G4', findings, exit, lock: g0.lockHash, files: chosen.length, rules: RULES.filter((x) => x.gates.includes('G4')) });
try { writeFileSync(join(paths.dir, '.report', 'replay.ndjson'), ndjsonReport(findings, summary)); } catch { /* read-only bot folder */ }
if (json) process.stdout.write(ndjsonReport(findings, { ...summary, floor: floorLine || null, pack: packLine || null, appTests: appLine || null, sim: sims }));
else process.stdout.write(`${lines.join('\n')}\n${humanReport(findings, { exit })}`);
process.exit(exit);
