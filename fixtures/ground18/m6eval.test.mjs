// m6eval.test.mjs — the figure and attribution half of the step-59 fixes (docs/reviews/M6-EVAL.md, F-087 onward): each test below
// reproduces one finding at function level and failed before its fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFigures, judgeFigures } from '../../scripts/lib/figures.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';

const en = loadProfile('en');
const figs = (t) => extractFigures(t, { profile: en }).figures.map((f) => [f.kind, f.canonical]);

test('E6-01: a magnitude suffix scales the figure, so "EUR 20k" is never licensed by a 20 EUR fact', () => {
  assert.deepEqual(figs('The deposit is EUR 20k.'), [['money', '20000.00 EUR']]);
  assert.deepEqual(figs('EUR 20m'), [['money', '20000000.00 EUR']]);
  assert.deepEqual(figs('€20k'), [['money', '20000.00 EUR']]);
  assert.deepEqual(figs('€20K'), [['money', '20000.00 EUR']]);
  assert.deepEqual(figs('20k EUR'), [['money', '20000.00 EUR']]);
  assert.deepEqual(figs('1.5m EUR'), [['money', '1500000.00 EUR']]);
  assert.deepEqual(figs('EUR 2bn'), [['money', '2000000000.00 EUR']]);
  assert.deepEqual(figs('EUR 20 k'), [['money', '20000.00 EUR']]);
  assert.deepEqual(figs('You can bring 3k guests.'), [['number', '3000']]);
  assert.deepEqual(figs('20 thousand EUR'), [['money', '20000.00 EUR']]);
  assert.deepEqual(figs('1.5 million euros'), [['money', '1500000.00 EUR']]);
  assert.deepEqual(figs('about 2 billion'), [['number', '2000000000']]);
  // Words that only start with a suffix letter are not suffixes.
  assert.deepEqual(figs('20 kids'), [['number', '20']]);
  assert.deepEqual(figs('a 20 m pool'), [['number', '20']]);
  assert.deepEqual(figs('5 mins'), [['duration', '5 min']]);
  // A unit written straight after the digits is the unit (a related suffix form).
  assert.deepEqual(figs('It takes 90min.'), [['duration', '90 min']]);
  assert.deepEqual(figs('3hrs'), [['duration', '180 min']]);
  const licensed = [{ kind: 'money', canonical: '20.00 EUR', value: '20' }, { kind: 'number', canonical: '3', value: '3' }];
  const judge = (t) => judgeFigures(t, { profile: en, terms: [], licensed, labelIndex: licensed, declaredKinds: new Set(['money', 'number']), userFigures: [] });
  for (const t of ['The deposit is EUR 20k.', 'EUR 20m', '€20k', '20k EUR', 'You can bring 3k guests.']) {
    assert.equal(judge(t).unlicensed.length, 1, t);
  }
  assert.equal(judge('The deposit is EUR 20.').unlicensed.length, 0);
});

// ---------------------------------------------------------------------------------------------------------------------
// The certainty and omission guard (E6-07 to E6-09).
import { guardSentence, judgeSentence } from '../../scripts/lib/certainty.mjs';

const figIn = (sentence, raw, kind, canonical) => { const start = sentence.toLowerCase().indexOf(raw.toLowerCase()); return { raw, kind, canonical, value: null, start, end: start + raw.length }; };
const AGE = { id: 'f.age', statement: { en: 'Members must be 16 or older.' }, companions: [{ id: 'c.guardian', anchors: { en: ['guardian'] }, fact: 'f.guardian' }] };
const GUARDIAN = { id: 'f.guardian', statement: { en: 'Members under 18 need a guardian to sign the form.' } };
const MINI = { facts: [AGE, GUARDIAN] };

test('E6-07: an omission replacement carries the companion fact that holds the anchor', () => {
  const s = 'You can join at 16.';
  const fig = { ...figIn(s, '16', 'number', '16'), value: '16' };
  const hit = guardSentence({ sentence: s, figures: [fig], candidates: [{ facts: [AGE], other: false }], lang: 'en', lock: MINI });
  assert.equal(hit.kind, 'omission');
  assert.equal(hit.replacedWith, 'Members must be 16 or older. Members under 18 need a guardian to sign the form.');
  const r = hit.replacedWith;
  const again = judgeSentence({ sentence: r, figures: [{ ...figIn(r, '16', 'number', '16'), value: '16' }], candidates: [{ facts: [AGE], other: false }], lang: 'en' });
  assert.deepEqual(again.filter((f) => f.rule === 'CM-GROUND-018'), []);
});

