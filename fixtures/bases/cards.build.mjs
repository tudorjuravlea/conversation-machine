#!/usr/bin/env node
// cards.build.mjs — writes fixtures/bases/cards/: the clean fixture base for the six 1.4.0 component kinds (PLAN step 31;
// SPEC 6.4.23, 6.4.27, 14.1). It is the minimal lock (fixtures/lock/minimal: sources, interview) with:
//   - a snapshot sources/website/club.md whose paragraphs state the club's member count and two events;
//   - public facts for the member count (number), the event dates (date) and times (time), and a place;
//   - image links (with alt) and page links; an approved owner decision recording the host's consent;
//   - one record of each kind (person, cover, two checklists, community, two events, board) and one component per kind,
//     each allowed in `free`, with the label content the kinds need.
// Its transcript transcripts/cards-en.json shows every card on a model turn through its show tool, with the props the
// record gives (scripts/lib/cards.mjs); fixtures/ui/cards.test.mjs judges it clean and checks one card by hand.
// Re-run: node fixtures/bases/cards.build.mjs (the lock is written canonically with its hash file; no .lock-history).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { resolveCardProps } from '../../scripts/lib/cards.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MINIMAL = join(HERE, '..', 'lock', 'minimal');
const OUT = join(HERE, 'cards');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
cpSync(join(MINIMAL, 'sources'), join(OUT, 'sources'), { recursive: true });
cpSync(join(MINIMAL, 'capture'), join(OUT, 'capture'), { recursive: true });

const club = ['# Wood club', '', 'The wood club has 25 members.', '', 'The open evening is on 2026-12-10 from 18:00 to 20:00.', '', 'The repair cafe is on 2026-12-03.', '', 'The club meets in the back room.', ''].join('\n');
writeFileSync(join(OUT, 'sources', 'website', 'club.md'), club);
const SRC = parseStrict(readFileSync(join(OUT, 'sources', 'SOURCES.json')));
const row = { id: 'src.site.club', kind: 'website', locator: 'website/club.md', origin: 'https://desk.example.org/club', sha256: sha256(Buffer.from(club)), captured_at: '2026-12-01T00:00:00Z', bytes: Buffer.byteLength(club) };
SRC.sources.push(row);
writeFileSync(join(OUT, 'sources', 'SOURCES.json'), JSON.stringify(SRC, null, 2) + '\n');

const l = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
const { bytes: _b, ...lockRow } = row;
l.sources.push({ ...lockRow, rung: 2, visibility: 'public', title: 'Wood club' });
const PO = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q01'] };
const span = (paragraph) => ({ source_ids: ['src.site.club'], spans: [{ source_id: 'src.site.club', paragraph }], decided: '2026-12-01', class: 'restated' });
const fact = (id, topic, statement, value, paragraph) => ({ id, topic, status: 'known', statement: { en: statement }, ...(value ? { value } : {}), provenance: span(paragraph) });
l.facts.push(
  fact('fact.club.members', 'club', 'The wood club has 25 members.', { type: 'number', canonical: '25', display: { en: '25' } }, 2),
  fact('fact.evening.date', 'events', 'The open evening is on 2026-12-10.', { type: 'date', canonical: '2026-12-10', display: { en: '2026-12-10' } }, 3),
  fact('fact.evening.start', 'events', 'The open evening starts at 18:00.', { type: 'time', canonical: '18:00', display: { en: '18:00' } }, 3),
  fact('fact.evening.end', 'events', 'The open evening ends at 20:00.', { type: 'time', canonical: '20:00', display: { en: '20:00' } }, 3),
  fact('fact.cafe.date', 'events', 'The repair cafe is on 2026-12-03.', { type: 'date', canonical: '2026-12-03', display: { en: '2026-12-03' } }, 4),
  fact('fact.club.place', 'club', 'The club meets in the back room.', null, 5),
);
l.decisions.push({ id: 'DEC-002', by: 'owner', date: '2026-12-01', decision: 'The host shown on the profile card agreed to have their name and photo shown.', scope: 'records', status: 'approved' });
const link = (id, url, label, extra = {}) => ({ id, url, label: { en: label }, ...extra, provenance: PO });
l.links.push(
  link('img.club', 'https://example.org/img/club.jpg', 'The wood club workshop', { kind: 'image', alt: { en: 'Workbenches in the wood club workshop' } }),
  link('img.host', 'https://example.org/img/host.jpg', 'The host', { kind: 'image', alt: { en: 'The host at a workbench' } }),
  link('link.club', 'https://example.org/club', 'Wood club page'),
  link('link.evening', 'https://example.org/evening', 'Open evening page'),
);
const label = (key, text) => ({ key, kind: 'label', text: { en: text }, placement: { where: 'on_demand' }, provenance: PO });
l.approved_content.push(label('label.for', 'For'), label('label.not_for', 'Not for'), label('label.done', 'Done'), label('label.todo', 'To do'),
  label('label.host', 'Your host'), label('label.cover', 'The wood club'), label('label.check', 'Before you come'), label('label.community', 'Join the club'),
  label('label.calendar', 'Coming up'), label('label.board', 'Programme'), label('label.open', 'Open the page'), label('label.join', 'Join'));
