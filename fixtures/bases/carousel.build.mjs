#!/usr/bin/env node
// carousel.build.mjs — writes fixtures/bases/carousel/: the clean fixture base for the 1.6.0 cover_carousel kind and the
// item ask (PLAN step 61, D-307; SPEC 14.1). It is the cards base (fixtures/bases/cards) with:
//   - two more cover records, each with an image link and a page link (records[].link, 1.6.0);
//   - the labels a carousel needs (label.previous, label.next, its accessible name) and the item ask's label, whose text
//     holds {item} once;
//   - one cover_carousel instance `covers` over the three cover records, with a link-out and an item ask (gesture false);
//   - an item ask on the calendar card `events_card`.
// Its transcript transcripts/carousel-en.json is the cards transcript (the calendar payload now rendering its ask), then
// a carousel shown with a `selected` subset, a carousel shown whole, and the visitor's item-ask message as a user turn.
// fixtures/ui/carousel.test.mjs (G3) and fixtures/lock/carousel.test.mjs (G0) judge it.
// Re-run: node fixtures/bases/carousel.build.mjs (after fixtures/bases/cards.build.mjs when the cards base changes).
import { cpSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { resolveCardProps } from '../../scripts/lib/cards.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CARDS = join(HERE, 'cards');
const OUT = join(HERE, 'carousel');
rmSync(OUT, { recursive: true, force: true });
cpSync(CARDS, OUT, { recursive: true });
rmSync(join(OUT, 'transcripts', 'cards-en.json'));

const l = parseStrict(readFileSync(join(CARDS, 'conversation-lock.json')));
const PO = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q01'] };
const link = (id, url, label, extra = {}) => ({ id, url, label: { en: label }, ...extra, provenance: PO });
l.links.push(
  link('img.cafe', 'https://example.org/img/cafe.jpg', 'The repair cafe', { kind: 'image', alt: { en: 'People fixing a lamp at a long table' } }),
  link('img.lathe', 'https://example.org/img/lathe.jpg', 'The lathe corner', { kind: 'image', alt: { en: 'A wood lathe with shavings on the floor' } }),
  link('link.cafe', 'https://example.org/cafe', 'Repair cafe page'),
  link('link.lathe', 'https://example.org/lathe', 'Lathe corner page'),
);
const label = (key, text) => ({ key, kind: 'label', text: { en: text }, placement: { where: 'on_demand' }, provenance: PO });
l.approved_content.push(label('label.previous', 'Previous'), label('label.next', 'Next'), label('label.carousel', 'What the club offers'),
  label('label.ask_item', 'Tell me more about {item}'));
l.records.push(
  { id: 'cover.cafe', kind: 'cover', image: 'img.cafe', title: { en: 'Repair cafe' }, description: { en: 'Bring something broken and fix it with help.' }, tags: { en: ['repair'] }, link: 'link.cafe', provenance: PO },
  { id: 'cover.lathe', kind: 'cover', image: 'img.lathe', title: { en: 'Lathe corner' }, description: { en: 'Turn bowls and handles on the club lathe.' }, tags: { en: ['wood', 'tools'] }, link: 'link.lathe', provenance: PO },
);
const NAV = { id: 'open_link', kind: 'navigate', label_ref: 'label.open', gesture: true, payload_schema: { type: 'object', additionalProperties: false, required: [], properties: { link: { type: 'string', maxLength: 64 } } } };
const ASK = { id: 'ask_item', kind: 'ask', label_ref: 'label.ask_item', gesture: false, payload_schema: { type: 'object', additionalProperties: false, required: [], properties: { item: { type: 'string', maxLength: 64 } } } };
const L = { source: 'lock', figure: false };
l.components.push({ id: 'covers', kind: 'cover_carousel', records: ['cover.club', 'cover.cafe', 'cover.lathe'], description: { en: 'Shows what the club offers, one card each.' },
  props: { items: L, nav_labels: L, lead: { source: 'model', figure: false, schema: { type: 'string', maxLength: 300 } } }, allowed_states: ['free'], actions: [NAV, ASK],
  a11y: { label_ref: 'label.carousel', role: 'region' }, caps: { max_items: 12, max_string: 300, max_depth: 4, max_bytes: 16384 }, channels: ['web'], provenance: PO });
l.components.find((c) => c.id === 'events_card').actions.push(structuredClone(ASK));

const lockBytes = canonicalBytes(l);
const HASH = sha256(lockBytes);
writeFileSync(join(OUT, 'conversation-lock.json'), lockBytes);
writeFileSync(join(OUT, 'conversation-lock.sha256'), `${HASH}  conversation-lock.json\n`);

// The transcript: the cards transcript on this lock, the calendar payload rendering its new action.
const txt = (key) => l.approved_content.find((c) => c.key === key).text.en;
const tok = (s) => sha256(Buffer.from(s));
const t = parseStrict(readFileSync(join(CARDS, 'transcripts', 'cards-en.json')));
const turns = t.turns;
for (const turn of turns) for (const st of turn.steps ?? []) st.activeTools = activeToolsFor(l, 'free'); // show_covers is active too
for (const turn of turns) for (const p of turn.components ?? []) {
  const c = l.components.find((x) => x.id === p.component);
  p.actions = c.actions.map((a) => ({ id: a.id, label: txt(a.label_ref), tokenHash: tok(`${turn.index}-${a.id}`) }));
}
const start = Date.parse(turns[0].at);
const push = (x) => { turns.push({ index: turns.length, at: new Date(start + turns.length * 1000).toISOString().replace('.000Z', 'Z'), state: 'free', ...x }); };
const c = l.components.find((x) => x.id === 'covers');
for (const [selected, lead] of [[['cover.lathe', 'cover.cafe'], 'A few things to try.'], [undefined, undefined]]) {
  push({ role: 'user', language: 'en', text: 'What can I do at the club?' });
  const i = turns.length;
  const input = { ...(selected ? { selected } : {}), ...(lead ? { lead } : {}) };
  const props = { ...resolveCardProps(l, c, selected, { language: 'en', date: '2026-12-01', switches: {}, slots: {} }), ...(lead ? { lead } : {}) };
  push({ role: 'assistant', language: 'en', route: 'model', text: 'Here it is. Anything else?', contentKeys: [],
    steps: [{ activeTools: activeToolsFor(l, 'free'), toolChoice: 'auto' }],
    toolCalls: [{ id: `tc-${i}`, tool: 'show_covers', by: 'model', step: 0, input, status: 'output-available', output: { shown: true, props } }],
    components: [{ instanceId: `c-${i}`, component: 'covers', toolCallId: `tc-${i}`, input, props, a11y: { label: txt(c.a11y.label_ref), role: c.a11y.role }, bindings: {},
      actions: c.actions.map((a) => ({ id: a.id, label: txt(a.label_ref), tokenHash: tok(`${i}-${a.id}`) })) }],
    guard: [] });
}
// The visitor taps "Tell me more about Lathe corner": the item ask is their own message.
push({ role: 'user', language: 'en', text: txt('label.ask_item').replace('{item}', () => 'Lathe corner') });
push({ role: 'assistant', language: 'en', route: 'model', text: 'Ask the desk about it. Anything else?', contentKeys: [], steps: [{ activeTools: activeToolsFor(l, 'free'), toolChoice: 'auto' }], toolCalls: [], components: [], guard: [] });
Object.assign(t, { id: 'carousel-en', lockHash: HASH, turns });
writeFileSync(join(OUT, 'transcripts', 'carousel-en.json'), JSON.stringify(t, null, 2) + '\n');
process.stdout.write(`wrote fixtures/bases/carousel (lock ${HASH.slice(0, 12)}…, ${turns.length} turns)\n`);
