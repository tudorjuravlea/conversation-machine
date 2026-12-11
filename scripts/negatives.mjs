#!/usr/bin/env node
// negatives.mjs — `cm negatives`: the negative-fixture meta-gate (SPEC 19, CM-META-001 and CM-META-002).
//
// Reads every fixtures/<area>/manifest.json. Each row is { id, rule, gate, planted, ... } and is one of two kinds:
//   run here   G0 rows (fixtures/lock), G2 rows (fixtures/transcript), G3 rows (fixtures/ui) and G1 rows
//              (fixtures/derive, built into a temp folder and judged by `cm derive --check`). The fixture must fire
//              exactly its rule (at least minCount times, at its turn when the row names one, with the row's exit
//              for G0) and no other rule. SKIP records are not firings. 1.8.0 (PLAN step 42): a row in any other area
//              is judged by its `gate` (G0: <area>/<id>/conversation-lock.json; G2 and G3: <area>/<id>/transcript.json
//              on the manifest's `lock` base or the row's own `lock` file; G1: built by the row's `build` module, else
//              fixtures/derive/build.mjs), so each M6 group keeps its fixtures in its own area.
//   pinned     a row with `test: <file>` (relative to its manifest), in `fixtures` or in a manifest's `pinned`
//              array: the fault needs a runtime, a temp app or a whole run (G4, verify, the meta-gates themselves),
//              so the named test plants and judges it inside the suite (`node --test 'fixtures/**/*.test.mjs'`).
//              Here the test file must exist and name the rule id, or the row's `names` string (for a test that
//              drives every row of its manifest, `names: "manifest.fixtures"`).
// CM-META-001: every v1 rule in the registry has at least one row. Rules with status alias or later are exempt; a
// row naming a rule the registry does not know is a failure. A row of a later rule is counted, not judged, by
// `cm negatives` (its rule reports nothing until PLAN step 57 flips it); the group's own test judges it with
// judgeFixture(row, { includeLater: true }).
// judgeFixture(row, { includeLater, fixturesDir }) -> Promise<null | reason>: the judge of one manifest row (a row as
//   readManifests returns it, with its `area`), exported for the M6 group tests (D-119). With includeLater the gates
//   also report later rules, so a later rule's fixture must fire exactly that rule. A G1 row always runs
//   `cm derive --check`, which reports v1 rules only: a later G1 rule is judged by its group test in-process
//   (checkDerived in scripts/lib/derive/index.mjs).
// CM-META-007 (1.4.0, SPEC 9.3): on every G0 fixture (fixtures/lock rows), every ERROR carries a non-empty `fix.text`,
// and every `fix.patch`, applied to the fixture's lock and judged by G0 as a freeze candidate, removes that finding
// and adds none (checkFixes below).
//
// Usage:
//   cm negatives [--json] [--fixtures <dir>]
//   --fixtures  the fixtures tree to read (default: the engine's fixtures/). A test seam: the meta-gate's own test
//               points it at a temp copy with one row removed.
// Output: one line per failure and a RESULT line ("<n> rules, N fixtures, all fire"), or NDJSON with --json.
// Temp folders (G1 rows) are removed before the next row runs, and on any exit.
//
// Exit codes: 0 every v1 rule has a fixture and every fixture fires; 1 a rule has no fixture or a fixture does not
// fire exactly its rule; 2 setup or usage error (bad arguments, an unreadable manifest, wrong Node or Unicode).
import './lib/crash.mjs';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs, helpText } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { RULES } from './lib/rules.mjs';
import { checkPins } from './lib/pins.mjs';
import { applyPatch } from './lib/json-patch.mjs';
import { canonicalBytes } from './lib/canonical.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** CM-META-001: the v1 rules with no row, and the rows that name an unknown rule. Alias and later rules are exempt. */
export function coverage(rows, rules = RULES) {
  const have = new Set(rows.map((r) => r.rule));
  const known = new Set(rules.map((r) => r.id));
  return {
    missing: rules.filter((r) => r.status === 'v1' && !have.has(r.id)).map((r) => r.id),
    unknown: [...new Set(rows.map((r) => r.rule).filter((id) => !known.has(id)))],
  };
}

/** Every manifest row under `fixturesDir`, with the area it came from. Throws on an unreadable manifest. */
export function readManifests(fixturesDir) {
  const rows = [];
  for (const area of readdirSync(fixturesDir).sort()) {
    const p = join(fixturesDir, area, 'manifest.json');
    if (!existsSync(p)) continue;
    const m = parseStrict(readFileSync(p));
    if (!Array.isArray(m.fixtures)) throw new Error(`${area}/manifest.json has no fixtures array`);
    // A manifest's `lock` (a bot folder, relative to the repository) is the base its transcript rows are judged on.
    for (const row of [...m.fixtures, ...(m.pinned ?? [])]) rows.push({ ...row, area, ...(typeof m.lock === 'string' ? { base: m.lock } : {}) });
  }
  return rows;
}

/**
 * CM-META-007 on one G0 fixture folder: the reasons its findings' fixes fail, [] when they hold. `runG0` is injected so
 * the meta-gate's own test can plant a bad fix. A finding is matched by rule, pointer and detail.
 */
