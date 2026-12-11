// g3.mutations.test.mjs — every listed G3 mutation still applies exactly once to the code it targets, so the
// mutation run (node fixtures/ui/g3.mutations.mjs) never silently skips one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTATIONS } from './g3.mutations.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
test('every G3 mutation applies exactly once, and ids are unique', () => {
  assert.equal(new Set(MUTATIONS.map((m) => m.id)).size, MUTATIONS.length);
  for (const m of MUTATIONS) assert.equal(readFileSync(join(ROOT, m.file), 'utf8').split(m.from).length - 1, 1, m.id);
});
