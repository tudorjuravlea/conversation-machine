// conditions.test.mjs — one test per condition in the shared lock and text modules that the M1 mutation run
// showed unpinned (M1-EVAL E1-07): transition (outcome table, crisis, switches, forbidden topics), policy,
// change-class, figures and text. Names follow the evaluator's mutation ids.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { newSession, applyUser, applyFlag, applyCommit, applyToolResult, edgeTarget, toolEvent } from '../../scripts/lib/transition.mjs';
import { isCommitShaped } from '../../scripts/lib/policy.mjs';
import { changeClass } from '../../scripts/lib/change-class.mjs';
import { parseNumber, extractFigures, judgeFigures } from '../../scripts/lib/figures.mjs';
import { loadProfile, prepare, sentences, countQuestions } from '../../scripts/lib/text.mjs';
import { esProfile, esLock } from './external-es.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOCK = parseStrict(readFileSync(join(ROOT, 'fixtures', 'bases', 'makerspace-1.3', 'conversation-lock.json')));
const en = loadProfile('en');
const es = esProfile(); // the external es profile (PLAN step 41)
const session = (o = {}) => newSession(LOCK, { language: 'en', switches: { bookings_open: true }, ...o });
const at = (state) => { const c = session(); return { ...c, state, pending: { ...c.pending, contentKeys: [], reason: 'user' } }; };

// Transition.
test('crisis: a crisis phrase sets crisis, goes to free and requires the crisis line (tn-crisis-off)', () => {
  const c = applyUser(LOCK, at('book_induction/name'), { text: 'Someone is hurt in the wood shop.' });
  assert.equal(c.crisis, true);
  assert.equal(c.state, 'free');
  assert.deepEqual(c.pending.contentKeys, ['crisis.injury']);
  assert.equal(c.pending.crisisTurn, true);
});

test('crisis: after a crisis, a booking request enters no flow (tn-crisis-flow-refusal-off)', () => {
  const c = applyUser(LOCK, applyUser(LOCK, session(), { text: 'Someone is hurt.' }), { text: 'Can I book a safety induction?' });
  assert.equal(c.state, 'free');
  assert.equal(c.pending.reason, 'flow-refused-after-crisis');
  assert.equal(c.pending.route, 'model');
});

test('switch: a switched-off handler gives its switch_off line and no flow (tn-switch-off)', () => {
  const c = applyUser(LOCK, session({ switches: { bookings_open: false } }), { text: 'Can I book a safety induction?' });
  assert.equal(c.state, 'free');
  assert.deepEqual(c.pending.contentKeys, ['book.closed']);
  assert.equal(c.pending.route, 'approved');
});

test('forbidden topic at a flow node: the locked line, and the node stays (tn-forbidden-at-node-off)', () => {
  const lock = structuredClone(LOCK);
  lock.scope.forbidden_topics.push({ id: 'medical', content_ref: 'fallback.offtopic', provenance: { class: 'owner', decided: '2026-12-01' },
    recogniser: { phrases: { en: ['medical advice'] }, corpus: { must_match: {}, must_not_match: {} } } });
  const c = applyUser(lock, at('book_induction/name'), { text: 'Can you give me medical advice' });
  assert.equal(c.state, 'book_induction/name');
  assert.equal(c.pending.reason, 'forbidden:medical');
  assert.deepEqual(c.pending.contentKeys, ['fallback.offtopic']);
});

test('flag: only a language in meta.languages changes the language in force (tn-flag-any-language)', () => {
  assert.equal(applyFlag(LOCK, session(), { name: 'language', value: 'es' }).language, 'en');
  // The en and es bot of fixtures/profiles/external-es (es an external profile, PLAN step 41).
  const L2 = esLock();
  const s2 = newSession(L2, { language: 'en', switches: { bookings_open: true } });
  assert.equal(applyFlag(L2, s2, { name: 'language', value: 'fr' }).language, 'en');
  assert.equal(applyFlag(L2, s2, { name: 'language', value: 'es' }).language, 'es');
});

test('outcome table: a generic "refused" edge takes every refused:<code> event (tn-refused-prefix-off)', () => {
  const node = { kind: 'tool', next: { default: 'ok', on: [{ when: { event: 'refused' }, to: 'sorry' }] } };
  assert.equal(edgeTarget(node, 'refused:slot_full'), 'sorry');
  assert.equal(edgeTarget(node, 'ok'), 'ok');
});

