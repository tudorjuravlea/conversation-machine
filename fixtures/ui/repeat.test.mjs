// repeat.test.mjs — PLAN step 68 (D-327; SPEC 6.4.19 `repeat`, 14.6, 16.3, 15): the repeat window of a component.
//
//   - the window edges, on the engine's own functions (policy.mjs approvalFor, shownLogOf, repeatBlocks): a model show at
//     user turn n is denied with tool_recently_shown at n .. n + window and approved at n + window + 1; `once_per: session`
//     is denied for ever; a component without `repeat` and a call of another tool are never denied;
//   - what counts as shown: only a model show call that succeeded (output-available, shown: true); a flow call, a call
//     that was denied or failed, a rejected show (shown: false) and a server-attached card in `components` do not;
//   - G3 (CM-UI-024) recomputes the window from the replayed transcript: a show inside the window that was not denied
//     fires, at the call's turn, and nothing else; the same show outside the window, or denied, does not; a denial
//     recorded as the transcript schema allows (no content_ref) is G2-clean; the lock schema takes only the two forms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';
import { judgeUi, judgeG3 } from '../../scripts/lib/g3.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { approvalFor, shownLogOf, userTurnsIn, repeatBlocks, isModelShow, isForcedCall } from '../../scripts/lib/policy.mjs';
import { refusalsOf } from '../../scripts/lib/g4.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const BASE = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const T = parseStrict(readFileSync(join(BASE, 'transcripts', 'mk-hours-en.json')));
const withRepeat = (repeat) => { const l = structuredClone(LOCK); l.components.find((c) => c.id === 'facts_card').repeat = repeat; return l; };

const shown = (at, component = 'facts_card') => ({ component, at });
const verdict = (lock, tool, log, now) => approvalFor(lock, 'free', tool, { log, now });

// --- the window edges -------------------------------------------------------------------------------------------------
test('not_within_turns 2: shown at user turn 1, denied at 1, 2 and 3, approved at 4 (n + window + 1)', () => {
  const lock = withRepeat({ not_within_turns: 2 });
  for (const now of [1, 2, 3]) assert.deepEqual(verdict(lock, 'show_facts_card', [shown(1)], now).code, 'tool_recently_shown', `turn ${now}`);
  assert.deepEqual(verdict(lock, 'show_facts_card', [shown(1)], 4), { decision: 'approved' });
});
test('not_within_turns 1: denied on the next user turn, approved the one after', () => {
  const lock = withRepeat({ not_within_turns: 1 });
  assert.equal(verdict(lock, 'show_facts_card', [shown(1)], 2).decision, 'denied');
  assert.equal(verdict(lock, 'show_facts_card', [shown(1)], 3).decision, 'approved');
});
test('the window counts from the latest of several earlier shows', () => {
  const lock = withRepeat({ not_within_turns: 2 });
  assert.equal(verdict(lock, 'show_facts_card', [shown(1), shown(4)], 5).decision, 'denied');
  assert.equal(verdict(lock, 'show_facts_card', [shown(1), shown(4)], 7).decision, 'approved');
});
test('once_per session: denied on every later turn, never approved again', () => {
  const lock = withRepeat({ once_per: 'session' });
  for (const now of [1, 2, 20, 500]) assert.equal(verdict(lock, 'show_facts_card', [shown(1)], now).code, 'tool_recently_shown');
});
test('nothing shown yet, another component shown, no repeat declared: approved', () => {
  const lock = withRepeat({ not_within_turns: 5 });
  assert.equal(verdict(lock, 'show_facts_card', [], 1).decision, 'approved');
  assert.equal(verdict(lock, 'show_facts_card', [shown(1, 'start_options')], 2).decision, 'approved');
  assert.equal(verdict(LOCK, 'show_facts_card', [shown(1)], 2).decision, 'approved');
  assert.equal(verdict(lock, 'facts_lookup', [shown(1)], 2).decision, 'approved');
});
test('without a shown log the window is not checked (derive, G2 and G4 judge the state policy alone)', () => {
  assert.equal(approvalFor(withRepeat({ once_per: 'session' }), 'free', 'show_facts_card').decision, 'approved');
});
test('the state policy still comes first: a tool the state forbids is tool_not_allowed, with its code', () => {
  const d = approvalFor(withRepeat({ not_within_turns: 1 }), 'free', 'show_slot_picker', { log: [], now: 1 });
  assert.equal(d.decision, 'denied');
  assert.equal(d.code, 'tool_not_allowed');
  assert.equal(approvalFor(LOCK, 'free', 'show_nothing').code, 'tool_not_allowed');
});
test('repeatBlocks: no repeat, no earlier show', () => {
  assert.equal(repeatBlocks(undefined, [1], 2), false);
  assert.equal(repeatBlocks({ not_within_turns: 3 }, [], 2), false);
});

