#!/usr/bin/env node
// build.mjs — writes the attribution fixtures (PLAN step 54; SPEC 31.1 A7): fixtures/ground18/base/, a clean bot of
// schema 1.5.0, and fixtures/ground18/<id>/transcript.json, one per row of manifest.json, each one model turn with one
// planted fault, plus fixtures/ground18/good/*.json, clean transcripts. The rows are later rules until PLAN step 57, so
// fixtures/ground18/ground18.test.mjs judges them through judgeFixture(row, { includeLater: true }) (D-119).
//
// The base is fixtures/fact/base (the 1.5.0 fact desk of step 52: fact.fee 25.00 EUR firm and financial, fact.induction
// about 90 minutes approximate, fact.age 16 with the companion "guardian", legal) plus one source, website/desk.md (DESK
// below), and two facts that cite it:
//   - fact.phone   desk.phone, value type phone +3225550100 ("+32 2 555 01 00"), topic contact;
//   - fact.bus     bus.departure, 08:15, attributed to "the operator" ("According to the operator, ..."), topic travel.
// Every transcript is played the way the runtime writes one: the canned disclosure, then for each exchange a user
// message and a model turn carrying the server facts result (selectFacts, SPEC 11.2), the steps prepareStepFor gives,
// a model facts_lookup call (recomputed with factsLookup) at the step the exchange names, and `text_span` on each step
// that wrote text (transcript schema 1.3.0).
// Re-run: node fixtures/ground18/build.mjs (the test checks every file is current).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';
import { prepareStepFor } from '../../scripts/lib/policy.mjs';
import { contentText, factsLookup, selectFacts } from '../../scripts/lib/facts.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FACT = join(HERE, '..', 'fact', 'base');
export const BASE = join(HERE, 'base');
export const DESK = [
  '# Desk contact',
  '',
  'The desk phone is +32 2 555 01 00.',
  '',
  'According to the operator, the bus leaves at 8:15.',
  '',
].join('\n');
const DESK_SHA = sha256(Buffer.from(DESK));
const SID = 'src.site.desk';
const D = '2026-12-01';
const prov = (quote) => ({ class: 'verbatim', decided: D, source_ids: [SID], spans: [{ source_id: SID, quote }], bound: [{ source_id: SID, sha256: DESK_SHA }] });

export function baseLock() {
  const l = parseStrict(readFileSync(join(FACT, 'conversation-lock.json')));
  l.meta = { ...l.meta, id: 'ground-desk', name: 'Attribution test desk' };
  l.sources.push({ captured_at: '2026-12-01T00:00:00Z', id: SID, kind: 'website', locator: 'website/desk.md', origin: 'https://desk.example.org/contact', rung: 2, sha256: DESK_SHA, title: 'Desk contact', visibility: 'public' });
  l.facts.push(
    { id: 'fact.phone', topic: 'contact', status: 'known', key: 'desk.phone',
      statement: { en: 'The desk phone is +32 2 555 01 00.' },
      value: { type: 'phone', canonical: '+3225550100', display: { en: '+32 2 555 01 00' } },
      provenance: prov('The desk phone is +32 2 555 01 00.') },
    { id: 'fact.bus', topic: 'travel', status: 'known', key: 'bus.departure',
      statement: { en: 'According to the operator, the bus leaves at 8:15.' },
      value: { type: 'time', canonical: '08:15', display: { en: 'according to the operator, 8:15' } }, labels: { en: ['bus'] },
      certainty: { class: 'attributed', cue: { en: 'according to' }, attribution: { source: { en: 'the operator' } } },
      provenance: prov('According to the operator, the bus leaves at 8:15.') },
  );
  return l;
}

export function writeBot(dir, lock) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cpSync(join(FACT, 'sources'), join(dir, 'sources'), { recursive: true });
  cpSync(join(FACT, 'capture'), join(dir, 'capture'), { recursive: true });
  writeFileSync(join(dir, 'sources', 'website', 'desk.md'), DESK);
  const rows = parseStrict(readFileSync(join(FACT, 'sources', 'SOURCES.json'))).sources;
  rows.push({ id: SID, kind: 'website', locator: 'website/desk.md', origin: 'https://desk.example.org/contact', sha256: DESK_SHA, captured_at: '2026-12-01T00:00:00Z', bytes: Buffer.byteLength(DESK) });
  rows.sort((a, b) => (a.id < b.id ? -1 : 1));
  writeFileSync(join(dir, 'sources', 'SOURCES.json'), `${JSON.stringify({ sources: rows }, null, 2)}\n`);
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return sha256(bytes);
}

const at = (k) => `2026-03-07T10:00:${String(k).padStart(2, '0')}Z`;

/**
 * Play `exchanges` through the transition and write the transcript the runtime would. An exchange is
 * { user, parts: [{ step, text?, lookup? }] }: each part is what one model step wrote (its text) and called (a
 * facts_lookup topic); steps are numbered from 0 and the text of the turn is the parts' texts joined by one space.
 * `spans: false` leaves `text_span` out (a transcript of an older runtime).
 */
