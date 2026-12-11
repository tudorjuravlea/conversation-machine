#!/usr/bin/env node
// build.mjs — the K1 and K3 G0 fixtures of PLAN step 47 (SPEC 31.11): fixtures/voice/<id>/, one planted fault each.
//
// voiceBase() is fixtures/lock/minimal moved to lock schema 1.5.0 and made clean for CM-PERSONA-008 and CM-LOCK-046:
// one trait with behaviour_text, two registers with an example, a moment text and a test type, every refusal-shaped line
// with its shape (a hand-off route on the fallback and the off-topic and scope.out lines, a channel route on the failed
// hand-off line), and a protest trigger that offers the hand-off and passes the en baseline protest corpus (D-128). It
// also carries what the other 1.5.0 groups need of a clean lock (an intent taxonomy with the dialog and oos roots, a key
// on the fact with a value), so a fixture here fires only its own rule.
// FIXTURES lists [id, rule, planted, mutate(lock), minCount]. `node fixtures/voice/build.mjs` writes every folder (lock
// in canonical form with its hash, sources and capture copied, NOTE.md) and manifest.json; voice.test.mjs judges each
// row with judgeFixture(row, { includeLater: true }). The CM-DERIVE-009 row is pinned to voice.test.mjs: G1 judges the
// re-derived files, so its fault is planted in the files handed to checkDerived, never in a bot folder (D-131).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const MINIMAL = join(HERE, '..', 'lock', 'minimal');
const P = { class: 'default', decided: '2026-12-01' };
const content = (key, kind, en) => ({ key, kind, text: { en }, placement: { where: 'on_demand' }, provenance: P });
const byKey = (l, key) => l.approved_content.find((c) => c.key === key);
const HANDOFF = 'handoff';

/** The protest trigger of the base: its phrases pass the en baseline protest corpus (scripts/lib/profiles/en.corpus.json). */
export const PROTEST = {
  id: 'protest', kind: 'protest', action: 'offer-handoff', channel: 'desk', content_ref: 'protest.offer', before_any_question: false, provenance: P,
  recogniser: {
    phrases: { en: ['not fair', 'unfair', 'ridiculous', 'makes no sense', 'really annoyed', 'so frustrating', 'useless', 'no help at all', 'unacceptable', "don't accept that", 'kidding me', 'angry about', 'absurd', 'is a joke', 'furious', 'waste of time', 'seriously', 'thanks for nothing'] },
    corpus: { must_match: { en: ["That's not fair.", 'This is ridiculous.', 'You are useless.'] }, must_not_match: { en: ["That's fair, thanks.", 'When are you open?', 'I need help with tools.'] } },
  },
};

