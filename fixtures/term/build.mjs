#!/usr/bin/env node
// build.mjs — writes the term fixtures (SPEC 31.4, PLAN step 45): fixtures/term/base/ and one folder per planted fault.
//
// base/  fixtures/lock/minimal plus a clean SKOS-shaped vocabulary (VOCAB below): four concepts with every label
//        class, broader and related links, and the ask_topic recogniser listing the term "tool" with its phrases
//        expanded. G0 with the later rules reports nothing on it (fixtures/term/term.test.mjs).
// G0 rows: a copy of base/ with one planted fault, judged by G0 (conversation-lock.json and its hash).
// G2 and G3 rows: a clean transcript of fixtures/bases/makerspace-1.3 with one planted fault, judged on that lock plus
//        the concept "induction" (forbidden "orientation"), which each folder carries as its own conversation-lock.json.
// manifest.json lists { id, rule, gate, files, minCount, planted, exit } (G0) or { ..., transcript, turn, lock } (G2,
// G3); its `lock` names the makerspace-1.3 base, though each G2 and G3 row is judged on its own lock file.
// Every rule here is `later` until PLAN step 57: `cm negatives` counts these rows, term.test.mjs judges them with
// judgeFixture(row, { includeLater: true }). Re-run after changing a base: node fixtures/term/build.mjs
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MINIMAL = join(HERE, '..', 'lock', 'minimal');
const MAKER = join(HERE, '..', 'bases', 'makerspace-1.3');
const P = { class: 'default', decided: '2026-12-01' };

/** The clean vocabulary added to fixtures/lock/minimal. */
export function vocab(l) {
  l.terms.push(
    { id: 'space', pref_label: { en: 'space' }, definition: { en: 'A place at the desk that people can use.' }, provenance: P },
    { id: 'room', pref_label: { en: 'room' }, alt_labels: { en: ['meeting room'] }, hidden_labels: { en: ['rooom'] }, forbidden_labels: { en: ['hall'] },
      definition: { en: 'A closed space people can book.' }, scope_note: { en: 'Not the open workshop floor.' }, broader: ['space'], provenance: P },
    { id: 'tool', pref_label: { en: 'tool' }, alt_labels: { en: ['equipment'] }, hidden_labels: { en: ['tol'] }, definition: { en: 'Something the desk lends.' },
      related: ['room'], change_notes: [{ date: '2026-12-01', note: 'Added with the vocabulary.' }], provenance: P },
    { id: 'topic', pref_label: { en: 'topic' }, definition: { en: 'What a question is about.' }, provenance: P },
  );
  const rec = l.intents.find((i) => i.id === 'ask_topic').recogniser;
  rec.phrases.en.push('tool', 'equipment');
  rec.terms = [{ term: 'tool', classes: ['pref', 'alt'] }];
}
const term = (l, id) => l.terms.find((t) => t.id === id);
const content = (l, key) => l.approved_content.find((c) => c.key === key);

// [id, rule, planted, mutate(lock), minCount]
const G0 = [
  ['CM-TERM-001', 'CM-TERM-001', 'the alternative label "Room" of term room equals its preferred label "room" after the match fold', (l) => { term(l, 'room').alt_labels.en.push('Room'); }, 1],
  ['CM-TERM-002', 'CM-TERM-002', 'term cv has the preferred label "résumé" and term continue the alternative label "resume": the same label only after folding, with no homograph record',
    (l) => { l.terms.push({ id: 'cv', pref_label: { en: 'résumé' }, definition: { en: 'A summary of someone\'s work history.' }, provenance: P },
      { id: 'continue', pref_label: { en: 'continue' }, alt_labels: { en: ['resume'] }, definition: { en: 'Go on with a conversation that stopped.' }, provenance: P }); }, 1],
  ['CM-TERM-002-forbidden', 'CM-TERM-002', 'term room forbids the label "equipment", which term tool uses as an alternative label (M6-EVAL E6-16)',
    (l) => { term(l, 'room').forbidden_labels = { en: ['equipment'] }; }, 1],
  ['CM-TERM-003', 'CM-TERM-003', 'space names room as broader while room names space: a broader cycle', (l) => { term(l, 'space').broader = ['room']; }, 1],
  ['CM-TERM-003-related', 'CM-TERM-003', 'term room is related to space, which is on its own broader path', (l) => { term(l, 'room').related = ['space']; }, 1],
  ['CM-TERM-004', 'CM-TERM-004', 'concept tool has no definition', (l) => { delete term(l, 'tool').definition; }, 1],
  ['CM-TERM-005', 'CM-TERM-005', 'the approved line answer.topic says the hidden misspelling "rooom" of term room', (l) => { content(l, 'answer.topic').text.en = 'Thanks. A person at the desk can help with that rooom.'; }, 1],
  ['CM-TERM-006', 'CM-TERM-006', 'ask_topic lists term tool (pref, alt) but its phrases lack the alternative label "equipment"', (l) => { const r = l.intents.find((i) => i.id === 'ask_topic').recogniser; r.phrases.en = r.phrases.en.filter((p) => p !== 'equipment'); }, 1],
];