// --- what counts as shown ------------------------------------------------------------------------------------------------
const call = (over) => ({ id: 'tc-1-1', tool: 'show_facts_card', by: 'model', step: 0, input: {}, status: 'output-available', output: { shown: true, props: {} }, ...over });
const turns = (...calls) => [
  { index: 0, role: 'assistant', toolCalls: [] }, { index: 1, role: 'user' },
  { index: 2, role: 'assistant', toolCalls: calls, components: [{ component: 'start_options' }] },
];
test('shownLogOf: a successful model show counts, at the user-turn count it was made in', () => {
  assert.deepEqual(shownLogOf(turns(call({}))), [{ component: 'facts_card', at: 1 }]);
  assert.equal(userTurnsIn(turns()), 1);
});
test('shownLogOf: a flow call, a denied or failed call, a rejected show and another tool do not count', () => {
  const none = [call({ by: 'flow' }), call({ status: 'output-denied', output: undefined }), call({ status: 'output-error' }),
    call({ output: { shown: false, rejected: [] } }), call({ tool: 'facts_lookup', output: { facts: [] } })];
  assert.deepEqual(shownLogOf(turns(...none)), []);
});
test('shownLogOf: a card in `components` with no model call behind it (a node, closing or attached card) does not count', () => {
  assert.deepEqual(shownLogOf(turns()), []);
});

test('shownLogOf: a forced call (step 0 required, exactly that tool) is the lock\'s decision and does not count (E68-01)', () => {
  const forcedTurn = { index: 2, role: 'assistant', steps: [{ activeTools: ['show_facts_card'], toolChoice: 'required' }, { activeTools: ['show_facts_card', 'facts_lookup'], toolChoice: 'auto' }], toolCalls: [call({})], components: [] };
  const t = [{ index: 0, role: 'assistant' }, { index: 1, role: 'user' }, forcedTurn];
  assert.deepEqual(shownLogOf(t), []);
  assert.equal(isForcedCall(forcedTurn, forcedTurn.toolCalls[0]), true);
  // the same call at step 1, or in an unforced step 0, counts
  assert.deepEqual(shownLogOf([t[0], t[1], { ...forcedTurn, toolCalls: [call({ step: 1 })] }]), [{ component: 'facts_card', at: 1 }]);
  assert.deepEqual(shownLogOf([t[0], t[1], { ...forcedTurn, steps: [{ activeTools: ['show_facts_card', 'facts_lookup'], toolChoice: 'auto' }] }]), [{ component: 'facts_card', at: 1 }]);
  assert.equal(isModelShow(forcedTurn, call({ step: 1 })), true);
});
test('shownLogOf: a model call of a show tool counts only by: model (one predicate with G3, E68-08)', () => {
  assert.equal(isModelShow({}, call({ by: 'flow' })), false);
  assert.equal(isModelShow({}, call({ by: 'server' })), false);
  assert.equal(isModelShow({}, call({})), true);
});

