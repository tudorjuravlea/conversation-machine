// metrics.test.mjs — every metric of SPEC 31.7 with its numerator, denominator, value and unit, on four synthetic
// recorded-live sessions counted by hand (PLAN step 53). The sessions (fixtures/analytics/lib.mjs):
//   s1  "opening hours" (ask_hours, answered: success), then ask_topic, "tools" fills the slot, the flow reaches its goal
//       end (success). The last turn asks a question but stands at an end node: not abandoned.
//   s2  "I need help with a room booking": ask_topic and book_room both fire (a collision; ask_topic, first in lock
//       order, starts); "the blue one" fails the slot parse (a no-match at pick_topic/ask); the session ends on the
//       repair question inside the flow: ask_topic dropped, the session abandoned.
//   s3  "I am not asking about opening hours." vetoes ask_hours and is a no-match in free (no recogniser, no facts
//       topic); the fallback line follows; book_room answered, then a request for a person (book_room failed), the
//       hand-off card (escalation) and a hand-off event (not contained).
//   s4  book_room answered, then "Can I book a room please?" (Jaccard 5/6: a rephrase; book_room re-entered) and the
//       session ends (the last entry: dropped).
import test from 'node:test';
import assert from 'node:assert/strict';
import { metrics } from '../../scripts/lib/analytics.mjs';
import { deskLock, lockHashOf, sessions, historyOf } from './lib.mjs';

const lock = deskLock();
const hash = lockHashOf(lock);
const store = sessions(hash).map((transcript) => ({ batch: 'b1', transcript }));
const m = metrics({ lock, store, history: historyOf(lock) });
const M = (numerator, denominator, value, unit) => ({ numerator, denominator, value, unit });
const intent = (id) => m.per_intent.find((x) => x.intent === id);

test('no-match rate per state: user turns ÷ user turns', () => {
  assert.deepEqual(m.metrics.no_match, {
    free: M(1, 8, 0.125, 'user turns ÷ user turns'),
    'pick_topic/ask': M(1, 2, 0.5, 'user turns ÷ user turns'),
  });
});

test('fallback, collision, containment and abandonment', () => {
  assert.deepEqual(m.metrics.fallback, M(1, 15, 0.0667, 'assistant turns ÷ assistant turns'));
  assert.deepEqual(m.metrics.collision, M(1, 6, 0.1667, 'matched user turns ÷ matched user turns'));
  assert.deepEqual(m.metrics.containment, M(3, 4, 0.75, 'sessions ÷ sessions'));
  assert.deepEqual(m.metrics.abandonment, M(1, 4, 0.25, 'sessions ÷ sessions'));
});

test('first and dominant intent, in sessions', () => {
  assert.deepEqual(m.metrics.first_intent, { ask_hours: 1, ask_topic: 1, book_room: 2 });
  assert.deepEqual(m.metrics.dominant_intent, { ask_hours: 1, ask_topic: 1, book_room: 2 });
});

test('veto rate per intent: user turns ÷ user turns where a phrase of the intent matched', () => {
  const U = 'user turns ÷ user turns where a phrase of the intent matched';
  assert.deepEqual(intent('ask_hours').veto, M(1, 2, 0.5, U));
  assert.deepEqual(intent('ask_topic').veto, M(0, 2, 0, U));
  assert.deepEqual(intent('book_room').veto, M(0, 4, 0, U));
});

test('outcomes per intent, in sessions that entered the intent (the last entry decides)', () => {
  assert.deepEqual(intent('ask_hours').outcomes, { sessions: 1, success: 1, failed: 0, switched: 0, dropped: 0 });
  assert.deepEqual(intent('ask_topic').outcomes, { sessions: 2, success: 1, failed: 0, switched: 0, dropped: 1 });
  assert.deepEqual(intent('book_room').outcomes, { sessions: 2, success: 0, failed: 1, switched: 0, dropped: 1 });
});

test('escalation and rephrase-after-match per intent', () => {
  const E = 'sessions ÷ sessions that entered the intent';
  const R = 'matched user turns ÷ matched user turns';
  assert.deepEqual(intent('ask_hours').escalation, M(0, 1, 0, E));
  assert.deepEqual(intent('ask_topic').escalation, M(0, 2, 0, E));
  assert.deepEqual(intent('book_room').escalation, M(1, 2, 0.5, E));
  assert.deepEqual(intent('ask_hours').rephrase_after_match, M(0, 1, 0, R));
  assert.deepEqual(intent('ask_topic').rephrase_after_match, M(0, 2, 0, R));
  assert.deepEqual(intent('book_room').rephrase_after_match, M(1, 3, 0.3333, R));
});

