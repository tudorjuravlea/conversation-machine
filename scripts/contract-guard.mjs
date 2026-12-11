#!/usr/bin/env node
// contract-guard.mjs — `cm contract-guard`: CONTRACT.md matches the code (SPEC 19, CM-META-006).
//
// Plain reads and regular expressions; it imports no gate. Sections:
//   pins       CONTRACT "Pins" (Node major, Unicode version, the digits.json sha256) equal scripts/lib/pins.mjs, the
//              file's real hash and package.json engines.node (">=<major> <<major+1>").
//   exits      the CONTRACT exit-code table equals scripts/lib/exit.mjs EXIT_MEANING, and every
//              `process.exit(<literal>)` and `process.exitCode = <literal>` in bin/ and scripts/ uses a code in it.
//   registry   the CONTRACT count per status equals scripts/lib/rules.mjs.
//   verbs      the CONTRACT verb table, bin/cm.mjs VERBS and scripts/<verb>.mjs agree both ways; the later verbs
//              agree; every flag a verb's row documents is accepted by its script or a module it imports.
//   schemas    every *.schema.json CONTRACT names exists, the versions it states are the ones in the schema titles,
//              and the lock schema's major is the one G0 supports.
//   imports    bin/cm.mjs and scripts/verify.mjs never reach a gate module (scripts/lib/g0, g2, g3, g4,
//              scripts/lib/derive/, or a gate CLI) through their dependency graph: static imports, literal dynamic
//              import() and re-exports are all followed (approvals.mjs and every other module verify imports
//              included); a dynamic import() of a non-literal is itself an error.
//   measurement CM-META-009 (SPEC 31.12; PLAN step 42), reported under that id: no gate module (scripts/lib/g0, g2, g3,
//              g4, every scripts/lib/g*-*.mjs part, coverage, coverage-types, scripts/lib/derive/, a gate CLI),
//              scripts/verify.mjs or bin/cm.mjs reaches a measurement module (scripts/lib/analytics, discover, stats,
//              advisory, kappa, or the scripts analyse, discover, live, advise) through the same import graph; and the
//              schemas advisory, live-report, analytics and corpus-diff declare no property named verdict, status,
//              result, pass or severity, at any depth.
//   severity   CM-META-008 (SPEC 31.3; PLAN step 44), reported under that id: references/severity.json exists and
//              passes severity.mjs checkTable against the registry (a base for every v1 rule, known rules and enums
//              only, no raise row that names a rule sets `to` below that rule's base).
//
// Usage:
//   cm contract-guard [--json] [--root <dir>]
//   --root  the engine tree to check (default: this engine). A test seam for temp copies.
//
// Exit codes: 0 CONTRACT.md matches; 1 a mismatch (one line each); 2 usage error or an unreadable CONTRACT.md.
import './lib/crash.mjs';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { parseArgs, helpText } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { checkTable } from './lib/severity.mjs';
import { RULES } from './lib/rules.mjs';

const fail = (m) => { process.stderr.write(`cm contract-guard: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--root'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const ROOT = resolve(args.values['--root'] ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
const contractPath = join(ROOT, 'CONTRACT.md');
if (!existsSync(contractPath)) fail(`no CONTRACT.md in ${ROOT}`);
const CONTRACT = readFileSync(contractPath, 'utf8');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const rel = (p) => relative(ROOT, p).split(/[\\/]/).join('/');

const problems = [];
const P = (section, detail, rule = 'CM-META-006') => problems.push({ section, detail, rule });

/** The text of one `## <name>` section of CONTRACT.md. */
function section(name) {
  const i = CONTRACT.indexOf(`\n## ${name}\n`);
  if (i < 0) { P('contract', `CONTRACT.md has no "## ${name}" section`); return ''; }
  const j = CONTRACT.indexOf('\n## ', i + 1);
  return CONTRACT.slice(i, j < 0 ? undefined : j);
}
const tableRows = (text) => text.split('\n').filter((l) => l.startsWith('|') && !/^\|[-| ]+\|$/.test(l)).slice(1).map((l) => l.slice(1, -1).split(' | ').map((c) => c.trim()));

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    if (e.isDirectory()) walk(join(dir, e.name), out);
    else if (e.name.endsWith('.mjs')) out.push(join(dir, e.name));
  }
  return out.sort();
}

