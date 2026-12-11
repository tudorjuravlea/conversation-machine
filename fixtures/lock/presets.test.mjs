// presets.test.mjs — PLAN step 62 (lock schema 1.7.0, D-310; SPEC 6.4.28): G0 on demo time presets. The clean base is
// fixtures/bases/presets (fixtures/bases/presets.build.mjs); each test plants one fault in a copy of its lock and pins the
// one rule that fires, at its pointer. The manifest rows CM-LOCK-047* (fixtures/lock/build.mjs) plant the same faults for
// cm negatives. The replay, G2 and coverage side is fixtures/transcript/presets.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { changeClass } from '../../scripts/lib/change-class.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'presets');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));

function g0(edit) {
  const dir = tempDir('cm-presets-');
  copyTree(BASE, dir);
  const l = structuredClone(LOCK);
  edit(l);
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings.filter((f) => f.level === 'ERROR');
}
const only = (fs, rule, pointer) => {
  assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));
  if (pointer) assert.equal(fs[0].pointer, pointer);
  return fs;
};
const pi = (l, id) => l.demo_presets.findIndex((p) => p.id === id);
const preset = (l, id) => l.demo_presets[pi(l, id)];
const A = pi(LOCK, 'after_signup');
const T = pi(LOCK, 'today');

test('the presets base is G0-clean, and its lock declares two presets, one of them the reset', () => {
  assert.deepEqual(g0(() => {}).map((f) => [f.rule, f.pointer, f.detail]), []);
  assert.deepEqual(LOCK.demo_presets.map((p) => [p.id, p.date, p.switches]), [['after_signup', '2027-01-15', { bookings_open: false, season: 'break' }], ['today', null, {}]]);
});

test('CM-LOCK-047: an enum switch set to a value it does not declare', () => {
  const fs = only(g0((l) => { preset(l, 'after_signup').switches.season = 'winter'; }), 'CM-LOCK-047', `/demo_presets/${A}/switches/season`);
  assert.match(fs[0].detail, /"winter", which is not a value it declares \(term, break\)/);
  assert.ok(fs[0].fix.text);
});
test('CM-LOCK-047: a boolean switch set to a string', () => only(g0((l) => { preset(l, 'after_signup').switches.bookings_open = 'no'; }), 'CM-LOCK-047', `/demo_presets/${A}/switches/bookings_open`));
test('CM-LOCK-047: a switch the lock does not declare', () => only(g0((l) => { preset(l, 'after_signup').switches.weather = 'sunny'; }), 'CM-LOCK-047', `/demo_presets/${A}/switches/weather`));
test('CM-LOCK-047: a confirmation line that is not kind confirm', () => only(g0((l) => { l.approved_content.find((c) => c.key === 'preset.today').kind = 'answer'; }), 'CM-LOCK-047', `/demo_presets/${T}/content_ref`));
test('CM-LOCK-047: a second reset preset', () => {
  const fs = only(g0((l) => {
    l.demo_presets.push({ ...structuredClone(preset(l, 'today')), id: 'restart', recogniser: { phrases: { en: ['start again from now'] },
      corpus: { must_match: { en: ['Start again from now.', 'Please start again from now.', 'Can we start again from now?'] }, must_not_match: { en: ['Back to today, please.', 'Is the wood workshop open?', 'Pretend the sign-up has closed.'] } } } });
  }), 'CM-LOCK-047', `/demo_presets/${LOCK.demo_presets.length}`);
  assert.match(fs[0].detail, /second reset .* preset today is the reset already/);
});
test('CM-LOCK-047: a must-match sentence that fires another preset', () => {
  const fs = only(g0((l) => { preset(l, 'after_signup').recogniser.corpus.must_match.en.push('Pretend the sign-up has closed and then go back to today.'); }), 'CM-LOCK-047', `/demo_presets/${A}/recogniser/corpus/must_match/en/3`);
  assert.match(fs[0].detail, /fires preset after_signup and preset today/);
});
test('CM-LOCK-047: a must-match sentence that fires a crisis trigger', () => {
  const fs = only(g0((l) => { preset(l, 'after_signup').recogniser.corpus.must_match.en.push('Pretend the sign-up has closed, someone is hurt.'); }), 'CM-LOCK-047', `/demo_presets/${A}/recogniser/corpus/must_match/en/3`);
  assert.match(fs[0].detail, /crisis trigger crisis, which wins/);
});

test('the shared rules judge a preset as every other entry: ids, references, corpora, languages and dates', () => {
  only(g0((l) => { preset(l, 'after_signup').id = 'today'; }), 'CM-LOCK-009', `/demo_presets/${T}/id`);
  only(g0((l) => { preset(l, 'today').content_ref = 'preset.none'; }), 'CM-LOCK-004', `/demo_presets/${T}/content_ref`);
  only(g0((l) => { preset(l, 'today').recogniser.corpus.must_not_match.en.push('Take me back to today.'); }), 'CM-LOCK-007', `/demo_presets/${T}/recogniser/corpus`);
  only(g0((l) => { preset(l, 'today').recogniser.corpus.must_match.en.splice(2); }), 'CM-LOCK-007', `/demo_presets/${T}/recogniser/corpus/must_match/en`);
  only(g0((l) => { preset(l, 'today').recogniser.phrases.es = ['volver a hoy']; }), 'CM-LOCK-006');
  only(g0((l) => { preset(l, 'after_signup').date = '2027-02-30'; }), 'CM-LOCK-001', `/demo_presets/${A}/date`);
  only(g0((l) => { preset(l, 'after_signup').date = '15 January'; }), 'CM-LOCK-001');
  only(g0((l) => { preset(l, 'after_signup').phase = 'closed'; }), 'CM-LOCK-001');
});

test('a lock without demo_presets is judged as before; adding presets is a major change', () => {
  assert.deepEqual(g0((l) => { delete l.demo_presets; }).map((f) => f.rule), []);
  const without = structuredClone(LOCK);
  delete without.demo_presets;
  const c = changeClass(without, LOCK);
  assert.equal(c.class, 'major');
  assert.deepEqual(c.changed, ['after_signup', 'today']);
});
