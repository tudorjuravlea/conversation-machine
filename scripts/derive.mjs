#!/usr/bin/env node
// derive.mjs — `cm derive`: write derived/ from the frozen lock; with --check, run G1 (SPEC 11).
//
// Usage:
//   cm derive --bot <dir>             G0 first; then write <bot>/derived/ (the exact SPEC 11.1 file set; files
//                                     are overwritten in place, any other file in derived/ is removed)
//   cm derive --bot <dir> --check [--json]
//                                     G0 first; then re-derive in memory and compare with <bot>/derived/:
//     CM-DERIVE-001  a missing file, an extra file (operating-system metadata such as .DS_Store is named as such),
//                    or the first differing line of a file
//     CM-GROUND-002  a digit (any Unicode Nd) in a derived system prompt
//     CM-DERIVE-007  a tool of the tool table whose outputSchema in derived/tools.ts or components.ts is absent,
//                    empty (an object with no properties) or `any`
//     CM-DERIVE-008  an internal fact's id, its statement in any language (match fold) or its topic, when no public
//                    fact shares it, in any file under derived/ (SPEC 11.4, 1.3.0)
//     CM-DERIVE-004  `cm generate` run in memory from the engine's runtime/template/ and the re-derived files gives an
//                    app/ tree identical to <bot>/app/ in inventory and bytes, node_modules/ and .next/ excluded: a
//                    missing file, an added file (a middleware, a second route, an .npmrc) or an edited one is an ERROR.
//                    Template bytes come from the engine, never from the bot folder. With no app/ at all, one SKIP
//                    finding says the check did not run (generate the app to run it).
//   CM-DERIVE-008 also covers every file under app/generated/.
//   1.8.0 (PLAN step 42 hook): checkDerived() of lib/derive/index.mjs on the re-derived files (CM-DERIVE-009, step 47),
//   kept only for a rule `reported()` lets through (v1).
// Output: human lines and one RESULT line, or NDJSON (--json). The check report goes to <bot>/.report/g1.ndjson.
//
// Exit codes: 0 pass; 1 finding; 2 setup or usage error (bad arguments, a lock that is missing or fails G0).
import './lib/crash.mjs';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { runG0 } from './lib/g0.mjs';
import { finding } from './lib/findings.mjs';
import { ruleById, RULES, reported } from './lib/rules.mjs';
import { humanReport, ndjsonReport, summaryRecord, exitFor } from './lib/report.mjs';
import { checkPins } from './lib/pins.mjs';
import { deriveFiles, derivedToolIds, checkDerived, CHECK_RULE_IDS } from './lib/derive/index.mjs';
import { matchFold, findPhrase } from './lib/text.mjs';
import { isPublic } from './lib/facts.mjs';
import { appFiles, frameworkAllowance, loadTheme } from './lib/generate.mjs';
import { loadExternalProfiles } from './lib/profiles.mjs';
import { parseStrict } from './lib/json.mjs';

