// mutate.test.mjs — PLAN step 20: `cm mutate` (SPEC 19, CM-META-003).
//
//   - every listed suite applies exactly once to the code it targets, and the default run meets the minima (G0 3,
//     G2 5, G3 5);
//   - a mutation whose find no longer matches exits 2 (NOAPPLY), never "caught", and makes no copy;
//   - a mutation the suite cannot catch (a comment edit) exits 1 and names the mutation;
//   - no temp copy is left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { withTempDir } from '../lib/tmp.mjs';
import { findSuites, loadSuite, unapplied, MINIMA } from '../../scripts/mutate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const mutate = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'mutate', ...a], { encoding: 'utf8', timeout: 10 * 60 * 1000 });
const copies = () => readdirSync(tmpdir()).filter((n) => n.startsWith('cm-mutate-')).length;
const suiteFile = (dir, mutation) => {
  const p = join(dir, 'toy.mutations.mjs');
  writeFileSync(p, `export const GATE = 'toy';\nexport const TESTS = ['fixtures/lib/json.test.mjs'];\nexport const MUTATIONS = [${JSON.stringify(mutation)}];\n`);
  return p;
};

test('every suite applies exactly once, ids are unique, and the default run meets the SPEC 19 minima', async () => {
  const suites = await Promise.all(findSuites().map((p) => loadSuite(p)));
  for (const s of suites) {
    assert.deepEqual(unapplied(s.mutations).map((m) => m.id), [], s.name);
    assert.equal(new Set(s.mutations.map((m) => m.id)).size, s.mutations.length, s.name);
  }
  for (const [gate, min] of Object.entries(MINIMA)) {
    const n = suites.filter((s) => s.gate === gate).reduce((a, s) => a + s.mutations.length, 0);
    assert.ok(n >= min, `${gate}: ${n} < ${min}`);
  }
});

test('a mutation whose find no longer matches exits 2 and is never counted as caught', () => withTempDir('cm-mut-test-', (dir) => {
  const before = copies();
  const r = mutate('--suite', suiteFile(dir, { id: 'stale-find', file: 'scripts/lib/exit.mjs', from: 'this text is not in the file', to: '' }));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /stale-find NOAPPLY/);
  assert.doesNotMatch(r.stdout, /killed/);
  assert.equal(copies(), before);
}));

test('a mutation the suite cannot catch exits 1 and names it; its copies are removed', () => withTempDir('cm-mut-test-', (dir) => {
  const before = copies();
  const r = mutate('--suite', suiteFile(dir, { id: 'comment-only', file: 'scripts/lib/exit.mjs', from: '// exit.mjs — the one exit-code table', to: '// exit.mjs — an edited comment' }));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /\[ERROR\] CM-META-003 — mutation .*toy\.mutations\.mjs comment-only survived/);
  assert.equal(copies(), before);
}));

test('cm mutate --only with an unknown id exits 2', () => {
  assert.equal(mutate('--only', 'no-such-mutation').status, 2);
});
