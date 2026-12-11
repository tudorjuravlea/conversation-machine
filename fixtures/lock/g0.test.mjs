// g0.test.mjs — PLAN step 6: G0 lock-integrity, one negative fixture per v1 G0 rule (SPEC 10, 19).
//
// Every fixture folder must report exactly its rule (at least minCount times) and no other rule, with
// the manifest's exit code; the clean bases report nothing; two runs give byte-identical NDJSON.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runG0 as runG0Raw } from '../../scripts/lib/g0.mjs';
import { v1RulesFor } from '../../scripts/lib/rules.mjs';
import { withoutVersionSkips, VERSION_SKIPS } from '../lib/skips.mjs';
const runG0 = (...a) => withoutVersionSkips(runG0Raw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HERE = join(ROOT, 'fixtures', 'lock');
const manifest = JSON.parse(readFileSync(join(HERE, 'manifest.json'), 'utf8'));
const paths = (dir) => ({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
const lint = (dir, ...extra) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir, ...extra], { encoding: 'utf8' });

test('every v1 G0 rule has a negative fixture in the manifest', async () => {
  // Since PLAN step 57 the 1.8.0 rules are v1 with their fixtures in their group's own area (PLAN M6 rule 3).
  const { readManifests } = await import('../../scripts/negatives.mjs');
  const have = new Set([...manifest.fixtures, ...readManifests(new URL('..', import.meta.url).pathname).filter((r) => r.gate === 'G0' || r.test)].map((f) => f.rule));
  const missing = v1RulesFor('G0').map((r) => r.id).filter((id) => !have.has(id));
  assert.deepEqual(missing, []);
});

test('the clean minimal lock reports nothing', () => {
  const r = runG0(paths(join(HERE, 'minimal')));
  assert.equal(r.setup, undefined);
  assert.deepEqual(r.findings.map((f) => `${f.rule} ${f.pointer} ${f.detail}`), []);
});

for (const fx of manifest.fixtures) {
  test(`fixture ${fx.id}: only ${fx.rule}, at least ${fx.minCount}, exit ${fx.exit}`, () => {
    const dir = join(HERE, fx.id);
    assert.ok(existsSync(join(dir, 'NOTE.md')));
    const r = runG0(paths(dir));
    const rules = [...new Set(r.findings.map((f) => f.rule))];
    assert.deepEqual(rules, [fx.rule], r.findings.map((f) => `${f.rule} ${f.pointer} ${f.detail}`).join('\n'));
    assert.ok(r.findings.length >= fx.minCount);
    const exit = r.setup ? 2 : r.findings.some((f) => f.level === 'ERROR') ? 1 : 0;
    assert.equal(exit, fx.exit);
  });
}

test('cm lint on the CM-FLOW-002 fixture exits 1 with only CM-FLOW-002 findings', () => {
  const r = lint(join(HERE, 'CM-FLOW-002'), '--json');
  assert.equal(r.status, 1, r.stderr);
  const recs = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  const fs = recs.filter((x) => x.type === 'finding' && !(x.level === 'SKIP' && VERSION_SKIPS.has(x.rule)));
  assert.ok(fs.length >= 1);
  assert.ok(fs.every((f) => f.rule === 'CM-FLOW-002'));
  assert.equal(recs.at(-1).type, 'summary');
});

test('a lock with languages ["el"] exits 2 with CM-LOCK-020 and no other finding', () => {
  const r = lint(join(HERE, 'CM-LOCK-020'), '--json');
  assert.equal(r.status, 2);
  const fs = r.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding');
  assert.deepEqual(fs.map((f) => f.rule), ['CM-LOCK-020']);
});

test('cm lint on the clean minimal lock exits 0; without --bot it exits 2', () => {
  assert.equal(lint(join(HERE, 'minimal')).status, 0);
  assert.equal(spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint'], { encoding: 'utf8' }).status, 2);
});

test('running G0 twice gives byte-identical NDJSON', () => {
  for (const id of ['minimal', 'CM-FLOW-003', 'CM-LOCK-018']) {
    const a = lint(join(HERE, id), '--json').stdout;
    const b = lint(join(HERE, id), '--json').stdout;
    assert.equal(a, b, id);
  }
});
