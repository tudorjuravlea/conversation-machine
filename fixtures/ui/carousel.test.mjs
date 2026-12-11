// carousel.test.mjs — PLAN step 61 (schema 1.6.0, D-307; SPEC 14.1, 15): G3 on cover_carousel payloads, and the engine
// helpers the runtime shares (cards.mjs: the carousel's records and props, the item ask's message; derive: the show
// tool's optional `selected` list). The clean base is fixtures/bases/carousel; each G3 test plants one fault in a copy
// of its transcript (judged by G2, then G3). G0 on the same base: fixtures/lock/carousel.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';
import { resolveCardProps, selectedRecords, itemAskText, itemAsks } from '../../scripts/lib/cards.mjs';
import { showSchemas } from '../../scripts/lib/derive/index.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'carousel');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const HASH = readFileSync(join(BASE, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const T = parseStrict(readFileSync(join(BASE, 'transcripts', 'carousel-en.json')));
const COVERS = LOCK.components.find((c) => c.id === 'covers');
const EVENTS = LOCK.components.find((c) => c.id === 'events_card');
const AT = { language: 'en', date: '2026-12-01', switches: {}, slots: {} };

const ui = (edit) => {
  const t = structuredClone(T);
  edit(t);
  for (const turn of t.turns) for (const p of turn.components ?? []) { const c = turn.toolCalls.find((x) => x.id === p.toolCallId); if (c) c.output = { shown: true, props: structuredClone(p.props) }; }
  const r = judgeUi({ lock: LOCK, lockHash: HASH, file: 'carousel-en.json', bytes: Buffer.from(JSON.stringify(t)) });
  assert.deepEqual(r.g2.filter((f) => f.level === 'ERROR').map((f) => [f.rule, f.turn, f.detail]), [], 'G2-clean');
  return r.g3.filter((f) => f.level === 'ERROR');
};
const only = (fs, rule) => assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));
const carousel = (t, n = 0) => t.turns.filter((x) => x.role === 'assistant').flatMap((x) => x.components).filter((p) => p.component === 'covers')[n];

// --- the engine helpers ---------------------------------------------------------------------------------------------
test('a carousel shows the records `selected` lists, in its order, or every record when it is left out', () => {
  assert.deepEqual(selectedRecords(LOCK, COVERS, ['cover.lathe', 'cover.club']).map((r) => r.id), ['cover.lathe', 'cover.club']);
  assert.deepEqual(selectedRecords(LOCK, COVERS, undefined).map((r) => r.id), ['cover.club', 'cover.cafe', 'cover.lathe']);
  for (const bad of [[], ['cover.club', 'cover.club'], ['cover.other'], 'cover.club']) assert.deepEqual(selectedRecords(LOCK, COVERS, bad), [], JSON.stringify(bad));
});

test('the carousel props are the records resolved for the session (checked by hand)', () => {
  assert.deepEqual(resolveCardProps(LOCK, COVERS, ['cover.cafe', 'cover.club'], AT), {
    items: [
      { id: 'cover.cafe', image: { url: 'https://example.org/img/cafe.jpg', alt: 'People fixing a lamp at a long table' }, title: 'Repair cafe', description: 'Bring something broken and fix it with help.', tags: ['repair'], link_id: 'link.cafe' },
      { id: 'cover.club', image: { url: 'https://example.org/img/club.jpg', alt: 'Workbenches in the wood club workshop' }, title: 'The wood club', description: 'A friendly club for woodworkers of every level.', tags: ['wood', 'beginners'] },
    ],
    nav_labels: { previous: 'Previous', next: 'Next' },
  });
  assert.equal(resolveCardProps(LOCK, COVERS, ['cover.other'], AT), null);
});

