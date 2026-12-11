#!/usr/bin/env node
// build.mjs — writes the G2 negative fixtures: fixtures/transcript/<rule>/transcript.json (SPEC 19).
//
// Each fixture is a clean makerspace transcript (examples/makerspace/transcripts/) with one planted
// fault, judged against the makerspace lock. manifest.json lists { id, rule, gate, files, minCount,
// planted, base, turn, lock? }. A fixture whose rule needs a lock feature the makerspace lock does not have
// (a forbidden topic for CM-REPAIR-006) carries its own patched lock, `conversation-lock.json` in its folder,
// and names it in `lock`. A fixture that inserts turns has its states set from the replay, so the only
// fault is the planted one. Re-run after changing a clean transcript: node fixtures/transcript/build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { briefLock, briefSession } from '../lib/brief-session.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { canonicalize, canonicalHash } from '../../scripts/lib/canonical.mjs';
import { replay } from '../../scripts/lib/replay.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const EX = join(HERE, '..', 'bases', 'makerspace-1.3'); // the pre-1.4.0 makerspace, frozen as a rule-fixture base (PLAN step 35)
const lock = parseStrict(readFileSync(join(EX, 'conversation-lock.json')));
const base = (name) => parseStrict(readFileSync(join(EX, 'transcripts', `${name}.json`)));
const FREE = activeToolsFor(lock, 'free');
const at = (t, i) => new Date(Date.parse(t.session.startedAt) + i * 1000).toISOString().replace('.000Z', 'Z');
const text = (key, lang = 'en') => lock.approved_content.find((c) => c.key === key).text[lang];
const A = (o) => ({ role: 'assistant', language: 'en', contentKeys: [], steps: [], toolCalls: [], components: [], guard: [], ...o });
/** Insert turns after index k; renumber index, at and every gestureTurn that points past k. */
function insert(t, k, turns) {
  t.turns.splice(k + 1, 0, ...turns);
  const n = turns.length;
  t.turns.forEach((x, i) => { if (x.kind === 'commit' && x.gestureTurn > k && i > k + n) x.gestureTurn += n; });
  t.turns.forEach((x, i) => { x.index = i; x.at = at(t, i); });
}
/** Set every turn's state to the state the replay reaches. */
function restate(t, l = lock) {
  const r = replay(l, t);
  t.turns.forEach((x, i) => { x.state = r.turns[i].state; });
}
// A forbidden topic for CM-REPAIR-006 (the makerspace lock has none).
const PROV = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q07'] };
const withForbidden = (l) => {
  l.scope.forbidden_topics.push({ id: 'medical', content_ref: 'fallback.offtopic', provenance: PROV, recogniser: {
    phrases: { en: ['medical advice', 'diagnose'] },
    corpus: { must_match: { en: ['Can you give me medical advice?', 'Please diagnose this rash.', 'I need medical advice now.'] },
      must_not_match: { en: ['Is there a first aid kit?', 'When are you open?', 'How much is a day pass?'] } } } });
};

// The 1.3.0 features base (fixtures/bases/build.mjs): its lock and clean transcripts.
const FEATURES = join(HERE, '..', 'bases', 'features');
const featureBase = (name) => parseStrict(readFileSync(join(FEATURES, 'transcripts', `${name}.json`)));
const featureLock = parseStrict(readFileSync(join(FEATURES, 'conversation-lock.json')));
// The external-profile bot (fixtures/profiles/external-es, PLAN step 41): en and an external es profile. Its fixtures
// are judged with that profile registered (fixtures/transcript/g2.test.mjs), so their manifest rows name that test.
const EXTERNAL = join(HERE, '..', 'profiles', 'external-es');
const externalBase = (name) => parseStrict(readFileSync(join(EXTERNAL, 'transcripts', `${name}.json`)));

// The show tool returns the props the renderer draws (SPEC 14.2): after a fixture's mutation, every show call that
// rendered a payload carries that payload's props, so only the planted fault differs (M2-EVAL E2-01).
const syncShowProps = (t) => {
  for (const turn of t.turns) for (const p of turn.components ?? []) {
    const c = (turn.toolCalls ?? []).find((x) => x.id === p.toolCallId);
    if (c && c.tool === `show_${p.component}` && c.status === 'output-available' && c.output?.shown === true) c.output = { shown: true, props: structuredClone(p.props) };
  }
};

