// cli.test.mjs — PLAN step 1: the `cm` dispatcher, the exit-code table and the setup pins.
//
// Proves: `cm --help` lists every verb of SPEC 20 and exits 0; an unknown verb exits 2; `cm lint`
// without --bot exits 2; a `later` verb exits 2 with "not built in v1"; every process.exit literal
// in bin/ and scripts/ is one of 0, 1, 2, 6; `cm setup-check` exits 2 when the Node major or the
// Unicode version it sees differs from the pins in CONTRACT.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const cm = (...args) => spawnSync(process.execPath, [CM, ...args], { encoding: 'utf8', cwd: ROOT });

const V1_VERBS = ['new-bot', 'init', 'capture', 'freeze', 'lint', 'derive', 'generate', 'ui-check', 'replay',
  'verify', 'release-check', 'rules', 'negatives', 'mutate', 'contract-guard', 'setup-check'];

test('cm --help exits 0 and lists every SPEC 20 verb', () => {
  const r = cm('--help');
  assert.equal(r.status, 0, r.stderr);
  for (const v of V1_VERBS) assert.match(r.stdout, new RegExp(`\\b${v}\\b`), `missing verb ${v}`);
  assert.match(r.stdout, /\bblindspots\b.*later/);
});

test('an unknown verb exits 2', () => {
  assert.equal(cm('nosuchverb').status, 2);
});

test('cm lint without --bot exits 2', () => {
  const r = cm('lint');
  assert.equal(r.status, 2, r.stdout + r.stderr);
});

test('a later verb exits 2 with "not built in v1"', () => {
  const r = cm('blindspots');
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /not built in v1/);
});

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.mjs') || p.endsWith('.js')) out.push(p);
  }
  return out;
}

test('every process.exit literal in bin/ and scripts/ is 0, 1, 2 or 6', () => {
  const allowed = new Set([0, 1, 2, 6]);
  const files = [...walk(join(ROOT, 'bin')), ...walk(join(ROOT, 'scripts'))];
  assert.ok(files.length > 0);
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/process\.exit(?:Code\s*=\s*|\()\s*(\d+)/g)) {
      assert.ok(allowed.has(Number(m[1])), `${f}: process.exit(${m[1]})`);
    }
  }
});

test('setup-check passes on the pinned host and exits 2 on a faked Node major or Unicode version', () => {
  const ok = cm('setup-check');
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.equal(cm('setup-check', '--fake-node', '22.11.0').status, 2);
  assert.equal(cm('setup-check', '--fake-unicode', '15.1').status, 2);
});

test('CONTRACT.md pins the Node major and the Unicode version the host reports', () => {
  const contract = readFileSync(join(ROOT, 'CONTRACT.md'), 'utf8');
  assert.match(contract, new RegExp(`Node major: \`${process.versions.node.split('.')[0]}\``));
  assert.match(contract, new RegExp(`Unicode version: \`${process.versions.unicode.replace('.', '\\.')}\``));
});
