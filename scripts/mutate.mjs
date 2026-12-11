#!/usr/bin/env node
// mutate.mjs — `cm mutate`: the mutation meta-gate (SPEC 19, CM-META-003).
//
// A test that has never failed proves nothing. A suite file (fixtures/<area>/<name>.mutations.mjs) exports
//   MUTATIONS  [{ id, file, from, to }]: replace `from`, which must occur exactly once in `file` (relative to the
//              engine root), with `to`;
//   TESTS      optional globs for `node --test`, run with the copy as cwd (default 'fixtures/<area>/*.test.mjs');
//   GATE       optional gate name (default from the file name: g0 -> G0, g2 -> G2, g3 -> G3).
// For each suite the runner first runs the tests on an untouched copy (they must pass), then plants each mutation in
// its own copy and runs them again: the tests must fail. Without --suite it runs every suite under fixtures/ and
// requires at least 3 mutations for G0, 5 for G2 and 5 for G3.
//
// Disk rule: ONE temp copy at a time (the engine without node_modules, .next, .git and the private folders; the
// engine's node_modules is linked, never copied), removed as soon as its run ends, on any exit and on SIGINT or
// SIGTERM. Before each copy the free space of the temp folder's volume is checked; under 10 GiB the run stops (exit
// 2). Every `from` is checked against the engine tree before any copy is made.
//
// Usage:
//   cm mutate [--suite <file>] [--only <id>] [--json]
// Output: one line per mutation ("<suite> <id> killed" or "SURVIVED") and a RESULT line, or NDJSON with --json.
//
// Exit codes: 0 every mutation was caught; 1 a mutation survived (named); 2 could not run: bad arguments, an
// unreadable suite, a `from` that does not occur exactly once (never counted as caught), too few mutations, a suite
// that already fails on the untouched copy, or less than 10 GiB free.
import './lib/crash.mjs';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdtempSync, rmSync, cpSync, symlinkSync, statfsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs, helpText } from './lib/bot.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MIN_FREE_BYTES = 10 * 1024 ** 3;
export const MINIMA = { G0: 3, G2: 5, G3: 5 };
const SKIP_ANYWHERE = /(^|[/\\])(node_modules|\.next|\.git|\.report)$/;
const SKIP_TOP = new Set(['private', '.sources']);

/** Every *.mutations.mjs under fixtures/, sorted. */
export function findSuites(root = ROOT) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory() && !SKIP_ANYWHERE.test(e.name)) walk(join(d, e.name));
      else if (e.isFile() && e.name.endsWith('.mutations.mjs')) out.push(join(d, e.name));
    }
  };
  walk(join(root, 'fixtures'));
  return out.sort();
}

/** Load a suite module into { path, name, gate, tests, mutations }. */
export async function loadSuite(path, root = ROOT) {
  const mod = await import(pathToFileURL(resolve(path)).href);
  if (!Array.isArray(mod.MUTATIONS) || !mod.MUTATIONS.length) throw new Error(`${path} exports no MUTATIONS`);
  const area = relative(root, dirname(resolve(path))).split(/[/\\]/).join('/');
  const gate = mod.GATE ?? (/^g(\d)\./.exec(basename(path)) ? `G${/^g(\d)\./.exec(basename(path))[1]}` : 'unknown');
  return { path, name: relative(root, resolve(path)).split(/[/\\]/).join('/'), gate, tests: mod.TESTS ?? [`${area}/*.test.mjs`], mutations: mod.MUTATIONS };
}

/** The mutations whose `from` does not occur exactly once in its file under `root`. */
export function unapplied(mutations, root = ROOT) {
  return mutations.filter((m) => {
    const p = join(root, m.file);
    return !existsSync(p) || readFileSync(p, 'utf8').split(m.from).length !== 2;
  });
}

export function freeBytes(dir = tmpdir()) {
  const s = statfsSync(dir);
  return Number(s.bavail) * Number(s.bsize);
}

const current = new Set();
const removeAll = () => { for (const d of current) rmSync(d, { recursive: true, force: true }); current.clear(); };