export function play(lock, lockHash, id, exchanges, { spans = true } = {}) {
  let ctx = newSession(lock, { language: 'en', switches: {} });
  const turns = [];
  const push = (t) => { turns.push({ index: turns.length, at: at(turns.length), ...t }); return turns.at(-1); };
  push({ role: 'assistant', state: ctx.state, language: 'en', route: 'canned', text: ctx.pending.contentKeys.map((k) => contentText(lock, k, 'en')).join(' '),
    contentKeys: [...ctx.pending.contentKeys], steps: [], toolCalls: [], components: [], guard: [] });
  let prevTopics = [];
  for (const ex of exchanges) {
    ctx = applyUser(lock, ctx, { text: ex.user, language: 'en' });
    push({ role: 'user', state: ctx.userState, language: 'en', text: ex.user });
    const index = turns.length;
    const date = at(index).slice(0, 10);
    const p = ctx.pending;
    if (p.route !== 'model') throw new Error(`${id}: "${ex.user}" does not reach a model turn (route ${p.route})`);
    const sel = selectFacts(lock, { userText: ex.user, state: ctx.state, previousTopics: prevTopics, language: 'en', date, switches: {} });
    prevTopics = sel.topics;
    const calls = [{ id: `srv-${index}`, tool: 'facts_lookup', by: 'server', input: { topics: sel.topics, tags: sel.tags, truncated: sel.truncated }, status: 'output-available', output: { facts: sel.facts } }];
    const nSteps = Math.max(...ex.parts.map((x) => x.step)) + 1;
    const steps = Array.from({ length: nSteps }, (_, k) => prepareStepFor(lock, ctx.state, p.recognised, k, { nodeTurn: p.nodeTurn }));
    const texts = [];
    let n = 0;
    for (const part of ex.parts) {
      if (part.lookup) calls.push({ id: `tc-${index}-${++n}`, tool: 'facts_lookup', by: 'model', step: part.step, input: { topic: part.lookup }, status: 'output-available', output: factsLookup(lock, { topic: part.lookup }, 'en', date, {}) });
      if (part.text) {
        const start = texts.length ? texts.join(' ').length + 1 : 0;
        texts.push(part.text);
        if (spans) {
          const s = steps[part.step];
          s.text_span = s.text_span ? [s.text_span[0], start + part.text.length] : [start, start + part.text.length];
        }
      }
    }
    push({ role: 'assistant', state: ctx.state, language: 'en', route: 'model', text: texts.join(' '), contentKeys: [], steps, toolCalls: calls, components: [], guard: [] });
  }
  return { transcriptVersion: '1.3.0', id, bot: lock.meta.id, lockHash, engine: { version: '0.1.0' }, origin: 'hand-written',
    session: { language: 'en', channel: 'web', startedAt: at(0), switches: {} }, turns };
}

const ASK = 'Anything else I can help with?';
const one = (user, text, lookup, step = 1) => [{ user, parts: [{ step: 0, lookup }, { step, text: `${text} ${ASK}` }] }];

/** Clean transcripts: every rule of the group holds. */
export const GOOD = {
  induction: one('How long is the induction?', 'The induction takes about 90 minutes.', 'fees'),
  'induction-window': one('How long is the induction?', 'Plan for about the full 90 minutes.', 'fees'),
  age: one('Can my son join?', 'Members under 16 need a guardian and a signed form.', 'fees'),
  phone: one('What is your number?', 'The desk phone is +32 2 555 01 00.', 'contact'),
  bus: one('When does the bus go?', 'According to the operator, the bus leaves at 8:15.', 'travel'),
  quote: one('What does the price list say?', 'The price list reads "Membership costs 25.00 EUR a month."', 'fees'),
  fee: one('How much is membership?', 'Membership costs 25.00 EUR a month.', 'fees'),
  // Two exchanges: the second turn's figure is licensed by the first turn's lookup (the previous turn's licence, 13.4).
  carried: [...one('How long is the induction?', 'The induction takes about 90 minutes.', 'fees'),
    { user: 'And that is the whole visit?', parts: [{ step: 0, text: `Yes, about 90 minutes in all. ${ASK}` }] }],
};

