#!/usr/bin/env node
// build.mjs — writes the G3 negative fixtures: fixtures/ui/<rule>/transcript.json (SPEC 15, 19).
//
// Each fixture is a clean makerspace transcript (examples/makerspace/transcripts/) with one planted payload
// fault that G2 does not see, so G2 passes and G3 runs. manifest.json lists { id, rule, gate, files, minCount,
// planted, base, turn, lock? }. A fixture that needs a cap the makerspace lock does not set (CM-UI-015) carries
// its own patched lock in its folder and names it in `lock`. Re-run: node fixtures/ui/build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { briefLock, briefSession } from '../lib/brief-session.mjs';
import { canonicalize, canonicalHash } from '../../scripts/lib/canonical.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const EX = join(HERE, '..', 'bases', 'makerspace-1.3'); // the pre-1.4.0 makerspace, frozen as a rule-fixture base (PLAN step 35)
const lock = parseStrict(readFileSync(join(EX, 'conversation-lock.json')));
const base = (name) => parseStrict(readFileSync(join(EX, 'transcripts', `${name}.json`)));
const text = (key, lang = 'en') => lock.approved_content.find((c) => c.key === key).text[lang];
const options = (lang = 'en') => [{ id: 'opt.prices', label: text('opt.prices', lang) }, { id: 'opt.book', label: text('opt.book', lang) }, { id: 'opt.visit', label: text('opt.visit', lang) }];
const tok = (c) => c.repeat(64);
const picker = (t) => t.turns[2].components[0];
const setLead = (t, lead) => { t.turns[2].toolCalls[1].input.lead = lead; picker(t).input.lead = lead; picker(t).props.lead = lead; };
const chips = (id, call, lead) => ({ instanceId: id, component: 'start_options', toolCallId: call, input: { lead }, props: { lead, options: options() }, a11y: { label: text('label.start_options'), role: 'group' }, bindings: {}, actions: [{ id: 'select', label: text('label.choose'), tokenHash: tok('d') }] });
const factsCard = (t, i, note) => {
  const out = t.turns[i].toolCalls[0].output;
  t.turns[i].toolCalls.push({ id: `tc-${i}-2`, tool: 'show_facts_card', by: 'model', step: 1, input: { note }, status: 'output-available', output: { shown: true } });
  t.turns[i].components.push({ instanceId: `c-${i}-1`, component: 'facts_card', toolCallId: `tc-${i}-2`, input: { note }, props: { note, rows: out.facts }, a11y: { label: text('label.facts'), role: 'region' }, bindings: { rows: { toolCallId: `tc-${i}-1`, pointer: '/facts' } }, actions: [] });
};

// The 1.3.0 features base (fixtures/bases/build.mjs): its lock and clean transcripts.
const FEATURES = join(HERE, '..', 'bases', 'features');
const featuresLock = parseStrict(readFileSync(join(FEATURES, 'conversation-lock.json')));
// D-328: the next-step chips as the server writes them into the transcript: the lock's own labels and actions, no show call behind them.
const serverChips = (l, componentId, instanceId) => {
  const c = l.components.find((x) => x.id === componentId);
  const say = (key) => l.approved_content.find((x) => x.key === key).text.en;
  return { instanceId, component: c.id, input: {}, props: { options: c.options.map((o) => ({ id: o.id, label: say(o.label_ref) })) }, a11y: { label: say(c.a11y.label_ref), role: c.a11y.role }, bindings: {},
    actions: c.actions.map((a) => ({ id: a.id, label: say(a.label_ref), tokenHash: tok('d') })) };
};
// The features lock's closed-workshop answer (ask_workshop, switch case "break") is a canned content turn in free: it declares the chips.
const declareWorkshopNext = (l) => { l.intents.find((i) => i.id === 'ask_workshop').next = 'start_options'; };
const featureBase = (name) => parseStrict(readFileSync(join(FEATURES, 'transcripts', `${name}.json`)));
// The 1.4.0 cards base (fixtures/bases/cards.build.mjs): the six record-fed kinds; its assistant turns 2 to 14 show, in
// order, host_card, club_cover, ready_list (for/not-for), ready_list (steps), club_card, events_card and programme.
const CARDS = join(HERE, '..', 'bases', 'cards');
const cardsBase = (name) => parseStrict(readFileSync(join(CARDS, 'transcripts', `${name}.json`)));
const cardAt = (t, i) => t.turns[i].components[0];
// D-330: the topic-chips base (fixtures/bases/topic-chips.build.mjs): the makerspace with ask_hours (informational, answered from the
// facts) declaring start_options; its transcript shows the chips after the facts-answered hours turn (turn 2).
const TOPIC_CHIPS = join(HERE, '..', 'bases', 'topic-chips');
const topicChipsBase = (name) => parseStrict(readFileSync(join(TOPIC_CHIPS, 'transcripts', `${name}.json`)));