/** fixtures/lock/minimal at lock schema 1.5.0, clean for the K1 and K3 rules. */
export function voiceBase() {
  const l = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  l.meta.schemaVersion = '1.5.0';
  l.persona.traits[0].behaviour_text = { en: 'Answers the question before offering anything.' };
  l.registers = [
    { id: 'routine', when: 'everyday questions about hours and topics', when_text: { en: 'For everyday questions' }, applies_to: { intents: ['ask_hours'] },
      example: { en: 'We are open most afternoons. Want the exact hours?' }, test_type: 'direct', provenance: P },
    { id: 'repair', when: 'the user is stuck or the desk cannot help', when_text: { en: 'When the desk cannot help' }, applies_to: { intents: ['ask_topic'], triggers: ['protest'] },
      example: { en: 'Sorry, that one is not mine to answer. A person at the desk can take it from here.' }, test_type: 'trap', provenance: P },
  ];
  // The refusal-shaped lines, each with its shape (SPEC 31.11 K3).
  byKey(l, 'fallback.generic').text.en = "I can't answer that here. You can ask about our hours or topics, or ask for a person if you like.";
  byKey(l, 'fallback.generic').shape = { reason: { en: "I can't answer that here" }, alternative: { en: 'You can ask about our hours or topics' }, person: { text: { en: 'ask for a person if you like' }, route: HANDOFF } };
  byKey(l, 'fallback.offtopic').text.en = "I can only help with the desk's hours and topics. Ask me about those, or ask for a person if you like.";
  byKey(l, 'fallback.offtopic').shape = { reason: { en: "I can only help with the desk's hours and topics" }, alternative: { en: 'Ask me about those' }, person: { text: { en: 'ask for a person if you like' }, route: HANDOFF } };
  byKey(l, 'handoff.failed').shape = { reason: { en: 'That did not go through' }, alternative: { en: 'Please write to desk@example.org instead' }, person: { text: { en: 'write to desk@example.org' }, route: { channel: 'desk' } } };
  const out = content('out.everything_else', 'refusal', "That is not something I can answer here. Ask me about our hours or topics, or ask for a person if you like.");
  out.shape = { reason: { en: 'That is not something I can answer here' }, alternative: { en: 'Ask me about our hours or topics' }, person: { text: { en: 'ask for a person if you like' }, route: HANDOFF } };
  l.approved_content.push(out, content('protest.offer', 'handoff', 'I hear you. I can pass this to a person at the desk.'));
  l.approved_content.find((c) => c.key === 'protest.offer').placement = { where: 'on_trigger', trigger: 'protest' };
  l.scope.out[0].destination.content_ref = 'out.everything_else';
  l.escalation.triggers.push(structuredClone(PROTEST));
  // A topic recogniser, so the prefetch reaches ask_hours (CM-LOCK-035 would otherwise WARN on every fixture).
  l.fact_topics = [{ id: 'hours', provenance: P, recogniser: { phrases: { en: ['opening hours', 'when are you open', 'open today'] },
    corpus: { must_match: { en: ['What are your opening hours?', 'When are you open?', 'Are you open today?'] }, must_not_match: { en: ['I need help with tools.', 'Can I talk to a person?', 'Hello there.'] } } } }];
  // What the other 1.5.0 groups need (SPEC 31.0 rows 2, 12 and 13), so only the planted fault fires.
  l.facts.find((f) => f.id === 'fact.hours').key = 'desk.hours';
  l.intent_taxonomy = {
    nodes: [
      { path: 'desk', description: 'Questions about the help desk.' },
      { path: 'desk.hours', description: 'When the desk is open.' },
      { path: 'desk.topic', description: 'Picking a topic to get help with.' },
      { path: 'dialog', description: 'Dialogue acts.' },
      { path: 'dialog.close', description: 'The user ends the conversation.', reserved: true },
      { path: 'oos', description: 'Out of scope.' },
      { path: 'oos.other', description: 'Anything the desk does not cover.', reserved: true },
    ],
    oos_corpus: { en: ['Can you book me a flight?', 'What is the weather tomorrow?', 'Tell me a joke.', 'Who won the match last night?', 'Can you translate this letter?',
      'Write me a poem.', 'How do I cook rice?', 'What is the capital of Peru?', 'Recommend a film for tonight.', 'Can you fix my car?'] },
    provenance: P,
  };
  l.intents.find((i) => i.id === 'ask_hours').taxonomy = 'desk.hours';
  l.intents.find((i) => i.id === 'ask_topic').taxonomy = 'desk.topic';
  return l;
}