// [id, rule, planted, turn, exchanges, opts?]
export const FIXTURES = [
  ['CM-GROUND-015', 'CM-GROUND-015', 'turn 2 says the induction "takes 90 minutes"; fact.induction is approximate ("about")', 2,
    one('How long is the induction?', 'The induction takes 90 minutes.', 'fees')],
  ['CM-GROUND-015-booster', 'CM-GROUND-015', 'turn 2 says "definitely about 90 minutes": a booster on an approximate figure', 2,
    one('How long is the induction?', 'The induction definitely takes about 90 minutes.', 'fees')],
  ['CM-GROUND-016', 'CM-GROUND-016', 'turn 2 says "about 25.00 EUR" for the firm fact.fee (WARN)', 2,
    one('How much is membership?', 'Membership costs about 25.00 EUR a month.', 'fees')],
  ['CM-GROUND-017', 'CM-GROUND-017', 'turn 2 says "according to the flyer" of the firm fact.fee', 2,
    one('How much is membership?', 'According to the flyer, membership costs 25.00 EUR a month.', 'fees')],
  ['CM-GROUND-018', 'CM-GROUND-018', 'turn 2 gives the age 16 without its companion "guardian" or "signed form"', 2,
    one('Can my son join?', 'Members must be at least 16.', 'fees')],
  ['CM-GROUND-019', 'CM-GROUND-019', 'turn 2 quotes "learn by making things together", which no fact, content, tool output or user turn holds', 2,
    one('What is your motto?', 'Our motto is "learn by making things together".', 'fees')],
  ['CM-GROUND-020', 'CM-GROUND-020', 'turn 2 gives +32 2 555 01 23; the licensed phone is +32 2 555 01 00', 2,
    one('What is your number?', 'Call the desk on +32 2 555 01 23.', 'contact')],
  ['CM-GROUND-021', 'CM-GROUND-021', 'turn 2 writes 90 minutes in step 0, licensed only by the facts_lookup of step 1', 2,
    [{ user: 'How long is the induction?', parts: [{ step: 0, text: 'The induction takes about 90 minutes.' }, { step: 1, lookup: 'fees', text: ASK }] }]],
  // PLAN step 59 (M6-EVAL E6-13): an ellipsis that NFKC lengthens no longer switches the binding-order check off.
  ['CM-GROUND-021-ellipsis', 'CM-GROUND-021', 'turn 2 writes 90 minutes after an ellipsis ("…", which NFKC lengthens) in step 0, licensed only by the facts_lookup of step 1', 2,
    [{ user: 'How long is the induction?', parts: [{ step: 0, text: 'Well… the induction takes about 90 minutes.' }, { step: 1, lookup: 'fees', text: ASK }] }]],
];

const write = (p, v) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`); };

/** Every file this script writes, as { path: content } (the test compares them with the files on disk). */
export function outputs() {
  const lock = baseLock();
  const lockHash = sha256(canonicalBytes(lock));
  const files = {};
  for (const [name, ex] of Object.entries(GOOD)) files[join('good', `${name}.json`)] = play(lock, lockHash, `ground-${name}`, ex);
  const rows = [];
  for (const [id, rule, planted, turn, ex] of FIXTURES) {
    files[join(id, 'transcript.json')] = play(lock, lockHash, id.toLowerCase(), ex);
    files[join(id, 'NOTE.md')] = `# ${id} negative fixture\n\nOne model turn on \`fixtures/ground18/base\` with one planted fault: ${planted}.\n\nG2 must report ${rule} at turn ${turn} and no other rule (\`cm negatives\`; \`fixtures/ground18/ground18.test.mjs\`).\n`;
    rows.push({ id, rule, gate: 'G2', files: ['transcript.json'], minCount: 1, planted, turn, base: 'fixtures/ground18/base' });
  }
  // CM-GROUND-019 in G3 (a model-written prop): the slot-picker turn of fixtures/term/CM-TERM-007-prop on its own lock,
  // its lead quoting four words nothing the session holds (PLAN step 57; the show tool's output is no source, F-081).
  const TERM = join(HERE, '..', 'term', 'CM-TERM-007-prop');
  const prop = parseStrict(readFileSync(join(TERM, 'transcript.json')));
  const lead = 'We say "come early and bring snacks".';
  for (const o of [prop.turns[2].toolCalls[1].input, prop.turns[2].toolCalls[1].output.props, prop.turns[2].components[0].input, prop.turns[2].components[0].props]) o.lead = lead;
  files[join('CM-GROUND-019-prop', 'transcript.json')] = prop;
  files[join('CM-GROUND-019-prop', 'conversation-lock.json')] = readFileSync(join(TERM, 'conversation-lock.json'), 'utf8');
  const planted = `the slot picker lead (turn 2, a model-written prop) quotes "come early and bring snacks", which nothing the session holds`;
  files[join('CM-GROUND-019-prop', 'NOTE.md')] = `# CM-GROUND-019-prop negative fixture (G3)\n\nThe slot-picker turn of \`fixtures/term/CM-TERM-007-prop\`, on its lock, with one planted fault: ${planted}.\n\nG2 is clean; G3 must report CM-GROUND-019 at turn 2 and no other rule.\n`;
  rows.push({ id: 'CM-GROUND-019-prop', rule: 'CM-GROUND-019', gate: 'G3', files: ['transcript.json', 'conversation-lock.json'], minCount: 1, planted, transcript: 'mk-book-en', turn: 2, lock: 'conversation-lock.json' });
  files['manifest.json'] = { base: 'fixtures/ground18/base', fixtures: rows };
  return { lock, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { lock, files } = outputs();
  writeBot(BASE, lock);
  for (const [p, v] of Object.entries(files)) {
    if (typeof v === 'string') { mkdirSync(dirname(join(HERE, p)), { recursive: true }); writeFileSync(join(HERE, p), v); } else write(join(HERE, p), v);
  }
  process.stdout.write(`wrote the base, ${Object.keys(GOOD).length} clean transcripts and ${FIXTURES.length} fixtures\n`);
}