l.records = [
  { id: 'host.sam', kind: 'person', name: 'Sam Example', role: { en: 'Workshop host' }, photo: 'img.host', bio: { en: 'Sam runs the wood club evenings and helps new members.' }, links: ['link.club'], consent_decision: 'DEC-002', provenance: PO },
  { id: 'cover.club', kind: 'cover', image: 'img.club', title: { en: 'The wood club' }, description: { en: 'A friendly club for woodworkers of every level.' }, tags: { en: ['wood', 'beginners'] }, provenance: PO },
  { id: 'check.ready', kind: 'checklist', variant: 'for_not_for', title: { en: 'Is the club for you?' }, items: [
    { id: 'beginners', text: { en: 'People new to woodwork' }, group: 'for' }, { id: 'pros', text: { en: 'People who want a private workshop' }, group: 'not_for' }], provenance: PO },
  { id: 'check.steps', kind: 'checklist', variant: 'steps', title: { en: 'Getting started' }, items: [
    { id: 'pick', text: { en: 'Pick a topic' }, done_when: { slot: 'topic', equals: 'tools' } }, { id: 'visit', text: { en: 'Visit the desk' } }], provenance: PO },
  { id: 'club.wood', kind: 'community', name: { en: 'Wood club' }, description: { en: 'Meet other woodworkers and share tools.' }, member_count: 'fact.club.members', join: 'link.club', image: 'img.club', provenance: PO },
  { id: 'ev.open', kind: 'event', title: { en: 'Open evening' }, date: 'fact.evening.date', start: 'fact.evening.start', end: 'fact.evening.end', where: { kind: 'online', link: 'link.evening' }, provenance: PO },
  { id: 'ev.cafe', kind: 'event', title: { en: 'Repair cafe' }, date: 'fact.cafe.date', where: { kind: 'place', place: 'fact.club.place' }, provenance: PO },
  { id: 'board.prog', kind: 'board', columns: [{ id: 'next', title: { en: 'Next' } }, { id: 'later', title: { en: 'Later' } }],
    cards: [{ id: 'evening', column: 'next', title: { en: 'Open evening' }, date: 'fact.evening.date', owner_role: { en: 'Host' } }, { id: 'tidy', column: 'later', title: { en: 'Tidy the store room' } }], provenance: PO },
];
const PROV = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q01'] };
const NAV = (id, label_ref) => ({ id, kind: 'navigate', label_ref, gesture: true, payload_schema: { type: 'object', additionalProperties: false, required: [], properties: { link: { type: 'string', maxLength: 64 } } } });
const comp = (id, kind, records, props, actions, labelRef, role, maxBytes = 4096) => ({ id, kind, records, description: { en: `Shows the ${kind.replace('_', ' ')}.` }, props, allowed_states: ['free'], actions,
  a11y: { label_ref: labelRef, role }, caps: { max_items: 20, max_string: 300, max_depth: 4, max_bytes: maxBytes }, channels: ['web'], provenance: PROV });