export function checkFixes({ dir, runG0 }) {
  const paths = { dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') };
  const base = runG0(paths);
  const key = (f) => `${f.rule}|${f.pointer}|${f.detail}`;
  const before = new Set(base.findings.map(key));
  const out = [];
  for (const f of base.findings.filter((x) => x.level === 'ERROR')) {
    const where = `${f.rule} at ${f.pointer || '/'}`;
    if (!f.fix?.text?.trim()) { out.push(`${where} has no fix.text`); continue; }
    if (!f.fix.patch) continue;
    let bytes;
    try { bytes = canonicalBytes(applyPatch(parseStrict(readFileSync(paths.lockPath)), f.fix.patch)); } catch (e) { out.push(`${where}: its fix.patch does not apply (${e.message})`); continue; }
    const after = runG0({ ...paths, candidate: bytes }).findings;
    if (after.some((x) => key(x) === key(f))) out.push(`${where}: its fix.patch leaves the finding`);
    const added = after.filter((x) => !before.has(key(x)));
    if (added.length) out.push(`${where}: its fix.patch adds ${added.map((x) => `${x.rule} at ${x.pointer || '/'}`).join(', ')}`);
  }
  return out;
}

const firing = (fs) => fs.filter((f) => f.level !== 'SKIP');
const only = (fs, rule) => {
  const rules = [...new Set(firing(fs).map((f) => f.rule))];
  return rules.length === 1 && rules[0] === rule ? null : `fires [${rules.join(', ') || 'nothing'}], not only ${rule}`;
};

// The gate a row is judged by: the legacy areas by their name, every other area by the row's `gate`.
const AREA_GATE = { lock: 'G0', transcript: 'G2', ui: 'G3', derive: 'G1' };
const gateOf = (row) => AREA_GATE[row.area] ?? row.gate;

let LIBS = null;
async function loadLibs() {
  if (LIBS) return LIBS;
  const twin = join(ROOT, 'examples', 'makerspace-broken');
  LIBS = {
    runG0: (await import('./lib/g0.mjs')).runG0,
    judgeTranscript: (await import('./lib/g2.mjs')).judgeTranscript,
    judgeUi: (await import('./lib/g3.mjs')).judgeUi,
    buildFixture: (await import('../fixtures/derive/build.mjs')).buildFixture,
    twin: { lock: parseStrict(readFileSync(join(twin, 'conversation-lock.json'))), lockHash: readFileSync(join(twin, 'conversation-lock.sha256'), 'utf8').slice(0, 64) },
    base: (dir) => ({ lock: parseStrict(readFileSync(join(ROOT, dir, 'conversation-lock.json'))), lockHash: readFileSync(join(ROOT, dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64) }),
  };
  return LIBS;
}

export async function judgeFixture(row, { includeLater = false, fixturesDir = join(ROOT, 'fixtures') } = {}) {
  const temps = new Set();
  try {
    return await judgeRow(row, fixturesDir, await loadLibs(), temps, includeLater);
  } finally {
    for (const t of temps) rmSync(t, { recursive: true, force: true });
  }
}

/** Judge one row. Returns null when it fires as the manifest says, else the reason. */
async function judgeRow(row, fixturesDir, libs, temps, includeLater = false) {
  const here = join(fixturesDir, row.area);
  const gate = gateOf(row);
  if (row.test) {
    const p = resolve(here, row.test);
    if (!existsSync(p)) return `its test ${row.test} does not exist`;
    const want = row.names ?? row.rule;
    return readFileSync(p, 'utf8').includes(want) ? null : `its test ${row.test} does not name ${want}`;
  }
  if (gate === 'G0') {
    const dir = join(here, row.id);
    if (!existsSync(join(dir, 'conversation-lock.json'))) return `fixture folder ${row.area}/${row.id} is missing`;
    const r = libs.runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }, { includeLater });
    const why = only(r.findings, row.rule);
    if (why) return why;
    if (firing(r.findings).length < row.minCount) return `fires ${firing(r.findings).length} time(s), fewer than ${row.minCount}`;
    const exit = r.setup ? 2 : r.findings.some((f) => f.level === 'ERROR') ? 1 : 0;
    return exit === row.exit ? null : `exits ${exit}, not ${row.exit}`;
  }
  if (gate === 'G2' || gate === 'G3') {
    const dir = join(here, row.id);
    if (!existsSync(join(dir, 'transcript.json'))) return `fixture folder ${row.area}/${row.id} is missing`;
    const t = parseStrict(readFileSync(join(dir, 'transcript.json')));
    const own = row.lock ? parseStrict(readFileSync(join(dir, row.lock))) : null;
    const base = row.base ? libs.base(row.base) : libs.twin;
    const lock = own ?? base.lock;
    const lockHash = own ? t.lockHash : base.lockHash;
    const bytes = Buffer.from(JSON.stringify(t));
    let fs;
    if (gate === 'G2') fs = libs.judgeTranscript({ lock, lockHash, file: 'transcript.json', bytes, includeLater }).findings;
    else {
      const r = libs.judgeUi({ lock, lockHash, file: 'transcript.json', bytes, includeLater });
      if (firing(r.g2).length) return `is not G2-clean: [${[...new Set(firing(r.g2).map((f) => f.rule))].join(', ')}]`;
      fs = r.g3;
    }
    const why = only(fs, row.rule);
    if (why) return why;
    if (row.turn !== null && row.turn !== undefined && !fs.some((f) => f.turn === row.turn)) return `does not fire at turn ${row.turn}`;
    return firing(fs).length >= (row.minCount ?? 1) ? null : `fires fewer than ${row.minCount} time(s)`;
  }
  if (gate === 'G1') {
    const parent = mkdtempSync(join(tmpdir(), 'cm-neg-g1-'));
    temps.add(parent);
    try {
      const build = row.build ? (await import(pathToFileURL(resolve(here, row.build)).href)).buildFixture : libs.buildFixture;
      const dir = build(row.rule, join(parent, row.id));
      const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'derive', '--bot', dir, '--check', '--json'], { encoding: 'utf8' });
      if (r.status !== 1) return `cm derive --check exits ${r.status}, not 1`;
      const fs = r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.type === 'finding');
      return only(fs, row.rule);
    } finally {
      rmSync(parent, { recursive: true, force: true });
      temps.delete(parent);
    }
  }
  return `area ${row.area} has no runner for gate ${gate ?? '(none)'}; give the row a gate (G0 to G3) or a test`;
}