// The show tool returns the props the renderer draws (SPEC 14.2): after a fixture's mutation, every show call that
// rendered a payload carries that payload's props, so only the planted fault differs (M2-EVAL E2-01).
const syncShowProps = (t) => {
  for (const turn of t.turns) for (const p of turn.components ?? []) {
    const c = (turn.toolCalls ?? []).find((x) => x.id === p.toolCallId);
    if (c && c.tool === `show_${p.component}` && c.status === 'output-available' && c.output?.shown === true) c.output = { shown: true, props: structuredClone(p.props) };
  }
};

// [rule, base transcript, planted fault, turn, mutate(t), { lockPatch }?]
export const FIXTURES = [
  ['CM-UI-002', 'mk-book-en', 'the approved name turn (4) also renders start_options, which is allowed only in free', 4, (t) => {
    t.turns[4].components.push({ instanceId: 'c-4-1', component: 'start_options', input: {}, props: { options: options() }, a11y: { label: text('label.start_options'), role: 'group' }, bindings: {}, actions: [{ id: 'select', label: text('label.choose'), tokenHash: tok('d') }] });
  }],
  ['CM-UI-003', 'mk-book-en', 'the slot picker lead (turn 2) keeps a long dash, which the display fold changes', 2, (t) => { setLead(t, 'Here are the next slots — pick one.'); }],
  ['CM-UI-004', 'mk-book-en', 'the slot picker (turn 2) offers five slots; the cap is four buttons', 2, (t) => {
    const slots = [1, 2, 3, 4, 5].map((n) => ({ id: `s-${n}`, label: `Sat 14 Mar, 1${n}:00`, spaces_left: '3 spaces' }));
    t.turns[2].toolCalls[0].output.slots = slots;
    picker(t).props.slots = structuredClone(slots);
  }],
  ['CM-UI-006', 'mk-hours-en', 'turn 4 shows two option-bearing components', 4, (t) => {
    t.turns[4].toolCalls.push({ id: 'tc-4-2', tool: 'show_start_options', by: 'model', step: 1, input: { lead: 'Pick one.' }, status: 'output-available', output: { shown: true } },
      { id: 'tc-4-3', tool: 'show_start_options', by: 'model', step: 1, input: { lead: 'Or this.' }, status: 'output-available', output: { shown: true } });
    t.turns[4].components.push(chips('c-4-1', 'tc-4-2', 'Pick one.'), chips('c-4-2', 'tc-4-3', 'Or this.'));
  }],
  ['CM-UI-010', 'mk-book-en', 'the slot picker (turn 2) has an empty accessible name', 2, (t) => { picker(t).a11y.label = ''; }],
  ['CM-UI-011', 'mk-book-en', 'the slot picker props (turn 2) carry an extra key', 2, (t) => { picker(t).props.extra = 'x'; }],
  ['CM-UI-012', 'mk-book-en', 'the bound slots prop (turn 2) has no bindings entry', 2, (t) => { picker(t).bindings = {}; }],
  ['CM-UI-013', 'mk-book-en', 'the bound slots prop (turn 2) differs from the tool output it names', 2, (t) => { picker(t).props.slots[0].spaces_left = '9 spaces'; }],
  ['CM-UI-014', 'mk-book-en', 'the change action on the confirm card (turn 8) has no token', 8, (t) => { delete t.turns[8].components[0].actions.find((a) => a.id === 'change').tokenHash; }],
  ['CM-UI-015', 'mk-book-en', 'the slot picker (turn 2) shows two items; this lock caps it at one', 2, () => {}, { lockPatch: (l) => { l.components.find((c) => c.id === 'slot_picker').caps.max_items = 1; } }],
  ['CM-UI-016', 'mk-hours-en', 'a facts card note (turn 2) points to a URL that is in no links entry', 2, (t) => { factsCard(t, 2, 'More at https://example.com/hours.'); }],
  ['CM-UI-017', 'mk-book-en', 'the slot picker lead (turn 2) carries markup', 2, (t) => { setLead(t, '<b>Here</b> are the next slots.'); }],
  ['CM-GROUND-003', 'mk-hours-en', 'a facts card note (turn 2) carries a figure', 2, (t) => { factsCard(t, 2, 'Open until 22:00 on weekdays.'); }],
  ['CM-HANDOFF-003', 'mk-person-en', 'the hand-off event (turn 5) leaves out the required reason field', 5, (t) => { delete t.turns[5].payload.reason; }],
  // 1.3.0 rules, on the features base (fixtures/bases/features).
  ['CM-UI-018', 'ft-card-en', 'the prices card (turn 2) shows the day pass row, which its membership subset leaves out', 2, (t) => {
    t.turns[2].components[0].props.rows = structuredClone(t.turns[2].toolCalls[0].output.facts.filter((f) => f.id.startsWith('fact.price.')));
  }, { base: 'features' }],
  ['CM-HANDOFF-010', 'mk-person-en', 'the hand-off card (turn 2) shows a brief whose language is es; the session is in en', 2, (t) => { t.turns[2].components[0].props.brief.language = 'es'; }, { brief: true }],
  ['CM-UI-019', 'cards-en', 'the community card (turn 10) shows 40 members; its fact says 25', 10, (t) => { cardAt(t, 10).props.member_count = { display: '40', canonical: '40' }; }, { base: 'cards' }],
  ['CM-UI-020', 'cards-en', 'the cover card (turn 4) shows a page link as its image', 4, (t) => { cardAt(t, 4).props.image.url = 'https://example.org/club'; }, { base: 'cards' }],
  ['CM-UI-021', 'cards-en', 'the community card\'s join link-out (turn 10) carries no token', 10, (t) => { delete cardAt(t, 10).actions[0].tokenHash; }, { base: 'cards' }],
  ['CM-UI-022', 'cards-en', 'the calendar card (turn 12) lists its events out of date order', 12, (t) => { cardAt(t, 12).props.events.reverse(); }, { base: 'cards' }],
  ['CM-UI-023', 'cards-en', 'the steps checklist (turn 8) marks "Pick a topic" done; the topic slot is unfilled', 8, (t) => { cardAt(t, 8).props.items[0].done = true; }, { base: 'cards' }],
  // 1.7.0 (D-327): the facts card may not come back within one user turn; it is shown at turn 2 and again at turn 4, and the second show was not denied.
  ['CM-UI-024', 'mk-hours-en', 'the facts card (repeat: not within 1 turn) is shown at turn 2 and again at turn 4, and the second show was not denied', 4, (t) => { factsCard(t, 2, 'Here is what we have.'); factsCard(t, 4, 'Here is what we have.'); }, { lockPatch: (l) => { l.components.find((c) => c.id === 'facts_card').repeat = { not_within_turns: 1 }; } }],
  // E68-02: a tool_recently_shown denial where no earlier show exists (the first show of the card) is a fault of its own.
  ['CM-UI-024', 'mk-hours-en', 'the facts card (repeat: not within 1 turn) is refused as tool_recently_shown at turn 2, where nothing was shown before', 2, (t) => {
    t.turns[2].toolCalls.push({ id: 'tc-2-2', tool: 'show_facts_card', by: 'model', step: 1, input: { note: 'Here is what we have.' }, status: 'output-denied', refusal: { code: 'tool_recently_shown' } });
  }, { id: 'CM-UI-024-denial', lockPatch: (l) => { l.components.find((c) => c.id === 'facts_card').repeat = { not_within_turns: 1 }; } }],
  // D-328: next-step chips. ft-break-en turn 2 is the canned closed-workshop line of ask_workshop.
  ['CM-UI-025', 'ft-break-en', 'the closed-workshop line (turn 2) shows the chips start_options, but its intent ask_workshop declares no next', 2, (t) => { t.turns[2].components.push(serverChips(featuresLock, 'start_options', 'c-2-0')); }, { base: 'features' }],
  ['CM-UI-025', 'ft-break-en', 'ask_workshop declares next start_options, but the closed-workshop line (turn 2) shows no chips', 2, () => {}, { base: 'features', lockPatch: declareWorkshopNext, id: 'CM-UI-025-missing' }],
  ['CM-UI-025', 'ft-break-en', 'the server chips (turn 2) name the show call tc-nope, which the canned turn does not hold', 2, (t) => { t.turns[2].components.push({ ...serverChips(featuresLock, 'start_options', 'c-2-0'), toolCallId: 'tc-nope' }); }, { base: 'features', lockPatch: declareWorkshopNext, id: 'CM-UI-025-forged' }],
  ['CM-UI-025', 'ft-break-en', 'the server chips (turn 2) carry a lead the model did not write but the transcript has,', 2, (t) => { const c = serverChips(featuresLock, 'start_options', 'c-2-0'); c.props.lead = 'Pick the premium plan today.'; t.turns[2].components.push(c); }, { base: 'features', lockPatch: declareWorkshopNext, id: 'CM-UI-025-model-prop' }],
  ['CM-UI-025', 'tc-hours-en', 'the facts-answered hours turn (turn 2) answers ask_hours, which declares next start_options, but shows no chips', 2, (t) => { t.turns[2].components = []; }, { base: 'topic-chips', id: 'CM-UI-025-topic' }],
  ['CM-HANDOFF-007', 'ft-listen-en', 'the hand-off payload (turn 7) says role visitor; the replayed listen slot says member', 7, (t) => { t.turns[7].payload.role = 'visitor'; }, { base: 'features' }],
];

