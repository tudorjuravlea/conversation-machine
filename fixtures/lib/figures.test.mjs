// figures.test.mjs — PLAN step 3: figure extraction, canonical forms, the licence and the label check
// (SPEC 13.4); links (SPEC 13.1 CM-GROUND-014).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { extractFigures, judgeFigures } from '../../scripts/lib/figures.mjs';
import { findLinks } from '../../scripts/lib/links.mjs';
import { esProfile } from './external-es.mjs';

const en = loadProfile('en');
const es = esProfile(); // the external es profile (PLAN step 41)
const figs = (text, profile = en, terms = []) => extractFigures(text, { profile, terms }).figures.map((f) => `${f.kind}:${f.canonical}`);

test('money in every accepted shape canonicalises to "<amount> <code>"', () => {
  assert.deepEqual(figs('It is 40.00 EUR.'), ['money:40.00 EUR']);
  assert.deepEqual(figs('It is €40.'), ['money:40.00 EUR']);
  assert.deepEqual(figs('Son 40,00 € al mes.', es), ['money:40.00 EUR']);
  assert.deepEqual(figs('Total 1.234,50 EUR.', es), ['money:1234.50 EUR']);
  assert.deepEqual(figs('It is 40 euros.'), ['money:40.00 EUR']);
  assert.deepEqual(figs('EUR 25 a month.'), ['money:25.00 EUR']);
});

test('times, dates, durations and percents', () => {
  assert.deepEqual(figs('We open at 10:00.'), ['time:10:00']);
  assert.deepEqual(figs('Come at 6pm.'), ['time:18:00']);
  assert.deepEqual(figs('Abrimos a las 10h.', es), ['time:10:00']);
  assert.deepEqual(figs('The next one is on 14 de marzo.', es), ['date:--03-14']);
  assert.deepEqual(figs('Sat 14 Mar, 10:00'), ['date:--03-14', 'time:10:00']);
  assert.deepEqual(figs('It lasts 90 minutes.'), ['duration:90 min']);
  assert.deepEqual(figs('Cancel 24 hours before.'), ['duration:1440 min']);
  assert.deepEqual(figs('A 15% discount.'), ['percent:15%']);
  assert.deepEqual(figs('On 2026-03-14.'), ['date:2026-03-14']);
});

test('digits from other scripts and digits split by zero-width spaces are found', () => {
  assert.deepEqual(figs('It is ４０ EUR.'), ['money:40.00 EUR']);
  assert.deepEqual(figs('It is ٤٠ EUR.'), ['money:40.00 EUR']);
  assert.deepEqual(figs('It is 4\u200b0 EUR.'), ['money:40.00 EUR']);
});

test('number words: "thirty-five euros" and "treinta y cinco euros" are money', () => {
  assert.deepEqual(figs('It is thirty-five euros.'), ['money:35.00 EUR']);
  assert.deepEqual(figs('Son treinta y cinco euros.', es), ['money:35.00 EUR']);
  assert.deepEqual(figs('the fourteenth of March'), ['date:--03-14']);
});

test('no figure in "closed shoes", a listed term "3D printer", a line-start "1." or "Which one works?"', () => {
  assert.deepEqual(figs('Wear closed shoes.'), []);
  assert.deepEqual(figs('Use the 3D printer after the induction.', en, ['3D printer']), []);
  assert.deepEqual(figs('1. Bring closed shoes.\n2. Arrive early.'), []);
  assert.deepEqual(figs('Which one works?'), []);
  assert.deepEqual(figs('Use the 3D printer.'), ['number:3']);
});

const LICENSED = [
  { kind: 'money', canonical: '40.00 EUR', value: '40', labels: ['membership', 'full', 'month'] },
  { kind: 'money', canonical: '12.00 EUR', value: '12', labels: ['day pass'] },
];
const judge = (text, extra = {}) => judgeFigures(text, { profile: en, terms: [], licensed: LICENSED, labelIndex: LICENSED, declaredKinds: new Set(['money', 'number', 'date', 'time', 'duration']), userFigures: [], ...extra });

test('the label check fires on "Full membership is 12.00 EUR a month" and not on "A day pass costs 12.00 EUR"', () => {
  const bad = judge('Full membership is 12.00 EUR a month.');
  assert.equal(bad.unlicensed.length, 0);
  assert.equal(bad.mislabelled.length, 1);
  const good = judge('A day pass costs 12.00 EUR.');
  assert.equal(good.unlicensed.length + good.mislabelled.length, 0);
});

test('an unlicensed price is caught; a bare number is licensed only with a label in its sentence', () => {
  assert.equal(judge('Full membership is 35 EUR a month.').unlicensed.length, 1);
  assert.equal(judge('People over 40 are welcome.').unlicensed.length, 1);
  assert.equal(judge('Full membership is 40 a month.').unlicensed.length, 0);
});

test('a user-typed "30 a month" does not license money or numbers the bot holds data for', () => {
  const user = extractFigures('Is it 30 a month?', { profile: en, terms: [] }).figures;
  assert.equal(judge('Yes, 30 a month.', { userFigures: user }).unlicensed.length, 1);
  assert.equal(judge('Yes, 30 EUR.', { userFigures: user }).unlicensed.length, 1);
  assert.equal(judge('Yes, 30 a month.', { userFigures: user, declaredKinds: new Set(['money']) }).unlicensed.length, 0);
});

test('links: URLs, bare and obfuscated domains and e-mails are found', () => {
  const kinds = (t, p = en) => findLinks(t, p).map((l) => `${l.kind}:${l.value}`);
  assert.deepEqual(kinds('See https://Makerspace.example.org/inductions/.'), ['url:https://makerspace.example.org/inductions']);
  assert.deepEqual(kinds('Book at makerspace-booking.example.net today.'), ['domain:makerspace-booking.example.net']);
  assert.deepEqual(kinds('Write to makerspace dot example dot net.'), ['domain:makerspace.example.net']);
  assert.deepEqual(kinds('Try name[.]org now.'), ['domain:name.org']);
  assert.deepEqual(kinds('Mail desk@example.org or desk at example dot org.'), ['email:desk@example.org', 'email:desk@example.org']);
  assert.deepEqual(kinds('Escribe a desk arroba example punto org.', es), ['email:desk@example.org']);
  assert.deepEqual(kinds('Bring gloves, e.g. leather ones.'), []);
});

test('a profile with empty lists (no hour suffix, no meridiem) never turns a bare number into a time (F-014)', () => {
  const bare = { ...structuredClone(en), hourSuffix: [], meridiem: {}, dayMonthJoiners: [], percentWords: [] };
  assert.deepEqual(figs('It takes 6 weeks.', bare), ['duration:42 d']);
  assert.deepEqual(figs('Between 5 and 8 people.', bare), ['number:5', 'number:8']);
  assert.deepEqual(figs('We open at 18:30.', bare), ['time:18:30']);
});