test('roll-ups by taxonomy L0 and L1: micro pools the turns or sessions, macro is the mean of the intents', () => {
  const r = (path, metric) => m.rollups.find((x) => x.path === path && x.metric === metric);
  assert.deepEqual(r('desk', 'veto'), { path: 'desk', level: 'l0', metric: 'veto', micro: M(1, 8, 0.125, 'user turns ÷ user turns where a phrase of the intent matched'), macro: 0.1667 });
  assert.deepEqual(r('desk.help', 'veto').micro.value, 0);
  assert.equal(r('desk.info', 'veto').level, 'l1');
  assert.deepEqual(r('desk', 'escalation').micro, M(1, 5, 0.2, 'sessions ÷ sessions that entered the intent'));
  assert.equal(r('desk', 'escalation').macro, 0.1667);
  assert.deepEqual(r('desk', 'success').micro, M(2, 5, 0.4, 'sessions ÷ sessions that entered the intent'));
  assert.equal(r('desk', 'success').macro, 0.5);
  assert.equal(r('desk', 'rephrase_after_match').macro, 0.1111);
});

test('a switched outcome: another intent recognised inside the flow', () => {
  const t = sessions(hash)[1];
  t.turns.splice(3, 2,
    { ...t.turns[3], text: 'Can I book a room?' },
    { ...t.turns[4], text: 'Which topic do you need help with, tools or rooms?', contentKeys: ['ask.topic'] },
    { ...t.turns[3], index: 5, text: 'rooms' },
    { ...t.turns[4], index: 6, text: 'Thanks.', contentKeys: ['answer.topic', 'closing.done'] });
  t.turns.forEach((x, i) => { x.index = i; });
  const r = metrics({ lock, store: [{ batch: 'b1', transcript: t }], history: historyOf(lock) });
  assert.deepEqual(r.per_intent.find((x) => x.intent === 'ask_topic').outcomes, { sessions: 1, success: 0, failed: 0, switched: 1, dropped: 0 });
});

test('a metric with nothing to count has value null, never 0', () => {
  const r = metrics({ lock, store: [], history: historyOf(lock) });
  assert.deepEqual(r.metrics.containment, M(0, 0, null, 'sessions ÷ sessions'));
  assert.deepEqual(r.metrics.no_match, {});
});

test('a figure typed as a slot answer counts from the raw turn, noted at ingestion: filled, not a no-match (D-217, DECREED)', async () => {
  // The owner's choice (2026-12-01, "Keep safe facts first"): at the moment of reading, note whether each turn was
  // understood and which intent fired, then strip details. The store keeps <NUM> where the user typed 9; the counts
  // come from the facts noted on the raw turn in memory, so the slot counts as filled.
  const { ingest, storeEntries } = await import('../../scripts/lib/analytics.mjs');
  const { transcript } = await import('./lib.mjs');
  const l = deskLock();
  const slot = l.slots.find((s) => s.id === 'topic');
  delete slot.values;
  Object.assign(slot, { type: 'integer', validation: { minimum: 1, maximum: 10 } });
  const t = transcript('n1', lockHashOf(l), [
    ['u', 'I need help with a topic.'],
    ['a', 'Which topic do you need help with? Give its number.', { route: 'flow', keys: ['ask.topic'] }],
    ['u', '9'],
    ['a', 'Thanks. A person at the desk can help with that topic. Is there anything else I can help with?', { route: 'flow', keys: ['answer.topic', 'closing.done'] }],
  ]);
  const { batch } = ingest({ lock: l, history: historyOf(l), transcripts: [t], created: '2026-12-01' });
  assert.equal(batch.transcripts[0].turns[2].text, '<NUM>');
  assert.ok(!JSON.stringify(batch).includes('"9"'), 'the raw answer never reaches the batch');
  const noted = batch.observed[0].turns[2];
  assert.equal(noted.text, undefined);
  assert.deepEqual([noted.state, noted.noMatch, noted.slotFilled], ['pick_topic/ask', false, true]);
  const r = metrics({ lock: l, store: storeEntries(batch), history: historyOf(l) });
  assert.deepEqual(r.metrics.no_match['pick_topic/ask'], M(0, 1, 0, 'user turns ÷ user turns'));
  assert.deepEqual(r.per_intent.find((x) => x.intent === 'ask_topic').outcomes, { sessions: 1, success: 1, failed: 0, switched: 0, dropped: 0 });
});
