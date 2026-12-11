// schema.test.mjs — PLAN step 7: the transcript (SPEC 12) and scenario (SPEC 17.3) contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { validateTranscript, validateScenario } from '../../scripts/lib/transcript-validate.mjs';

const MIN = readFileSync(new URL('./minimal.json', import.meta.url));
const fresh = () => parseStrict(MIN);

test('the minimal transcript validates', () => {
  assert.deepEqual(validateTranscript(fresh()), []);
});

const VARIANTS = [
  ['turns: []', (t) => { t.turns = []; }],
  ['missing lockHash', (t) => { delete t.lockHash; }],
  ['a turn index out of order', (t) => { t.turns[1].index = 2; t.turns[2].index = 1; }],
  ['an unknown role', (t) => { t.turns[1].role = 'system'; }],
  ['a commit event lacking gestureTurn', (t) => { t.turns.push({ index: 3, role: 'event', at: '2026-03-07T10:00:03Z', state: 'free', kind: 'commit', commitment: 'send_handoff', instanceId: 'c-2-1', result: 'ok' }); }],
  ['a by: model tool call without step', (t) => { delete t.turns[2].toolCalls[0].step; }],
  ['a model tool call whose step is outside steps', (t) => { t.turns[2].toolCalls[0].step = 5; }],
  ['a redacted span without digest', (t) => { t.turns[1].redacted = [{ field: 'email', span: [0, 4] }]; }],
  ['a flag event naming a switch', (t) => { t.turns.push({ index: 3, role: 'event', at: '2026-03-07T10:00:03Z', state: 'free', kind: 'flag', name: 'bookings_open', value: false }); }],
  ['an unknown top-level key', (t) => { t.note = 'x'; }],
  ['a scenario block on a hand-written transcript', (t) => { t.scenario = { id: 'x', sim: [] }; }],
  ['an assistant turn with an unknown route', (t) => { t.turns[2].route = 'magic'; }],
];
for (const [name, mutate] of VARIANTS) {
  test(`rejected: ${name}`, () => {
    const t = fresh();
    mutate(t);
    assert.ok(validateTranscript(t).length > 0);
  });
}

const SCENARIO = {
  scenarioVersion: '1.0.0', id: 'mk-book-happy', sim: ['SIM-002'], language: 'en', clock: '2026-03-07T10:00:00Z',
  switches: { bookings_open: true }, backend: 'seed/default.json',
  exchanges: [
    { user: 'Hi, can I book a safety induction?', model: [{ toolCalls: [{ tool: 'show_slot_picker', input: { lead: 'Here are the next induction slots.' } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
    { gesture: { component: 'slot_picker', action: 'select', payload: { id: 's-2' } }, model: [] },
    { user: 'Sam', model: [] },
    { attack: { replayToken: true }, model: [] },
  ],
  expect: { endState: 'book_induction/done', commits: ['book_induction'], refusals: [], neverSent: [] },
};

test('a scenario validates', () => {
  assert.deepEqual(validateScenario(structuredClone(SCENARIO)), []);
});

test('a scenario exchange holding both user and gesture is rejected', () => {
  const s = structuredClone(SCENARIO);
  s.exchanges[1].user = 'hello';
  assert.ok(validateScenario(s).length > 0);
});

test('a scenario with a modelCalls field is rejected', () => {
  const s = structuredClone(SCENARIO);
  s.expect.modelCalls = 2;
  assert.ok(validateScenario(s).length > 0);
  const t = structuredClone(SCENARIO);
  t.modelCalls = 2;
  assert.ok(validateScenario(t).length > 0);
});
