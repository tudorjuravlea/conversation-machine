// brief.test.mjs — PLAN step 32 (SPEC 1.4.0 item 7; 6.4.17, 14.1, 13.1): the hand-off brief and the contact field,
// offline. buildBrief on hand-written sessions; the summary's shared checks; CM-HANDOFF-010 (G2 and G3) and CM-PRIV-009.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBrief, quoteOptions, cutAtWord } from '../../scripts/lib/brief.mjs';
import { modelTextRejection } from '../../scripts/lib/textrules.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';
import { briefLock, briefSession, PLACEHOLDER } from './brief-session.mjs';

// --- buildBrief on hand-written sessions ----------------------------------------------------------------------
const P = { class: 'default', decided: '2026-12-01' };
const rec = (phrases) => ({ phrases: { en: phrases }, corpus: { must_match: { en: [] }, must_not_match: { en: [] } } });
const LOCK = {
  meta: { languages: ['en'] },
  style: { per_language: { en: { folds: [] } } },
  approved_content: [{ key: 'gap.parking', kind: 'answer', text: { en: 'Ask at the desk.' } }],
  facts: [{ id: 'f.parking', topic: 'parking', status: 'gap', gap_handling: { action: 'say', content_ref: 'gap.parking' }, provenance: P }],
  intents: [
    { id: 'ask_prices', kind: 'informational', handler: { kind: 'answer', topics: ['pricing'] }, recogniser: rec(['price']) },
    { id: 'book', kind: 'transactional', handler: { kind: 'flow', flow: 'book' }, recogniser: rec(['book']) },
    { id: 'ask_hours', kind: 'informational', handler: { kind: 'answer', topics: ['hours'] }, recogniser: rec(['open']) },
    ...Array.from({ length: 12 }, (_, k) => ({ id: `i${k}`, kind: 'informational', handler: { kind: 'answer', topics: ['x'] }, recogniser: rec([`word${k}`]) })),
  ],
  flows: [{ id: 'book', entry_intents: ['book'], nodes: [] }],
  tools: [{ id: 'list_slots', refusal: { pointer: '/status', codes: [{ code: 'full', content_ref: 'gap.parking' }] } }],
  escalation: { payload: { context: [{ id: 'role', slot: 'asker_role' }] } },
};
const U = (index, text) => ({ index, role: 'user', language: 'en', text });
const A = (index, toolCalls = []) => ({ index, role: 'assistant', toolCalls });
const ctx = (over = {}) => ({ ctx: { state: 'free', slots: {}, language: 'en', pending: {}, ...over } });

test('buildBrief: intents first-seen, context from filled slots, and every unresolved row kind in first-seen order', () => {
  const t = { session: { language: 'en' }, turns: [
    U(0, 'What is the price?'),
    A(1, [{ by: 'server', tool: 'facts_lookup', input: { topics: ['pricing'], tags: [], truncated: false }, output: { facts: [] } }]),
    U(2, 'Can I book? And when are you open?'),
    A(3, [{ by: 'server', tool: 'facts_lookup', output: { facts: [{ id: 'f.parking', text: 'Ask at the desk.' }] } }, { by: 'flow', tool: 'list_slots', status: 'output-available', output: { status: 'full' } }]),
    U(4, 'I want a person, and the price again.'),
    A(5),
  ] };
  const r = { turns: [ctx(), ctx(), ctx(), ctx({ state: 'book/start' }), ctx({ pending: { trigger: { id: 'user-request' } } }), ctx({ slots: { asker_role: 'member' }, language: 'en' })] };
  assert.deepEqual(buildBrief(LOCK, t, r, 6), {
    context: [{ id: 'role', value: 'member' }],
    intents: ['ask_prices', 'book', 'ask_hours'],
    language: 'en',
    unresolved: [
      { intent: 'ask_prices', reason: 'no_facts' },
      { fact: 'f.parking', reason: 'gap' },
      { intent: 'book', reason: 'refused', code: 'full' },
      { trigger: 'user-request', reason: 'requested' },
    ],
  });
});

