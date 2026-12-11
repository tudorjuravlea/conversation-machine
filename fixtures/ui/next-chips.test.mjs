// next-chips.test.mjs — D-328 (SPEC 6.4.13, 14.2, CM-UI-025): an intent may declare `next`, an option_chips instance the server
// appends after its answer or content turn with no model call. The engine decides once (transition.mjs `pending.next`) and
// G3 judges the transcript against the replayed intent. Two clean bases: fixtures/bases/features (ask_workshop's closed line is
// a canned content turn in ft-break-en, its answer a model turn in ft-enrol-en). Each G3 test plants one fault in a copy
// of a clean transcript; the fixtures CM-UI-025 and CM-UI-025-missing (fixtures/ui/build.mjs) plant the same for cm negatives.
// G0 on the same lock: fixtures/lock/next-chips.test.mjs. The runtime half: runtime/template/tests/rules/next-chips.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';
import { newSession, applyUser, applyGesture, answeredIntent } from '../../scripts/lib/transition.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { tempDir } from '../lib/tmp.mjs';
import { selectFacts } from '../../scripts/lib/facts.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASES = join(ROOT, 'fixtures', 'bases');
const load = (base, name) => ({ lock: parseStrict(readFileSync(join(BASES, base, 'conversation-lock.json'))), t: parseStrict(readFileSync(join(BASES, base, 'transcripts', `${name}.json`))) });
const tok = 'd'.repeat(64);

