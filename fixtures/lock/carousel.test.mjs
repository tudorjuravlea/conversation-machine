// carousel.test.mjs — PLAN step 61 (schema 1.6.0, D-307; SPEC 14.1): G0 on the cover_carousel kind, the cover record's
// page link and the item ask. The clean base is fixtures/bases/carousel (fixtures/bases/carousel.build.mjs); each test
// plants one fault in a copy of its lock and pins the one rule that fires. G3 and the engine helpers are judged in
// fixtures/ui/carousel.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'carousel');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));

function g0(edit) {
  const dir = tempDir('cm-carousel-');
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
const ci = (l, id) => l.components.findIndex((c) => c.id === id);
const comp = (l, id) => l.components[ci(l, id)];
const act = (l, id, a) => comp(l, id).actions.find((x) => x.id === a);
const content = (l, key) => l.approved_content.find((c) => c.key === key);
const rec = (l, id) => l.records.find((r) => r.id === id);

test('the carousel base is G0-clean', () => assert.deepEqual(g0(() => {}).map((f) => [f.rule, f.pointer, f.detail]), []));

test('CM-LOCK-037: an item ask that is a gesture, fixed by a patch', () => {
  const fs = only(g0((l) => { act(l, 'covers', 'ask_item').gesture = true; }), 'CM-LOCK-037');
  const i = ci(LOCK, 'covers');
  assert.equal(fs[0].pointer, `/components/${i}/actions/1/gesture`);
  assert.deepEqual(fs[0].fix.patch, [{ op: 'replace', path: `/components/${i}/actions/1/gesture`, value: false }]);
});
test('CM-LOCK-037: a calendar item ask that is a gesture', () => only(g0((l) => { act(l, 'events_card', 'ask_item').gesture = true; }), 'CM-LOCK-037'));
test('CM-LOCK-037: an item ask label without {item}', () => {
  const fs = only(g0((l) => { content(l, 'label.ask_item').text.en = 'Tell me more'; }), 'CM-LOCK-037');
  assert.equal(fs.length, 2, 'the carousel and the calendar both name the label');
  assert.match(fs[0].detail, /\{item\} exactly once in en/);
});
test('CM-LOCK-037: an item ask label with {item} twice', () => only(g0((l) => { content(l, 'label.ask_item').text.en = '{item}: tell me more about {item}'; l.components.find((c) => c.id === 'events_card').actions.pop(); }), 'CM-LOCK-037'));
test('CM-LOCK-037: a carousel link-out with a link_ref', () => only(g0((l) => { act(l, 'covers', 'open_link').link_ref = 'link.club'; }), 'CM-LOCK-037', `/components/${ci(LOCK, 'covers')}/actions/0`));
test('CM-LOCK-037: a carousel link-out whose records have no link', () => only(g0((l) => { for (const r of l.records) delete r.link; }), 'CM-LOCK-037'));
test('CM-LOCK-037: a carousel listing more than 12 records', () => only(g0((l) => {
  for (let k = 0; k < 10; k++) l.records.push({ ...structuredClone(rec(l, 'cover.cafe')), id: `cover.extra${k}` });
  comp(l, 'covers').records.push(...Array.from({ length: 10 }, (_, k) => `cover.extra${k}`));
}), 'CM-LOCK-037', `/components/${ci(LOCK, 'covers')}/records`));
test('CM-LOCK-037: a carousel with no previous label', () => only(g0((l) => { l.approved_content.splice(l.approved_content.indexOf(content(l, 'label.previous')), 1); }), 'CM-LOCK-037', `/components/${ci(LOCK, 'covers')}/props/nav_labels`));
test('CM-LOCK-037: a carousel without its nav labels prop', () => only(g0((l) => { delete comp(l, 'covers').props.nav_labels; }), 'CM-LOCK-037'));
test('CM-LOCK-037: a carousel fed an event record', () => only(g0((l) => { comp(l, 'covers').records[0] = 'ev.open'; }), 'CM-LOCK-037'));
test('CM-LOCK-037: a carousel with a select action', () => only(g0((l) => { comp(l, 'covers').actions.push({ ...structuredClone(act(l, 'covers', 'ask_item')), id: 'pick', kind: 'select' }); }), 'CM-LOCK-037'));
test('CM-LOCK-036: a cover record link that names an image link', () => only(g0((l) => { rec(l, 'cover.cafe').link = 'img.cafe'; }), 'CM-LOCK-036', `/records/${LOCK.records.findIndex((r) => r.id === 'cover.cafe')}/link`));
test('CM-LOCK-004: a cover record link that resolves nowhere', () => only(g0((l) => { rec(l, 'cover.cafe').link = 'link.nowhere'; }), 'CM-LOCK-004', `/records/${LOCK.records.findIndex((r) => r.id === 'cover.cafe')}/link`));
test('schema 1.6.0: a cover_carousel validates; an unknown kind does not', () => {
  only(g0((l) => { comp(l, 'covers').kind = 'cover_slider'; }), 'CM-LOCK-001');
});

// D-313: an item ask's optional short button label.
const withButton = (l, text) => {
  const base = content(l, 'label.ask_item');
  l.approved_content.push({ ...structuredClone(base), key: 'label.more', text: Object.fromEntries(Object.keys(base.text).map((k) => [k, text])) });
  for (const c of l.components) for (const a of c.actions ?? []) if (a.kind === 'ask' && a.gesture === false) a.button_ref = 'label.more';
};
test('D-313: a short button label on an item ask passes', () => assert.deepEqual(g0((l) => withButton(l, 'Tell me more')).map((f) => [f.rule, f.detail]), []));
test('D-313: a button label holding {item} is CM-LOCK-037', () => only(g0((l) => withButton(l, 'More on {item}')), 'CM-LOCK-037'));
test('D-313: a button label that is not approved content is CM-LOCK-004', () => only(g0((l) => { for (const c of l.components) for (const a of c.actions ?? []) if (a.kind === 'ask' && a.gesture === false) a.button_ref = 'label.nowhere'; }), 'CM-LOCK-004'));
