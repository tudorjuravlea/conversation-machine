#!/usr/bin/env node
// build.mjs — writes the intent fixtures (PLAN step 46; SPEC 31.5): fixtures/intent/base/, a clean lock of schema 1.5.0
// with an intent taxonomy, and fixtures/intent/<id>/, one per row of manifest.json, each the base with one planted
// fault. The rows are later rules until PLAN step 57, so they are judged by fixtures/intent/intent.test.mjs through
// judgeFixture(row, { includeLater: true }) (D-119).
//
// The base is fixtures/lock/minimal moved to schema 1.5.0:
//   - intent_taxonomy: roots dialog (dialog.human reserved: the user-request trigger handles it) and oos (oos.other
//     reserved), and desk with three leaves: desk.hours (ask_hours), desk.topic (ask_topic) and desk.rooms;
//   - a new intent `desk.rooms` (obligation, hand-off; its id is its path, D-093) whose recogniser is ask_topic's
//     sibling, so each must-not-match holds a must-match sentence of the other (CM-INTENT-005);
//   - a fact-topic recogniser for hours (CM-LOCK-035 asks for one from 1.4.0);
//   - oos_corpus: ten near-domain-free sentences no routing recogniser fires on (CM-INTENT-007);
//   - the refusal shape (SPEC 31.11 K3, CM-LOCK-046, from 1.5.0) on every shaped line, routed to the desk channel by
//     address, so the base stays clean for the other 1.5.0+ G0 rules; scope.out declines with the generic fallback.
// Re-run: node fixtures/intent/build.mjs (locks are written canonically with their hash files; no .lock-history).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MINIMAL = join(HERE, '..', 'lock', 'minimal');
const P = { class: 'default', decided: '2026-12-01' };
const intent = (l, id) => l.intents.find((i) => i.id === id);
const content = (l, key) => l.approved_content.find((c) => c.key === key);
const shape = (reason, alternative, person) => ({ reason: { en: reason }, alternative: { en: alternative }, person: { text: { en: person }, route: { channel: 'desk' } } });

function base() {
  const l = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  l.meta = { ...l.meta, id: 'intent-desk', name: 'Intent test desk', schemaVersion: '1.5.0' };
  // The refusal shape on every shaped line (kind refusal and fallback, the off-topic and scope.out lines, repair.fallback).
  const shaped = [
    ['fallback.generic', "I can't help with that here. You can read the desk's page instead, or write to desk@example.org.", "I can't help with that here", "read the desk's page instead", 'write to desk@example.org'],
    ['fallback.offtopic', "I can only help with the desk's hours and topics. Ask me about those instead, or write to desk@example.org.", "I can only help with the desk's hours and topics", 'Ask me about those instead', 'write to desk@example.org'],
    ['handoff.failed', 'That did not go through. Please try again later, or write to desk@example.org instead.', 'That did not go through', 'try again later', 'write to desk@example.org'],
  ];
  for (const [key, text, ...parts] of shaped) Object.assign(content(l, key), { text: { en: text }, shape: shape(...parts) });
  l.scope.out[0].destination = { kind: 'decline', content_ref: 'fallback.generic' };

  const topic = intent(l, 'ask_topic');
  topic.taxonomy = 'desk.topic';
  topic.recogniser.corpus.must_not_match.en.push('I want to book a room.');
  intent(l, 'ask_hours').taxonomy = 'desk.hours';
  // A topic recogniser, so the prefetch reaches the answer intent ask_hours on a 1.5.0 lock (CM-LOCK-035).
  l.fact_topics = [{ id: 'hours', provenance: P, recogniser: { phrases: { en: ['opening hours', 'open', 'close'] },
    corpus: { must_match: { en: ['When are you open?', 'What are your opening hours?', 'When do you close today?'] },
      must_not_match: { en: ['I need help with something.', 'I want to book a room.', 'Hello there.'] } } } }];
  l.intents.push({ id: 'desk.rooms', kind: 'obligation', description: 'Book a room at the desk.', taxonomy: 'desk.rooms',
    handler: { kind: 'handoff', content_ref: 'handoff.offer' }, provenance: P,
    recogniser: { phrases: { en: ['book a room', 'reserve a room', 'room booking'] },
      corpus: { must_match: { en: ['I want to book a room.', 'Can I reserve a room for Friday?', 'How does room booking work?'] },
        must_not_match: { en: ['I need help with something.', 'When are you open?', 'Is the room busy?'] } } } });
  l.scope.in[0].intents.push('desk.rooms');
  l.intent_taxonomy = {
    nodes: [
      { path: 'dialog', description: 'Dialogue acts: closing, repeating, asking for a person.' },
      { path: 'dialog.human', description: 'The user asks for a person; the user-request trigger handles it.', reserved: true },
      { path: 'oos', description: 'Out of scope.' },
      { path: 'oos.other', description: 'Anything the desk does not cover.', reserved: true },
      { path: 'desk', description: 'Questions about the desk.' },
      { path: 'desk.hours', description: 'Opening hours.' },
      { path: 'desk.topic', description: 'Help with a topic.' },
      { path: 'desk.rooms', description: 'Booking a room.' },
    ],
    oos_corpus: { en: [
      'What is the weather tomorrow?', 'Can you recommend a restaurant nearby?', 'Who won the match last night?',
      'How do I fix my bike chain?', 'Tell me a joke.', 'What is the capital of France?', 'Can you write my homework?',
      'Where can I park my car?', 'Is the train running late?', 'How much does a laptop cost?',
    ] },
    provenance: P,
  };
  return l;
}