async function main() {
  const fail = (m) => { process.stderr.write(`cm negatives: ${m}\n`); process.exit(2); };
  let args;
  try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--fixtures'] }); } catch (e) { fail(e.message); }
  if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
  if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
  const pins = checkPins();
  if (pins) fail(pins);
  const fixturesDir = resolve(args.values['--fixtures'] ?? join(ROOT, 'fixtures'));
  if (!existsSync(fixturesDir)) fail(`no fixtures folder at ${fixturesDir}`);
  let rows;
  try { rows = readManifests(fixturesDir); } catch (e) { fail(`unreadable manifest: ${e.message}`); }

  const temps = new Set();
  const cleanup = () => { for (const t of temps) rmSync(t, { recursive: true, force: true }); };
  process.on('exit', cleanup);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { cleanup(); process.exit(2); });

  const libs = await loadLibs();

  const problems = [];
  const { missing, unknown } = coverage(rows);
  for (const id of missing) problems.push({ rule: id, meta: 'CM-META-001', detail: `${id} is a v1 rule with no negative fixture in any manifest` });
  for (const id of unknown) problems.push({ rule: id, meta: 'CM-META-001', detail: `a manifest row names ${id}, which the registry does not know` });
  let ran = 0;
  let pinned = 0;
  let later = 0;
  const status = new Map(RULES.map((r) => [r.id, r.status]));
  for (const row of rows) {
    // A later rule reports nothing until PLAN step 57 flips it: its row is counted here and judged by its group test.
    if (status.get(row.rule) === 'later') { later++; continue; }
    const why = await judgeRow(row, fixturesDir, libs, temps);
    if (row.test) pinned++; else ran++;
    if (why) problems.push({ rule: row.rule, meta: 'CM-META-002', fixture: `${row.area}/${row.id}`, detail: `fixture ${row.area}/${row.id} ${why}` });
    if (gateOf(row) === 'G0' && !row.test && existsSync(join(fixturesDir, row.area, row.id, 'conversation-lock.json'))) {
      for (const d of checkFixes({ dir: join(fixturesDir, row.area, row.id), runG0: libs.runG0 })) problems.push({ rule: row.rule, meta: 'CM-META-007', fixture: `${row.area}/${row.id}`, detail: `fixture ${row.area}/${row.id}: ${d}` });
    }
  }
  const v1 = RULES.filter((r) => r.status === 'v1').length;
  const exit = problems.length ? 1 : 0;
  const summary = `${v1} rules, ${rows.length} fixtures, ${exit ? `${problems.length} problem(s)` : 'all fire'} (${ran} judged here, ${pinned} pinned by a named test${later ? `, ${later} of later rules not judged` : ''})`;
  if (args.flags.has('--json')) {
    for (const p of problems) process.stdout.write(JSON.stringify({ type: 'finding', level: 'ERROR', rule: p.meta, gate: 'meta', subject: p.rule, fixture: p.fixture ?? null, detail: p.detail }) + '\n');
    process.stdout.write(JSON.stringify({ type: 'summary', gate: 'meta', result: exit ? 'FAIL' : 'PASS', rules: v1, fixtures: rows.length, judged: ran, pinned, later, problems: problems.length }) + '\n');
  } else {
    for (const p of problems) process.stdout.write(`[ERROR] ${p.meta} — ${p.detail}\n`);
    process.stdout.write(`RESULT: ${exit ? 'FAIL' : 'PASS'} — ${summary} (exit ${exit}: ${exit ? 'finding' : 'pass'})\n`);
  }
  process.exitCode = exit;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