test('outcome table: an empty result emits "empty" and takes the empty edge (tn-empty-off)', () => {
  assert.equal(toolEvent(LOCK, { tool: 'list_induction_slots', status: 'output-available', output: { slots: [] } }), 'empty');
  const c = applyToolResult(LOCK, applyUser(LOCK, session(), { text: 'Can I book a safety induction?' }), { tool: 'list_induction_slots', by: 'flow', status: 'output-available', output: { slots: [] }, input: {} });
  assert.equal(c.state, 'book_induction/human');
  assert.deepEqual(c.pending.contentKeys, ['book.no_slots', 'handoff.offer']);
});

test('outcome table: a show node\'s action without its own edge takes the default edge (tn-show-action-default-off)', () => {
  assert.equal(edgeTarget({ kind: 'show', next: { default: 'next' } }, 'action:open'), 'next');
  assert.equal(edgeTarget({ kind: 'ask', next: { default: 'next' } }, 'action:open'), null);
});

test('outcome table: a refused tool or commit puts its refusal line first (CM-COMMIT-003 content, D-033)', () => {
  const c = applyToolResult(LOCK, at('book_induction/prepare'), { tool: 'prepare_booking', by: 'flow', status: 'output-available', output: { ok: false, refusal: 'slot_full' }, input: {} });
  assert.equal(c.state, 'book_induction/pick');
  assert.equal(c.pending.contentKeys[0], 'book.slot_full');
  const k = applyCommit(LOCK, at('book_induction/confirm'), { commitment: 'book_induction', result: 'refused', refusal: { code: 'stale_readback' } });
  assert.equal(k.state, 'book_induction/confirm');
  assert.deepEqual(k.pending.contentKeys, ['book.stale', 'book.confirm']);
});

// Policy.
test('commit shape: a commitment id or adapter intent is commit-shaped without a write verb (po-commitshape-commitment-off)', () => {
  const lock = structuredClone(LOCK);
  lock.commitments[0].id = 'induction_hold';
  lock.commitments[1].adapter.intent = 'desk_ticket';
  assert.equal(isCommitShaped(lock, 'induction_hold'), true);
  assert.equal(isCommitShaped(lock, 'desk_ticket'), true);
  assert.equal(isCommitShaped(lock, 'list_induction_slots'), false);
});

// Change class.
test('change class: removing an entry is a change, never "none" (cc-removed-entry-ignored)', () => {
  const next = structuredClone(LOCK);
  next.facts = next.facts.filter((f) => f.id !== 'fact.parking');
  const c = changeClass(LOCK, next);
  assert.equal(c.class, 'major');
  assert.ok(c.changed.includes('fact.parking'));
});

// Figures.
test('numbers: one group separator followed by three digits is a thousands group (fg-group3-off)', () => {
  assert.equal(parseNumber('1,234', { decimal: '.', group: ',' }), '1234');
  assert.equal(parseNumber('1,23', { decimal: '.', group: ',' }), '1.23');
  assert.equal(parseNumber('1.234', { decimal: ',', group: '.' }), '1234');
});

test('dates: DD/MM in a DMY profile, MM/DD in an MDY profile (fg-dateorder-swap)', () => {
  assert.equal(extractFigures('Come on 03/04.', { profile: en }).figures[0].canonical, '--04-03');
  assert.equal(extractFigures('Come on 03/04.', { profile: { ...en, dateOrder: 'MDY' } }).figures[0].canonical, '--03-04');
});

test('licence: a licensed figure of another kind never licenses one with the same canonical (fg-licence-kind-ignored)', () => {
  const ctx = { profile: en, licensed: [{ kind: 'money', canonical: '40', value: null, labels: [] }], userFigures: [], declaredKinds: new Set(['money']) };
  assert.equal(judgeFigures('At most 40 people.', ctx).unlicensed.length, 1);
  assert.equal(judgeFigures('At most 40 people.', { ...ctx, licensed: [{ kind: 'number', canonical: '40', value: '40', labels: [] }] }).unlicensed.length, 0);
});

// Text.
test('prepare applies NFKC: fullwidth letters and the one-dot leader fold to ASCII (tx-nfkc-off)', () => {
  assert.equal(prepare('ｅｖｉｌ．ｃｏｍ'), 'evil.com');
  assert.equal(prepare('evil․com'), 'evil.com');
});

test('sentences never split inside a protected span (tx-protect-off)', () => {
  const s = 'See example [.] org now.';
  assert.equal(sentences(s, en).length, 2);
  assert.equal(sentences(s, en, { protect: [[4, 19]] }).length, 1);
});

test('an opening ¿ without a closing ? is not a question (tx-inverted-q-counted)', () => {
  assert.equal(countQuestions('¿Algo más.', es), 0);
  assert.equal(countQuestions('¿Algo más?', es), 1);
});
