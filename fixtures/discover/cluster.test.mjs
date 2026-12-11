// cluster.test.mjs — deterministic clustering of no-match turns (SPEC 31.8 step 2; D-113; PLAN step 55).
//   - seeds are the routing recognisers' must-match corpora; a turn whose mean token-set Jaccard with an intent's
//     must-match sentences is at least 0.5 and higher than with any other intent is a near miss of that intent, with
//     the nearest taxonomy sibling named;
//   - the rest are grouped by average linkage on Jaccard distance, merging while the distance is at most 0.5; groups
//     of fewer than 3 turns are dropped; ids c1, c2, ... by size, then by the lexically smallest member;
//   - the same turns in any order give the same result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cluster } from '../../scripts/lib/discover.mjs';
import { storeEntries } from '../../scripts/lib/analytics.mjs';
import { discoverLock, storeBot } from './lib.mjs';

function fixture() {
  const { lock, batch } = storeBot();
  const turns = storeEntries(batch).flatMap((e) => e.observed.turns.filter((x) => x.role === 'user' && x.noMatch)
    .map((x) => ({ pointer: `${e.batch}/${e.transcript.id}#${x.i}`, text: e.transcript.turns[x.i].text, lang: x.lang })));
  return { lock, batch: batch.batch, turns };
}

test('the fixed store: three near misses and two new clusters; noise is dropped', () => {
  const { lock, batch, turns } = fixture();
  const p = (s) => `${batch}/${s}`;
  const r = cluster({ lock, turns });
  assert.deepEqual(r.nearMisses.map((n) => [n.intent, n.turn.pointer, n.jaccard, n.sibling]), [
    ['book_room', p('d1#1'), 0.6667, 'ask_topic'],
    ['book_room', p('d2#1'), 0.5278, 'ask_topic'],
    ['ask_topic', p('d3#1'), 0.5, 'book_room'],
  ]);
  assert.deepEqual(r.clusters.map((c) => [c.id, c.lang, c.turns.map((t) => t.pointer)]), [
    ['c1', 'en', [p('d3#3'), p('d2#3'), p('d1#3')]],
    ['c2', 'en', [p('d4#3'), p('d1#5'), p('d3#5')]],
  ]);
});

test('the same turns in another order give the same near misses and clusters', () => {
  const { lock, turns } = fixture();
  const a = cluster({ lock, turns });
  const b = cluster({ lock, turns: [...turns].reverse() });
  const c = cluster({ lock, turns: [...turns.slice(5), ...turns.slice(0, 5)] });
  assert.deepEqual(b, a);
  assert.deepEqual(c, a);
});

test('linkage stops at distance 0.5: a pair at exactly 0.5 merges, groups under 3 are dropped', () => {
  const lock = discoverLock();
  const T = (i, text) => ({ pointer: `b/x#${i}`, text, lang: 'en' });
  const three = cluster({ lock, turns: [T(1, 'alpha beta gamma'), T(2, 'alpha beta delta'), T(3, 'alpha beta omega')] });
  assert.deepEqual(three.clusters.map((c) => c.turns.length), [3]);
  const apart = cluster({ lock, turns: [T(1, 'alpha beta gamma'), T(2, 'alpha beta delta'), T(3, 'alpha zeta eta')] });
  assert.deepEqual(apart.clusters, []);
  assert.deepEqual(cluster({ lock, turns: [] }), { nearMisses: [], clusters: [] });
});

test('a turn equally near two intents is no near miss', () => {
  const lock = discoverLock();
  const topic = lock.intents.find((i) => i.id === 'ask_topic');
  topic.recogniser.corpus.must_match.en = ['Room booking please.'];
  const room = lock.intents.find((i) => i.id === 'book_room');
  room.recogniser.corpus.must_match.en = ['Room booking please.'];
  const r = cluster({ lock, turns: [{ pointer: 'b/x#1', text: 'room booking', lang: 'en' }] });
  assert.deepEqual(r.nearMisses, []);
});
