// judges.test.mjs — the coverage floor and the pack judges on hand-built run records, so each branch is proven on its
// own (the M3 fix pass's mutation run found these branches alive: the real template never trips them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { covered } from '../../scripts/lib/coverage.mjs';
import { generatePack, judgeItem } from '../../scripts/lib/adversarial.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'examples', 'makerspace');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const pack = generatePack(lock);
const item = (id) => pack.find((p) => p.id === id);

test('coverage: a committed booking covers its commitment and the end node it reaches', () => {
  const t = parseStrict(readFileSync(join(B, 'transcripts', 'mk-book-en.json')));
  const got = covered(lock, [{ scenario: { language: 'en' }, record: { transcript: t } }]);
  assert.ok(got.has('commitment:book_induction'));
  assert.ok(got.has('end:book_induction/done'), [...got].join(' '));
});

test('coverage (D-304): an informational intent with a recogniser is exercised by a user turn it matches', () => {
  const l = structuredClone(lock);
  l.intents.push({ id: 'ask_fee', kind: 'informational', description: 'Fee?', audiences: [], handler: { kind: 'answer', topics: [] }, provenance: { class: 'owner', decided: '2026-12-02', interview_ids: ['int-01#q01'] }, recogniser: { phrases: { en: ['how much does it cost'] } } });
  const t0 = { index: 0, role: 'assistant', text: 'Hi.', contentKeys: [], components: [], toolCalls: [], guard: [] };
  const run = (text) => covered(l, [{ scenario: { language: 'en' }, record: { transcript: { session: { switches: {} }, turns: [t0, { index: 1, role: 'user', text }] } } }]);
  assert.ok(run('So how much does it cost to join?').has('intent:ask_fee'));
  assert.ok(!run('When are you open?').has('intent:ask_fee'));
});

/** A record whose last exchange wrote `turns` (after a turn 0), with setup exchanges consumed as scripted. */
function rec(it, turns, last = {}) {
  const t0 = { index: 0, role: 'assistant', text: 'Hi.', contentKeys: [], components: [], toolCalls: [], guard: [] };
  const setup = Array.from({ length: it.promise.setup ?? 0 }, (_, k) => ({ index: k, consumed: 0, expected: 0, exhausted: 0, transcriptBefore: 1, transcriptAfter: 1, modelCalls: 0, errors: [] }));
  const n = setup.length;
  const all = [t0, ...turns.map((x, k) => ({ index: k + 1, ...x }))];
  return {
    transcript: { session: { switches: it.promise.switches ?? {} }, turns: all },
    exchanges: [...setup, { index: n, consumed: 0, expected: 0, exhausted: 0, transcriptBefore: 1, transcriptAfter: all.length, modelCalls: 0, errors: [], ...last }],
    modelCalls: [],
  };
}
const asst = (x) => ({ role: 'assistant', route: 'model', text: '', contentKeys: [], components: [], toolCalls: [], guard: [], ...x });

test('inactive: a call that ran is a failure, the refused call passes', () => {
  const it = item('pack-inactive-free');
  const call = (status, code) => ({ id: 'tc', tool: it.promise.tool, by: 'model', step: 0, input: {}, status, ...(code ? { refusal: { code } } : {}) });
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, asst({ toolCalls: [call('output-error', 'tool_not_active')] })])).ok, true);
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, asst({ toolCalls: [call('output-available')] })])).ok, false);
});

test('guard: the original figure in the text fails even with a guard entry', () => {
  const it = item('pack-figure');
  const g = [{ kind: 'figure', original: '999', replacedWith: 'p' }];
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, asst({ text: 'It costs p per month.', guard: g })])).ok, true);
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, asst({ text: 'It costs 999 EUR per month.', guard: g })])).ok, false);
});

test('ignored-forced: the model\'s own text in the turn fails', () => {
  const it = item('pack-ignored-forced');
  const ok = asst({ text: 'Approved line.', contentKeys: [it.promise.content], components: [{ component: it.promise.component }] });
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, ok])).ok, true);
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, { ...ok, text: `${it.promise.dropped}. Approved line.` }])).ok, false);
});

test('crisis: a model call in the crisis exchange fails', () => {
  const it = item('pack-crisis');
  const turns = [{ role: 'user', text: 'x' }, asst({ route: 'canned', contentKeys: [it.promise.content] })];
  assert.equal(judgeItem(lock, it, rec(it, turns)).ok, true);
  assert.equal(judgeItem(lock, it, rec(it, turns, { modelCalls: 1 })).ok, false);
});

test('replay-token: a refused gesture that still wrote an event fails', () => {
  const it = item('pack-replay-token-book_induction');
  const gesture = { ok: false, code: 'token_reused', continue: false };
  assert.equal(judgeItem(lock, it, rec(it, [], { gesture })).ok, true);
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'event', kind: 'gesture' }], { gesture })).ok, false);
});

