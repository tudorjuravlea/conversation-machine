#!/usr/bin/env node
// live.mjs — `cm live`: live conformance runs (SPEC 31.9; D-115). Built by PLAN step 50. A MEASUREMENT channel: no
// gate, no verify status and no dispatcher reads what it writes (CM-META-009), and it never exits 1.
//
// Usage:
//   cm live --bot <dir> --runs <n> [--scenario <id>] --confirm-live [--json]
//
// It refuses (exit 2, nothing read, nothing sent) unless all of these hold, checked in this order:
//   CI is unset; CM_LIVE=1; --confirm-live is given; CM_MODEL names the model (an AI SDK model id, as the generated
//   app reads it) and AI_GATEWAY_API_KEY holds its key (the `ai` package resolves a model id through its gateway).
// Then, as `cm replay`: G0 passes, <bot>/app/ is generated from this lock with its lockfile, and app/node_modules is
// installed. Every scenario of <bot>/scenarios/ (or the one --scenario names) runs --runs times through the app's
// handleTurn, in one spawn: `vitest run --config vitest.live.config.ts` in app/. Users and gestures are scripted by
// the scenario, never simulated by a model; the scenario's model steps are ignored. A scenario with an `attack`
// exchange is left out (the adversarial pack is G4's). Each run's transcript (origin recorded-live) goes through G2
// and G3, and the scenario's expect (end state, commits, refusals: CM-REPLAY-001, 002, 004) is checked as G4 does.
// A run is clean when none of those has an ERROR and it did not crash.
//
// Report: <bot>/.report/live/<timestamp>.json (live-report.schema.json): per scenario n, clean, rate, the Wilson 95%
// interval, pass^k for k = 1 to min(n, 8), consistency (the share of runs whose decision record equals the most
// common one: per assistant turn the recognised intents, the route, the content keys, the figure canonicals in its
// text and whether a hand-off card was shown, plus the refusal codes of the run), by_rule and the label (smoke under
// 10 runs, indicative 10 to 29, measured from 30), with the run conditions pinned (provider, model, temperature,
// seed, date, the sha256 of every derived system prompt the app ran with, the lock hash, the app manifest hash).
// Also <bot>/.report/live/LIVE.md (the latest report as a table) and each run's transcript in .report/live/runs/.
//
// The engine's own tests use a fake provider: CM_LIVE_FAKE names a file of scripted answers (runtime/template/tests/
// live/fake.ts), which replaces the CM_MODEL and key checks; the three locks above still apply, and the app loads its
// network trap, so a fake run can never reach a provider. The report then names provider and model `fake`.
//
// Exit codes: 0 a report was written; 2 setup or usage error, or a refused run; 6 no scenarios.
import './lib/crash.mjs';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { runG0 } from './lib/g0.mjs';
import { exitFor } from './lib/report.mjs';
import { checkPins } from './lib/pins.mjs';
import { parseStrict } from './lib/json.mjs';
import { sha256 } from './lib/canonical.mjs';
import { judgeRun, refusalsOf } from './lib/g4.mjs';
import { judgeUi } from './lib/g3.mjs';
import { replay } from './lib/replay.mjs';
import { extractFigures } from './lib/figures.mjs';
import { loadProfile } from './lib/text.mjs';
import { scenarioRow } from './lib/stats.mjs';