/** Run `node --test <globs>` on a fresh copy of the engine, with `plant(copyDir)` applied first; the copy is removed. */
function runOnCopy(tests, plant) {
  const free = freeBytes();
  if (free < MIN_FREE_BYTES) return { setup: `only ${(free / 1024 ** 3).toFixed(1)} GiB free in ${tmpdir()}; mutate needs 10 GiB` };
  const dir = mkdtempSync(join(tmpdir(), 'cm-mutate-'));
  current.add(dir);
  try {
    for (const e of readdirSync(ROOT)) {
      if (SKIP_TOP.has(e) || SKIP_ANYWHERE.test(e)) continue;
      cpSync(join(ROOT, e), join(dir, e), { recursive: true, filter: (p) => !SKIP_ANYWHERE.test(p) });
    }
    if (existsSync(join(ROOT, 'node_modules'))) symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    if (plant) plant(dir);
    const r = spawnSync(process.execPath, ['--test', ...tests], { cwd: dir, encoding: 'utf8', timeout: 15 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
    current.delete(dir);
  }
}

async function main() {
  const fail = (m) => { process.stderr.write(`cm mutate: ${m}\n`); process.exit(2); };
  let args;
  try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--suite', '--only'] }); } catch (e) { fail(e.message); }
  if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
  if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
  process.on('exit', removeAll);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { removeAll(); process.exit(2); });
  const json = args.flags.has('--json');
  const emit = (rec, line) => process.stdout.write(json ? `${JSON.stringify(rec)}\n` : `${line}\n`);

  const paths = args.values['--suite'] ? [resolve(args.values['--suite'])] : findSuites();
  if (!paths.length) fail('no *.mutations.mjs suite under fixtures/');
  let suites;
  try { suites = await Promise.all(paths.map((p) => loadSuite(p))); } catch (e) { fail(`unreadable suite: ${e.message}`); }
  const only = args.values['--only'];
  if (only) {
    suites = suites.map((s) => ({ ...s, mutations: s.mutations.filter((m) => m.id === only) })).filter((s) => s.mutations.length);
    if (!suites.length) fail(`no mutation has id ${only}`);
  }

  // Setup assertions before any copy: ids unique per suite, every `from` applies exactly once, the minima.
  let setup = false;
  for (const s of suites) {
    if (new Set(s.mutations.map((m) => m.id)).size !== s.mutations.length) { emit({ type: 'setup', suite: s.name, detail: 'duplicate mutation ids' }, `[SETUP] ${s.name}: duplicate mutation ids`); setup = true; }
    for (const m of unapplied(s.mutations)) { emit({ type: 'mutation', suite: s.name, id: m.id, verdict: 'NOAPPLY' }, `[SETUP] ${s.name} ${m.id} NOAPPLY: its find does not occur exactly once in ${m.file}`); setup = true; }
  }
  if (!args.values['--suite'] && !only) {
    for (const [gate, min] of Object.entries(MINIMA)) {
      const n = suites.filter((s) => s.gate === gate).reduce((a, s) => a + s.mutations.length, 0);
      if (n < min) { emit({ type: 'setup', gate, detail: `${n} mutations, fewer than ${min}` }, `[SETUP] ${gate} has ${n} mutation(s), fewer than ${min}`); setup = true; }
    }
  }
  if (setup) { process.stdout.write(json ? '' : 'RESULT: ERROR — the suites could not run (exit 2: setup or usage error)\n'); process.exit(2); }

  const survivors = [];
  let killed = 0;
  for (const s of suites) {
    const base = runOnCopy(s.tests);
    if (base.setup) fail(base.setup);
    if (base.status !== 0) fail(`${s.name}: the suite (${s.tests.join(' ')}) already fails on an untouched copy`);
    for (const m of s.mutations) {
      const r = runOnCopy(s.tests, (dir) => { const p = join(dir, m.file); writeFileSync(p, readFileSync(p, 'utf8').replace(m.from, () => m.to)); });
      if (r.setup) fail(r.setup);
      const verdict = r.status === 0 ? 'SURVIVED' : 'killed';
      if (r.status === 0) survivors.push(`${s.name} ${m.id}`); else killed++;
      emit({ type: 'mutation', suite: s.name, gate: s.gate, id: m.id, verdict }, `${s.name} ${m.id} ${verdict}`);
    }
  }
  const total = killed + survivors.length;
  const per = Object.entries(suites.reduce((a, s) => ({ ...a, [s.gate]: (a[s.gate] ?? 0) + s.mutations.length }), {})).map(([g, n]) => `${g} ${n}`).join(', ');
  const exit = survivors.length ? 1 : 0;
  if (json) emit({ type: 'summary', gate: 'meta', result: exit ? 'FAIL' : 'PASS', mutations: total, killed, survived: survivors }, '');
  else {
    for (const s of survivors) process.stdout.write(`[ERROR] CM-META-003 — mutation ${s} survived: the suite passed with the code broken\n`);
    process.stdout.write(`RESULT: ${exit ? 'FAIL' : 'PASS'} — ${total} mutation(s) (${per}), ${killed} caught, ${survivors.length} survived (exit ${exit}: ${exit ? 'finding' : 'pass'})\n`);
  }
  process.exitCode = exit;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
