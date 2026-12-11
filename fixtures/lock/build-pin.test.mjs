// build-pin.test.mjs — F-115 (D-332, owner decision: pin): re-running fixtures/lock/build.mjs leaves CM-LOCK-024 byte-identical.
// The fixture keeps its own frozen copy of the en profile and corpus; the builder reads that copy back instead of the
// built-in files, which keep growing. The builder runs in a temp copy of fixtures/ and scripts/, never in this tree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { withTempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIX = 'fixtures/lock/CM-LOCK-024';
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort();

test('F-115: a re-run of fixtures/lock/build.mjs leaves CM-LOCK-024, its pinned profiles included, byte-identical', () => withTempDir('cm-lock-build-', (dir) => {
  for (const d of ['fixtures', 'scripts']) copyTree(join(ROOT, d), join(dir, d));
  const r = spawnSync(process.execPath, [join(dir, 'fixtures', 'lock', 'build.mjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const before = join(ROOT, FIX);
  const after = join(dir, FIX);
  assert.deepEqual(files(after), files(before));
  for (const f of files(before)) assert.ok(readFileSync(join(after, f)).equals(readFileSync(join(before, f))), `${FIX}/${f} changed`);
}));
