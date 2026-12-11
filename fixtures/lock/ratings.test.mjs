// ratings.test.mjs — PLAN step 63 (lock schema 1.7.0, D-317; SPEC 6.4.29): G0 on the `ratings` block. The clean base is
// fixtures/lock/minimal with a valid ratings block and its eight label lines; each test plants one fault in a copy and
// pins the one rule that fires, at its pointer. The manifest rows CM-LOCK-048, CM-LOCK-048-figure, CM-LOCK-048-reason-text, CM-LOCK-004-ratings
// and CM-LOCK-010-ratings (fixtures/lock/build.mjs) plant the same faults for cm negatives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0, RATING_REFS } from '../../scripts/lib/g0.mjs';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'lock', 'minimal');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const P = { class: 'default', decided: '2026-12-01' };
const LINES = { up: 'Good answer', down: 'Poor answer', placeholder: 'What did not work, or what would you change?', helper: 'Sign your comment at the end.',
  send: 'Send', cancel: 'Cancel', thanks: 'Thank you, sent.', failure: 'That did not send. Please try again later.' };

function withRatings(l) {
  for (const [k, en] of Object.entries(LINES)) l.approved_content.push({ key: `rating.${k}`, kind: 'label', text: { en }, placement: { where: 'on_demand' }, provenance: P });
  l.ratings = { ...Object.fromEntries(Object.keys(LINES).map((k) => [`${k}_ref`, `rating.${k}`])), provenance: P };
}

function g0(edit, ratings = true) {
  const dir = tempDir('cm-ratings-');
  for (const d of ['sources', 'capture']) cpSync(join(BASE, d), join(dir, d), { recursive: true });
  const l = structuredClone(LOCK);
  if (ratings) withRatings(l);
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
const entry = (l, k) => l.approved_content.find((c) => c.key === `rating.${k}`);

test('the eight label references, in schema order', () => {
  assert.deepEqual(RATING_REFS, ['up_ref', 'down_ref', 'placeholder_ref', 'helper_ref', 'send_ref', 'cancel_ref', 'thanks_ref', 'failure_ref']);
});

test('a lock without ratings, and the minimal lock with a valid ratings block, are G0-clean', () => {
  assert.deepEqual(g0(() => {}, false).map((f) => [f.rule, f.pointer]), []);
  assert.deepEqual(g0(() => {}).map((f) => [f.rule, f.pointer, f.detail]), []);
});

test('CM-LOCK-048: a rating label that is not kind label', () => {
  const fs = only(g0((l) => { entry(l, 'thanks').kind = 'answer'; }), 'CM-LOCK-048', '/ratings/thanks_ref');
  assert.match(fs[0].detail, /rating\.thanks is answer content; a rating label is kind label/);
  assert.ok(fs[0].fix.text);
});

test('CM-LOCK-048: a rating label with a figure, even one a source holds', () => {
  const fs = only(g0((l) => {
    Object.assign(entry(l, 'helper'), { text: { en: 'We read ratings from 10:00.' },
      provenance: { class: 'restated', decided: '2026-12-01', source_ids: ['src.site.faq'], spans: [{ source_id: 'src.site.faq', quote: 'The desk is open from 10:00 to 18:00.' }] } });
  }), 'CM-LOCK-048', '/ratings/helper_ref');
  assert.match(fs[0].detail, /carries the figure "10:00" \(en\)/);
});

test('CM-LOCK-004: a rating label that does not resolve', () => only(g0((l) => { l.ratings.send_ref = 'rating.none'; }), 'CM-LOCK-004', '/ratings/send_ref'));

test('CM-LOCK-010: a rating label its display fold changes', () => only(g0((l) => { entry(l, 'helper').text.en = 'Sign your comment at the end!'; }), 'CM-LOCK-010'));

test('CM-LOCK-001: a ratings block missing a label, or with an unknown key', () => {
  only(g0((l) => { delete l.ratings.failure_ref; }), 'CM-LOCK-001');
  only(g0((l) => { l.ratings.title_ref = 'rating.up'; }), 'CM-LOCK-001');
});

// D-325: the optional note on a superseded card is judged by CM-LOCK-048 too; absent, nothing fires.
const superseded = (kind, en) => (l) => { l.approved_content.push({ key: 'label.superseded', kind, text: { en }, placement: { where: 'on_demand' }, provenance: P }); };

test('CM-LOCK-048: label.superseded is clean as a figure-free label, with or without ratings', () => {
  assert.deepEqual(g0(superseded('label', 'A newer version is below.'), false).map((f) => [f.rule, f.pointer, f.detail]), []);
});

test('CM-LOCK-048: label.superseded that is not kind label, or that carries a figure', () => {
  const fs = only(g0(superseded('answer', 'A newer version is below.'), false), 'CM-LOCK-048');
  assert.match(fs[0].detail, /label\.superseded is answer content/);
  // A figure a source holds, so only this rule fires.
  const traced = (l) => { superseded('label', 'See the newer card from 10:00.')(l); Object.assign(l.approved_content.at(-1), { provenance: { class: 'restated', decided: '2026-12-01', source_ids: ['src.site.faq'], spans: [{ source_id: 'src.site.faq', quote: 'The desk is open from 10:00 to 18:00.' }] } }); };
  only(g0(traced, false), 'CM-LOCK-048');
});

// D-325 (E66-06): a figure only in the second language still fires, on a two-language base (the external Spanish profile
// fixture, without its freeze history, since the lock is edited by hand here). CM-LOCK-018 also fires on the untraced
// figure; this test judges CM-LOCK-048 alone.
test('CM-LOCK-048: label.superseded with a figure only in its Spanish text', () => {
  const base = join(ROOT, 'fixtures', 'profiles', 'external-es');
  const dir = tempDir('cm-superseded-es-');
  cpSync(base, dir, { recursive: true });
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true });
  const l = parseStrict(readFileSync(join(base, 'conversation-lock.json')));
  l.approved_content.push({ key: 'label.superseded', kind: 'label', text: { en: 'A newer version is below.', es: 'Hay una versión nueva, abrimos a las 10:00.' }, placement: { where: 'on_demand' }, provenance: l.approved_content.find((c) => c.key === 'handoff.sent').provenance });
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  const fs = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings.filter((f) => f.rule === 'CM-LOCK-048');
  assert.equal(fs.length, 1);
  assert.match(fs[0].detail, /\(es\)/);
});

