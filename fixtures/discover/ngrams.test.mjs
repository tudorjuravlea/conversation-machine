// ngrams.test.mjs — the no-match n-grams of discovery (SPEC 31.8 step 1; D-212's contract; PLAN step 55).
//   - called exactly as analytics calls it: ngrams({ turns: [{ pointer, text, lang }], lang, stopWords }) -> { 1, 2, 3 },
//     each gram { gram, count, samples } with samples the store pointers given (at most 5);
//   - the match fold (case, diacritics), the language's stop words removed before the grams are formed;
//   - a gram counts no-match user turns (once per turn), sorted by count then by code unit, top 50 each;
//   - typed placeholders stay one token, written as typed (<NUM>);
//   - only turns of the asked language count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ngrams } from '../../scripts/lib/discover.mjs';
import { stopWords } from '../../scripts/lib/markers.mjs';

const T = (i, text, lang = 'en') => ({ pointer: `b/s#${i}`, text, lang });

test('the shape D-212 relies on: { 1, 2, 3 }, each gram { gram, count, samples }', () => {
  const g = ngrams({ turns: [T(1, 'bike parking'), T(2, 'Is there bike parking?')], lang: 'en', stopWords: stopWords('en') });
  assert.deepEqual(Object.keys(g).sort(), ['1', '2', '3']);
  assert.deepEqual(g[2], [{ gram: 'bike parking', count: 2, samples: ['b/s#1', 'b/s#2'] }]);
  assert.deepEqual(g[1], [{ gram: 'bike', count: 2, samples: ['b/s#1', 'b/s#2'] }, { gram: 'parking', count: 2, samples: ['b/s#1', 'b/s#2'] }]);
  assert.deepEqual(g[3], []);
  assert.deepEqual(ngrams(), { 1: [], 2: [], 3: [] });
});

test('match fold and stop words: case and accents folded, stop words gone before grams are formed', () => {
  const g = ngrams({ turns: [T(1, 'The CAFÉ is closed'), T(2, 'cafe closed?')], lang: 'en', stopWords: stopWords('en') });
  assert.deepEqual(g[2].map((x) => [x.gram, x.count]), [['cafe closed', 2]]);
  assert.deepEqual(g[1].map((x) => x.gram), ['cafe', 'closed']);
});

test('a gram counts turns, not occurrences; sorted by count, then by code unit; placeholders kept as typed', () => {
  const g = ngrams({ turns: [T(1, 'keys keys keys'), T(2, 'I lost <NUM> keys.'), T(3, 'lost keys')], lang: 'en', stopWords: stopWords('en') });
  assert.deepEqual(g[1].map((x) => [x.gram, x.count]), [['keys', 3], ['lost', 2], ['<NUM>', 1]]);
  assert.deepEqual(g[2].map((x) => [x.gram, x.count]), [['keys keys', 1], ['lost <NUM>', 1], ['lost keys', 1], ['<NUM> keys', 1]].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  assert.deepEqual(g[3].map((x) => x.gram), ['keys keys keys', 'lost <NUM> keys']);
});

test('top 50 per length and at most 5 samples per gram', () => {
  const turns = [];
  for (let i = 0; i < 60; i++) turns.push(T(i, `word${String(i).padStart(2, '0')}`));
  for (let i = 60; i < 67; i++) turns.push(T(i, 'often'));
  const g = ngrams({ turns, lang: 'en', stopWords: [] });
  assert.equal(g[1].length, 50);
  assert.deepEqual(g[1][0], { gram: 'often', count: 7, samples: ['b/s#60', 'b/s#61', 'b/s#62', 'b/s#63', 'b/s#64'] });
  assert.equal(g[1][1].gram, 'word00');
  assert.equal(g[1][49].gram, 'word48');
});

test('only the turns of the language asked for count', () => {
  const g = ngrams({ turns: [T(1, 'bike parking'), T(2, 'bike parking', 'xx')], lang: 'en', stopWords: [] });
  assert.equal(g[2][0].count, 1);
});

test('a gram never crosses a sentence boundary', () => {
  const g = ngrams({ turns: [T(1, 'Bike parking. Lost keys.')], lang: 'en', stopWords: stopWords('en') });
  assert.deepEqual(g[2].map((x) => x.gram), ['bike parking', 'lost keys']);
  assert.deepEqual(g[3], []);
});
