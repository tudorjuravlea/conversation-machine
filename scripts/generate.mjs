#!/usr/bin/env node
// generate.mjs — `cm generate`: instantiate the runtime template for one bot into <bot>/app/ (SPEC 11.1, 16, 20).
//
// Usage:
//   cm generate --bot <dir> [--json]
// G0 first (a lock that fails it is exit 2). The app is a pure function of the lock and the engine
// (scripts/lib/generate.mjs appFiles): every file of runtime/template/ except the template's own tests, the derived
// files re-derived from the lock under app/generated/, the engine modules and profiles under app/generated/engine/,
// the bot's backend seed (scenarios/seed/default.json) as app/generated/seed.json, and app/generated/app-manifest.json,
// which records every file's sha256 and the template lockfile's (`cm replay` checks app/package-lock.json against it).
// PLAN step 60 (D-306): a bot's theme/ (theme.css and fonts/*.{woff2,woff,txt}) is copied to app/public/theme/ and listed
// in the manifest; a theme that breaks the rules of loadTheme (docs/components/theme.md) is exit 2.
// Files are written in place and every other file is removed, except app/node_modules/ and app/.next/ (a synced folder
// keeps conflict copies of a deleted-and-recreated folder: F-010). Two runs give identical bytes.
// Output: one line (or NDJSON with --json) naming the file count and the manifest hash.
//
// Exit codes: 0 written; 2 setup or usage error (bad arguments, a lock that is missing or fails G0, a template that
// is missing, an invalid external profile, a refused theme/).
import './lib/crash.mjs';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, rmdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { runG0 } from './lib/g0.mjs';
import { exitFor } from './lib/report.mjs';
import { checkPins } from './lib/pins.mjs';
import { deriveFiles } from './lib/derive/index.mjs';
import { appFiles, manifestHashOf, TEMPLATE_DIR, frameworkAllowance, loadTheme } from './lib/generate.mjs';
import { loadExternalProfiles } from './lib/profiles.mjs';
import { parseStrict } from './lib/json.mjs';

const fail = (m) => { process.stderr.write(`cm generate: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot', '--lock'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> is required');
const pins = checkPins();
if (pins) fail(pins);
if (!existsSync(join(TEMPLATE_DIR, 'package.json'))) fail('the runtime template is missing (runtime/template/package.json)');

const g0 = runG0(paths);
if (g0.setup || exitFor(g0.findings) !== 0) fail(`the lock does not pass G0, so nothing is generated${g0.setup ? `: ${g0.setup}` : ''}`);
const ext = loadExternalProfiles(paths.dir, g0.lock);
if (ext.setup) fail(ext.setup);
const seedPath = join(paths.dir, 'scenarios', 'seed', 'default.json');
let seed = {};
if (existsSync(seedPath)) { try { seed = parseStrict(readFileSync(seedPath)); } catch (e) { fail(`scenarios/seed/default.json does not parse: ${e.message}`); } }
const theme = loadTheme(paths.dir);
if (theme.setup) fail(theme.setup);

let derived;
try { derived = deriveFiles(g0.lock, g0.lockHash); } catch (e) { fail(e.message); }
const files = appFiles({ lock: g0.lock, lockHash: g0.lockHash, derived, profiles: ext.loaded, seed, theme: theme.files });
const out = join(paths.dir, 'app');
const KEEP = /^(node_modules|\.next)(\/|$)/;
const old = [];
const dirs = [];
const list = (d, rel) => { if (!existsSync(d)) return; for (const n of readdirSync(d, { withFileTypes: true })) { const r = `${rel}${n.name}`; if (KEEP.test(r)) continue; if (n.isDirectory()) { dirs.push(join(d, n.name)); list(join(d, n.name), `${r}/`); } else old.push(r); } };
list(out, '');
// Files on the framework allow-list (a local .env.local, Next's managed AGENTS.md) are kept: they are not the app's code.
for (const p of old) if (!files.has(p) && !frameworkAllowance(p, 'extra', readFileSync(join(out, p)))) rmSync(join(out, p));
for (const d of dirs.reverse()) { try { if (!readdirSync(d).length) rmdirSync(d); } catch { /* not empty */ } }
for (const [p, bytes] of files) {
  mkdirSync(dirname(join(out, p)), { recursive: true });
  if (!existsSync(join(out, p)) || !readFileSync(join(out, p)).equals(bytes)) writeFileSync(join(out, p), bytes);
}
const hash = manifestHashOf(files);
process.stdout.write(args.flags.has('--json')
  ? `${JSON.stringify({ type: 'summary', verb: 'generate', files: files.size, manifestHash: hash, lock: g0.lockHash, exit: 0 })}\n`
  : `wrote ${files.size} files to app/ (manifest ${hash})\nInstall once, from the npm registry only: cd ${out} && npm ci\nRun it: npm run dev, then open http://localhost:3000 (with CM_MODEL unset it uses the offline model)\n`);
process.exit(0);