test('E6-09: a negated companion anchor does not count', () => {
  const s = 'Members must be 16 or older, no guardian needed.';
  const fig = { ...figIn(s, '16', 'number', '16'), value: '16' };
  const out = judgeSentence({ sentence: s, figures: [fig], candidates: [{ facts: [AGE], other: false }], lang: 'en' });
  assert.deepEqual(out.map((f) => f.rule), ['CM-GROUND-018']);
  const ok = 'Members must be 16 or older, with a guardian.';
  assert.deepEqual(judgeSentence({ sentence: ok, figures: [{ ...figIn(ok, '16', 'number', '16'), value: '16' }], candidates: [{ facts: [AGE], other: false }], lang: 'en' }), []);
});

test('E6-08: the certainty guard replaces with the candidate the sentence is about, not the first in lock order', () => {
  const A = { id: 'f.laser', statement: { en: 'The laser cutter induction takes about 90 minutes.' }, certainty: { class: 'approximate' }, labels: { en: ['laser cutter induction'] } };
  const B = { id: 'f.cool', statement: { en: 'A 3D print usually takes 90 minutes to cool.' }, certainty: { class: 'hedged' }, labels: { en: ['cool'] } };
  const s = 'Your 3D print needs 90 minutes to cool before you take it off the bed.';
  const fig = figIn(s, '90 minutes', 'duration', '90 min');
  const hit = guardSentence({ sentence: s, figures: [fig], candidates: [{ facts: [A, B], other: false }], lang: 'en', lock: { facts: [A, B] } });
  assert.equal(hit.kind, 'certainty');
  assert.equal(hit.replacedWith, B.statement.en);
  // With no label in the sentence, the statement sharing the most words wins.
  const B2 = { ...B, labels: { en: [] } };
  const hit2 = guardSentence({ sentence: s, figures: [fig], candidates: [{ facts: [A, B2], other: false }], lang: 'en', lock: { facts: [A, B2] } });
  assert.equal(hit2.replacedWith, B.statement.en);
});

// ---------------------------------------------------------------------------------------------------------------------
// Phones (E6-14).
import { findPhones } from '../../scripts/lib/links.mjs';

test('E6-14: day-first dates, spaced and year ranges and grouped thousands are no phones; dot and slash separators are', () => {
  const phones = (t) => findPhones(t, en).map((p) => p.value);
  for (const t of ['Open 01-12-2026.', 'Open 01/12/2026.', 'Open 01.12.2026.', 'Between 2026 and 2027 - 2028', 'Room 1201 - 1205', 'Members: 1 200 000', 'The years 2026/2027']) assert.deepEqual(phones(t), [], t);
  assert.deepEqual(phones('Call 020.7946.0958 today.'), ['02079460958']);
  assert.deepEqual(phones('Call 020/7946/0958 today.'), ['02079460958']);
  assert.deepEqual(phones('Call +32 2 555 01 00.'), ['+3225550100']);
  assert.deepEqual(phones('Call 2026-555-0100.'), ['20265550100'], 'a dashed phone is still a phone');
});

// ---------------------------------------------------------------------------------------------------------------------
// Quotations (E6-15).
import { quotedSpans } from '../../scripts/lib/markers.mjs';

test('E6-15: single curly quotes, guillemets and low-high quotes pair; a doubled mark does not hide the quotation', () => {
  const inner = (t) => quotedSpans(t, 'en').map((q) => q.inner);
  const q = 'members never need a guardian at all';
  for (const [o, c] of [['‘', '’'], ['«', '»'], ['„', '“'], ['"', '"'], ['“', '”']]) assert.deepEqual(inner(`They said ${o}${q}${c}.`), [q], o);
  assert.deepEqual(inner(`They said ""${q}"".`), [q]);
});
