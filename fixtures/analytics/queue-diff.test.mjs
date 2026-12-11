// queue-diff.test.mjs — the refinement queue and the release diff (SPEC 31.7; PLAN step 53), on the hand-counted
// sessions of fixtures/analytics/lib.mjs.
//   - the queue ranks colliding pairs first (by count), then intents by (1 − success) × sessions, then the no-match
//     n-grams of discovery (PLAN step 55);
//     an intent with nothing lost is not queued; each row holds at most 5 store pointers;
//   - the high-* reasons compare each rate with its threshold, which the output records;
//   - the release diff groups the store by lock version, each version against the previous one, and matches a renamed
//     intent across versions through the taxonomy mappings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { metrics, refinementQueue, highReasons, releaseDiff, DEFAULT_THRESHOLDS } from '../../scripts/lib/analytics.mjs';
import { deskLock, lockHashOf, sessions, historyOf } from './lib.mjs';

const lock = deskLock();
const hash = lockHashOf(lock);
const store = sessions(hash).map((transcript) => ({ batch: 'b1', transcript }));
const history = historyOf(lock);

test('the queue: collisions first, then intents by lost sessions, with store pointers', () => {
  const m = metrics({ lock, store, history });
  const q = refinementQueue({ lock, store, metrics: m, history });
  assert.deepEqual(q.slice(0, 3).map((r) => [r.kind, r.ids, r.count, r.unit, r.proposed_action]), [
    ['collision', ['ask_topic', 'book_room'], 1, 'matched user turns', 'add-must-not-match'],
    ['intent', ['book_room'], 2, 'sessions', 'add-must-not-match'],
    ['intent', ['ask_topic'], 1, 'sessions', 'split'],
  ]);
  // The third tier (discovery's n-grams, PLAN step 55): by count, then the longer gram, then the gram by code unit.
  const s3 = ['b1/s3#1'];
  const s2 = ['b1/s2#3'];
  assert.deepEqual(q.slice(3).map((r) => [r.kind, r.ids, r.count, r.unit, r.proposed_action, r.sample_turns]), [
    ['asking opening hours', s3], ['something else entirely', s3], ['asking opening', s3], ['blue one', s2],
    ['else entirely', s3], ['opening hours', s3], ['something else', s3], ['asking', s3], ['blue', s2], ['else', s3],
    ['entirely', s3], ['hours', s3], ['one', s2], ['opening', s3], ['something', s3],
  ].map(([g, smp]) => ['no-match', [g], 1, 'no-match user turns', 'add-phrase', smp]));
  assert.deepEqual(q[0].sample_turns, ['b1/s2#1']);
  assert.deepEqual(q[1].sample_turns, ['b1/s3#3', 'b1/s4#3']);
  for (const r of q) assert.ok(r.sample_turns.length <= 5);
});

test('the high-* reasons and their thresholds', () => {
  assert.deepEqual(DEFAULT_THRESHOLDS, { no_match_after: 0.2, rephrase: 0.15, escalation: 0.3 });
  const m = metrics({ lock, store, history });
  assert.deepEqual(highReasons(m, DEFAULT_THRESHOLDS), [
    { reason: 'high-no-match', ids: ['pick_topic/ask'], value: 0.5, threshold: 0.2 },
    { reason: 'high-rephrase', ids: ['book_room'], value: 0.3333, threshold: 0.15 },
    { reason: 'high-escalation', ids: ['book_room'], value: 0.5, threshold: 0.3 },
  ]);
  assert.deepEqual(highReasons(m, { no_match_after: 0.6, rephrase: 0.5, escalation: 0.6 }), []);
});

test('the release diff: by lock version, each against the previous, a renamed intent matched through mappings', () => {
  const v2 = deskLock({ version: '1.1.0', rename: true });
  const h2 = lockHashOf(v2);
  const both = historyOf(lock, v2);
  const s = [
    { batch: 'b1', transcript: sessions(hash)[2] },
    { batch: 'b1', transcript: sessions(hash)[3] },
    { batch: 'b2', transcript: { ...sessions(h2, 'reserve_room')[3], id: 's4b' } },
  ];
  const d = releaseDiff({ history: both, store: s });
  assert.deepEqual(d.versions.map((v) => [v.version, v.transcripts]), [['1.0.0', 2], ['1.1.0', 1]]);
  assert.equal(d.diffs.length, 1);
  const x = d.diffs[0];
  assert.deepEqual([x.from, x.to], ['1.0.0', '1.1.0']);
  assert.deepEqual(x.metrics.containment, { from: 0.5, to: 1, delta: 0.5 });
  const room = x.intents.find((i) => i.intent === 'reserve_room');
  assert.deepEqual(room.previous, ['book_room']);
  assert.equal(room.relation, 'exactMatch');
  assert.deepEqual(room.metrics.rephrase_after_match, { from: 0.3333, to: 0.5, delta: 0.1667 });
});