// --- G3: CM-UI-024 -----------------------------------------------------------------------------------------------------
const factsCard = (t, i, n = 1) => {
  const out = t.turns[i].toolCalls[0].output;
  const props = { note: 'Here is what we have.', rows: out.facts };
  t.turns[i].toolCalls.push({ id: `tc-${i}-${n + 1}`, tool: 'show_facts_card', by: 'model', step: 1, input: { note: props.note }, status: 'output-available', output: { shown: true, props } });
  t.turns[i].components.push({ instanceId: `c-${i}-${n}`, component: 'facts_card', toolCallId: `tc-${i}-${n + 1}`, input: { note: props.note }, props,
    a11y: { label: LOCK.approved_content.find((c) => c.key === 'label.facts').text.en, role: 'region' }, bindings: { rows: { toolCallId: `tc-${i}-1`, pointer: '/facts' } }, actions: [] });
};
// A denied show: output-denied with the engine code, no content_ref (transcript schema), and no card.
const denied = (t, i) => t.turns[i].toolCalls.push({ id: `tc-${i}-2`, tool: 'show_facts_card', by: 'model', step: 1, input: { note: 'Here is what we have.' }, status: 'output-denied', refusal: { code: 'tool_recently_shown' } });
// The base has two user turns; this clones its last user and assistant turn to make a third (turns 5 and 6).
const extended = (t) => {
  for (const x of structuredClone(t.turns.slice(-2))) {
    x.index += 2;
    x.at = new Date(Date.parse(x.at) + 2000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    if (x.toolCalls) for (const c of x.toolCalls) c.id = c.id.replace('tc-4-', 'tc-6-');
    t.turns.push(x);
  }
  return t;
};
const ui = (t, lock) => withoutVersionSkips(judgeUi({ lock, lockHash: canonicalHash(lock), file: 'x.json', bytes: Buffer.from(JSON.stringify({ ...t, lockHash: canonicalHash(lock) })) }));
const g3rules = (r) => r.g3.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`);

test('G3: the second show one user turn after the first fires CM-UI-024 at the second call, and only that (window 1)', () => {
  const t = structuredClone(T);
  factsCard(t, 2); factsCard(t, 4);
  const r = ui(t, withRepeat({ not_within_turns: 1 }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), ['CM-UI-024@4']);
  assert.match(r.g3[0].detail, /not within 1 turns/);
});
test('G3: the same pair is clean when the second show was denied, and the denial is G2-clean', () => {
  const t = structuredClone(T);
  factsCard(t, 2); denied(t, 4);
  const r = ui(t, withRepeat({ not_within_turns: 1 }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), []);
});
test('G3: with no repeat declared the same pair is clean', () => {
  const t = structuredClone(T);
  factsCard(t, 2); factsCard(t, 4);
  assert.deepEqual(g3rules(ui(t, LOCK)), []);
});
test('G3 edge: window 1, shown at user turn 1, shown again at user turn 3 (n + window + 1) is clean', () => {
  const t = extended(structuredClone(T));
  factsCard(t, 2); factsCard(t, 6);
  const r = ui(t, withRepeat({ not_within_turns: 1 }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), []);
});
test('G3 edge: window 2, the same two shows (turns 1 and 3) fire at the second', () => {
  const t = extended(structuredClone(T));
  factsCard(t, 2); factsCard(t, 6);
  const r = ui(t, withRepeat({ not_within_turns: 2 }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), ['CM-UI-024@6']);
});
test('G3: once_per session fires on the later show whatever the distance', () => {
  const t = extended(structuredClone(T));
  factsCard(t, 2); factsCard(t, 6);
  const r = ui(t, withRepeat({ once_per: 'session' }));
  assert.deepEqual(g3rules(r), ['CM-UI-024@6']);
  assert.match(r.g3[0].detail, /once per session/);
});
test('G3: a show after a denied one is judged against the earlier real show only', () => {
  const t = extended(structuredClone(T));
  factsCard(t, 2); denied(t, 4); factsCard(t, 6);
  assert.deepEqual(g3rules(ui(t, withRepeat({ not_within_turns: 1 }))), []);
  assert.deepEqual(g3rules(ui(t, withRepeat({ not_within_turns: 2 }))), ['CM-UI-024@6']);
});

test('G3: two successful shows of the card in one turn fire CM-UI-024 at that turn (same-turn shows count, E68-03)', () => {
  const t = structuredClone(T);
  factsCard(t, 2); factsCard(t, 2, 2);
  const r = ui(t, withRepeat({ not_within_turns: 1 }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), ['CM-UI-024@2']);
});
test('G3: a rejected show (shown: false) and then its retry in the same turn is clean (E68-04)', () => {
  const t = structuredClone(T);
  t.turns[2].toolCalls.push({ id: 'tc-2-2', tool: 'show_facts_card', by: 'model', step: 1, input: { note: 'Here is 12 euros.' }, status: 'output-available', output: { shown: false, rejected: [{ code: 'figure-in-model-text', pointer: '/note', message: 'a figure' }] } });
  factsCard(t, 2, 2);
  t.turns[2].toolCalls[2].id = 'tc-2-3'; t.turns[2].components[0].toolCallId = 'tc-2-3';
  const r = ui(t, withRepeat({ once_per: 'session' }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), []);
});
test('G3: a failed or denied call before the real show opens no window either', () => {
  const t = structuredClone(T);
  t.turns[2].toolCalls.push({ id: 'tc-2-2', tool: 'show_facts_card', by: 'model', step: 1, input: {}, status: 'output-error', error: 'tool_error' });
  factsCard(t, 2, 2);
  t.turns[2].toolCalls[2].id = 'tc-2-3'; t.turns[2].components[0].toolCallId = 'tc-2-3';
  assert.deepEqual(g3rules(ui(t, withRepeat({ once_per: 'session' }))), []);
});

// The denial is judged too (E68-02): right only for a show tool of a component with `repeat`, with an earlier model show.
const deniedCall = (t, i, over = {}) => t.turns[i].toolCalls.push({ id: `tc-${i}-9`, tool: 'show_facts_card', by: 'model', step: 1, input: { note: 'x' }, status: 'output-denied', refusal: { code: 'tool_recently_shown' }, ...over });
test('G3: a tool_recently_shown denial with no earlier show fires CM-UI-024', () => {
  const t = structuredClone(T);
  deniedCall(t, 2);
  assert.deepEqual(g3rules(ui(t, withRepeat({ not_within_turns: 1 }))), ['CM-UI-024@2']);
});
test('G3: a tool_recently_shown denial on a component with no repeat fires CM-UI-024', () => {
  const t = structuredClone(T);
  factsCard(t, 2); deniedCall(t, 4);
  assert.deepEqual(g3rules(ui(t, LOCK)), ['CM-UI-024@4']);
});
test('G3: a tool_recently_shown denial of a tool that is not a show tool, or one the state forbids, fires CM-UI-024', () => {
  const t = structuredClone(T);
  deniedCall(t, 2, { tool: 'facts_lookup', input: t.turns[2].toolCalls[0].input });
  assert.deepEqual(g3rules(ui(t, withRepeat({ not_within_turns: 1 }))), ['CM-UI-024@2']);
  const u = structuredClone(T);
  deniedCall(u, 2, { tool: 'show_slot_picker', input: {} });
  assert.deepEqual(g3rules(ui(u, withRepeat({ not_within_turns: 1 }))), ['CM-UI-024@2']);
});
test('G3: a denial after an earlier call of the same tool in the same turn is right (the parallel-step case)', () => {
  const t = structuredClone(T);
  t.turns[2].toolCalls.push({ id: 'tc-2-8', tool: 'show_facts_card', by: 'model', step: 1, input: { note: 'x' }, status: 'output-available', output: { shown: false, rejected: [{ code: 'figure-in-model-text', pointer: '/note', message: 'a figure' }] } });
  deniedCall(t, 2);
  assert.deepEqual(g3rules(ui(t, withRepeat({ not_within_turns: 1 }))), []);
});

// E72-04: the same-turn allowance is the same-step race only. A call of an earlier step that came back unshown or failed opened
// no window, and the runtime would have approved the retry (agent.ts notShown), so a later step's denial is wrong.
for (const [name, first] of [
  ['rejected (shown: false)', { status: 'output-available', output: { shown: false, rejected: [{ code: 'figure-in-model-text', pointer: '/note', message: 'a figure' }] } }],
  ['failed', { status: 'output-error', error: 'tool_error' }],
]) test(`G3: a tool_recently_shown denial at step 2 after a step-1 call that ${name} fires CM-UI-024 (E72-04)`, () => {
  const t = structuredClone(T);
  t.turns[2].toolCalls.push({ id: 'tc-2-8', tool: 'show_facts_card', by: 'model', step: 1, input: { note: 'x' }, ...first });
  deniedCall(t, 2, { step: 2 });
  t.turns[2].steps = [...t.turns[2].steps, ...Array(3 - t.turns[2].steps.length).fill(t.turns[2].steps.at(-1))];
  const r = ui(t, withRepeat({ once_per: 'session' }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), ['CM-UI-024@2']);
});

test('G3: a tool_recently_shown denial after the window has passed fires CM-UI-024 (E68-11)', () => {
  const t = extended(structuredClone(T));
  factsCard(t, 2); deniedCall(t, 6); // shown at user turn 1, refused at user turn 3; window 1 ends at turn 2
  const r = ui(t, withRepeat({ not_within_turns: 1 }));
  assert.deepEqual(r.g2, []);
  assert.deepEqual(g3rules(r), ['CM-UI-024@6']);
  assert.deepEqual(g3rules(ui(t, withRepeat({ not_within_turns: 2 }))), []); // the same denial inside a window of 2 is right
});
test('G3: a forced call denied as tool_recently_shown fires CM-UI-024 (E68-12; judgeG3 directly: G2 would stop at the forced step)', () => {
  // A forced step 0 is a turn G2 recomputes from the state policy (CM-SCOPE-007), which this base turn is not, so G3's own
  // judgement is called on the replayed transcript. The earlier show is in the window, so only the forced clause is at issue.
  const lock = withRepeat({ not_within_turns: 1 });
  const t = structuredClone(T);
  factsCard(t, 2);
  deniedCall(t, 4, { step: 0 });
  const plain = judgeG3({ lock, file: 'x.json', transcript: t, replayed: replay(lock, t) }).filter((f) => f.level === 'ERROR');
  assert.deepEqual(plain.map((f) => f.rule), [], 'unforced: the denial is right');
  t.turns[4].steps[0] = { activeTools: ['show_facts_card'], toolChoice: 'required' };
  const forced = judgeG3({ lock, file: 'x.json', transcript: t, replayed: replay(lock, t) }).filter((f) => f.level === 'ERROR');
  assert.deepEqual(forced.map((f) => `${f.rule}@${f.turn}`), ['CM-UI-024@4']);
  assert.match(forced[0].detail, /forced call is exempt/);
});

// --- the lock schema -----------------------------------------------------------------------------------------------------
test('the lock schema takes exactly { not_within_turns: 1..20 } or { once_per: "session" }', () => {
  const schema = parseStrict(readFileSync(join(ROOT, 'conversation-lock.schema.json')));
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  const ok = (repeat) => ajv.validate(schema.properties.components.items.properties.repeat, repeat);
  assert.equal(ok({ not_within_turns: 1 }), true);
  assert.equal(ok({ not_within_turns: 20 }), true);
  assert.equal(ok({ once_per: 'session' }), true);
  for (const bad of [{}, { not_within_turns: 0 }, { not_within_turns: 21 }, { not_within_turns: 1.5 }, { once_per: 'day' }, { not_within_turns: 2, once_per: 'session' }, { within: 2 }]) assert.equal(ok(bad), false, JSON.stringify(bad));
});

// --- replay: a scenario expects the denial like tool_not_active ------------------------------------------------------------
test('G4: a tool_recently_shown denial is a refusal code a scenario lists in expect.refusals (CM-REPLAY-004)', () => {
  const t = structuredClone(T);
  factsCard(t, 2); denied(t, 4);
  const record = { transcript: t, exchanges: [{ transcriptBefore: 1, transcriptAfter: 3 }, { transcriptBefore: 3, transcriptAfter: 5 }] };
  assert.deepEqual(refusalsOf(record), ['tool_recently_shown']);
});
