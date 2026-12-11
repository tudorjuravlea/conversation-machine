#!/usr/bin/env node
// setup-check.mjs — readiness check (SPEC 9.5, 20). Never installs anything.
//
// Checks, in order, and stops at the first red line:
//   1. the Node major equals the pin (24);
//   2. the Unicode version Node reports equals the pin (CONTRACT.md);
//   3. the engine's own dev dependencies (ajv, ajv-formats) resolve.
// On a red line it prints the exact command to fix it and exits 2.
//
// Usage:
//   node scripts/setup-check.mjs [--json]
//   --fake-node <version>, --fake-unicode <version> are TEST SEAMS that replace what the host
//   reports, so the exit-2 path can be proved on a correct host. Normal use never passes them.
//
// Exit codes: 0 ready; 2 not ready.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { NODE_MAJOR, UNICODE_VERSION, hostPins, checkPins } from './lib/pins.mjs';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  process.stdout.write(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n') + '\n');
  process.exit(0);
}
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const fake = { node: flag('--fake-node'), unicode: flag('--fake-unicode') };
const host = hostPins(fake);
const lines = [];
let red = null;

const pinProblem = checkPins(fake);
lines.push(`node     ${host.node} (pin: major ${NODE_MAJOR})`);
lines.push(`unicode  ${host.unicode} (pin: ${UNICODE_VERSION})`);
if (pinProblem) red = `${pinProblem}. Install Node ${NODE_MAJOR}.x (for example: nvm install ${NODE_MAJOR}).`;

if (!red) {
  const require = createRequire(import.meta.url);
  for (const dep of ['ajv', 'ajv-formats']) {
    try {
      require.resolve(dep);
      lines.push(`${dep.padEnd(8)} ok`);
    } catch {
      red = `${dep} is not installed. Run: npm ci`;
      break;
    }
  }
}

if (args.includes('--json')) {
  process.stdout.write(JSON.stringify({ type: 'summary', gate: 'setup-check', result: red ? 'FAIL' : 'PASS', node: host.node, unicode: host.unicode, problem: red }) + '\n');
} else {
  process.stdout.write(lines.join('\n') + '\n');
  process.stdout.write(red ? `RESULT: FAIL — ${red} (exit 2: setup)\n` : 'RESULT: PASS — ready (exit 0: pass)\n');
}
process.exit(red ? 2 : 0);
