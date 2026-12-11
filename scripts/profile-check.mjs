#!/usr/bin/env node
// profile-check.mjs — `cm profile-check --profile <path to lang.json>`: validate one text profile and run its whole
// corpus (<lang>.corpus.json next to it) through the engine's real text, figure, recogniser and detection code
// (SPEC 13.6). The same check runs on the built-in profiles in the engine's test suite and on every external profile
// of a lock in G0 (CM-LOCK-024); there is no second, weaker path.
//
// Usage: cm profile-check --profile <path> [--json]
// Output: one line per failed corpus case or validation error, then one RESULT line (or NDJSON with --json).
// Exit codes: 0 pass; 1 a corpus case failed; 2 the profile or its corpus is invalid or unreadable.
import './lib/crash.mjs';
import { resolve } from 'node:path';
import { parseArgs, helpText } from './lib/bot.mjs';
import { checkProfileFile } from './lib/profiles.mjs';

const fail = (m) => { process.stderr.write(`cm profile-check: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--profile'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
if (!args.values['--profile']) fail('--profile <path to lang.json> is required');
const r = checkProfileFile(resolve(args.values['--profile']));
const meaning = { 0: 'pass', 1: 'finding', 2: 'setup or usage error' }[r.exit];
if (args.flags.has('--json')) {
  for (const m of r.messages) process.stdout.write(`${JSON.stringify({ type: 'finding', level: r.exit === 2 ? 'ERROR' : 'ERROR', rule: 'CM-LOCK-024', detail: m })}\n`);
  process.stdout.write(`${JSON.stringify({ type: 'summary', gate: 'profile-check', result: r.exit === 0 ? 'PASS' : 'FAIL', errors: r.messages.length, exit: r.exit })}\n`);
} else {
  for (const m of r.messages) process.stdout.write(`[ERROR] ${m}\n`);
  process.stdout.write(`RESULT: ${r.exit === 0 ? 'PASS' : r.exit === 1 ? 'FAIL' : 'ERROR'} — ${r.messages.length} problem(s) (exit ${r.exit}: ${meaning})\n`);
}
process.exit(r.exit);