// [id, rule, planted, mutate(lock), minCount, exit]
const FIXTURES = [
  ['CM-INTENT-001', 'CM-INTENT-001', 'a node at a fourth level (desk.more.deep.er)', (l) => {
    l.intent_taxonomy.nodes.push({ path: 'desk.more', description: 'More.' }, { path: 'desk.more.deep', description: 'Deeper.' },
      { path: 'desk.more.deep.er', description: 'Too deep.', reserved: true });
  }, 1, 1],
  ['CM-INTENT-001-description', 'CM-INTENT-001', 'the node desk.hours has an empty description', (l) => { l.intent_taxonomy.nodes.find((n) => n.path === 'desk.hours').description = ' '; }, 1, 1],
  ['CM-INTENT-001-oos', 'CM-INTENT-001', 'the taxonomy has no oos root (oos and oos.other removed)', (l) => { l.intent_taxonomy.nodes = l.intent_taxonomy.nodes.filter((n) => !n.path.startsWith('oos')); }, 1, 1],
  ['CM-INTENT-002', 'CM-INTENT-002', 'ask_topic names the inner node desk, so the leaf desk.topic has no intent', (l) => { intent(l, 'ask_topic').taxonomy = 'desk'; }, 1, 1],
  ['CM-INTENT-002-missing', 'CM-INTENT-002', 'a schema 1.5.0 lock without an intent_taxonomy', (l) => { delete l.intent_taxonomy; }, 1, 1],
  ['CM-INTENT-003', 'CM-INTENT-003', 'the intent id ask.rooms contains a dot but its path is desk.rooms', (l) => {
    intent(l, 'desk.rooms').id = 'ask.rooms';
    l.scope.in[0].intents = l.scope.in[0].intents.map((i) => (i === 'desk.rooms' ? 'ask.rooms' : i));
  }, 1, 1],
  ['CM-INTENT-004', 'CM-INTENT-004', 'ask_topic\'s must-match sentence "I need help with room booking." fires desk.rooms', (l) => {
    intent(l, 'ask_topic').recogniser.corpus.must_match.en.push('I need help with room booking.');
  }, 1, 1],
  ['CM-INTENT-004-fold', 'CM-INTENT-004', 'ask_topic says "resume review" and desk.rooms "résumé": they collide only after diacritic folding', (l) => {
    const a = intent(l, 'ask_topic').recogniser;
    a.phrases.en.push('resume review');
    a.corpus.must_match.en.push('Can you do a resume review?');
    const b = intent(l, 'desk.rooms').recogniser;
    b.phrases.en.push('résumé');
    b.corpus.must_match.en.push('Can I print my résumé here?');
  }, 1, 1],
  ['CM-INTENT-004-precedence', 'CM-INTENT-004', 'the collision of CM-INTENT-004 with a precedence record naming desk.rooms as winner, which comes later in lock order', (l) => {
    intent(l, 'ask_topic').recogniser.corpus.must_match.en.push('I need help with room booking.');
    l.intent_taxonomy.precedence = [{ winner: 'desk.rooms', loser: 'ask_topic', decision_id: 'DEC-001' }];
  }, 1, 1],
  ['CM-INTENT-005', 'CM-INTENT-005', 'ask_topic\'s must-not-match holds no must-match sentence of its sibling desk.rooms', (l) => {
    const m = intent(l, 'ask_topic').recogniser.corpus.must_not_match.en;
    m[m.indexOf('I want to book a room.')] = 'Is the room busy?';
  }, 1, 1],
  ['CM-INTENT-006', 'CM-INTENT-006', 'desk.rooms has 30 must-match sentences and ask_topic 3 (WARN)', (l) => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'today', 'tomorrow', 'next week'];
    const rooms = intent(l, 'desk.rooms').recogniser.corpus.must_match.en;
    rooms.push(...days.map((d) => `I want to book a room for ${d}.`), ...days.map((d) => `Can I reserve a room for ${d}?`), ...days.slice(0, 7).map((d) => `Is room booking open for ${d}?`));
  }, 1, 0],
  ['CM-INTENT-007', 'CM-INTENT-007', 'the out-of-scope sentence "Can I reserve a room for Friday?" fires desk.rooms', (l) => { l.intent_taxonomy.oos_corpus.en[9] = 'Can I reserve a room for Friday?'; }, 1, 1],
  ['CM-INTENT-007-short', 'CM-INTENT-007', 'the out-of-scope corpus holds 9 sentences', (l) => { l.intent_taxonomy.oos_corpus.en.pop(); }, 1, 1],
  ['CM-INTENT-008', 'CM-INTENT-008', 'a narrowMatch mapping with one target', (l) => {
    l.intent_taxonomy.mappings = [{ from: 'room_booking', to: ['desk.rooms'], relation: 'narrowMatch', date: '2026-12-01', change_note: 'Split from the old room intent.', decision_id: 'DEC-001' }];
  }, 1, 1],
];

function writeBot(dir, lock) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cpSync(join(MINIMAL, 'sources'), join(dir, 'sources'), { recursive: true });
  cpSync(join(MINIMAL, 'capture'), join(dir, 'capture'), { recursive: true });
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
}

writeBot(join(HERE, 'base'), base());
const manifest = [];
for (const [id, rule, planted, mutate, minCount, exit] of FIXTURES) {
  const lock = base();
  mutate(lock);
  const dir = join(HERE, id);
  writeBot(dir, lock);
  writeFileSync(join(dir, 'NOTE.md'), `# ${id} negative fixture\n\nA copy of \`fixtures/intent/base\` with one planted fault: ${planted}.\n\n${rule} is a later rule until PLAN step 57: \`fixtures/intent/intent.test.mjs\` judges this folder with later rules included, and it must report ${rule} (at least ${minCount}) and no other rule, and exit ${exit}.\n`);
  manifest.push({ id, rule, gate: 'G0', files: ['conversation-lock.json'], minCount, planted, exit });
}
writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ base: 'fixtures/intent/base', fixtures: manifest }, null, 2) + '\n');
process.stdout.write(`wrote the base and ${manifest.length} fixtures\n`);