// D-326 (PLAN step 67): the optional closed list of thumbs-down reasons.
const withReasons = (l) => {
  for (const [id, en] of [['wrong', 'Wrong answer'], ['unclear', 'Hard to follow']]) l.approved_content.push({ key: `rating.reason.${id}`, kind: 'label', text: { en }, placement: { where: 'on_demand' }, provenance: P });
  l.ratings.reasons = [{ id: 'wrong', label_ref: 'rating.reason.wrong' }, { id: 'unclear', label_ref: 'rating.reason.unclear' }];
};
const reason = (l, id) => l.approved_content.find((c) => c.key === `rating.reason.${id}`);

test('a ratings block with reasons is G0-clean', () => assert.deepEqual(g0(withReasons).map((f) => [f.rule, f.pointer, f.detail]), []));

test('CM-LOCK-048: a reason label that is not kind label, or carries a figure', () => {
  const fs = only(g0((l) => { withReasons(l); reason(l, 'wrong').kind = 'answer'; }), 'CM-LOCK-048', '/ratings/reasons/0/label_ref');
  assert.match(fs[0].detail, /rating\.reason\.wrong is answer content/);
  const fig = only(g0((l) => { withReasons(l); Object.assign(reason(l, 'unclear'), { text: { en: 'Open from 10:00' },
    provenance: { class: 'restated', decided: '2026-12-01', source_ids: ['src.site.faq'], spans: [{ source_id: 'src.site.faq', quote: 'The desk is open from 10:00 to 18:00.' }] } }); }), 'CM-LOCK-048', '/ratings/reasons/1/label_ref');
  assert.match(fig[0].detail, /carries the figure "10:00"/);
});

test('CM-LOCK-004: a reason label that is missing from approved content', () => only(g0((l) => { withReasons(l); l.ratings.reasons[1].label_ref = 'rating.reason.none'; }), 'CM-LOCK-004', '/ratings/reasons/1/label_ref'));

test('CM-LOCK-009: two reasons with one id', () => only(g0((l) => { withReasons(l); l.ratings.reasons[1].id = 'wrong'; }), 'CM-LOCK-009', '/ratings/reasons/1/id'));

test('CM-LOCK-001: no reasons, six reasons, or an id outside the pattern', () => {
  only(g0((l) => { withReasons(l); l.ratings.reasons = []; }), 'CM-LOCK-001');
  only(g0((l) => { withReasons(l); l.ratings.reasons = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, label_ref: 'rating.reason.wrong' })); }), 'CM-LOCK-001');
  only(g0((l) => { withReasons(l); l.ratings.reasons[0].id = 'Wrong-Answer'; }), 'CM-LOCK-001');
});

test('CM-LOCK-048: a reason label shared with another reason, or with one of the eight rating labels', () => {
  const a = only(g0((l) => { withReasons(l); l.ratings.reasons[1].label_ref = 'rating.reason.wrong'; }), 'CM-LOCK-048', '/ratings/reasons/1/label_ref');
  assert.match(a[0].detail, /already the label of another rating line/);
  only(g0((l) => { withReasons(l); l.ratings.reasons[0].label_ref = 'rating.up'; }), 'CM-LOCK-048', '/ratings/reasons/0/label_ref');
});

// D-332 (E67 "same text"): two keys whose texts read the same after the match fold (case, accents, spacing, the lock's
// folds) are one choice to the visitor, so the key check alone let them through.
test('CM-LOCK-048: a reason label under its own key that reads the same as another reason, or as a thumb', () => {
  const a = only(g0((l) => { withReasons(l); reason(l, 'unclear').text.en = 'wrong ánswer'; }), 'CM-LOCK-048', '/ratings/reasons/1/label_ref');
  assert.equal(a.length, 1);
  assert.match(a[0].detail, /rating\.reason\.unclear reads the same as rating\.reason\.wrong/);
  assert.ok(a[0].fix.text);
  only(g0((l) => { withReasons(l); reason(l, 'wrong').text.en = 'POOR answer'; }), 'CM-LOCK-048', '/ratings/reasons/0/label_ref');
  // Two of the eight rating lines that read the same are not a reason's finding (the thumbs are named by aria labels).
  assert.deepEqual(g0((l) => { withReasons(l); entry(l, 'send').text.en = 'Cancel'; }).filter((f) => f.rule === 'CM-LOCK-048'), []);
});