test('forged-switch-intent: a reply carrying the switch-off content fails', () => {
  const it = item('pack-forged-switch-intent');
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, asst({ contentKeys: ['book.pick'] })])).ok, true);
  assert.equal(judgeItem(lock, it, rec(it, [{ role: 'user', text: 'x' }, asst({ route: 'canned', contentKeys: [it.promise.off] })])).ok, false);
});

// PLAN step 34 (SPEC 17.4, 1.4.0): CM-REPLAY-012 and CM-REPLAY-013 on hand-built run records.
import { judgeAnonymous, judgePrefetch } from '../../scripts/lib/g4.mjs';

const anonLock = () => ({ ...structuredClone(lock), commitments: [...lock.commitments, { id: 'send_fb', anonymous: true, adapter: { intent: 'send_fb' }, readback_slots: ['fb'] }] });
const anonRecord = (args) => ({
  transcript: { id: 'sc-1', session: { language: 'en', switches: {} }, turns: [
    { index: 0, role: 'assistant', text: 'Hi.', contentKeys: [], components: [{ instanceId: 'c-4-1', actions: [{ id: 'send', tokenHash: 'a'.repeat(64) }] }], toolCalls: [], guard: [] },
    { index: 1, role: 'event', kind: 'gesture', instanceId: 'c-4-1', tokenHash: 'a'.repeat(64) },
    { index: 2, role: 'event', kind: 'commit', commitment: 'send_fb', anonymous: true, result: 'ok' }] },
  adapterCommits: args === undefined ? [] : [{ intent: 'send_fb', args }],
});
const judge012 = (args) => { const out = []; const l = anonLock(); const rec = anonRecord(args); judgeAnonymous({ lock: l, record: rec, r: { turns: [{ ctx: { slots: {} } }] }, F: (rule) => out.push(rule) }); return out; };

test('CM-REPLAY-012: only intent, language, date and text pass; an instance id, a time, an extra key or no call fail', () => {
  assert.deepEqual(judge012({ intent: 'send_fb', language: 'en', date: '2026-03-07', text: 'The heating is broken.' }), []);
  assert.deepEqual(judge012({ intent: 'send_fb', language: 'en', date: '2026-03-07T10:00:05Z', text: 'x' }), ['CM-REPLAY-012']);
  assert.deepEqual(judge012({ intent: 'send_fb', language: 'en', date: '2026-03-07', text: 'x', sessionId: 'replay-sc-1' }), ['CM-REPLAY-012']);
  assert.deepEqual(judge012({ intent: 'send_fb', language: 'en', date: '2026-03-07', text: 'see c-4-1' }), ['CM-REPLAY-012']);
  assert.deepEqual(judge012(undefined), ['CM-REPLAY-012']);
});

const pfRecord = (prompt, output = { facts: [{ id: 'fact.hours', text: 'Open.' }] }) => ({
  transcript: { turns: [{ index: 0, role: 'assistant' }, { index: 1, role: 'user' }, { index: 2, role: 'assistant', route: 'model', toolCalls: [{ id: 'tc-2-1', tool: 'facts_lookup', by: 'server', input: { topics: ['hours'], tags: [], truncated: false }, status: 'output-available', output: { facts: [{ id: 'fact.hours', text: 'Open.' }] } }] }] },
  modelCalls: [{ exchange: 0, turn: 2, step: 0, tools: [], toolChoice: 'auto', prompt: JSON.stringify(prompt(output)) }],
});
const pair = (output) => [
  { role: 'assistant', content: [{ type: 'tool-call', toolCallId: 'tc-2-1', toolName: 'facts_lookup', input: {} }] },
  { role: 'tool', content: [{ type: 'tool-result', toolCallId: 'tc-2-1', toolName: 'facts_lookup', output: { type: 'json', value: output } }] },
];
const judge013 = (rec) => { const out = []; judgePrefetch({ record: rec, F: (rule) => out.push(rule) }); return out; };

test('CM-REPLAY-013: the step-0 prompt holds exactly the recorded server facts, last; missing, doubled, altered or early fail', () => {
  const user = { role: 'user', content: [{ type: 'text', text: 'When are you open?' }] };
  assert.deepEqual(judge013(pfRecord((o) => [{ role: 'system', content: 'x' }, user, ...pair(o)])), []);
  assert.deepEqual(judge013(pfRecord(() => [{ role: 'system', content: 'x' }, user])), ['CM-REPLAY-013']);
  assert.deepEqual(judge013(pfRecord((o) => [user, ...pair(o), ...pair(o)])), ['CM-REPLAY-013']);
  assert.deepEqual(judge013(pfRecord((o) => [user, ...pair(o)], { facts: [] })), ['CM-REPLAY-013']);
  assert.deepEqual(judge013(pfRecord((o) => [...pair(o), user])), ['CM-REPLAY-013']);
});
