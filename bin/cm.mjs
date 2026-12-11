#!/usr/bin/env node
// cm.mjs — the `cm` dispatcher (SPEC 20, CONTRACT.md "Verbs").
//
// `cm <verb> [flags]` spawns `scripts/<verb>.mjs` with the same flags and exits with its code. It
// never imports a gate: the CLI is the contract. `cm --help` lists every verb. An unknown verb, a
// `later` verb or flag, and a verb whose script is not built yet all exit 2.
//
// Usage:
//   cm --help
//   cm <verb> [--bot <dir>] [--json] [...]
//
// Exit codes: the child's code (0, 1, 2 or 6); 2 for a usage error here.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// SPEC 20. `step` is the PLAN step that builds the verb.
export const VERBS = [
  ['new-bot', 'Scaffold a bot folder from skill-scaffold/ and skill-template.md.', 22],
  ['init', 'Write an empty lock draft, the interview question bank and empty sources/.', 22],
  ['capture', 'Preflight, snapshot with hashes, SOURCES.json, candidates.json, gap list.', 22],
  ['freeze', 'Copy source rows and profile hashes, canonicalise, compute the change class and lineage, hash, run G0 (--draft: status draft).', 4],
  ['profile-check', 'Validate one text profile and run its corpus (built-in or external).', '13a'],
  ['lint', 'G0 on the lock; with --transcripts, G0 then G2 on each transcript.', 6],
  ['derive', 'Write derived/; with --check, run G1.', 12],
  ['generate', 'Instantiate the runtime template into app/.', 15],
  ['ui-check', 'G3 (runs G2 first per transcript).', 11],
  ['replay', 'G4 scenario replay, then G2 and G3 on its transcripts.', 16],
  ['verify', 'All gates in order; approvals, report and status.', 19],
  ['release-check', 'Release sweep over the repository with a ban file from outside it.', 21],
  ['rules', 'Print the rule registry (--json: one record per rule).', 2],
  ['negatives', 'Meta-gate: every v1 rule has a one-fault fixture that fires exactly its rule.', 20],
  ['mutate', 'Meta-gate: planted one-line breaks must make the suites fail.', 20],
  ['contract-guard', 'Meta-gate: CONTRACT.md matches the code.', 20],
  ['setup-check', 'Readiness: Node major, Unicode version, dependencies. Never installs.', 1],
  // SPEC 1.8.0 (31.13). Stub scripts exit 2 naming their step until it builds them. The measurement verbs (analyse,
  // discover, live, advise) are spawned like every verb and never imported here (CM-META-009).
  ['report', 'Per-intent and per-term reports (report intents | report terms); judges nothing.', 56],
  ['terms', 'terms expand: propose the missing expanded phrases of recogniser terms as a patch.', 45],
  ['analyse', 'Offline analytics over recorded transcripts (redacted store, metrics); a measurement.', 53],
  ['discover', 'Proposals from the analytics store (n-grams, clusters, near misses); a measurement.', 55],
  ['live', 'Live conformance runs with the real provider (opt-in, never in CI); a measurement.', 50],
  ['advise', 'Advisory verifier of another model family (opt-in, never in CI); a measurement.', 51],
];
export const LATER_VERBS = [['blindspots', 'A live fault injector.']];
export const LATER_FLAGS = ['--strict'];

function help() {
  const w = Math.max(...VERBS.map(([v]) => v.length));
  const lines = ['Usage: cm <verb> [flags]', '', 'Verbs:'];
  for (const [v, d] of VERBS) lines.push(`  ${v.padEnd(w)}  ${d}`);
  lines.push('', 'Later (not built in v1, exit 2):');
  for (const [v, d] of LATER_VERBS) lines.push(`  ${v.padEnd(w)}  later: ${d}`);
  lines.push(`  ${'verify --check'.padEnd(w)}  later: freshness of earlier verdicts.`);
  lines.push(`  ${'--strict'.padEnd(w)}  later: WARN fails the run.`);
  lines.push('', 'Exit codes: 0 pass, 1 finding, 2 setup or usage error, 6 inconclusive (3-5 reserved).');
  return lines.join('\n') + '\n';
}

const [verb, ...args] = process.argv.slice(2);
if (!verb || verb === '--help' || verb === '-h' || verb === 'help') {
  process.stdout.write(help());
  process.exit(verb ? 0 : 2);
}
if (LATER_VERBS.some(([v]) => v === verb)) {
  process.stderr.write(`cm: '${verb}' is not built in v1 (registered as later)\n`);
  process.exit(2);
}
const known = VERBS.find(([v]) => v === verb);
if (!known) {
  process.stderr.write(`cm: unknown verb '${verb}'. Run 'cm --help'.\n`);
  process.exit(2);
}
for (const f of LATER_FLAGS) {
  if (args.includes(f)) {
    process.stderr.write(`cm: '${f}' is not built in v1 (registered as later)\n`);
    process.exit(2);
  }
}
if (verb === 'verify' && args.includes('--check')) {
  process.stderr.write(`cm: 'verify --check' is not built in v1 (registered as later)\n`);
  process.exit(2);
}
const script = join(ROOT, 'scripts', `${verb}.mjs`);
if (!existsSync(script)) {
  process.stderr.write(`cm: '${verb}' is not built yet (PLAN step ${known[2]})\n`);
  process.exit(2);
}
const r = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
const code = r.status;
if (code === 0 || code === 1 || code === 2 || code === 6) process.exit(code);
process.stderr.write(`cm: '${verb}' ended without a contract exit code (${code ?? r.signal})\n`);
process.exit(2);