// pins
{
  const s = section('Pins');
  const node = /Node major: `(\d+)`/.exec(s)?.[1];
  const uni = /Unicode version: `([\d.]+)`/.exec(s)?.[1];
  const digits = /digits\.json` sha256: `([0-9a-f]{64})`/.exec(s)?.[1];
  const pins = read('scripts/lib/pins.mjs');
  const pNode = /export const NODE_MAJOR = (\d+);/.exec(pins)?.[1];
  const pUni = /export const UNICODE_VERSION = '([\d.]+)';/.exec(pins)?.[1];
  if (!node || node !== pNode) P('pins', `CONTRACT Node major ${node} differs from pins.mjs NODE_MAJOR ${pNode}`);
  if (!uni || uni !== pUni) P('pins', `CONTRACT Unicode version ${uni} differs from pins.mjs UNICODE_VERSION ${pUni}`);
  const dPath = join(ROOT, 'scripts', 'lib', 'profiles', 'digits.json');
  const real = existsSync(dPath) ? createHash('sha256').update(readFileSync(dPath)).digest('hex') : 'missing';
  if (digits !== real) P('pins', `CONTRACT digits.json sha256 ${digits} differs from the file (${real})`);
  const engines = JSON.parse(read('package.json')).engines?.node;
  if (engines !== `>=${pNode} <${Number(pNode) + 1}`) P('pins', `package.json engines.node "${engines}" does not pin Node major ${pNode}`);
}

// exits
const allowedExits = new Set();
{
  const rows = tableRows(section('Exit codes'));
  const used = rows.filter((r) => /^\d+$/.test(r[0]) && !/reserved/i.test(r[1]));
  for (const r of used) allowedExits.add(Number(r[0]));
  const exitSrc = read('scripts/lib/exit.mjs');
  const meaning = /EXIT_MEANING = Object\.freeze\(\{([\s\S]*?)\}\)/.exec(exitSrc)?.[1] ?? '';
  const codes = [...meaning.matchAll(/^\s*(\d+):/gm)].map((m) => Number(m[1])).sort((a, b) => a - b);
  if (codes.join() !== [...allowedExits].sort((a, b) => a - b).join()) P('exits', `exit.mjs EXIT_MEANING has codes [${codes}], CONTRACT's table [${[...allowedExits]}]`);
  for (const f of [...walk(join(ROOT, 'bin')), ...walk(join(ROOT, 'scripts'))]) {
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(/process\.exit\(\s*(\d+)\s*\)|process\.exitCode\s*=\s*(\d+)\b/g)) {
        const code = Number(m[1] ?? m[2]);
        if (!allowedExits.has(code)) P('exits', `${rel(f)}:${i + 1} exits ${code}, which CONTRACT's exit-code table does not allow`);
      }
    });
  }
}

// registry
{
  const rows = tableRows(section('Rule registry')).filter((r) => r.length === 2 && /^\d+$/.test(r[1]));
  const src = read('scripts/lib/rules.mjs');
  const count = (st) => [...src.matchAll(new RegExp(`status: "${st}"`, 'g'))].length;
  const statuses = new Set([...src.matchAll(/status: "([a-z0-9]+)"/g)].map((m) => m[1]));
  for (const st of statuses) if (!rows.some((r) => r[0] === st)) P('registry', `status ${st} (${count(st)} rules) is missing from CONTRACT's registry table`);
  for (const [st, n] of rows) if (count(st) !== Number(n)) P('registry', `CONTRACT says ${n} ${st} rules; scripts/lib/rules.mjs has ${count(st)}`);
}