test('an item ask fills {item} with the item title, literally, for carousel items and calendar events', () => {
  assert.equal(itemAskText('Spune-mi mai multe despre {item}', 'Atelier'), 'Spune-mi mai multe despre Atelier');
  assert.equal(itemAskText('Tell me more about {item}', 'Costs $& more'), 'Tell me more about Costs $& more');
  const props = resolveCardProps(LOCK, COVERS, undefined, AT);
  assert.deepEqual(itemAsks(COVERS, props, 'Tell me more about {item}'), { 'cover.club': 'Tell me more about The wood club', 'cover.cafe': 'Tell me more about Repair cafe', 'cover.lathe': 'Tell me more about Lathe corner' });
  assert.deepEqual(itemAsks(EVENTS, resolveCardProps(LOCK, EVENTS, undefined, AT), 'About {item}?'), { 'ev.cafe': 'About Repair cafe?', 'ev.open': 'About Open evening?' });
  assert.equal(itemAsks(LOCK.components.find((c) => c.id === 'club_cover'), {}, 'x {item}'), null, 'a kind without item asks');
});

test('the carousel show tool takes an optional `selected` list of its record ids', () => {
  const s = showSchemas(COVERS);
  assert.deepEqual(s.input.properties.selected, { type: 'array', minItems: 1, maxItems: 12, items: { type: 'string', maxLength: 64, enum: ['cover.club', 'cover.cafe', 'cover.lathe'] } });
  assert.deepEqual(s.input.required, ['lead']);
  assert.equal(showSchemas(EVENTS).input.properties.selected, undefined, 'a calendar takes no selector');
});

// --- G3 -------------------------------------------------------------------------------------------------------------
test('the carousel transcript is G2- and G3-clean', () => assert.deepEqual(ui(() => {}), []));
test('CM-UI-019: a carousel selecting a record the instance does not list', () => only(ui((t) => { carousel(t).input.selected = ['cover.lathe', 'cover.other']; }), 'CM-UI-019'));
test('CM-UI-019: a carousel selecting a record twice', () => only(ui((t) => { carousel(t).input.selected = ['cover.lathe', 'cover.lathe']; }), 'CM-UI-019'));
test('CM-UI-019: a carousel shown in another order than selected', () => only(ui((t) => { carousel(t).props.items.reverse(); }), 'CM-UI-019'));
test('CM-UI-019: a carousel item whose title differs from its record', () => only(ui((t) => { carousel(t, 1).props.items[0].title = 'The wood club, open daily'; }), 'CM-UI-019'));
test('CM-UI-019: a carousel item whose link is not its record\'s', () => only(ui((t) => { carousel(t).props.items[0].link_id = 'link.cafe'; }), 'CM-UI-019'));
test('CM-UI-019: a carousel whose nav labels are not the lock labels', () => only(ui((t) => { carousel(t).props.nav_labels.next = 'More'; }), 'CM-UI-019'));
test('CM-UI-020: a carousel image whose alt is not its lock alt', () => only(ui((t) => { carousel(t).props.items[1].image.alt = 'A photo'; }), 'CM-UI-020'));
test('CM-UI-021: a carousel link-out without a token', () => only(ui((t) => { delete carousel(t).actions[0].tokenHash; }), 'CM-UI-021'));
test('CM-UI-022: a carousel showing an item twice', () => only(ui((t) => { const p = carousel(t); p.props.items[1] = structuredClone(p.props.items[0]); }), 'CM-UI-022'));

test('CM-UI-020 (D-308): image links sharing one URL pass with any of their alts, and fail with none', () => {
  const t = structuredClone(T);
  const items = carousel(t).props.items;
  const L = structuredClone(LOCK);
  const second = L.links.find((l) => l.kind === 'image' && l.url === items[1].image.url);
  L.links.push({ ...structuredClone(second), id: `${second.id}-shared`, url: items[0].image.url }); // one picture, two alts
  items[1].image.url = items[0].image.url;
  const judge = (tt) => {
    for (const turn of tt.turns) for (const p of turn.components ?? []) { const c = turn.toolCalls.find((x) => x.id === p.toolCallId); if (c) c.output = { shown: true, props: structuredClone(p.props) }; }
    return judgeUi({ lock: L, lockHash: HASH, file: 'carousel-en.json', bytes: Buffer.from(JSON.stringify(tt)) }).g3.filter((f) => f.level === 'ERROR' && f.rule === 'CM-UI-020');
  };
  assert.deepEqual(judge(structuredClone(t)), []);
  carousel(t).props.items[1].image.alt = 'A photo';
  assert.equal(judge(t).length, 1);
});