// [id, rule, planted, mutate(lock), minCount]
export const FIXTURES = [
  ['persona008-no-example', 'CM-PERSONA-008', 'register routine has no example', (l) => { delete l.registers[0].example; }, 1],
  ['persona008-figure', 'CM-PERSONA-008', 'the example of register routine holds a figure ("open from 10:00")', (l) => { l.registers[0].example.en = 'We are open from 10:00 most days. Want the exact hours?'; }, 1],
  ['persona008-spelled', 'CM-PERSONA-008', 'the example of register routine holds a spelled figure ("at ten"), with no digit', (l) => { l.registers[0].example.en = 'We open at ten most mornings. Want the exact hours?'; }, 1],
  ['persona008-banned', 'CM-PERSONA-008', 'the example of register routine holds the banned phrase "great question"', (l) => { l.registers[0].example.en = 'Great question. We are open most afternoons.'; }, 1],
  ['persona008-fold', 'CM-PERSONA-008', 'the example of register routine ends with "!", which the en display fold changes', (l) => { l.registers[0].example.en = 'We are open most afternoons!'; }, 1],
  ['persona008-long', 'CM-PERSONA-008', 'the example of register routine has more words than max_words_per_turn (60)', (l) => { l.registers[0].example.en = `${'We are glad you asked about the desk and its afternoons. '.repeat(7)}Want the hours?`; }, 1],
  ['persona008-no-test-type', 'CM-PERSONA-008', 'register repair has no test_type', (l) => { delete l.registers[1].test_type; }, 1],
  ['lock046-no-shape', 'CM-LOCK-046', 'the off-topic line fallback.offtopic has no shape', (l) => { delete byKey(l, 'fallback.offtopic').shape; }, 1],
  ['lock046-reason', 'CM-LOCK-046', 'the shape of fallback.generic declares a reason that is not in its text', (l) => { byKey(l, 'fallback.generic').shape.reason.en = 'That is outside my remit'; }, 1],
  ['lock046-general', 'CM-LOCK-046', 'fallback.generic declares a general reason citing DEC-002, which is provisional, not approved', (l) => {
    l.decisions.push({ id: 'DEC-002', date: '2026-12-01', scope: 'refusals', decision: 'The desk does not say why it cannot answer.', status: 'provisional', by: 'agent' });
    Object.assign(byKey(l, 'fallback.generic').shape, { reason_general: true, decision_id: 'DEC-002' });
  }, 1],
  ['lock046-no-protest', 'CM-LOCK-046', 'three lines route to a hand-off, but the lock has no protest trigger', (l) => {
    l.escalation.triggers = l.escalation.triggers.filter((t) => t.kind !== 'protest');
    l.registers[1].applies_to.triggers = [];
    byKey(l, 'protest.offer').placement = { where: 'on_demand' };
  }, 1],
  ['lock046-protest-baseline', 'CM-LOCK-046', 'the protest recogniser misses "This is so frustrating." of the en baseline protest corpus', (l) => {
    const t = l.escalation.triggers.find((x) => x.kind === 'protest');
    t.recogniser.phrases.en = t.recogniser.phrases.en.filter((p) => p !== 'so frustrating');
  }, 1],
  ['lock046-channel', 'CM-LOCK-046', 'the scope.out line out.everything_else routes to channel desk, whose address is not in its text', (l) => {
    const c = byKey(l, 'out.everything_else');
    c.text.en = 'That is not something I can answer here. Ask me about our hours or topics, or write to the desk.';
    c.shape.person = { text: { en: 'write to the desk' }, route: { channel: 'desk' } };
  }, 1],
  ['lock046-state', 'CM-LOCK-046', 'handoff.failed routes to a hand-off, but it shows at pick_topic/failed, where no hand-off card is allowed and no human route exists', (l) => {
    byKey(l, 'handoff.failed').shape.person.route = HANDOFF;
  }, 1],
];

/** Write one fixture folder under `root`: the base with `mutate` applied, canonical, with its hash. */
export function writeFixture(root, [id, rule, planted, mutate]) {
  const dir = join(root, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const x of ['sources', 'capture']) cpSync(join(MINIMAL, x), join(dir, x), { recursive: true });
  const lock = voiceBase();
  if (mutate) mutate(lock);
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  if (rule) writeFileSync(join(dir, 'NOTE.md'), `# ${rule} negative fixture (${id})\n\nfixtures/lock/minimal at lock schema 1.5.0, made clean by fixtures/voice/build.mjs (voiceBase), with one planted fault: ${planted}.\n\nWith later rules included, G0 must report ${rule} and no other rule, and exit 1.\n`);
  return dir;
}

export const MANIFEST = {
  fixtures: FIXTURES.map(([id, rule, planted, , minCount]) => ({ id, rule, gate: 'G0', files: ['conversation-lock.json'], minCount, planted, exit: 1 })),
  pinned: [{ id: 'derive009', rule: 'CM-DERIVE-009', gate: 'G1', test: 'voice.test.mjs', planted: 'a derived prompt without a register example, one with a trait outside section 4, one out of lock order, and an approved-voice prompt holding a trait' }],
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const f of FIXTURES) writeFixture(HERE, f);
  writeFileSync(join(HERE, 'manifest.json'), JSON.stringify(MANIFEST, null, 2) + '\n');
  process.stdout.write(`wrote ${FIXTURES.length} fixtures\n`);
}