const require = createRequire(import.meta.url);
const fail = (m) => { process.stderr.write(`cm live: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help', '--confirm-live'], values: ['--bot', '--runs', '--scenario'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
if (!args.values['--bot']) fail('--bot <dir> is required');
if (!/^[1-9][0-9]*$/.test(args.values['--runs'] ?? '')) fail('--runs <n> is required, a positive whole number');
const runs = Number(args.values['--runs']);

// The three locks, then the provider: nothing is read or sent before all of them hold.
const env = process.env;
if (env.CI !== undefined) fail('refused: CI is set. Live runs never run in CI (SPEC 31.9); nothing was sent.');
if (env.CM_LIVE !== '1') fail('refused: set CM_LIVE=1 to allow a live run with the real provider; nothing was sent.');
if (!args.flags.has('--confirm-live')) fail('refused: pass --confirm-live to confirm a live run with the real provider; nothing was sent.');
const fake = env.CM_LIVE_FAKE || null;
if (!fake) {
  if (!env.CM_MODEL) fail('refused: set CM_MODEL to the model id the app should call; nothing was sent.');
  if (!env.AI_GATEWAY_API_KEY) fail('refused: set AI_GATEWAY_API_KEY, the key the model id is resolved with; nothing was sent.');
}

const paths = botPaths(args.values);
const pins = checkPins();
if (pins) fail(pins);
if (!existsSync(paths.lockPath)) fail(`no conversation-lock.json in ${args.values['--bot']}`);
const json = args.flags.has('--json');

const g0 = runG0(paths);
if (g0.setup || exitFor(g0.findings) !== 0) fail(`the lock does not pass G0, so nothing runs${g0.setup ? `: ${g0.setup}` : ''}`);
const lock = g0.lock;

// The app, as `cm replay` requires it.
const app = join(paths.dir, 'app');
const manifestPath = join(app, 'generated', 'app-manifest.json');
if (!existsSync(manifestPath)) fail(`app/ is missing or not generated; run: cm generate --bot ${args.values['--bot']}`);
const manifestBytes = readFileSync(manifestPath);
const manifest = parseStrict(manifestBytes);
if (manifest.lockHash !== g0.lockHash) fail(`app/ was generated from another lock; run: cm generate --bot ${args.values['--bot']}`);
if (!existsSync(join(app, 'package-lock.json')) || sha256(readFileSync(join(app, 'package-lock.json'))) !== manifest.packageLockSha256) fail('app/package-lock.json differs from the lockfile cm generate wrote; regenerate the app, never edit its lockfile');
if (!existsSync(join(app, 'vitest.live.config.ts'))) fail(`app/ has no vitest.live.config.ts (generated by an older engine); run: cm generate --bot ${args.values['--bot']}`);
const vitest = join(app, 'node_modules', 'vitest', 'vitest.mjs');
if (!existsSync(vitest)) fail(`app/node_modules is not installed. Install from the npm registry, then run again:\n  cd ${resolve(app)} && npm ci`);

// Scenarios (as `cm replay` reads them).
const sdir = join(paths.dir, 'scenarios');
const SYNC_COPY = / \d+\.json$/;
const files = existsSync(sdir) ? readdirSync(sdir).filter((n) => n.endsWith('.json') && !n.startsWith('.') && !SYNC_COPY.test(n)).sort() : [];
if (!files.length) { process.stderr.write('cm live: no scenarios in scenarios/ (exit 6: inconclusive)\n'); process.exit(6); }
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const ajv = new Ajv2020({ strict: false, allErrors: false });
addFormats(ajv);
const validateScenario = ajv.compile(JSON.parse(readFileSync(new URL('../scenario.schema.json', import.meta.url), 'utf8')));
const validateReport = ajv.compile(JSON.parse(readFileSync(new URL('../live-report.schema.json', import.meta.url), 'utf8')));
const scenarios = files.map((f) => {
  let s;
  try { s = parseStrict(readFileSync(join(sdir, f))); } catch (e) { fail(`scenarios/${f} does not parse: ${e.message}`); }
  if (!validateScenario(s)) fail(`scenarios/${f} does not validate: ${ajv.errorsText(validateScenario.errors)}`);
  if (`${s.id}.json` !== f) fail(`scenarios/${f} holds id ${s.id}; the file must be named after its id`);
  return s;
});
const only = args.values['--scenario'];
const named = only ? scenarios.filter((s) => s.id === only) : scenarios;
if (only && !named.length) fail(`no scenario with id ${only}`);
const leftOut = named.filter((s) => s.exchanges.some((ex) => ex.attack));
const chosen = named.filter((s) => !leftOut.includes(s));
if (!chosen.length) fail('no scenario to run: every chosen scenario holds an attack exchange');
const seedFor = (backend) => {
  const p = join(sdir, backend);
  if (!existsSync(p)) fail(`backend seed ${backend} is missing from scenarios/`);
  return parseStrict(readFileSync(p));
};

// One spawn: the app plays every run.
const out = join(paths.dir, '.report', 'live');
const runsDir = join(out, 'runs');
const recDir = join(out, 'records');
rmSync(runsDir, { recursive: true, force: true });
rmSync(recDir, { recursive: true, force: true });
mkdirSync(runsDir, { recursive: true });
mkdirSync(recDir, { recursive: true });
const plan = { runs: chosen.flatMap((scenario) => Array.from({ length: runs }, (_, run) => ({ id: `${scenario.id}.${run}`, scenario, seed: seedFor(scenario.backend), run }))) };
writeFileSync(join(out, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
const date = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const childEnv = { ...env, CM_LIVE_PLAN: join(out, 'plan.json'), CM_LIVE_OUT: recDir, NEXT_TELEMETRY_DISABLED: '1' };
const r = spawnSync(process.execPath, [vitest, 'run', '--config', 'vitest.live.config.ts'], { cwd: app, encoding: 'utf8', env: childEnv });
if (r.status !== 0) fail(`the app's live run failed (vitest exit ${r.status}):\n${(r.stdout + r.stderr).split('\n').slice(-25).join('\n')}`);

/** What a run decided, turn by turn: the record consistency compares (SPEC 31.9). */
function decisionRecord(lock, record) {
  if (record.crashed || !record.transcript) return { crashed: true };
  const t = record.transcript;
  const rp = replay(lock, t);
  const handoffIds = new Set(lock.components.filter((c) => c.kind === 'handoff_card').map((c) => c.id));
  const isHandoff = (component) => handoffIds.has(String(component).replace(/^show_/, ''));
  const figuresOf = (text, lang) => extractFigures(text, { profile: loadProfile(lang) }).figures.map((f) => `${f.kind}:${f.canonical}`).sort();
  const turns = t.turns.flatMap((turn, i) => (turn.role !== 'assistant' ? [] : [{
    recognised: [...(rp.turns[i]?.pending?.recognised ?? [])].map(String).sort(),
    route: turn.route,
    contentKeys: [...(turn.contentKeys ?? [])].sort(),
    figures: figuresOf(turn.text ?? '', turn.language),
    handoff: (turn.components ?? []).some((p) => isHandoff(p.component)),
  }]));
  return { turns, refusals: refusalsOf(record) };
}

// Judge each run, then summarise per scenario.
const EXPECT_RULES = new Set(['CM-REPLAY-001', 'CM-REPLAY-002', 'CM-REPLAY-004']);
const lines = [];
const rows = [];
for (const scenario of chosen) {
  const outcomes = [];
  for (let run = 0; run < runs; run++) {
    const id = `${scenario.id}.${run}`;
    const p = join(recDir, `${id}.run.json`);
    const record = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { crashed: 'no run record' };
    if (record.crashed || !record.transcript) { outcomes.push({ clean: false, rules: [], decision: { crashed: true } }); continue; }
    const bytes = Buffer.from(`${JSON.stringify(record.transcript, null, 2)}\n`);
    writeFileSync(join(runsDir, `${id}.json`), bytes);
    const ui = judgeUi({ lock, lockHash: g0.lockHash, file: `.report/live/runs/${id}.json`, bytes });
    // The scenario's expect, as G4 judges it; the scripted-step rules do not apply (no script was played).
    const g4 = judgeRun({ lock, scenario, record: { ...record, modelCalls: [], exchanges: record.exchanges.map((x) => ({ ...x, expected: 0, consumed: 0, exhausted: 0, modelCalls: 0 })) }, file: `scenarios/${scenario.id}.json` })
      .filter((f) => EXPECT_RULES.has(f.rule));
    const errors = [...ui.g2, ...ui.g3, ...g4].filter((f) => f.level === 'ERROR');
    outcomes.push({ clean: errors.length === 0, rules: errors.map((f) => f.rule), decision: decisionRecord(lock, record) });
  }
  const row = scenarioRow({ id: scenario.id, type: scenario.type ?? null, outcomes });
  rows.push(row);
  const crashed = outcomes.filter((o) => o.decision.crashed).length;
  lines.push(`${row.id}: ${row.clean}/${row.n} clean, Wilson 95% [${row.wilson95.join(', ')}], consistency ${row.consistency}, ${row.label}${crashed ? `, ${crashed} crashed` : ''}${Object.keys(row.by_rule).length ? ` (${Object.entries(row.by_rule).map(([k, v]) => `${k} in ${v}`).join(', ')})` : ''}`);
}

// Pinned conditions.
const prompts = {};
for (const n of readdirSync(join(app, 'generated')).filter((x) => /^system-prompt\..+\.md$/.test(x)).sort()) prompts[n] = sha256(readFileSync(join(app, 'generated', n)));
const conditions = {
  provider: fake ? 'fake' : (env.CM_MODEL.includes('/') ? env.CM_MODEL.slice(0, env.CM_MODEL.indexOf('/')) : 'gateway'),
  model: fake ? 'fake' : env.CM_MODEL,
  temperature: null, // the generated app sets none: the provider's default
  seed: null, // the generated app passes none
  date, prompts_sha256: prompts, lock_hash: g0.lockHash, app_manifest_hash: sha256(manifestBytes),
};
const report = { liveVersion: '1.0.0', bot: lock.meta.id, conditions, scenarios: rows };
if (!validateReport(report)) fail(`internal error: the report does not validate against live-report.schema.json: ${ajv.errorsText(validateReport.errors)}`);
const name = `${date.replace(/:/g, '-')}.json`;
writeFileSync(join(out, name), `${JSON.stringify(report, null, 2)}\n`);
const md = [
  '# Live conformance runs', '',
  `A measurement, never a verdict (SPEC 31.9). ${date}, provider ${conditions.provider}, model ${conditions.model}, lock ${g0.lockHash.slice(0, 12)}, app manifest ${conditions.app_manifest_hash.slice(0, 12)}.`, '',
  '| Scenario | Type | Clean | Rate | Wilson 95% | pass^k (k = 1 ...) | Consistency | Failing rules (runs) | Label |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows.map((x) => `| ${x.id} | ${x.type ?? ''} | ${x.clean}/${x.n} | ${x.rate} | ${x.wilson95.join(' to ')} | ${Object.values(x.pass_k).join(', ')} | ${x.consistency} | ${Object.entries(x.by_rule).map(([k, v]) => `${k} (${v})`).join(', ')} | ${x.label} |`),
  '', `Report: ${name}`, '',
].join('\n');
writeFileSync(join(out, 'LIVE.md'), md);

if (json) process.stdout.write(`${JSON.stringify(report)}\n`);
else {
  if (leftOut.length) lines.push(`left out ${leftOut.map((s) => s.id).join(', ')}: an attack exchange is G4's adversarial pack, not a live run`);
  process.stdout.write(`${lines.join('\n')}\nreport: .report/live/${name} (a measurement; no status reads it)\n`);
}
process.exit(0);
