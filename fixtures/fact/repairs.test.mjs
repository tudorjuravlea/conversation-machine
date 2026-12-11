// repairs.test.mjs — PLAN step 52: the self-repair detector (SPEC 31.1 A2, SR-1; D-103), scripts/lib/repairs.mjs.
//
//   - every repair case of the built-in en corpus is a repair for the detector, and every non-repair case is none (the
//     detector agrees with the list layer of `cm profile-check`, D-138, on the cases both judge);
//   - a repair names the earlier and later figure (kind, canonical, text as written, offsets) and its marker;
//   - a predicate between the figures makes it ambiguous; strike-through is a repair with no marker; a negated earlier
//     figure, a range, an alternative, two kinds and a long gap are not repairs;
//   - `lang` may be a profile object; a language without a corrections list finds nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepairs, markRepairs } from '../../scripts/lib/repairs.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const corpus = JSON.parse(readFileSync(join(ROOT, 'scripts', 'lib', 'profiles', 'en.corpus.json'), 'utf8'));

test('every en corpus repair case is a repair and every non-repair case is none', () => {
  const cases = corpus.markers.repairs;
  assert.ok(cases.length >= 30);
  for (const c of cases) {
    const got = findRepairs(c.text, 'en');
    assert.equal(got.length > 0 ? 'repair' : 'none', c.expect, `${c.text}: ${JSON.stringify(got)}`);
  }
});

test('"20.00 EUR, no, 25.00 EUR": the earlier and later figure, their text, offsets and the marker', () => {
  const text = 'It costs 20.00 EUR, no, 25.00 EUR.';
  const [r, ...rest] = findRepairs(text, 'en');
  assert.equal(rest.length, 0);
  assert.equal(r.earlier.kind, 'money');
  assert.equal(r.earlier.canonical, '20.00 EUR');
  assert.equal(r.later.canonical, '25.00 EUR');
  assert.equal(text.slice(r.earlier.start, r.earlier.end), '20.00 EUR');
  assert.equal(r.earlier.text, '20.00 EUR');
  assert.equal(text.slice(r.later.start, r.later.end), '25.00 EUR');
  assert.equal(r.marker, 'no');
  assert.equal(r.ambiguous, false);
});

test('a predicate between the figures makes the repair ambiguous', () => {
  const [r] = findRepairs('The fee is 20 EUR, sorry, the deposit is 25 EUR.', 'en');
  assert.equal(r.ambiguous, true);
  assert.equal(r.marker, 'sorry');
  const [s] = findRepairs('The workshop fee is 15.00 EUR, sorry, the deposit is 30.00 EUR.', 'en');
  assert.equal(s.ambiguous, true);
  assert.equal(findRepairs('Open at 9:00, sorry, 9:30.', 'en')[0].ambiguous, false);
});

test('strike-through is a repair with no marker needed', () => {
  const text = 'Membership: ~~20.00 EUR~~ 25.00 EUR a month.';
  const [r] = findRepairs(text, 'en');
  assert.ok(r, 'no repair found');
  assert.equal(r.earlier.canonical, '20.00 EUR');
  assert.equal(r.later.canonical, '25.00 EUR');
  assert.equal(r.marker, '~~');
  assert.equal(text.slice(r.earlier.start, r.earlier.end), '20.00 EUR');
  assert.deepEqual(findRepairs('Membership: ~~20.00 EUR~~ and then a long list of words before 25.00 EUR.', 'en'), []);
  assert.deepEqual(findRepairs('Membership: ~~old prices~~ 25.00 EUR.', 'en'), []);
});

test('not a repair: ranges, alternatives, two kinds, distance, a negated earlier figure', () => {
  for (const t of [
    'The induction takes 20 to 25 minutes.',
    'It costs 20.00 EUR to 25.00 EUR.',
    'Open 9:00–17:00.',
    'It costs 20 EUR or 25 EUR.',
    'The fee is 20 EUR rather than 25 EUR.',
    'It opens at 10:00, sorry, the fee is 25 EUR.',
    'It costs 20 EUR, no booking needed, and the deposit is 25 EUR.',
    'There is no 20.00 EUR fee, sorry, 25.00 EUR at the door.',
    'Not 20.00 EUR, sorry, 25.00 EUR.',
  ]) assert.deepEqual(findRepairs(t, 'en'), [], t);
  assert.equal(findRepairs('The fee is 20 EUR, or rather 25 EUR.', 'en').length, 1, '"or" followed by a correction marker is a repair');
});

test('the gap holds at most 4 word tokens, the marker included', () => {
  assert.equal(findRepairs('It costs 20.00 EUR, sorry, from now on 25.00 EUR.', 'en').length, 1, '4 tokens');
  assert.deepEqual(findRepairs('It costs 20.00 EUR, sorry, as of this week 25.00 EUR.', 'en'), [], '5 tokens');
  assert.equal(findRepairs('Membership: ~~20.00 EUR~~ from now on, 25.00 EUR.', 'en').length, 1, 'strike-through, 3 tokens');
  assert.deepEqual(findRepairs('Membership: ~~20.00 EUR~~ as of this week then 25.00 EUR.', 'en'), [], 'strike-through, 5 tokens');
});

test('a chain: the later figure of one repair can be corrected again', () => {
  const rs = findRepairs("It's 15 EUR, actually 12 EUR, no, 13 EUR.", 'en');
  assert.deepEqual(rs.map((r) => [r.earlier.canonical, r.later.canonical]), [['15.00 EUR', '12.00 EUR'], ['12.00 EUR', '13.00 EUR']]);
});

test('lang may be a profile object; a language without corrections finds nothing', () => {
  const en = loadProfile('en');
  assert.equal(findRepairs('It costs 20.00 EUR, no, 25.00 EUR.', en).length, 1);
  const bare = { ...en, markers: { ...en.markers, corrections: [] } };
  assert.deepEqual(findRepairs('It costs 20.00 EUR, no, 25.00 EUR.', bare), []);
  assert.equal(findRepairs('~~20.00 EUR~~ 25.00 EUR', bare).length, 1, 'strike-through needs no list');
  assert.deepEqual(findRepairs('It costs 20.00 EUR, no, 25.00 EUR.', 'zz'), []);
});

test('markRepairs: each figure of a text with repaired: true on the earlier figure of an unambiguous repair', () => {
  const figs = markRepairs('It costs 20.00 EUR, no, 25.00 EUR. The fee is 15 EUR, sorry, the deposit is 30 EUR.', 'en');
  assert.deepEqual(figs.map((f) => [f.kind, f.canonical, Boolean(f.repaired)]), [
    ['money', '20.00 EUR', true], ['money', '25.00 EUR', false], ['money', '15.00 EUR', false], ['money', '30.00 EUR', false],
  ]);
});