const fail = (m) => { process.stderr.write(`cm derive: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help', '--check'], values: ['--bot', '--lock'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> or --lock <path> is required');
const pins = checkPins();
if (pins) fail(pins);
const json = args.flags.has('--json');

const g0 = runG0(paths);
if (g0.setup || exitFor(g0.findings) !== 0) {
  process.stderr.write(`cm derive: the lock does not pass G0, so nothing is derived (G1=--)${g0.setup ? `: ${g0.setup}` : ''}\n`);
  process.stdout.write(json ? ndjsonReport(g0.findings, summaryRecord({ gate: 'G1', findings: g0.findings, exit: 2, lock: g0.lockHash ?? null, files: 0 })) : humanReport(g0.findings, { exit: 2 }));
  process.exit(2);
}
let files;
// A lock language with no prompt guidance (no built-in, no `prompt` block in its external profile) is a setup error.
try { files = deriveFiles(g0.lock, g0.lockHash); } catch (e) { fail(e.message); }
const out = join(paths.dir, 'derived');

if (!args.flags.has('--check')) {
  // Files are overwritten in place and only extras are removed: deleting and re-creating the folder makes some
  // synced folders keep conflict copies ("tools 2.ts") beside the new files (F-010).
  const keep = new Set(files.keys());
  const old = [];
  const list = (d, rel) => { if (!existsSync(d)) return; for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? list(join(d, n.name), `${rel}${n.name}/`) : old.push(`${rel}${n.name}`); };
  list(out, '');
  for (const p of old) if (!keep.has(p)) rmSync(join(out, p));
  for (const [p, bytes] of files) {
    mkdirSync(dirname(join(out, p)), { recursive: true });
    if (!existsSync(join(out, p)) || !readFileSync(join(out, p)).equals(bytes)) writeFileSync(join(out, p), bytes);
  }
  process.stdout.write(json ? ndjsonReport([], summaryRecord({ gate: 'G1', findings: [], exit: 0, lock: g0.lockHash, files: files.size })) : `wrote ${files.size} files to derived/\n${humanReport([], { exit: 0 })}`);
  process.exit(0);
}

// G1.
const findings = [];
const F = (rule, file, detail, suggestion = ruleById(rule).suggestion) => findings.push(finding({ level: 'ERROR', rule, gate: 'G1', file: `derived/${file}`, pointer: '', detail, suggestion }));
// Operating-system metadata a file manager drops into any folder. SPEC 11.4 wants an identical inventory, so it is
// still an extra file; the finding says what it is and how to clear it (M2-EVAL E2-14).
const OS_JUNK = /(?:^|\/)(?:\.DS_Store|\._[^/]*|Thumbs\.db|desktop\.ini)$/i;
const onDisk = new Map();
const walk = (d, rel) => { if (!existsSync(d)) return; for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? walk(join(d, n.name), `${rel}${n.name}/`) : onDisk.set(`${rel}${n.name}`, readFileSync(join(d, n.name))); };
walk(out, '');
const sorted = (xs) => [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
for (const p of sorted(new Set([...files.keys(), ...onDisk.keys()]))) {
  const want = files.get(p);
  const have = onDisk.get(p);
  if (!have) { F('CM-DERIVE-001', p, 'the file is missing from derived/'); continue; }
  if (!want && OS_JUNK.test(p)) { F('CM-DERIVE-001', p, 'an extra file in derived/: operating-system metadata, not written by the derivation', 'delete it, or run `cm derive --bot <dir>`, which removes every file it does not write'); continue; }
  if (!want) { F('CM-DERIVE-001', p, 'an extra file in derived/ that the derivation does not write'); continue; }
  if (want.equals(have)) continue;
  const a = want.toString('utf8').split('\n');
  const b = have.toString('utf8').split('\n');
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  F('CM-DERIVE-001', p, `differs from the re-derived file at line ${k + 1}`);
}
const text = (p) => (onDisk.get(p) ?? files.get(p))?.toString('utf8') ?? '';
for (const p of sorted(files.keys()).filter((x) => /^system-prompt\..+\.md$/.test(x))) {
  const lines = text(p).split('\n');
  const at = lines.findIndex((l) => /\p{Nd}/u.test(l));
  if (at >= 0) F('CM-GROUND-002', p, `a digit at line ${at + 1}: the system prompt must carry no figure`);
}
const ts = { 'tools.ts': text('tools.ts'), 'components.ts': text('components.ts') };
const EMPTY = new Set(['', 'z.any()', 'z.unknown()', 'z.object({})', 'z.object({}).strict()']);
for (const id of derivedToolIds(g0.lock)) {
  const where = Object.keys(ts).find((f) => ts[f].includes(`\n  ${id}: {\n`));
  if (!where) { F('CM-DERIVE-007', 'tools.ts', `tool ${id} of the tool table is in neither tools.ts nor components.ts`); continue; }
  const block = ts[where].split(`\n  ${id}: {\n`)[1].split('\n  },')[0];
  const m = /(?:^|\n) {4}outputSchema: ([\s\S]*?),(?=\n {4}[A-Za-z]+: |$)/.exec(block);
  const expr = m ? m[1].trim() : '';
  if (EMPTY.has(expr)) F('CM-DERIVE-007', where, `tool ${id} declares ${expr ? `an empty outputSchema (${expr})` : 'no outputSchema'}`);
}

// 1.8.0 (PLAN step 42 hook): the G1 checks of lib/derive/index.mjs (CM-DERIVE-009, built by step 47).
for (const f of checkDerived(g0.lock, files).findings ?? []) {
  if (!CHECK_RULE_IDS.includes(f.rule)) throw new Error(`checkDerived returned a finding of ${f.rule}, which is not one of its rules`);
  // A SKIP stays a SKIP (CM-DERIVE-009 on a lock before schema 1.5.0, D-160): only an ERROR fails the check.
  if (reported(f.rule)) findings.push(finding({ level: f.level ?? 'ERROR', rule: f.rule, gate: 'G1', file: `derived/${f.file ?? ''}`, pointer: '', detail: f.detail, suggestion: ruleById(f.rule).suggestion }));
}

// CM-DERIVE-004: the generated app tree.
const appDir = join(paths.dir, 'app');
const appOnDisk = new Map();
if (existsSync(appDir)) {
  const walkApp = (d, rel) => { for (const n of readdirSync(d, { withFileTypes: true })) { const r = `${rel}${n.name}`; if (/^(node_modules|\.next)$/.test(r)) continue; n.isDirectory() ? walkApp(join(d, n.name), `${r}/`) : appOnDisk.set(r, readFileSync(join(d, n.name))); } };
  walkApp(appDir, '');
  const ext = loadExternalProfiles(paths.dir, g0.lock);
  const seedPath = join(paths.dir, 'scenarios', 'seed', 'default.json');
  const seed = existsSync(seedPath) ? parseStrict(readFileSync(seedPath)) : {};
  const theme = loadTheme(paths.dir); // PLAN step 60: the theme files are generated files too
  if (theme.setup) fail(theme.setup);
  const want = appFiles({ lock: g0.lock, lockHash: g0.lockHash, derived: files, profiles: ext.loaded ?? new Map(), seed, theme: theme.files });
  const A = (file, detail, suggestion = ruleById('CM-DERIVE-004').suggestion) => findings.push(finding({ level: 'ERROR', rule: 'CM-DERIVE-004', gate: 'G1', file: `app/${file}`, pointer: '', detail, suggestion }));
  const REGEN = 'run `cm generate --bot <dir>` again: it rewrites app/ from the lock, derived/, scenarios/seed/ and the engine (and overwrites hand edits)';
  for (const p of sorted(new Set([...want.keys(), ...appOnDisk.keys()]))) {
    const w = want.get(p);
    const h = appOnDisk.get(p);
    if (!h) { A(p, 'the file is missing from app/', REGEN); continue; }
    if (!w && OS_JUNK.test(p)) { A(p, 'an extra file in app/: operating-system metadata, not written by `cm generate`', 'delete it, or run `cm generate --bot <dir>`, which removes every file it does not write'); continue; }
    if (!w && frameworkAllowance(p, 'extra', h)) continue;
    if (!w) { A(p, 'an extra file in app/ that `cm generate` does not write and that is not on the framework allow-list (FRAMEWORK_FILES)', 'delete it, or run `cm generate --bot <dir>`, which removes every file it does not write; code that belongs in every app goes in the engine\'s runtime/template/'); continue; }
    if (w.equals(h)) continue;
    if (frameworkAllowance(p, 'differs', h)) continue;
    const a = w.toString('utf8').split('\n');
    const b = h.toString('utf8').split('\n');
    let k = 0;
    while (k < a.length && k < b.length && a[k] === b[k]) k++;
    if (p.startsWith('generated/')) A(p, `differs at line ${k + 1} from what \`cm generate\` writes now: the bot's inputs (lock, derived/, scenarios/seed/) changed since \`cm generate\` ran, or the file was edited by hand`, REGEN);
    else A(p, `differs from the engine's template at line ${k + 1}: the app was edited by hand, or the engine changed since \`cm generate\` ran`, REGEN);
  }
} else {
  findings.push(finding({ level: 'SKIP', rule: 'CM-DERIVE-004', gate: 'G1', file: 'app/', pointer: '', detail: 'app/ is not generated, so the generated tree was not compared', suggestion: 'run `cm generate --bot <dir>`, then `cm derive --bot <dir> --check`' }));
}

// CM-DERIVE-008: internal facts never reach a generated file.
const internal = g0.lock.facts.filter((f) => !isPublic(f));
if (internal.length) {
  const publicTopics = new Set(g0.lock.facts.filter(isPublic).map((f) => f.topic));
  const needles = internal.flatMap((f) => [
    [f.id, `the id of internal fact ${f.id}`],
    ...Object.entries(f.statement ?? {}).map(([l, t]) => [t, `the ${l} statement of internal fact ${f.id}`]),
    ...(publicTopics.has(f.topic) ? [] : [[f.topic, `topic ${f.topic}, which only internal facts hold`]]),
  ]).map(([n, what]) => [matchFold(n), what]).filter(([n]) => n);
  for (const p of sorted(onDisk.keys())) {
    const folded = matchFold(onDisk.get(p).toString('utf8'));
    const hit = needles.find(([n]) => findPhrase(folded, n).length);
    if (hit) F('CM-DERIVE-008', p, `the file names ${hit[1]}`);
  }
  for (const p of sorted(appOnDisk.keys()).filter((x) => x.startsWith('generated/'))) {
    const folded = matchFold(appOnDisk.get(p).toString('utf8'));
    const hit = needles.find(([n]) => findPhrase(folded, n).length);
    if (hit) findings.push(finding({ level: 'ERROR', rule: 'CM-DERIVE-008', gate: 'G1', file: `app/${p}`, pointer: '', detail: `the file names ${hit[1]}`, suggestion: ruleById('CM-DERIVE-008').suggestion }));
  }
}

const exit = exitFor(findings);
const rules = RULES.filter((r) => r.gates.includes('G1'));
const summary = summaryRecord({ gate: 'G1', findings, exit, lock: g0.lockHash, files: files.size, rules });
try { mkdirSync(join(paths.dir, '.report'), { recursive: true }); writeFileSync(join(paths.dir, '.report', 'g1.ndjson'), ndjsonReport(findings, summary)); } catch { /* read-only bot folder */ }
process.stdout.write(json ? ndjsonReport(findings, summary) : humanReport(findings, { exit }));
process.exit(exit);
