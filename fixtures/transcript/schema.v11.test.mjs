// schema.v11.test.mjs — PLAN step 13a: transcript schema 1.1.0 adds only optional fields (SPEC 12.1, 12.2).
//   - redacted[].shape, with exactly one of field and shape;
//   - flag.by: client | detect;
//   - context keys in hand-off payloads (the payload stays an open object; CM-HANDOFF-007 judges the keys);
//   - a 1.0.0 transcript (the minimal fixture, unchanged) still validates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { validateTranscript } from '../../scripts/lib/transcript-validate.mjs';

const MIN = readFileSync(new URL('./minimal.json', import.meta.url));
const fresh = () => parseStrict(MIN);
const D = 'a'.repeat(64);

test('a 1.0.0 transcript still validates', () => {
  assert.deepEqual(validateTranscript(fresh()), []);
});

const OK = [
  ['a shape-redacted span', (t) => { t.turns[1].redacted = [{ shape: 'email', span: [0, 9], digest: D }]; }],
  ['a field-redacted span (1.0.0 form)', (t) => { t.turns[1].redacted = [{ field: 'email', span: [0, 9], digest: D }]; }],
  ['a flag written by detection', (t) => { t.turns.push({ index: 3, role: 'event', at: '2026-03-07T10:00:03Z', state: 'free', kind: 'flag', name: 'language', value: 'es', by: 'detect' }); }],
  ['a hand-off payload with a context key', (t) => { t.turns.push({ index: 3, role: 'event', at: '2026-03-07T10:00:03Z', state: 'free', kind: 'handoff', channel: 'desk', payload: { intent: 'x', role: 'mentor' } }); }],
];
for (const [name, mutate] of OK) {
  test(`accepted: ${name}`, () => {
    const t = fresh();
    mutate(t);
    assert.deepEqual(validateTranscript(t), []);
  });
}

const BAD = [
  ['a redacted entry with both field and shape', (t) => { t.turns[1].redacted = [{ field: 'email', shape: 'email', span: [0, 9], digest: D }]; }],
  ['a redacted entry with neither field nor shape', (t) => { t.turns[1].redacted = [{ span: [0, 9], digest: D }]; }],
  ['a flag by an unknown writer', (t) => { t.turns.push({ index: 3, role: 'event', at: '2026-03-07T10:00:03Z', state: 'free', kind: 'flag', name: 'language', value: 'es', by: 'model' }); }],
  ['an engine refusal code with a content_ref', (t) => { t.turns[2].toolCalls[0].refusal = { code: 'tool_not_active', content_ref: 'x' }; }],
];
for (const [name, mutate] of BAD) {
  test(`rejected: ${name}`, () => {
    const t = fresh();
    mutate(t);
    assert.ok(validateTranscript(t).length > 0);
  });
}
