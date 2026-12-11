// cards.test.mjs — PLAN step 31 (SPEC 1.4.0 item 3; 6.4.23, 6.4.27, 14.1, 15): records, image links and the six new
// component kinds, offline. The clean base is fixtures/bases/cards (built by fixtures/bases/cards.build.mjs); each test
// plants one fault in a copy of its lock (judged by G0) or of its transcript (judged by G2 then G3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';
import { imageHosts } from '../../scripts/lib/cards.mjs';
import { deriveFiles } from '../../scripts/lib/derive/index.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'cards');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const HASH = readFileSync(join(BASE, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const T = parseStrict(readFileSync(join(BASE, 'transcripts', 'cards-en.json')));

// --- G0 ------------------------------------------------------------------------------------------------------------
function g0(edit) {
  const dir = tempDir('cm-cards-');
  copyTree(BASE, dir);
  const l = structuredClone(LOCK);
  edit(l);
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  rmSync(dir, { recursive: true, force: true });
  return r.findings.filter((f) => f.level === 'ERROR');
}
const only = (fs, rule) => assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));
const rec = (l, id) => l.records.find((r) => r.id === id);
const comp = (l, id) => l.components.find((c) => c.id === id);

test('the cards base is G0-clean', () => assert.deepEqual(g0(() => {}).map((f) => [f.rule, f.pointer, f.detail]), []));
test('CM-LOCK-038: a figure in a record\'s bio', () => only(g0((l) => { rec(l, 'host.sam').bio.en = 'Sam has run the club for 12 years.'; }), 'CM-LOCK-038'));
test('CM-LOCK-038: a person record whose consent decision is not approved', () => only(g0((l) => { l.decisions.find((d) => d.id === 'DEC-002').status = 'provisional'; }), 'CM-LOCK-038'));
test('CM-LOCK-038: a member count naming a fact that is not a number', () => only(g0((l) => { rec(l, 'club.wood').member_count = 'fact.club.place'; }), 'CM-LOCK-038'));
test('CM-LOCK-036: an image link with a query string', () => only(g0((l) => { l.links.find((x) => x.id === 'img.club').url = 'https://example.org/img/club.jpg?size=big'; }), 'CM-LOCK-036'));
test('CM-LOCK-036: an image link with no alt in a language, fixed by a patch from its label', () => {
  const fs = g0((l) => { delete l.links.find((x) => x.id === 'img.host').alt; });
  only(fs, 'CM-LOCK-036');
  assert.deepEqual(fs[0].fix.patch, [{ op: 'add', path: `/links/${LOCK.links.findIndex((x) => x.id === 'img.host')}/alt`, value: { en: 'The host' } }]);
});
test('CM-LOCK-036: a record photo that names a page link', () => only(g0((l) => { rec(l, 'host.sam').photo = 'link.club'; }), 'CM-LOCK-036'));
test('CM-LOCK-037: a navigate action with gesture: false', () => only(g0((l) => { comp(l, 'club_card').actions[0].gesture = false; }), 'CM-LOCK-037'));
test('CM-LOCK-037: a kanban_card with an action', () => only(g0((l) => { comp(l, 'programme').actions.push({ ...comp(l, 'club_card').actions[0], id: 'open' }); }), 'CM-LOCK-037'));
test('CM-LOCK-037: a profile_card fed a cover record', () => only(g0((l) => { comp(l, 'host_card').records = ['cover.club']; }), 'CM-LOCK-037'));

// --- G3 ------------------------------------------------------------------------------------------------------------
const ui = (edit, lockEdit) => {
  const t = structuredClone(T);
  const l = structuredClone(LOCK);
  if (lockEdit) lockEdit(l);
  edit(t);
  // The show call returns the props the payload renders (SPEC 14.2), so only the planted fault differs.
  for (const turn of t.turns) for (const p of turn.components ?? []) { const c = turn.toolCalls.find((x) => x.id === p.toolCallId); if (c) c.output = { shown: true, props: structuredClone(p.props) }; }
  const r = judgeUi({ lock: l, lockHash: HASH, file: 'cards-en.json', bytes: Buffer.from(JSON.stringify(t)) });
  assert.deepEqual(r.g2.filter((f) => f.level === 'ERROR').map((f) => [f.rule, f.turn, f.detail]), [], 'G2-clean');
  return r.g3.filter((f) => f.level === 'ERROR');
};
const card = (t, id, n = 0) => t.turns.filter((x) => x.role === 'assistant').flatMap((x) => x.components).filter((p) => p.component === id)[n];

test('the cards transcript is G2- and G3-clean', () => assert.deepEqual(ui(() => {}), []));

test('the community card shows the record resolved for the session (checked by hand)', () => {
  assert.deepEqual(card(T, 'club_card').props, {
    name: 'Wood club', description: 'Meet other woodworkers and share tools.', member_count: { display: '25', canonical: '25' },
    image: { url: 'https://example.org/img/club.jpg', alt: 'Workbenches in the wood club workshop' }, join: { label: 'Wood club page' },
  });
  assert.deepEqual(card(T, 'events_card').props.events.map((e) => e.id), ['ev.cafe', 'ev.open'], 'ordered by date');
});

test('CM-UI-019: a member count that differs from its fact', () => only(ui((t) => { card(t, 'club_card').props.member_count = { display: '40', canonical: '40' }; }), 'CM-UI-019'));
test('CM-UI-019: a record the instance does not list', () => only(ui((t) => { card(t, 'club_cover').input.selected = 'cover.other'; }), 'CM-UI-019'));
test('CM-UI-020: an image URL that is not an image link', () => only(ui((t) => { card(t, 'club_cover').props.image.url = 'https://example.org/club'; }), 'CM-UI-020'));
test('CM-UI-020: an image alt that differs from the lock', () => only(ui((t) => { card(t, 'host_card').props.photo.alt = 'A photo'; }), 'CM-UI-020'));
test('CM-UI-021: a link-out without a token', () => only(ui((t) => { delete card(t, 'club_card').actions[0].tokenHash; }), 'CM-UI-021'));
test('CM-UI-022: a calendar out of order', () => only(ui((t) => { card(t, 'events_card').props.events.reverse(); }), 'CM-UI-022'));
test('CM-UI-022: a for/not-for checklist missing its not_for group', () => only(ui((t) => { const p = card(t, 'ready_list'); p.props.items = p.props.items.filter((x) => x.group !== 'not_for'); }), 'CM-UI-022'));
test('CM-UI-023: a done flag that disagrees with the replayed slot', () => only(ui((t) => { card(t, 'ready_list', 1).props.items[0].done = true; }), 'CM-UI-023'));

// --- derive -------------------------------------------------------------------------------------------------------
test('the generated image host list equals the hosts of the lock\'s image links, sorted', () => {
  const l = structuredClone(LOCK);
  l.links.push({ ...l.links.find((x) => x.id === 'img.club'), id: 'img.b', url: 'https://cdn.example.net/b.png' });
  assert.deepEqual(imageHosts(l), ['cdn.example.net', 'example.org']);
  const ts = deriveFiles(l, HASH).get('components.ts').toString('utf8');
  assert.match(ts, /export const imageHosts = \["cdn\.example\.net","example\.org"\] as const;/);
  assert.match(ts, /show_host_card:[\s\S]*?selected: z\.enum\(\["host\.sam"\]\)/);
});
