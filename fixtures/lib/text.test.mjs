// text.test.mjs — PLAN step 3: folds, Unicode word boundaries, sentences, questions, words, scripts
// (SPEC 13.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProfile, matchFold, displayFold, containsPhrase, sentences, countQuestions, lastIsQuestion, countWords, scriptViolations } from '../../scripts/lib/text.mjs';
import { esProfile } from './external-es.mjs';

const en = loadProfile('en');
// es is the external profile of fixtures/profiles/external-es (PLAN step 41: en is the only built-in).
const es = esProfile();
const EN_FOLDS = [{ id: 'dash', find: ['—', '–'], replace: ', ' }, { id: 'exclaim', find: ['!'], replace: '.' }];

test('en is the only built-in profile; es is not built in', () => {
  assert.ok(en && es);
  assert.equal(loadProfile('es'), null);
  assert.equal(loadProfile('el'), null);
});

test('match fold: NFKC, case, diacritics, zero-width removed', () => {
  assert.equal(matchFold('Inducción'), 'induccion');
  assert.equal(matchFold('ＢＯＯＫ'), 'book');
  assert.equal(matchFold('bo\u200bok'), 'book');
});

test('"inducción" and "induccion" match the same phrase; "ab" does not match inside "cabin"', () => {
  assert.ok(containsPhrase('Quiero reservar una induccion', 'reservar una inducción'));
  assert.ok(containsPhrase('Quiero reservar una inducción', 'reservar una induccion'));
  assert.ok(!containsPhrase('the cabin is warm', 'ab'));
  assert.ok(containsPhrase('ab, then', 'ab'));
});

test('display fold applies folds in order, collapses whitespace and removes a space before punctuation', () => {
  assert.equal(displayFold('a — b', EN_FOLDS), 'a, b');
  assert.equal(displayFold('Great!  See you .', EN_FOLDS), 'Great. See you.');
});

test('"40.00 EUR", "desk@example.org" and "e.g." do not split sentences', () => {
  assert.equal(sentences('It costs 40.00 EUR per month. Write to desk@example.org for help.', en).length, 2);
  assert.equal(sentences('Bring things, e.g. gloves. Then come in.', en).length, 2);
  assert.equal(sentences('Cuesta 40,00 EUR al mes. Escribe a desk@example.org si quieres.', es).length, 2);
});

test('questions: "¿Cuánto cuesta?" is one question; the last sentence decides question-last', () => {
  assert.equal(countQuestions('¿Cuánto cuesta?', es), 1);
  assert.equal(countQuestions('Which one works? Do you prefer mornings?', en), 2);
  assert.ok(!lastIsQuestion('Which day works for you? We open Tuesday to Sunday.', en));
  assert.ok(lastIsQuestion('We open Tuesday to Sunday. Which day works for you?', en));
  assert.equal(countQuestions('You can ask "how long is it?" at any time.', en), 0);
});

test('words: a figure, a URL and an e-mail each count as one word', () => {
  assert.equal(countWords('It costs 40.00 EUR per month.', en), 5);
  assert.equal(countWords('Write to desk@example.org today.', en), 4);
});

test('mixed-script "реrson" is caught by the script check; Latin with accents is not', () => {
  assert.ok(scriptViolations('I am a реrson', en).length > 0);
  assert.equal(scriptViolations('Inducción de seguridad, 90 minutos.', es).length, 0);
  assert.ok(scriptViolations('It costs ٤٠ EUR', en).length > 0);
});