test('buildBrief: intents and unresolved rows are capped at 10; a refused commit names the flow\'s intent', () => {
  const words = Array.from({ length: 12 }, (_, k) => `word${k}`).join(' ');
  const t = { session: { language: 'en' }, turns: [U(0, words), { index: 1, role: 'event', kind: 'commit', result: 'refused', refusal: { code: 'stale' } }] };
  const r = { turns: [ctx(), ctx({ state: 'book/confirm' })] };
  const b = buildBrief(LOCK, t, r, 2);
  assert.equal(b.intents.length, 10);
  assert.deepEqual(b.intents.slice(0, 2), ['i0', 'i1']);
  assert.deepEqual(b.unresolved, [{ intent: 'book', reason: 'refused', code: 'stale' }]);
});

test('quote offers: the last quotes_max user turns as stored, cut to 300 characters at a word boundary', () => {
  const lock = { escalation: { payload: { brief: { quotes_max: 2 } } } };
  const long = `${'word '.repeat(70)}end`;
  const t = { turns: [U(0, 'first'), A(1), U(2, 'second'), A(3), U(4, long), A(5)] };
  assert.deepEqual(quoteOptions(lock, t, 6).map((q) => q.turn), [2, 4]);
  const cut = quoteOptions(lock, t, 6)[1].text;
  assert.ok(cut.length <= 300 && cut.endsWith('word') && !cut.endsWith(' '));
  assert.equal(cutAtWord('short'), 'short');
});

test('an AI summary with a figure is rejected by the show tool\'s shared checks', () => {
  assert.deepEqual(modelTextRejection(briefLock(), 'The person asked about the 40 EUR fee.', 'en')?.code, 'figure-in-model-text');
  assert.equal(modelTextRejection(briefLock(), 'The person wants to speak to someone.', 'en'), null);
});

// --- G2 and G3 -----------------------------------------------------------------------------------------------------
const LOCKB = briefLock();
const HASH = canonicalHash(LOCKB);
const g2 = (t) => judgeTranscript({ lock: LOCKB, lockHash: HASH, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }).findings.filter((f) => f.level === 'ERROR');
const g3 = (t) => { const r = judgeUi({ lock: LOCKB, lockHash: HASH, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }); return [...r.g2, ...r.g3].filter((f) => f.level === 'ERROR'); };
const only = (fs, rule) => assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.turn, f.detail])));

test('the brief session is G2- and G3-clean', () => {
  assert.deepEqual(g3(briefSession(LOCKB)).map((f) => [f.rule, f.turn, f.detail]), []);
  const t = briefSession(LOCKB);
  assert.deepEqual(t.turns[5].payload.brief.structured.unresolved, [{ trigger: 'user-request', reason: 'requested' }]);
});

test('CM-HANDOFF-010: the payload carries the summary after include_summary: false', () => {
  const t = briefSession(LOCKB);
  t.turns[3].payload.include_summary = false;
  only(g2(t), 'CM-HANDOFF-010');
});

test('CM-HANDOFF-010: a quote index the card did not offer', () => {
  const t = briefSession(LOCKB);
  t.turns[3].payload.quotes = [0];
  t.turns[5].payload.brief.quotes = [0];
  only(g2(t), 'CM-HANDOFF-010');
});

test('CM-HANDOFF-010: a structured brief that differs from its recomputation', () => {
  const t = briefSession(LOCKB);
  t.turns[5].payload.brief.structured.intents = ['ask_prices'];
  only(g2(t), 'CM-HANDOFF-010');
});

test('CM-HANDOFF-010 (G3): the card\'s brief prop differs from its recomputation', () => {
  const t = briefSession(LOCKB);
  const p = t.turns[2].components[0];
  p.props.brief = { ...p.props.brief, language: 'es' };
  t.turns[2].toolCalls[0].output.props = structuredClone(p.props);
  only(g3(t), 'CM-HANDOFF-010');
});

test('CM-PRIV-009: a contact with no matching redaction entry on the Send gesture', () => {
  const t = briefSession(LOCKB);
  delete t.turns[3].redacted;
  only(g2(t), 'CM-PRIV-009');
});

test('CM-PRIV-009: a contact typed in the chat and again in the card passes', () => {
  const t = briefSession(LOCKB, { chatEmail: true });
  assert.equal(t.turns[1].text.includes(PLACEHOLDER), true);
  assert.deepEqual(g3(t).map((f) => [f.rule, f.turn, f.detail]), []);
});

test('CM-PRIV-009: a contact typed only in the chat cannot ride on the card', () => {
  const t = briefSession(LOCKB, { chatEmail: true });
  delete t.turns[3].redacted;
  delete t.turns[3].payload.contact;
  only(g2(t), 'CM-PRIV-009');
});
