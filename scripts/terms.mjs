#!/usr/bin/env node
// terms.mjs — `cm terms` (SPEC 31.4; D-096). Built by PLAN step 45.
//
// expand: proposes, as a JSON patch (RFC 6902 `add` operations) in <bot>/capture/terms-expand.json, every label of the
// classes a recogniser lists in its `terms` that is missing from its phrases, in every language of the lock
// (scripts/lib/terms.mjs expandProposal). It never edits the lock: the owner applies the patch to the draft and freezes.
// The file is written on every run, `[]` when nothing is missing, so a stale proposal never survives.
//
// Usage:
//   cm terms expand --bot <dir> [--json]
// Output: one line per proposed phrase and a RESULT line, or NDJSON with --json ({ type: "proposal", op, path, value },
// then { type: "summary", proposals, file, exit }).
//
// Exit codes: 0 the proposal was written; 2 setup or usage error (no sub-command, no --bot, no lock, a lock that does
// not parse).
import './lib/crash.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs, helpText, botPaths } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { expandProposal } from './lib/terms.mjs';

const fail = (m) => { process.stderr.write(`cm terms: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot', '--lock'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
const [sub, ...extra] = args.rest;
if (sub !== 'expand' || extra.length) fail(sub ? `unknown sub-command '${[sub, ...extra].join(' ')}' (only: expand)` : 'a sub-command is required: cm terms expand --bot <dir>');
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> is required');
if (!existsSync(paths.lockPath)) fail(`no lock at ${paths.lockPath}`);
let lock;
try { lock = parseStrict(readFileSync(paths.lockPath)); } catch (e) { fail(`the lock does not parse strictly: ${e.message}`); }

const ops = expandProposal(lock);
const out = join(paths.dir, 'capture', 'terms-expand.json');
mkdirSync(join(paths.dir, 'capture'), { recursive: true });
writeFileSync(out, JSON.stringify(ops, null, 2) + '\n');
const file = relative(paths.dir, out).split('\\').join('/');
if (args.flags.has('--json')) {
  for (const o of ops) process.stdout.write(JSON.stringify({ type: 'proposal', ...o }) + '\n');
  process.stdout.write(JSON.stringify({ type: 'summary', proposals: ops.length, file, exit: 0 }) + '\n');
} else {
  for (const o of ops) process.stdout.write(`proposed: add ${JSON.stringify(o.value)} at ${o.path}\n`);
  process.stdout.write(`RESULT: ${ops.length} proposal(s) written to ${file}; the lock is unchanged (exit 0: pass)\n`);
}
process.exit(0);