/** The makerspace-1.3 lock plus the concept the G2 and G3 rows plant a label of. */
export function makerLock() {
  const l = parseStrict(readFileSync(join(MAKER, 'conversation-lock.json')));
  l.terms.push({ id: 'induction', pref_label: { en: 'induction' }, alt_labels: { en: ['safety induction'] }, forbidden_labels: { en: ['orientation'] },
    definition: { en: 'The safety session a member takes before using a machine.' }, provenance: P });
  return l;
}
const transcript = (name) => parseStrict(readFileSync(join(MAKER, 'transcripts', `${name}.json`)));
const setLead = (t, lead) => {
  const call = t.turns[2].toolCalls.find((c) => c.tool === 'show_slot_picker');
  const comp = t.turns[2].components.find((c) => c.component === 'slot_picker');
  call.input.lead = lead;
  if (call.output?.props) call.output.props.lead = lead;
  comp.input.lead = lead;
  comp.props.lead = lead;
};

// [id, rule, gate, base transcript, turn, planted, mutate(transcript)]
const TX = [
  ['CM-TERM-007', 'CM-TERM-007', 'G2', 'mk-hours-en', 4, 'turn 4 (a model reply) says "orientation", a forbidden label of term induction',
    (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR and covers hand tools only, with no orientation needed. Anything else?'; }],
  ['CM-TERM-007-prop', 'CM-TERM-007', 'G3', 'mk-book-en', 2, 'the slot picker lead (turn 2, a model-written prop) says "orientation", a forbidden label of term induction',
    (t) => { setLead(t, 'Here are the next orientation slots.'); }],
];

function writeLock(dir, lock) {
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
}
function botFolder(dir, lock) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir);
  cpSync(join(MINIMAL, 'sources'), join(dir, 'sources'), { recursive: true });
  cpSync(join(MINIMAL, 'capture'), join(dir, 'capture'), { recursive: true });
  writeLock(dir, lock);
}
const minimal = () => parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));

function build() {
  const base = minimal();
  vocab(base);
  botFolder(join(HERE, 'base'), base);
  const manifest = [];
  for (const [id, rule, planted, mutate, minCount] of G0) {
    const l = minimal();
    vocab(l);
    mutate(l);
    const dir = join(HERE, id);
    botFolder(dir, l);
    writeFileSync(join(dir, 'NOTE.md'), `# ${rule} fixture\n\nA copy of \`fixtures/term/base\` with one planted fault: ${planted}.\n\nG0 with the later rules must report ${rule} (at least ${minCount}) and no other rule, and exit 1.\n`);
    manifest.push({ id, rule, gate: 'G0', files: ['conversation-lock.json'], minCount, planted, exit: 1 });
  }
  const lock = makerLock();
  for (const [id, rule, gate, name, turn, planted, mutate] of TX) {
    const dir = join(HERE, id);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir);
    const t = transcript(name);
    mutate(t);
    writeFileSync(join(dir, 'transcript.json'), JSON.stringify(t, null, 2) + '\n');
    writeFileSync(join(dir, 'conversation-lock.json'), canonicalBytes(lock));
    writeFileSync(join(dir, 'NOTE.md'), `# ${rule} fixture (${gate})\n\nThe clean transcript \`${name}\` of \`fixtures/bases/makerspace-1.3\`, judged on that lock plus the concept "induction" (its own \`conversation-lock.json\`), with one planted fault: ${planted}.\n\n${gate} with the later rules must report ${rule} at turn ${turn} and no other rule.\n`);
    manifest.push({ id, rule, gate, files: ['transcript.json', 'conversation-lock.json'], minCount: 1, planted, transcript: name, turn, lock: 'conversation-lock.json' });
  }
  writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ lock: 'fixtures/bases/makerspace-1.3', fixtures: manifest }, null, 2) + '\n');
  process.stdout.write(`wrote base and ${manifest.length} fixtures\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