/** The chips payload the server writes: the lock's labels and actions, no show call behind it. */
const chipsPayload = (l, id, instanceId) => {
  const c = l.components.find((x) => x.id === id);
  const say = (key) => l.approved_content.find((x) => x.key === key).text.en;
  return { instanceId, component: id, input: {}, props: { options: c.options.map((o) => ({ id: o.id, label: say(o.label_ref) })) }, a11y: { label: say(c.a11y.label_ref), role: c.a11y.role }, bindings: {},
    actions: c.actions.map((a) => ({ id: a.id, label: say(a.label_ref), tokenHash: tok })) };
};
/** G2 and G3 on `t` against `lock` (patched by `declare`), after `edit`. */
function judge(base, name, { declare, edit }) {
  const { lock, t } = load(base, name);
  declare?.(lock);
  t.lockHash = canonicalHash(lock);
  edit?.(t, lock);
  const r = judgeUi({ lock, lockHash: t.lockHash, file: `${name}.json`, bytes: Buffer.from(JSON.stringify(t)) });
  assert.deepEqual(r.g2.filter((f) => f.level === 'ERROR').map((f) => [f.rule, f.turn, f.detail]), [], 'G2-clean');
  return r.g3.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`);
}
const workshop = (l) => { l.intents.find((i) => i.id === 'ask_workshop').next = 'start_options'; };
const addChips = (turn) => (t, l) => { t.turns[turn].components.push(chipsPayload(l, 'start_options', `c-${turn}-0`)); };

// --- the engine: what is owed -----------------------------------------------------------------------------------------
test('pending.next: set for an answer or content turn in free, left out for everything else', () => {
  const { lock } = load('features', 'ft-break-en');
  const ask = (l, text, switches) => applyUser(l, newSession(l, { language: 'en', switches }), { text, language: 'en', redacted: [] }).pending;
  assert.equal(ask(lock, 'When is the wood workshop open?', { season: 'term' }).next, undefined, 'an intent that declares none');
  workshop(lock);
  // ask_workshop is an answer in term and, in the break, a content line: both owe the chips.
  assert.equal(ask(lock, 'When is the wood workshop open?', { season: 'term' }).next, 'start_options');
  assert.equal(ask(lock, 'When is the wood workshop open?', { season: 'break' }).next, 'start_options');
  assert.equal(ask(lock, 'When is the wood workshop open?', { season: 'break' }).contentKeys[0], 'workshop.closed');
  // A flow, its switched-off line, a hand-off and an obligation owe none, whatever they declare.
  for (const id of ['book_induction', 'request_human', 'injury']) lock.intents.find((i) => i.id === id).next = 'start_options';
  assert.equal(ask(lock, 'Can I book a safety induction?', { bookings_open: true }).next, undefined, 'a flow handler');
  assert.equal(ask(lock, 'Can I book a safety induction?', { bookings_open: false }).next, undefined, 'the switched-off line of a handler');
  assert.equal(ask(lock, 'Can I talk to a person?').next, undefined, 'a hand-off handler');
  assert.equal(ask(lock, 'Someone is hurt').next, undefined, 'a hand-off handler');
});

test('pending.next: a chip tap that routes to an intent owes that intent\'s chips', () => {
  const { lock } = load('features', 'ft-break-en');
  lock.intents.find((i) => i.id === 'ask_visit').next = 'start_options';
  const ctx = applyGesture(lock, newSession(lock, { language: 'en', switches: {} }), { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.visit' } });
  assert.equal(ctx.pending.reason, 'intent:ask_visit');
  assert.equal(ctx.pending.next, 'start_options');
});

// --- G3 -------------------------------------------------------------------------------------------------------------
test('canned content turn: the declared chips after the declaring intent are clean', () => {
  assert.deepEqual(judge('features', 'ft-break-en', { declare: workshop, edit: addChips(2) }), []);
});
test('model answer turn: the declared chips, appended with no show call, are clean', () => {
  assert.deepEqual(judge('features', 'ft-enrol-en', { declare: workshop, edit: addChips(2) }), []);
});
test('an intent that declares none, with no chips: clean (no chips owed)', () => {
  assert.deepEqual(judge('features', 'ft-break-en', {}), []);
  assert.deepEqual(judge('features', 'ft-enrol-en', {}), []);
});
test('CM-UI-025: chips missing where the intent declares them (canned and model turns)', () => {
  assert.deepEqual(judge('features', 'ft-break-en', { declare: workshop }), ['CM-UI-025@2']);
  assert.deepEqual(judge('features', 'ft-enrol-en', { declare: workshop }), ['CM-UI-025@2']);
});
test('CM-UI-025: chips on an intent that declares none (canned turn)', () => {
  assert.deepEqual(judge('features', 'ft-break-en', { edit: addChips(2) }), ['CM-UI-025@2']);
});
test('CM-UI-025: chips after the opener, which no intent declares', () => {
  assert.deepEqual(judge('features', 'ft-break-en', { declare: workshop, edit: addChips(0) }).filter((x) => x.endsWith('@0')), ['CM-UI-025@0']);
});
test('CM-UI-025: the declared chips twice', () => {
  const twice = (t, l) => { addChips(2)(t, l); t.turns[2].components.push(chipsPayload(l, 'start_options', 'c-2-1')); };
  const got = judge('features', 'ft-break-en', { declare: workshop, edit: twice });
  assert.ok(got.includes('CM-UI-025@2'), got.join());
});
test('CM-UI-025: in a model turn the chips are let through only as the declared instance; any other call-less chips is CM-UI-002', () => {
  assert.deepEqual(judge('features', 'ft-enrol-en', { edit: addChips(2) }), ['CM-UI-002@2']);
});
test('a model turn that called the chips itself owes none, and the server adds none (the model call stands)', () => {
  const own = (t, l) => {
    const c = chipsPayload(l, 'start_options', 'c-2-0');
    Object.assign(c, { toolCallId: 'tc-2-2', input: { lead: 'Pick one.' } });
    c.props = { lead: 'Pick one.', options: c.props.options };
    t.turns[2].toolCalls.push({ id: 'tc-2-2', tool: 'show_start_options', by: 'model', step: 0, input: { lead: 'Pick one.' }, status: 'output-available', output: { shown: true, props: c.props } });
    t.turns[2].components.push(c);
  };
  assert.deepEqual(judge('features', 'ft-enrol-en', { declare: workshop, edit: own }), []);
  // The server's chips beside the model's own: two option-bearing components, CM-UI-006's.
  const both = (t, l) => { own(t, l); t.turns[2].components.push(chipsPayload(l, 'start_options', 'c-2-1')); };
  assert.deepEqual([...new Set(judge('features', 'ft-enrol-en', { declare: workshop, edit: both }).map((x) => x.split('@')[0]))], ['CM-UI-006']);
});
test('CM-UI-025: chips beside a hand-off card', () => {
  const card = (t, l) => {
    const h = l.components.find((x) => x.kind === 'handoff_card');
    t.turns[2].components.push({ instanceId: 'c-2-9', component: h.id, input: {}, props: {}, a11y: { label: 'x', role: h.a11y.role }, bindings: {}, actions: [] });
    addChips(2)(t, l);
  };
  const got = judge('features', 'ft-break-en', { declare: workshop, edit: card });
  assert.ok(got.includes('CM-UI-025@2'), got.join());
});
test('the chips payload is judged as any component: a label that is not the lock text is CM-UI-013', () => {
  const bad = (t, l) => { addChips(2)(t, l); t.turns[2].components[0].props.options[0].label = 'Anything you like'; };
  assert.deepEqual(judge('features', 'ft-break-en', { declare: workshop, edit: bad }), ['CM-UI-013@2']);
});

// --- fix round (E69-01 to E69-08) ---------------------------------------------------------------------------------------
/** The CM-UI-025 findings of G3 on `t` after `edit`, whatever G2 says of the edited transcript. */
function ui025(base, name, { declare, edit }) {
  const { lock, t } = load(base, name);
  declare?.(lock);
  t.lockHash = canonicalHash(lock);
  edit?.(t, lock);
  const r = judgeUi({ lock, lockHash: t.lockHash, file: `${name}.json`, bytes: Buffer.from(JSON.stringify(t)) });
  return r.g3.filter((f) => f.level === 'ERROR' && f.rule === 'CM-UI-025').map((f) => `@${f.turn}: ${f.detail}`);
}

test('pending.next: none after a crisis (CM-HANDOFF-004), whichever intent declares it', () => {
  const { lock } = load('features', 'ft-break-en');
  workshop(lock);
  const sw = { season: 'break' };
  const hurt = applyUser(lock, newSession(lock, { language: 'en', switches: sw }), { text: 'Someone is hurt in the wood shop.', language: 'en', redacted: [] });
  assert.equal(hurt.crisis, true);
  const after = applyUser(lock, { ...hurt, pending: newSession(lock, { language: 'en', switches: sw }).pending }, { text: 'When is the wood workshop open?', language: 'en', redacted: [] });
  assert.equal(after.pending.reason, 'intent:ask_workshop');
  assert.equal(after.pending.next, undefined);
});

test('pending.next: none while a flow is on (a side question inside book_induction)', () => {
  const { lock } = load('features', 'ft-break-en');
  workshop(lock);
  const sw = { season: 'term', bookings_open: true };
  const inFlow = applyUser(lock, newSession(lock, { language: 'en', switches: sw }), { text: 'Can I book a safety induction?', language: 'en', redacted: [] });
  assert.notEqual(inFlow.state, 'free');
  const side = applyUser(lock, { ...inFlow, pending: newSession(lock, { language: 'en', switches: sw }).pending }, { text: 'When is the wood workshop open?', language: 'en', redacted: [] });
  assert.equal(side.pending.next, undefined);
});

test('pending.next: none when an option of the chips leads to a line a switch has turned off (the whole set is left out)', () => {
  const { lock } = load('features', 'ft-break-en');
  workshop(lock);
  const ask = (sw) => applyUser(lock, newSession(lock, { language: 'en', switches: sw }), { text: 'When is the wood workshop open?', language: 'en', redacted: [] }).pending.next;
  assert.equal(ask({ season: 'break', bookings_open: true }), 'start_options');
  assert.equal(ask({ season: 'break', bookings_open: false }), undefined, 'opt.book leads to book_induction, which is switched off');
});

test('CM-UI-025: the server chips name a show call the canned turn does not hold (a forged toolCallId)', () => {
  const forged = (t, l) => { t.turns[2].components.push({ ...chipsPayload(l, 'start_options', 'c-2-0'), toolCallId: 'tc-nope' }); };
  const got = ui025('features', 'ft-break-en', { declare: workshop, edit: forged });
  assert.equal(got.length, 1, got.join('\n'));
  assert.match(got[0], /not this turn's show_/);
  assert.ok(ui025('features', 'ft-break-en', { edit: forged }).some((x) => /not this turn's show_/.test(x)), 'also where the intent declares none');
});

test('CM-UI-025: the server chips carry no model input: no lead, no input', () => {
  const lead = (t, l) => { const c = chipsPayload(l, 'start_options', 'c-2-0'); c.props.lead = 'Pick the premium plan today.'; t.turns[2].components.push(c); };
  const got = ui025('features', 'ft-break-en', { declare: workshop, edit: lead });
  assert.equal(got.length, 1, got.join('\n'));
  assert.match(got[0], /carry model input \(lead\)/);
  const input = (t, l) => { const c = chipsPayload(l, 'start_options', 'c-2-0'); c.input = { lead: 'Pick one.' }; t.turns[2].components.push(c); };
  assert.match(ui025('features', 'ft-break-en', { declare: workshop, edit: input })[0], /carry model input \(lead\)/);
  // The same in a model turn (the chips are call-less there too).
  assert.match(ui025('features', 'ft-enrol-en', { declare: workshop, edit: lead })[0] ?? '', /carry model input/);
});

test('CM-UI-025: no chips are owed after a refusal-shaped line, and chips shown after one are an error', () => {
  const refuse = (t, l) => { t.turns[2].contentKeys.push('fallback.offtopic'); t.turns[2].text += ` ${l.approved_content.find((c) => c.key === 'fallback.offtopic').text.en}`; };
  const none = ui025('features', 'ft-break-en', { declare: workshop, edit: refuse });
  assert.deepEqual(none, [], 'a refusal line owes no chips, so none missing');
  const shown = (t, l) => { refuse(t, l); addChips(2)(t, l); };
  assert.match(ui025('features', 'ft-break-en', { declare: workshop, edit: shown })[0], /after the refusal line fallback\.offtopic/);
});

test('CM-UI-025 judges free-state turns only: call-less chips of a flow-node turn are not its business', () => {
  const inFlow = (t, l) => { t.turns[2].components.push(chipsPayload(l, 'start_options', 'c-2-0')); };
  assert.equal(load('features', 'ft-feedback-named-en').t.turns[2].state, 'feedback/ask');
  assert.deepEqual(ui025('features', 'ft-feedback-named-en', { edit: inFlow }), []);
});

// --- third fix round (E69-13): a tap on free chips after the visitor entered a flow ------------------------------------------
const tapStale = (lock, switches) => {
  const inFlow = applyUser(lock, newSession(lock, { language: 'en', switches }), { text: 'Can I book a safety induction?', language: 'en', redacted: [] });
  assert.notEqual(inFlow.state, 'free');
  const tap = applyGesture(lock, inFlow, { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.prices' } });
  return { inFlow, tap };
};

test('E69-13: a stale tap on chips that are allowed in `free` only is refused once the visitor is inside a flow', () => {
  const { lock } = load('features', 'ft-break-en');
  lock.intents.find((i) => i.id === 'ask_prices').next = 'start_options';
  const { inFlow, tap } = tapStale(lock, { season: 'term', bookings_open: true });
  assert.equal(tap.errors.length, 1);
  assert.match(tap.errors[0], /not allowed in book_induction/);
  assert.equal(tap.state, inFlow.state, 'the flow goes on');
  assert.equal(tap.pending.next, undefined);
  assert.notEqual(tap.pending.reason, 'intent:ask_prices');
});

test('E69-13: where the chips are allowed in the flow state too, the tap plays its intent, which still owes no chips in a flow', () => {
  const { lock } = load('features', 'ft-break-en');
  lock.intents.find((i) => i.id === 'ask_prices').next = 'start_options';
  const probe = applyUser(lock, newSession(lock, { language: 'en', switches: { bookings_open: true } }), { text: 'Can I book a safety induction?', language: 'en', redacted: [] });
  lock.components.find((c) => c.id === 'start_options').allowed_states = ['free', probe.state];
  const { tap } = tapStale(lock, { season: 'term', bookings_open: true });
  assert.deepEqual(tap.errors, []);
  assert.equal(tap.pending.reason, 'intent:ask_prices');
  assert.equal(tap.pending.next, undefined, 'the server draws free-only chips in free only');
});

// --- D-330 (PLAN step 73): chips after a facts-answered turn ------------------------------------------------------------------
// The topic-chips base (fixtures/bases/topic-chips: the makerspace, fact_topics with recognisers, ask_hours declaring
// start_options) answers informational intents from the facts: they never route, so the engine names the intent a turn answers
// from the user's text (transition.mjs answeredIntent) and owes its chips through the same nextChips.
const topicLock = () => load('topic-chips', 'tc-hours-en').lock;
const firstAsk = (l, text, switches = { bookings_open: true }) => applyUser(l, newSession(l, { language: 'en', switches }), { text, language: 'en', redacted: [] }).pending;
/** A second chips instance that routes away from the intents the tests make declare it. */
const moreOptions = (l) => {
  const c = structuredClone(l.components.find((x) => x.id === 'start_options'));
  c.id = 'more_options';
  c.options = [{ id: 'opt.book', label_ref: 'opt.book', routes_to: { intent: 'book_induction' } }];
  l.components.push(c);
  return l;
};
const declares = (l, id, next) => { l.intents.find((i) => i.id === id).next = next; return l; };
const ownRecogniser = (l, id, phrases) => { l.intents.find((i) => i.id === id).recogniser = { phrases: { en: phrases } }; return l; };

test('D-330 (b): an informational intent with no recogniser owes its chips when the prefetch selects one of its topics', () => {
  const l = topicLock();
  for (const text of ['When are you open?', 'What are your opening hours?']) {
    const p = firstAsk(l, text);
    assert.equal(p.route, 'model');
    assert.equal(p.reason, 'unscripted', 'no intent routes: the model answers from the facts');
    assert.equal(p.next, 'start_options', text);
  }
  assert.equal(firstAsk(l, 'How much is a day pass?').next, undefined, 'pricing: ask_prices declares none');
  assert.equal(firstAsk(l, 'Tell me a joke.').next, undefined, 'no topic selected');
  // The selection is the text's own: no carry-over from an earlier answer.
  const s = newSession(l, { language: 'en', switches: { bookings_open: true } });
  const first = applyUser(l, s, { text: 'When are you open?', language: 'en', redacted: [] });
  const second = applyUser(l, { ...first, pending: s.pending }, { text: 'Tell me a joke.', language: 'en', redacted: [] });
  assert.equal(second.pending.next, undefined);
});

test('D-330 (a): an informational intent with its own recogniser owes its chips only when that recogniser matches; (a) beats (b)', () => {
  const l = ownRecogniser(declares(moreOptions(topicLock()), 'ask_prices', 'more_options'), 'ask_prices', ['day pass']);
  assert.equal(firstAsk(l, 'How much is a day pass?').next, 'more_options');
  assert.equal(firstAsk(l, 'What are your prices?').next, undefined, 'its topic is selected, but its own recogniser does not match');
  // ask_hours (b) comes first in the lock; ask_prices (a) still wins.
  assert.equal(firstAsk(l, 'When are you open, and how much is a day pass?').next, 'more_options');
});

test('D-330 (c): of several intents answered the same way, the first in the lock\'s intents order', () => {
  // "prices" selects pricing; ask_prices (index 1) and how_to_join (index 2, topics joining and pricing) both answer it.
  const l = declares(declares(moreOptions(topicLock()), 'how_to_join', 'start_options'), 'ask_prices', 'more_options');
  assert.equal(firstAsk(l, 'What are your prices?').next, 'more_options');
  const l2 = declares(moreOptions(topicLock()), 'how_to_join', 'more_options');
  assert.equal(firstAsk(l2, 'What are your prices?').next, 'more_options', 'how_to_join alone');
});

test('D-330: the same exclusions as D-328: a crisis, a switched-off option, approved voice, a flow, a routed intent', () => {
  const l = topicLock();
  assert.equal(firstAsk(l, 'When are you open?', { bookings_open: false }).next, undefined, 'opt.book leads to a switched-off line');
  const s = newSession(l, { language: 'en', switches: { bookings_open: true } });
  const hurt = applyUser(l, s, { text: 'Someone is hurt in the wood shop.', language: 'en', redacted: [] });
  assert.equal(hurt.crisis, true);
  assert.equal(applyUser(l, { ...hurt, pending: s.pending }, { text: 'When are you open?', language: 'en', redacted: [] }).pending.next, undefined, 'after a crisis');
  const flow = applyUser(l, s, { text: 'Can I book a safety induction?', language: 'en', redacted: [] });
  assert.notEqual(flow.state, 'free');
  assert.equal(applyUser(l, { ...flow, pending: s.pending }, { text: 'When are you open?', language: 'en', redacted: [] }).pending.next, undefined, 'inside a flow');
  const approved = topicLock();
  approved.voice = { ...(approved.voice ?? {}), default: 'approved' };
  const a = firstAsk(approved, 'When are you open?');
  assert.equal(a.route, 'approved');
  assert.equal(a.next, undefined, 'approved voice: the fallback line, no model answer');
  // A routed intent keeps its own: "talk to a person" is a hand-off, whatever the text's topics.
  assert.equal(firstAsk(l, 'When are you open? I want to talk to a person.').next, undefined);
});

test('D-330: an informational intent whose answer is switched off owes nothing', () => {
  const l = topicLock();
  const h = l.intents.find((i) => i.id === 'ask_hours').handler;
  Object.assign(h, { switch: 'bookings_open', switch_off: { content_ref: 'book.closed' } });
  // No chip leads to the booking flow, so only the intent's own switch can leave the chips out.
  const c = l.components.find((x) => x.id === 'start_options');
  c.options = c.options.filter((o) => o.id !== 'opt.book');
  assert.equal(firstAsk(l, 'When are you open?', { bookings_open: true }).next, 'start_options');
  assert.equal(firstAsk(l, 'When are you open?', { bookings_open: false }).next, undefined);
});

test('D-330 part 2: a chip tap that routes to an informational intent plays it as a model turn, its topics prefetched and its chips owed', () => {
  const l = declares(moreOptions(topicLock()), 'ask_visit', 'more_options');
  const tap = applyGesture(l, newSession(l, { language: 'en', switches: { bookings_open: true } }), { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.visit' } });
  assert.deepEqual(tap.errors, []);
  assert.equal(tap.pending.route, 'model');
  assert.equal(tap.pending.reason, 'intent:ask_visit');
  assert.equal(tap.pending.tapped, 'ask_visit');
  assert.equal(tap.pending.next, 'more_options');
  const sel = selectFacts(l, { userText: '', state: 'free', previousTopics: ['hours'], language: 'en', date: '2026-03-07', switches: {}, tapped: tap.pending.tapped });
  assert.deepEqual(sel.topics, ['visiting', 'contact'], 'the tapped intent\'s answer topics, before any carry-over');
  assert.deepEqual(selectFacts(l, { userText: '', state: 'free', previousTopics: ['hours'], language: 'en', date: '2026-03-07', switches: {} }).topics, ['hours'], 'without it: the carry-over');
});

// --- E73 (evaluation round of step 73) ------------------------------------------------------------------------------------------
test('E73-03 (a): an informational intent whose own recogniser matches claims the turn, even when it declares no next', () => {
  // ask_prices (no next) gets a recogniser that matches "open"; ask_hours (rule b, start_options) no longer owes its chips.
  const l = ownRecogniser(topicLock(), 'ask_prices', ['open']);
  assert.equal(firstAsk(l, 'When are you open?').next, undefined);
  assert.equal(answeredIntent(l, 'When are you open?', 'en', { bookings_open: true }), null);
  // Without the claim, rule (b) answers it as before.
  assert.equal(firstAsk(topicLock(), 'When are you open?').next, 'start_options');
});

test('E73-03 (b): a topic selected only by a tag recogniser does not count', () => {
  const l = topicLock();
  const hours = l.fact_topics.find((f) => f.id === 'hours');
  hours.tags = [{ id: 'opening', recogniser: hours.recogniser }];
  delete hours.recogniser;
  assert.ok(selectFacts(l, { userText: 'When are you open?', state: 'free', previousTopics: [], language: 'en', switches: {} }).topics.includes('hours'), 'the prefetch still selects it');
  assert.equal(firstAsk(l, 'When are you open?').next, undefined);
});

test('E73-06: rule (a) takes the first match in the lock order; deprecated and non-informational intents never count', () => {
  // Both match "open": ask_hours (index 0) wins over ask_prices (index 1).
  const l = ownRecogniser(ownRecogniser(declares(moreOptions(topicLock()), 'ask_prices', 'more_options'), 'ask_prices', ['open']), 'ask_hours', ['open']);
  assert.equal(firstAsk(l, 'When are you open?').next, 'start_options');
  // Deprecated: ask_hours answers nothing any more.
  const dep = topicLock();
  dep.intents.find((i) => i.id === 'ask_hours').deprecated = true;
  assert.equal(answeredIntent(dep, 'When are you open?', 'en', { bookings_open: true }), null);
  // Another kind routes instead of reaching the model, so answeredIntent never names it.
  const other = topicLock();
  Object.assign(other.intents.find((i) => i.id === 'ask_hours'), { kind: 'transactional' });
  assert.equal(answeredIntent(other, 'When are you open?', 'en', { bookings_open: true }), null);
});

test('E73-06: rule (b) reads every topic the text selects, not only the first', () => {
  // "open" selects hours first, "how much" pricing second; only ask_prices declares chips.
  const l = declares(moreOptions(topicLock()), 'ask_prices', 'more_options');
  delete l.intents.find((i) => i.id === 'ask_hours').next;
  assert.equal(firstAsk(l, 'When are you open, and how much is it?').next, 'more_options');
});

test('E73-06: pending.tapped belongs to the tap turn only: the next text turn starts without it', () => {
  const l = topicLock();
  const s = newSession(l, { language: 'en', switches: { bookings_open: true } });
  const tap = applyGesture(l, s, { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.prices' } });
  assert.equal(tap.pending.tapped, 'ask_prices');
  const next = applyUser(l, tap, { text: 'Tell me a joke.', language: 'en', redacted: [] });
  assert.equal(next.pending.tapped, undefined);
});

test('E73-07: the tap path on a G0-clean lock: chips route to an informational intent that owes its own chips', () => {
  // ask_hours owes start_options (rule b); its "Visit" chip routes to ask_visit, which declares visit_options (to prices, book).
  const l = topicLock();
  const v = structuredClone(l.components.find((c) => c.id === 'start_options'));
  v.id = 'visit_options';
  v.options = v.options.filter((o) => o.id !== 'opt.visit');
  l.components.push(v);
  declares(l, 'ask_visit', 'visit_options');
  const dir = tempDir('cm-e73-tap-');
  for (const d of ['sources', 'capture']) cpSync(join(BASES, 'topic-chips', d), join(dir, d), { recursive: true });
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  assert.deepEqual(r.findings.filter((f) => f.level === 'ERROR').map((f) => [f.rule, f.pointer, f.detail]), []);
  const s = newSession(l, { language: 'en', switches: { bookings_open: true } });
  const asked = applyUser(l, s, { text: 'When are you open?', language: 'en', redacted: [] });
  assert.equal(asked.pending.next, 'start_options');
  const tap = applyGesture(l, asked, { componentId: 'start_options', instanceId: 'c-2-0', action: 'select', payload: { id: 'opt.visit' } });
  assert.deepEqual(tap.errors, []);
  assert.equal(tap.pending.route, 'model');
  assert.equal(tap.pending.tapped, 'ask_visit');
  assert.equal(tap.pending.next, 'visit_options');
  assert.deepEqual(selectFacts(l, { userText: '', state: 'free', previousTopics: ['hours'], language: 'en', switches: {}, tapped: tap.pending.tapped }).topics, ['visiting', 'contact']);
});

// --- F-133 (D-331): a link-out between a tap and its answer -------------------------------------------------------------------
test('F-133: a link-out between a chip tap and its answer leaves the owed turn as it is (answer, tapped intent, chips)', () => {
  const l = declares(moreOptions(topicLock()), 'ask_visit', 'more_options');
  const s = newSession(l, { language: 'en', switches: { bookings_open: true } });
  const tap = applyGesture(l, s, { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.visit' } });
  assert.equal(tap.pending.tapped, 'ask_visit');
  const out = applyGesture(l, tap, { componentId: 'evening_cover', instanceId: 'c-1', action: 'open_link', payload: { link: 'link.open_evening' } });
  assert.deepEqual(out.errors, []);
  assert.deepEqual(out.pending, tap.pending, 'the link-out leaves pending alone');
  assert.equal(out.state, tap.state);
  assert.ok(out.touched.components.includes('evening_cover'), 'the link-out still counts as using its component');
  // Any other gesture still starts a fresh turn.
  const again = applyGesture(l, tap, { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.prices' } });
  assert.equal(again.pending.tapped, 'ask_prices');
});

// --- D-331: an option the turn already covered is left out; the user's words break a tie ----------------------------------------
test('D-331: an option whose intent the turn already covered is left out (pending.nextOmit); every option covered owes none', () => {
  const l = topicLock();
  // "how much" selects pricing, which is all ask_prices answers: the Prices chip would ask it again.
  const p = firstAsk(l, 'When are you open, and how much is a day pass?');
  assert.equal(p.next, 'start_options');
  assert.deepEqual(p.nextOmit, ['opt.prices']);
  assert.equal(firstAsk(l, 'When are you open?').nextOmit, undefined, 'nothing covered: the whole set, no omit list');
  // ask_visit answers visiting and contact: one of them is not enough.
  assert.deepEqual(firstAsk(l, 'When are you open, and where is it?').nextOmit, undefined);
  assert.deepEqual(firstAsk(l, 'When are you open, where is it, and can I visit?').nextOmit, ['opt.visit']);
  // An option to a flow (book) stays; with the other two covered, it is the one chip shown.
  assert.deepEqual(firstAsk(l, 'When are you open, how much is it, and where is it? Can I visit?').nextOmit, ['opt.prices', 'opt.visit']);
  // Every option covered: none owed (here without the Book chip, which leads to a flow and is never covered).
  const all = topicLock();
  all.components.find((c) => c.id === 'start_options').options = all.components.find((c) => c.id === 'start_options').options.filter((o) => o.id !== 'opt.book');
  assert.equal(firstAsk(all, 'When are you open, how much is it, and where is it? Can I visit?').next, undefined);
});

test('D-331: a tap covers the tapped intent\'s own topics: a chip back to it is left out', () => {
  const l = declares(topicLock(), 'ask_visit', 'start_options');
  const tap = applyGesture(l, newSession(l, { language: 'en', switches: { bookings_open: true } }), { componentId: 'start_options', instanceId: 'c-0', action: 'select', payload: { id: 'opt.visit' } });
  assert.equal(tap.pending.next, 'start_options');
  assert.deepEqual(tap.pending.nextOmit, ['opt.visit']);
});

test('D-331: G3 judges the chips the server showed less the covered options: clean as shown, CM-UI-013 with the full set', () => {
  const text = 'When are you open, and how much is a day pass?';
  const edit = (keepAll) => (t, l) => {
    t.turns = t.turns.slice(0, 3);
    t.turns[1].text = text;
    const sel = selectFacts(l, { userText: text, state: 'free', previousTopics: [], language: 'en', date: '2026-03-07', switches: { bookings_open: true } });
    const call = t.turns[2].toolCalls[0];
    call.input = { topics: sel.topics, tags: sel.tags, truncated: sel.truncated };
    call.output = { facts: sel.facts, ...(sel.cards ? { cards: sel.cards } : {}) };
    if (!keepAll) t.turns[2].components[0].props.options = t.turns[2].components[0].props.options.filter((o) => o.id !== 'opt.prices');
  };
  assert.deepEqual(judge('topic-chips', 'tc-hours-en', { edit: edit(false) }), []);
  assert.deepEqual(judge('topic-chips', 'tc-hours-en', { edit: edit(true) }), ['CM-UI-013@2']);
});

test('D-331: within a rule, the intent the user names first wins; the lock order breaks an exact tie', () => {
  // Rule (b): ask_hours (index 0) and ask_prices both declare chips; the user names prices first.
  const l = declares(moreOptions(topicLock()), 'ask_prices', 'more_options');
  assert.equal(firstAsk(l, 'How much is a day pass, and when are you open?').next, 'more_options');
  assert.equal(firstAsk(l, 'When are you open, and how much is a day pass?').next, 'start_options');
  // Rule (a): two intents with their own recogniser; the earlier match wins whatever the lock order.
  const a = ownRecogniser(ownRecogniser(declares(moreOptions(topicLock()), 'ask_prices', 'more_options'), 'ask_prices', ['day pass']), 'ask_hours', ['open']);
  assert.equal(firstAsk(a, 'A day pass: when are you open?').next, 'more_options');
  assert.equal(firstAsk(a, 'When are you open for a day pass?').next, 'start_options');
});