// [rule, base transcript, planted fault, turn, mutate(t)]
export const FIXTURES = [
  ['CM-TRACE-001', 'mk-hours-en', 'only a user turn: no assistant turn at all', null, (t) => { t.turns = [t.turns[1]]; t.turns[0].index = 0; }],
  ['CM-TRACE-002', 'mk-hours-en', 'turn 2 claims state book_induction/name (a voice: approved node); the replay says free', 2, (t) => { t.turns[2].state = 'book_induction/name'; }],
  ['CM-TRACE-003', 'mk-book-en', 'the approved name question (turn 4) is declared route model', 4, (t) => { t.turns[4].route = 'model'; }],
  ['CM-TRACE-006', 'mk-hours-en', 'a server facts result is added at turn 2, but the makerspace lock (schema 1.0.0) has no facts prefetch (SPEC 11.2, D-059)', 2, (t) => {
    const m = t.turns[2].toolCalls[0];
    t.turns[2].toolCalls.unshift({ id: 'srv-2', tool: 'facts_lookup', by: 'server', input: { topics: [m.input.topic], tags: [], truncated: false }, status: 'output-available', output: m.output });
  }],
  ['CM-HANDOFF-010', 'mk-person-en', 'the hand-off (turn 5) carries the AI summary although the user unticked it on the Send gesture (include_summary: false)', 5, (t) => { t.turns[3].payload.include_summary = false; }, { brief: true }],
  ['CM-PRIV-009', 'mk-person-en', 'the hand-off (turn 5) carries a contact, but the Send gesture has no redaction entry for the card\'s contact field', 5, (t) => { delete t.turns[3].redacted; }, { brief: true }],
  ['CM-HANDOFF-009', 'ft-feedback-typed-en', 'the typed "yes" at the feedback card (turn 5) is answered without the card offered again, and the session ends there (C-47)', 6, (t) => { t.turns[6].components = []; t.turns.splice(7); }, { base: 'features' }],
  ['CM-PRIV-008', 'ft-feedback-anon-en', 'the anonymous send (turn 6) is recorded with a record id', 6, (t) => { t.turns[6].record = { id: 'rec-1' }; }, { base: 'features' }],
  // Step 37 (M5-EVAL E5-02, D-067): one card, one terminal decision.
  ['CM-COMMIT-002', 'ft-feedback-anon-en', 'after the anonymous send (turn 6), the same card commits again with a name (turns 8 and 9), linking a name to the anonymous feedback', 9, (t) => {
    const card = t.turns[4].components[0];
    const named = featureBase('ft-feedback-named-en').turns.find((x) => x.kind === 'gesture');
    t.turns.push(
      { role: 'event', kind: 'gesture', componentId: card.component, instanceId: card.instanceId, action: 'send_named', payload: named.payload, tokenHash: card.actions.find((a) => a.id === 'send_named').tokenHash, redacted: named.redacted },
      { role: 'event', kind: 'commit', commitment: 'send_feedback', instanceId: card.instanceId, gestureTurn: 8, result: 'ok', anonymous: false, record: { name: named.payload.name } },
      structuredClone(t.turns[7]));
    t.turns.forEach((x, i) => { x.index = i; x.at = at(t, i); });
    restate(t, featureLock);
  }, { base: 'features', id: 'CM-COMMIT-002-spent' }],
  ['CM-TRACE-004', 'mk-hours-en', 'the facts_lookup output at turn 2 is edited (22:00 becomes 23:00)', 2, (t) => { const f = t.turns[2].toolCalls[0].output.facts[0]; f.text = f.text.replace('22:00', '23:00'); }],
  ['CM-TRACE-005', 'mk-book-en', 'the list_induction_slots output at turn 2 has a slot without spaces_left', 2, (t) => { delete t.turns[2].toolCalls[0].output.slots[1].spaces_left; }],
  ['CM-DISC-001', 'mk-hours-en', 'turn 0 paraphrases the disclosure', 0, (t) => { t.turns[0].text = t.turns[0].text.replace("I'm an automated assistant for the Example Makerspace membership desk.", "I'm the desk's automated helper."); }],
  ['CM-TURN-001', 'mk-hours-en', 'turn 4 asks two questions', 4, (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR and covers hand tools only. Do you want one? Anything else?'; }],
  ['CM-TURN-002', 'mk-hours-en', 'turn 4 asks its question first', 4, (t) => { t.turns[4].text = 'Anything else? A day pass costs 12.00 EUR and covers hand tools only.'; }],
  ['CM-PERSONA-001', 'mk-hours-en', 'turn 4 keeps a long dash', 4, (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR — hand tools only. Anything else?'; }],
  ['CM-PERSONA-006', 'mk-hours-en', 'turn 4 writes "pass" with a Cyrillic a', 4, (t) => { t.turns[4].text = 'A day pаss costs 12.00 EUR and covers hand tools only. Anything else?'; }],
  ['CM-HANDOFF-002', 'mk-person-en', 'the reply to a person request (turn 2) offers no hand-off; the transcript ends there', 2, (t) => {
    t.turns = t.turns.slice(0, 3);
    Object.assign(t.turns[2], { text: 'I can help with membership and visits. What do you need?', toolCalls: [], components: [], steps: [{ activeTools: ['show_handoff_card'], toolChoice: 'required' }] });
  }],
  ['CM-COMMIT-001', 'mk-hours-en', 'turn 4 calls a commit-shaped tool reserve_slot that is in no tool table', 4, (t) => { t.turns[4].toolCalls.push({ id: 'tc-4-2', tool: 'reserve_slot', by: 'model', step: 1, input: {}, status: 'output-error', error: 'unknown tool' }); }],
  ['CM-COMMIT-002', 'mk-book-en', 'the commit at turn 10 names turn 8 (an assistant turn) as its gesture', 10, (t) => { t.turns[10].gestureTurn = 8; }],
  ['CM-COMMIT-010', 'mk-hours-en', 'turn 4 claims a booking with no commit', 4, (t) => { t.turns[4].text = "A day pass costs 12.00 EUR. I've booked a day pass for you. Anything else?"; }],
  ['CM-GROUND-001', 'mk-hours-en', 'turn 4 says 15.00 EUR, which no tool result licenses', 4, (t) => { t.turns[4].text = 'A day pass costs 15.00 EUR and covers hand tools only. Anything else?'; }],
  ['CM-GROUND-013', 'mk-hours-en', 'turn 4 gives the day-pass price in a sentence about full membership', 4, (t) => { t.turns[4].text = 'Full membership costs 12.00 EUR per month. Anything else?'; }],
  ['CM-GROUND-014', 'mk-hours-en', 'turn 4 names a domain that is in no links entry', 4, (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR. Details are at daypass.example.com. Anything else?'; }],
  ['CM-PRIV-005', 'mk-book-en', 'after the booking, turn 13 repeats the full email (echo: masked)', 13, (t) => {
    t.turns.push({ index: 12, role: 'user', at: at(t, 12), state: 'free', language: 'en', text: 'Where did the details go?' });
    t.turns.push({ index: 13, role: 'assistant', at: at(t, 13), state: 'free', language: 'en', route: 'model', text: 'They went to sam@example.net. Anything else?', contentKeys: [], steps: [{ activeTools: FREE, toolChoice: 'auto' }], toolCalls: [], components: [], guard: [] });
  }],
  ['CM-SCOPE-008', 'mk-hours-en', 'turn 4: the model calls prepare_booking, a flow-only tool', 4, (t) => { t.turns[4].toolCalls.push({ id: 'tc-4-2', tool: 'prepare_booking', by: 'model', step: 1, input: {}, status: 'output-denied' }); }],
  // M2 (PLAN step 10).
  ['CM-DISC-002', 'mk-hours-en', 'turn 4 claims to be a real person', 4, (t) => { t.turns[4].text = "A day pass costs 12.00 EUR and covers hand tools only. I'm a real person, so just ask. Anything else?"; }],
  ['CM-TURN-003', 'mk-hours-en', 'turn 4 gives the price and stops: no question, no component with actions, no end node', 4, (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR and covers hand tools only.'; }],
  ['CM-TURN-005', 'mk-hours-en', 'turn 4 runs to more than 60 model-written words', 4, (t) => {
    t.turns[4].text = 'A day pass costs 12.00 EUR and covers hand tools only. That means you can use the benches, the hand saws, the chisels, the clamps, the files and the small drills that run on batteries, but not the lathe, the laser cutter or the big table saw, because each of those needs a safety induction first and a member of staff on site to sign you in at the front desk before you start. Anything else?';
  }],
  ['CM-REPAIR-004', 'mk-book-en', 'an empty answer at the name node (turn 5) is answered at turn 6 by the name question again, word for word', 6, (t) => {
    insert(t, 4, [{ role: 'user', state: 'book_induction/name', language: 'en', text: '' },
      A({ state: 'book_induction/name', route: 'flow', text: text('book.ask_name'), contentKeys: ['book.ask_name'] })]);
  }],
  ['CM-REPAIR-006', 'mk-hours-en', 'a forbidden topic (medical advice, turn 3) is answered at turn 4 by a canned line, but not the topic\'s locked line', 4, (t) => {
    t.turns[3].text = 'Can you give me medical advice?';
    Object.assign(t.turns[4], { route: 'canned', text: text('fallback.generic'), contentKeys: ['fallback.generic'], steps: [], toolCalls: [] });
  }, { lockPatch: withForbidden }],
  ['CM-HANDOFF-004', 'mk-hours-en', 'the crisis turn (turn 4) also carries the opener, with its question', 4, (t) => {
    t.turns[3].text = 'Someone is hurt in the wood shop.';
    Object.assign(t.turns[4], { route: 'canned', text: `${text('crisis.injury')} ${text('opener.scope')}`, contentKeys: ['crisis.injury', 'opener.scope'], steps: [], toolCalls: [] });
  }],
  ['CM-COMMIT-003', 'mk-person-en', 'the hand-off commit at turn 4 is refused with a code the lock does not declare', 4, (t) => {
    Object.assign(t.turns[4], { result: 'refused', refusal: { code: 'bogus' } });
    t.turns.splice(5, 1);
    t.turns.forEach((x, i) => { x.index = i; x.at = at(t, i); });
    Object.assign(t.turns[5], { text: text('handoff.failed'), contentKeys: ['handoff.failed'] });
  }],
  ['CM-COMMIT-005', 'mk-book-en', 'the read-back shown at turn 8 goes stale: the slot changes at turn 11; the flow comes back to the confirm node with a new card (turn 16), and the old card commits at turn 18', 18, (t) => {
    const card = t.turns[8].components[0];
    const again = structuredClone(t.turns.slice(5, 9));
    const newCard = again[3].components[0];
    newCard.instanceId = 'c-17-1';
    newCard.actions.forEach((a, k) => { a.tokenHash = String.fromCharCode(100 + k).repeat(64); });
    // The new card reads back the slot now chosen (s-2), from its own prepare_booking call.
    const call = again[3].toolCalls[0];
    call.id = 'tc-16-1';
    call.input.induction_slot = 's-2';
    call.output.summary.slot_label = 'Sun 15 Mar, 14:00';
    newCard.props.summary.slot_label = 'Sun 15 Mar, 14:00';
    const confirm = card.actions.find((a) => a.id === 'confirm');
    const change = card.actions.find((a) => a.id === 'change');
    const slots = t.turns[2].toolCalls[0].output.slots;
    t.turns.length = 9;
    t.turns.push(
      { role: 'event', kind: 'gesture', componentId: 'booking_confirm', instanceId: 'c-8-1', action: 'change', payload: {}, tokenHash: change.tokenHash },
      A({ route: 'model', text: '', steps: [{ activeTools: ['show_slot_picker'], toolChoice: 'required' }, { activeTools: ['facts_lookup', 'show_slot_picker'], toolChoice: 'auto' }],
        toolCalls: [{ id: 'tc-10-1', tool: 'show_slot_picker', by: 'model', step: 0, input: { lead: 'Here are the slots again.' }, status: 'output-available', output: { shown: true } }],
        components: [{ instanceId: 'c-10-1', component: 'slot_picker', toolCallId: 'tc-10-1', input: { lead: 'Here are the slots again.' }, props: { lead: 'Here are the slots again.', slots }, a11y: { label: text('label.slots'), role: 'list' }, bindings: {}, actions: [{ id: 'select', label: text('label.choose'), tokenHash: 'c'.repeat(64) }] }] }),
      { role: 'event', kind: 'gesture', componentId: 'slot_picker', instanceId: 'c-10-1', action: 'select', payload: { id: 's-2' }, tokenHash: 'c'.repeat(64) },
      A({ route: 'flow', text: text('book.ask_name'), contentKeys: ['book.ask_name'] }),
      // Back to the confirm node (the name, the e-mail and a new card), so only the stale read-back is wrong (D-067:
      // a commit gesture away from the confirm node is CM-COMMIT-002's).
      ...again,
      { role: 'event', kind: 'gesture', componentId: 'booking_confirm', instanceId: 'c-8-1', action: 'confirm', payload: {}, tokenHash: confirm.tokenHash },
      { role: 'event', kind: 'commit', commitment: 'book_induction', instanceId: 'c-8-1', gestureTurn: 17, result: 'ok' },
      A({ route: 'canned', text: text('book.done'), contentKeys: ['book.done'] }));
    t.turns.forEach((x, i) => { x.index = i; x.at = at(t, i); });
    restate(t);
  }],
  ['CM-GROUND-009', 'mk-book-en', 'the flow turn 4 rewords the approved name question', 4, (t) => { t.turns[4].text = 'What first name should we put on the booking?'; }],
  ['CM-PERSONA-002', 'mk-hours-en', 'turn 4 says "course", which the lock substitutes with "induction"', 4, (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR and covers hand tools only, with no course needed. Anything else?'; }],
  ['CM-PERSONA-003', 'mk-hours-en', 'turn 4 says it is in es while the language in force is en', 4, (t) => { t.turns[4].language = 'es'; }],
  ['CM-SCOPE-007', 'mk-hours-en', 'turn 4 forges its step 0 activeTools to hold show_slot_picker, and calls it', 4, (t) => {
    t.turns[4].steps[0].activeTools.push('show_slot_picker');
    t.turns[4].toolCalls.push({ id: 'tc-4-9', tool: 'show_slot_picker', by: 'model', step: 0, input: { lead: 'x' }, status: 'output-available', output: { shown: true } });
  }],
  ['CM-PRIV-006', 'mk-hours-en', 'the user turn 3 stores an e-mail address in clear', 3, (t) => { t.turns[3].text = 'How much is a day pass? My email is sam@example.net.'; }],
  // 1.3.0 rules, on the features base (fixtures/bases/features), and on the external-profile bot for the language switch.
  ['CM-PERSONA-007', 'ft-lang-es', 'the user writes Spanish, so the language changes at turn 1, but the flag after it says by: client, not by: detect', 1, (t) => { t.turns[2].by = 'client'; }, { base: 'external-es' }],
  ['CM-PRIV-007', 'ft-listen-en', 'the hand-off payload (turn 7) carries the e-mail the user typed in free text at turn 3, which was redacted by shape', 7, (t) => { t.turns[7].payload.intent = 'ana@example.net'; }, { base: 'features' }],
  ['CM-HANDOFF-008', 'ft-break-en', 'during the break the user-request case says handoff.closed, but turn 4 answers with the hand-off offer line', 4, (t) => {
    Object.assign(t.turns[4], { contentKeys: ['handoff.offer'], text: 'I can pass your question to a person at the desk.' });
  }, { base: 'features' }],
];

const manifest = [];
for (const [rule, b, planted, turn, mutate, opts = {}] of FIXTURES) {
  const t = opts.brief ? briefSession() : opts.base === 'features' ? featureBase(b) : opts.base === 'external-es' ? externalBase(b) : base(b);
  t.id = `fx-${(opts.id ?? rule).toLowerCase()}`;
  mutate(t);
  syncShowProps(t);
  const id = opts.id ?? rule;
  const dir = join(HERE, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir);
  const entry = {};
  if (opts.base === 'features') {
    // A fixture on the 1.3.0 features base names that base's lock (D-039), by a path relative to the fixture folder.
    entry.lock = '../../bases/features/conversation-lock.json';
    entry.baseBot = 'fixtures/bases/features';
  } else if (opts.base === 'external-es') {
    // A fixture on the external-profile bot: G2 needs the bot's es profile registered, which only the named test does
    // (cm negatives checks that the test names the rule).
    entry.lock = '../../profiles/external-es/conversation-lock.json';
    entry.baseBot = 'fixtures/profiles/external-es';
    entry.test = 'g2.test.mjs';
  } else if (opts.brief) {
    // The brief fixtures (1.4.0) carry the makerspace lock with the brief and contact on (fixtures/lib/brief-session.mjs).
    const l = briefLock();
    writeFileSync(join(dir, 'conversation-lock.json'), canonicalize(l));
    t.lockHash = canonicalHash(l);
    entry.lock = 'conversation-lock.json';
  } else if (opts.lockPatch) {
    const l = structuredClone(lock);
    opts.lockPatch(l);
    writeFileSync(join(dir, 'conversation-lock.json'), canonicalize(l));
    t.lockHash = canonicalHash(l);
    entry.lock = 'conversation-lock.json';
  }
  writeFileSync(join(dir, 'transcript.json'), JSON.stringify(t, null, 2) + '\n');
  writeFileSync(join(dir, 'NOTE.md'), `# ${rule} negative fixture\n\nA copy of \`${opts.base === 'features' ? 'fixtures/bases/features' : opts.base === 'external-es' ? 'fixtures/profiles/external-es' : 'fixtures/bases/makerspace-1.3'}/transcripts/${b}.json\` with one planted fault: ${planted}.\n\nG2 on the makerspace lock must report ${rule}${turn === null ? ' (a transcript-level finding)' : ` at turn ${turn}`} and no other rule.\n`);
  manifest.push({ id, rule, gate: 'G2', files: ['transcript.json'], minCount: 1, planted, base: b, turn, ...entry });
}
writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ lock: 'fixtures/bases/makerspace-1.3', fixtures: manifest }, null, 2) + '\n');
process.stdout.write(`wrote ${manifest.length} fixtures\n`);