const manifest = [];
for (const [rule, b, planted, turn, mutate, opts = {}] of FIXTURES) {
  const t = opts.brief ? briefSession() : opts.base === 'features' ? featureBase(b) : opts.base === 'cards' ? cardsBase(b) : opts.base === 'topic-chips' ? topicChipsBase(b) : base(b);
  const id = opts.id ?? rule;
  t.id = `fx-ui-${id.toLowerCase()}`;
  mutate(t);
  syncShowProps(t);
  const dir = join(HERE, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir);
  const entry = {};
  if (opts.base === 'features') {
    // A fixture on the 1.3.0 features base names that base's lock (D-039), by a path relative to the fixture folder; with a
    // lockPatch it carries its own patched copy.
    entry.lock = '../../bases/features/conversation-lock.json';
    entry.baseBot = 'fixtures/bases/features';
    if (opts.lockPatch) {
      const l = structuredClone(featuresLock);
      opts.lockPatch(l);
      writeFileSync(join(dir, 'conversation-lock.json'), canonicalize(l));
      t.lockHash = canonicalHash(l);
      entry.lock = 'conversation-lock.json';
    }
  } else if (opts.brief) {
    const l = briefLock();
    writeFileSync(join(dir, 'conversation-lock.json'), canonicalize(l));
    t.lockHash = canonicalHash(l);
    entry.lock = 'conversation-lock.json';
  } else if (opts.base === 'cards') {
    entry.lock = '../../bases/cards/conversation-lock.json';
    entry.baseBot = 'fixtures/bases/cards';
  } else if (opts.base === 'topic-chips') {
    entry.lock = '../../bases/topic-chips/conversation-lock.json';
    entry.baseBot = 'fixtures/bases/topic-chips';
  } else if (opts.lockPatch) {
    const l = structuredClone(lock);
    opts.lockPatch(l);
    writeFileSync(join(dir, 'conversation-lock.json'), canonicalize(l));
    t.lockHash = canonicalHash(l);
    entry.lock = 'conversation-lock.json';
  }
  writeFileSync(join(dir, 'transcript.json'), JSON.stringify(t, null, 2) + '\n');
  writeFileSync(join(dir, 'NOTE.md'), `# ${rule} negative fixture\n\nA copy of \`${opts.base ? `fixtures/bases/${opts.base}` : 'fixtures/bases/makerspace-1.3'}/transcripts/${b}.json\` with one planted payload fault: ${planted}.\n\nG2 on the makerspace lock passes; G3 must report ${rule} at turn ${turn} and no other rule.\n`);
  manifest.push({ id, rule, gate: 'G3', files: ['transcript.json'], minCount: 1, planted, base: b, turn, ...entry });
}
writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ lock: 'fixtures/bases/makerspace-1.3', fixtures: manifest }, null, 2) + '\n');
process.stdout.write(`wrote ${manifest.length} fixtures\n`);