const L = (figure = false) => ({ source: 'lock', figure });
const LEAD = { source: 'model', figure: false, schema: { type: 'string', maxLength: 300 } };
l.components.push(
  comp('host_card', 'profile_card', ['host.sam'], { name: L(), role: L(), photo: L(), bio: L(), links: L(), lead: LEAD }, [NAV('open_link', 'label.open')], 'label.host', 'region'),
  comp('club_cover', 'cover_card', ['cover.club'], { image: L(), title: L(), description: L(), tags: L() }, [NAV('open_link', 'label.open')], 'label.cover', 'region'),
  comp('ready_list', 'checklist_card', ['check.ready', 'check.steps'], { title: L(), variant: L(), items: L(), group_labels: L(), state_labels: L() }, [], 'label.check', 'list'),
  comp('club_card', 'community_card', ['club.wood'], { name: L(), description: L(), member_count: L(true), image: L(), join: L() }, [NAV('join', 'label.join')], 'label.community', 'region'),
  comp('events_card', 'calendar_card', ['ev.open', 'ev.cafe'], { events: L(true) }, [NAV('open_link', 'label.open')], 'label.calendar', 'list', 8192),
  comp('programme', 'kanban_card', ['board.prog'], { columns: L() }, [], 'label.board', 'region', 16384),
);
const lockBytes = canonicalBytes(l);
const HASH = sha256(lockBytes);
writeFileSync(join(OUT, 'conversation-lock.json'), lockBytes);
writeFileSync(join(OUT, 'conversation-lock.sha256'), `${HASH}  conversation-lock.json\n`);

// The clean transcript: every card on a model turn in `free`.
const txt = (key) => l.approved_content.find((c) => c.key === key).text.en;
const tok = (s) => sha256(Buffer.from(s));
const start = Date.parse('2026-12-01T10:00:00Z');
const turns = [];
const push = (t) => { turns.push({ index: turns.length, at: new Date(start + turns.length * 1000).toISOString().replace('.000Z', 'Z'), state: 'free', ...t }); };
push({ role: 'assistant', language: 'en', route: 'canned', text: `${txt('disclosure.ai')} ${txt('opener.scope')}`, contentKeys: ['disclosure.ai', 'opener.scope'], steps: [], toolCalls: [], components: [], guard: [] });
const SHOWS = [['host_card', 'host.sam', 'Meet your host.'], ['club_cover', 'cover.club'], ['ready_list', 'check.ready'], ['ready_list', 'check.steps'], ['club_card', 'club.wood'], ['events_card', undefined], ['programme', 'board.prog']];
for (const [id, selected, lead] of SHOWS) {
  const c = l.components.find((x) => x.id === id);
  push({ role: 'user', language: 'en', text: 'Tell me more about the club.' });
  const i = turns.length;
  const input = { ...(selected ? { selected } : {}), ...(lead ? { lead } : {}) };
  const props = { ...resolveCardProps(l, c, selected, { language: 'en', date: '2026-12-01', switches: {}, slots: {} }), ...(lead ? { lead } : {}) };
  for (const k of Object.keys(props)) if (!c.props[k]) delete props[k];
  push({ role: 'assistant', language: 'en', route: 'model', text: 'Here it is. Anything else?', contentKeys: [],
    steps: [{ activeTools: activeToolsFor(l, 'free'), toolChoice: 'auto' }],
    toolCalls: [{ id: `tc-${i}`, tool: `show_${id}`, by: 'model', step: 0, input, status: 'output-available', output: { shown: true, props } }],
    components: [{ instanceId: `c-${i}`, component: id, toolCallId: `tc-${i}`, input, props, a11y: { label: txt(c.a11y.label_ref), role: c.a11y.role }, bindings: {},
      actions: c.actions.map((a) => ({ id: a.id, label: txt(a.label_ref), tokenHash: tok(`${i}-${a.id}`) })) }],
    guard: [] });
}
const t = { transcriptVersion: '1.0.0', id: 'cards-en', bot: l.meta.id, lockHash: HASH, engine: { version: '0.1.0' }, origin: 'hand-written',
  session: { language: 'en', channel: 'web', startedAt: '2026-12-01T10:00:00Z', switches: {} }, turns };
mkdirSync(join(OUT, 'transcripts'));
writeFileSync(join(OUT, 'transcripts', 'cards-en.json'), JSON.stringify(t, null, 2) + '\n');
process.stdout.write(`wrote fixtures/bases/cards (lock ${HASH.slice(0, 12)}…, ${turns.length} turns)\n`);