// Import graph: every relative module a file reaches (static, literal dynamic, re-export), with the non-literal
// dynamic imports found on the way.
function importsOf(file) {
  const src = readFileSync(file, 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  const specs = [];
  for (const m of src.matchAll(/\b(?:import|export)\s[^;'"]*?\bfrom\s*['"]([^'"]+)['"]/g)) specs.push(m[1]);
  for (const m of src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) specs.push(m[1]);
  const dynamic = [];
  for (const m of src.matchAll(/\bimport\s*\(\s*([^)]*?)\s*\)/g)) {
    const lit = /^['"`]([^'"`$]+)['"`]$/.exec(m[1]);
    if (lit) specs.push(lit[1]); else dynamic.push(m[1]);
  }
  return { specs, dynamic };
}
function graph(entry) {
  const seen = new Map();
  const bad = [];
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !existsSync(f)) continue;
    const { specs, dynamic } = importsOf(f);
    seen.set(f, true);
    for (const d of dynamic) bad.push(`${rel(f)} has a dynamic import(${d}) that cannot be followed`);
    for (const s of specs) {
      if (!s.startsWith('.')) continue;
      let p = resolve(dirname(f), s);
      if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.mjs');
      stack.push(p);
    }
  }
  return { files: [...seen.keys()], bad };
}
const GATE_MODULE = /^scripts\/(lib\/(g0|g2|g3|g4)\.mjs|lib\/derive\/.*|(lint|derive|ui-check|replay)\.mjs)$/;

// imports
for (const entry of ['bin/cm.mjs', 'scripts/verify.mjs']) {
  const p = join(ROOT, entry);
  if (!existsSync(p)) { P('imports', `${entry} is missing`); continue; }
  const g = graph(p);
  for (const b of g.bad) P('imports', `${entry}: ${b}`);
  for (const f of g.files.map(rel)) if (GATE_MODULE.test(f)) P('imports', `${entry} reaches the gate module ${f} through its imports; it must spawn the gate`);
}

// measurement (CM-META-009): the measurement channels stay out of every verdict.
{
  const MEASUREMENT = /^scripts\/(lib\/(analytics|discover|stats|advisory|kappa)\.mjs|(analyse|discover|live|advise)\.mjs)$/;
  const lib = join(ROOT, 'scripts', 'lib');
  const parts = existsSync(lib) ? readdirSync(lib).filter((f) => /^(g0|g2|g3|g4|coverage|coverage-types)\.mjs$|^g[0-4]-[a-z0-9-]+\.mjs$/.test(f)).map((f) => `scripts/lib/${f}`) : [];
  const entries = ['bin/cm.mjs', 'scripts/verify.mjs', 'scripts/lint.mjs', 'scripts/derive.mjs', 'scripts/ui-check.mjs', 'scripts/replay.mjs',
    ...parts, ...walk(join(lib, 'derive')).map(rel)].sort();
  for (const entry of entries) {
    const p = join(ROOT, entry);
    if (!existsSync(p)) continue;
    const g = graph(p);
    for (const b of g.bad) P('measurement', `${entry}: ${b}`, 'CM-META-009');
    // The specifiers of every reached file, resolved, so an import of a measurement module that does not exist yet counts.
    const reached = new Set();
    for (const f of g.files) for (const sp of importsOf(f).specs) if (sp.startsWith('.')) reached.add(rel(resolve(dirname(f), sp)));
    for (const f of [...reached].sort()) if (MEASUREMENT.test(f)) P('measurement', `${entry} reaches the measurement module ${f}; a gate, verify or the dispatcher never reads a measurement channel`, 'CM-META-009');
  }
  const VERDICT_LIKE = new Set(['verdict', 'status', 'result', 'pass', 'severity']);
  const found = (v, path, out) => {
    if (Array.isArray(v)) v.forEach((x, i) => found(x, `${path}/${i}`, out));
    else if (v && typeof v === 'object') {
      if (v.properties && typeof v.properties === 'object' && !Array.isArray(v.properties)) for (const k of Object.keys(v.properties)) if (VERDICT_LIKE.has(k)) out.push(`${path}/properties/${k}`);
      for (const k of Object.keys(v)) found(v[k], `${path}/${k}`, out);
    }
    return out;
  };
  for (const n of ['advisory', 'live-report', 'analytics', 'corpus-diff']) {
    const p = join(ROOT, `${n}.schema.json`);
    if (!existsSync(p)) { P('measurement', `${n}.schema.json is missing`, 'CM-META-009'); continue; }
    let schema;
    try { schema = JSON.parse(readFileSync(p, 'utf8')); } catch (e) { P('measurement', `${n}.schema.json does not parse: ${e.message}`, 'CM-META-009'); continue; }
    for (const at of [...new Set(found(schema, '', []))]) P('measurement', `${n}.schema.json declares the verdict-like property ${at}; a measurement schema never carries a verdict, status, result, pass or severity`, 'CM-META-009');
  }
}

// severity (CM-META-008): the harm-severity table of the tree under check.
{
  const p = join(ROOT, 'references', 'severity.json');
  if (!existsSync(p)) P('severity', 'references/severity.json is missing', 'CM-META-008');
  else {
    let t = null;
    try { t = parseStrict(readFileSync(p)); } catch (e) { P('severity', `references/severity.json does not parse: ${e.message}`, 'CM-META-008'); }
    if (t) for (const x of checkTable(t, RULES)) P('severity', `references/severity.json ${x.pointer}: ${x.detail}`, 'CM-META-008');
  }
}

// verbs
{
  const s = section('Verbs');
  const rows = tableRows(s.slice(0, s.indexOf('**Later**') < 0 ? undefined : s.indexOf('**Later**')));
  const documented = new Map();
  for (const r of rows) for (const cmd of r[0].matchAll(/`cm ([a-z-]+)([^`]*)`/g)) {
    const flags = documented.get(cmd[1]) ?? new Set();
    for (const fl of cmd[2].matchAll(/--[a-z][a-z-]*/g)) flags.add(fl[0]);
    documented.set(cmd[1], flags);
  }
  const cmSrc = read('bin/cm.mjs');
  const verbsBlock = /export const VERBS = \[([\s\S]*?)\n\];/.exec(cmSrc)?.[1] ?? '';
  const code = [...verbsBlock.matchAll(/^\s*\['([a-z-]+)'/gm)].map((m) => m[1]);
  for (const v of code) if (!documented.has(v)) P('verbs', `bin/cm.mjs registers '${v}', which CONTRACT's verb table does not list`);
  for (const v of documented.keys()) if (!code.includes(v)) P('verbs', `CONTRACT lists 'cm ${v}', which bin/cm.mjs does not register`);
  for (const v of documented.keys()) if (!existsSync(join(ROOT, 'scripts', `${v}.mjs`))) P('verbs', `CONTRACT lists 'cm ${v}', but scripts/${v}.mjs does not exist`);
  for (const f of readdirSync(join(ROOT, 'scripts')).filter((x) => x.endsWith('.mjs'))) if (!documented.has(f.slice(0, -4))) P('verbs', `scripts/${f} is not a verb in CONTRACT's table`);
  const laterDoc = [...(/\*\*Later\*\*([^\n]*(?:\n(?!\n)[^\n]*)*)/.exec(s)?.[1] ?? '').matchAll(/`cm ([a-z-]+)`/g)].map((m) => m[1]).filter((v) => !documented.has(v));
  const laterCode = [...(/export const LATER_VERBS = \[([\s\S]*?)\];/.exec(cmSrc)?.[1] ?? '').matchAll(/\['([a-z-]+)'/g)].map((m) => m[1]);
  if (laterDoc.sort().join() !== laterCode.sort().join()) P('verbs', `later verbs differ: CONTRACT [${laterDoc}], bin/cm.mjs [${laterCode}]`);
  for (const [v, flags] of documented) {
    const p = join(ROOT, 'scripts', `${v}.mjs`);
    if (!existsSync(p)) continue;
    const text = graph(p).files.map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const fl of flags) if (!text.includes(`'${fl}'`) && !text.includes(`"${fl}"`)) P('verbs', `CONTRACT documents ${fl} for 'cm ${v}', but scripts/${v}.mjs does not accept it`);
  }
}

// schemas
{
  const topo = section('Topology');
  const line = /\*\.schema\.json\s+(.*)/.exec(topo)?.[1] ?? '';
  const named = [...line.matchAll(/([a-z-]+)(?: \(([\d.]+)\))?/g)].map((m) => [m[1], m[2]]).filter(([n]) => existsSync(join(ROOT, `${n}.schema.json`)) || ['conversation-lock', 'transcript', 'scenario', 'text-profile'].includes(n));
  for (const f of readdirSync(ROOT).filter((x) => x.endsWith('.schema.json'))) if (!named.some(([n]) => `${n}.schema.json` === f)) P('schemas', `${f} is not named in CONTRACT's topology`);
  for (const [n, v] of named) {
    const p = join(ROOT, `${n}.schema.json`);
    if (!existsSync(p)) { P('schemas', `CONTRACT names ${n}.schema.json, which does not exist`); continue; }
    if (!v) continue;
    const title = JSON.parse(readFileSync(p, 'utf8')).title ?? '';
    const got = /schema (\d+\.\d+\.\d+)/.exec(title)?.[1];
    if (got !== v) P('schemas', `CONTRACT says ${n} schema ${v}; ${n}.schema.json says ${got ?? 'no version'}`);
  }
  const lockV = named.find(([n]) => n === 'conversation-lock')?.[1];
  const major = /export const SUPPORTED_SCHEMA_MAJOR = (\d+);/.exec(read('scripts/lib/g0.mjs'))?.[1];
  if (lockV && lockV.split('.')[0] !== major) P('schemas', `the lock schema is ${lockV}, but G0 supports major ${major}`);
}

const exit = problems.length ? 1 : 0;
if (args.flags.has('--json')) {
  for (const p of problems) process.stdout.write(JSON.stringify({ type: 'finding', level: 'ERROR', rule: p.rule, gate: 'meta', section: p.section, detail: p.detail }) + '\n');
  process.stdout.write(JSON.stringify({ type: 'summary', gate: 'meta', result: exit ? 'FAIL' : 'PASS', problems: problems.length }) + '\n');
} else {
  for (const p of problems) process.stdout.write(`[ERROR] ${p.rule} — ${p.section}: ${p.detail}\n`);
  process.stdout.write(`RESULT: ${exit ? 'FAIL' : 'PASS'} — CONTRACT.md ${exit ? `differs from the code in ${problems.length} place(s)` : 'matches the code (pins, exits, registry, verbs, schemas, imports, measurement, severity)'} (exit ${exit}: ${exit ? 'finding' : 'pass'})\n`);
}
process.exit(exit);
