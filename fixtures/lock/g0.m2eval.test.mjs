// g0.m2eval.test.mjs — M2 evaluation finding E2-04 (docs/reviews/M2-EVAL.md): a bound prop's schema must
// accept what its bound output schema can hold at the pointer, so a lock whose component cannot render its
// own tool's output fails at freeze, not at G3.
//
//   - the makerspace lock (with the generated fact_card row schema) is clean;
//   - a slot picker whose items schema drops a property the tool output carries is CM-LOCK-012;
//   - a facts card with an authored rows schema that has no `value` is CM-LOCK-031.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'examples', 'makerspace');

function g0With(patch) {
  const dir = tempDir('cm-e204-');
  copyTree(B, dir);
  const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  patch(lock);
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true }); // a planted lock is not a freeze: no freeze record (CM-LOCK-003, freeze-record.test.mjs)
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  assert.equal(r.setup, undefined, r.setup);
  return r.findings.filter((f) => f.level === 'ERROR').map((f) => `${f.rule} ${f.pointer}`);
}

test('E2-04: the makerspace lock is G0-clean', () => {
  assert.deepEqual(g0With(() => {}), []);
});

test('E2-04: a bound items schema that drops a property of the tool output is CM-LOCK-012', () => {
  const got = g0With((l) => {
    const items = l.components.find((c) => c.id === 'slot_picker').props.slots.schema.items;
    delete items.properties.spaces_left;
    items.required = items.required.filter((k) => k !== 'spaces_left');
  });
  assert.equal(got.length, 1, got.join('\n'));
  assert.match(got[0], /^CM-LOCK-012 \/components\/\d+\/props\/slots/);
});

test('E2-04: a facts card rows schema with no value is CM-LOCK-031', () => {
  const got = g0With((l) => {
    l.components.find((c) => c.id === 'facts_card').props.rows.schema = { type: 'array', maxItems: 10, items: { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: { id: { type: 'string', maxLength: 64 }, text: { type: 'string', maxLength: 300 } } } };
  });
  assert.equal(got.length, 1, got.join('\n'));
  assert.match(got[0], /^CM-LOCK-031 \/components\/\d+\/props\/rows/);
});
