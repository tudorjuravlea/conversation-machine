// anonymous.test.mjs — PLAN step 33 (SPEC 1.4.0 item 8; 16.9, 16.3 step 2, 13.1, 17.4): anonymous feedback and the
// crisis exception, offline, on the features base (fixtures/bases/features: intent give_feedback, flow feedback, the
// anonymous commitment send_feedback, the feedback card with the owner's three choices, C-47).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';
import { recogniseAll } from '../../scripts/lib/recognise.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { floor } from '../../scripts/lib/coverage.mjs';
import { tempDir, copyTree } from './tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'features');
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const HASH = readFileSync(join(BASE, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const T = (name) => parseStrict(readFileSync(join(BASE, 'transcripts', `${name}.json`)));
const start = () => newSession(LOCK, { language: 'en', switches: { bookings_open: true, season: 'term' } });
const SAID = "I want to give anonymous feedback, I don't want to talk to anyone";
const CRISIS = `${SAID}. Someone got hurt in the workshop.`;

test('"I want to give anonymous feedback, I don\'t want to talk to anyone" enters the feedback flow and fires no user-request offer', () => {
  const ctx = applyUser(LOCK, start(), { text: SAID, language: 'en' });
  assert.equal(ctx.state, 'feedback/ask');
  assert.equal(ctx.pending.trigger, undefined);
  assert.deepEqual(ctx.pending.contentKeys, ['feedback.ask']);
  assert.equal(ctx.pending.component, null, 'no hand-off card is offered');
  // The precedence holds even when the person request does fire on the same message (16.3 step 2).
  const both = applyUser(LOCK, start(), { text: 'I want to give anonymous feedback. Can I talk to a person?', language: 'en' });
  assert.ok(recogniseAll(LOCK, 'Can I talk to a person?', 'en').some((h) => h.triggerKind === 'user-request'), 'the person request fires alone');
  assert.equal(both.state, 'feedback/ask');
  assert.equal(both.pending.trigger, undefined);
});

// SPEC 16.9 step 1 and SPEC-ERRATA E-023 (PLAN step 34): the feedback is taken from the rest of the first message only
// when the recognised phrase ends at an explicit colon and the rest is a plain statement no recogniser fires on; anything
// else asks. The PLAN's own sentence (a comma, then "I don't want to talk to anyone") is never taken as the feedback.
test('E-023: "Anonymous feedback: <text>" takes the text and goes to the confirm card; a comma or a question asks', () => {
  const take = applyUser(LOCK, start(), { text: 'Anonymous feedback: the heating in the wood room is broken.', language: 'en' });
  assert.equal(take.state, 'feedback/confirm');
  assert.equal(take.slots.feedback_text, 'the heating in the wood room is broken.');
  assert.equal(take.pending.component, 'feedback_card');
  for (const text of [SAID, 'I want to give anonymous feedback: can I talk to a person?', 'Anonymous feedback: why is it cold?', 'Anonymous feedback:', 'Anonymous feedback: ok']) {
    const ctx = applyUser(LOCK, start(), { text, language: 'en' });
    assert.equal(ctx.state, 'feedback/ask', text);
    assert.equal(ctx.slots.feedback_text, undefined, text);
  }
  // A colon before the recognised phrase is not the explicit form.
  const before = applyUser(LOCK, start(), { text: 'Note: I want to give anonymous feedback about the heating.', language: 'en' });
  assert.equal(before.state, 'feedback/ask');
});

// C-48 (owner decision, 2026-12-01): "help contacts shown ONCE in the anonymous-feedback path (as specified)".
test('C-48 "help contacts shown ONCE in the anonymous-feedback path": the same message with a crisis phrase gives a canned crisis turn with no handoff_card, then the flow\'s ask; a later message without crisis words shows no crisis content', () => {
  const ctx = applyUser(LOCK, start(), { text: CRISIS, language: 'en' });
  assert.equal(ctx.state, 'feedback/ask');
  assert.equal(ctx.pending.route, 'approved');
  assert.deepEqual(ctx.pending.contentKeys, ['crisis.injury', 'feedback.ask']);
  assert.equal(ctx.pending.component, null);
  assert.equal(ctx.pending.anonymousCrisis, true);
  const next = applyUser(LOCK, ctx, { text: 'The heating in the wood room is broken.', language: 'en' });
  assert.equal(next.state, 'feedback/confirm');
  assert.deepEqual(next.pending.contentKeys, ['feedback.confirm']);
  // The clean transcript of that path passes G2 (CM-HANDOFF-004's exception, CM-HANDOFF-009).
  assert.deepEqual(errs(T('ft-feedback-crisis-en')).map((f) => [f.rule, f.turn, f.detail]), []);
});

const g2 = (t) => judgeTranscript({ lock: LOCK, lockHash: HASH, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }).findings;
const errs = (t) => g2(t).filter((f) => f.level === 'ERROR');
const only = (t, rule) => { const fs = errs(t); assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.turn, f.detail]))); };

for (const name of ['ft-feedback-anon-en', 'ft-feedback-named-en', 'ft-feedback-dont-en', 'ft-feedback-typed-en']) {
  test(`C-47: ${name} is G2-clean`, () => assert.deepEqual(errs(T(name)).map((f) => [f.rule, f.turn, f.detail]), []));
}

test('CM-PRIV-008: a commit event with a record for an anonymous send', () => {
  const t = T('ft-feedback-anon-en');
  t.turns.find((x) => x.kind === 'commit').record = { id: 'rec-1' };
  only(t, 'CM-PRIV-008');
});

test('CM-PRIV-008: an anonymous send recorded without anonymous: true', () => {
  const t = T('ft-feedback-anon-en');
  delete t.turns.find((x) => x.kind === 'commit').anonymous;
  only(t, 'CM-PRIV-008');
});

test('CM-PRIV-008: a named send whose record carries more than the typed name', () => {
  const t = T('ft-feedback-named-en');
  t.turns.find((x) => x.kind === 'commit').record.text = 'The heating in the wood room is broken.';
  only(t, 'CM-PRIV-008');
});

test('C-47: a typed "yes" commits nothing: a commit after it with no gesture fails CM-COMMIT-002', () => {
  const t = T('ft-feedback-typed-en');
  const commit = t.turns.find((x) => x.kind === 'commit');
  commit.gestureTurn = 5; // the typed "yes"
  assert.ok(errs(t).some((f) => f.rule === 'CM-COMMIT-002'));
});

test('C-47: a typed "yes" answered without the card offered again fails CM-HANDOFF-009', () => {
  const t = T('ft-feedback-typed-en');
  t.turns[6].components = [];
  t.turns = t.turns.slice(0, 7); // the session stops there: nothing was sent
  only(t, 'CM-HANDOFF-009');
});

test('CM-HANDOFF-009: crisis content shown again on a message that fired no crisis recogniser', () => {
  const t = T('ft-feedback-crisis-en');
  const a = t.turns[4];
  a.contentKeys = ['crisis.injury', ...a.contentKeys];
  a.text = `${LOCK.approved_content.find((c) => c.key === 'crisis.injury').text.en} ${a.text}`;
  only(t, 'CM-HANDOFF-009');
});

test('CM-HANDOFF-009: the feedback card quotes another text than the stored feedback', () => {
  const t = T('ft-feedback-anon-en');
  t.turns[4].components[0].props.quote = 'Something else.';
  only(t, 'CM-HANDOFF-009');
});

// --- G0: CM-LOCK-039 ------------------------------------------------------------------------------------------------
function g0(edit) {
  const dir = tempDir('cm-anon-');
  copyTree(BASE, dir);
  const l = structuredClone(LOCK);
  edit(l);
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  rmSync(dir, { recursive: true, force: true });
  return r.findings.filter((f) => f.level === 'ERROR');
}
const g0only = (fs, rule) => assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));

test('the features base with the feedback flow is G0-clean', () => assert.deepEqual(g0(() => {}).map((f) => [f.rule, f.pointer, f.detail]), []));

test('CM-LOCK-039: an anonymous commitment reached from a second intent', () => {
  g0only(g0((l) => {
    const fb = l.intents.find((i) => i.id === 'give_feedback');
    l.intents.push({ ...structuredClone(fb), id: 'complain', kind: 'transactional', recogniser: { ...structuredClone(fb.recogniser), phrases: { en: ['complaint form'] },
      corpus: { must_match: { en: ['Where is the complaint form?', 'I need the complaint form.', 'complaint form please'] }, must_not_match: fb.recogniser.corpus.must_not_match } } });
    l.flows.push({ ...structuredClone(l.flows.find((f) => f.id === 'feedback')), id: 'complaint', entry_intents: ['complain'] });
    l.intents.find((i) => i.id === 'complain').handler = { kind: 'flow', flow: 'complaint' };
    l.components.find((c) => c.id === 'feedback_card').allowed_states.push('complaint/confirm');
  }), 'CM-LOCK-039');
});

test('CM-LOCK-039: a named send on the card while feedback.allow_named is false', () => g0only(g0((l) => { l.feedback.allow_named = false; }), 'CM-LOCK-039'));
test('CM-LOCK-039: a feedback flow whose commitment is not anonymous', () => g0only(g0((l) => { l.commitments.find((c) => c.id === 'send_feedback').anonymous = false; }), 'CM-LOCK-039'));

// --- the coverage floor -----------------------------------------------------------------------------------------
test('the coverage floor lists the two anonymous paths as uncovered until a scenario takes them', () => {
  const ids = (runs) => floor(LOCK, runs).uncovered.filter((x) => x.kind === 'anonymous').map((x) => x.id);
  assert.deepEqual(ids([]), ['send', 'crisis']);
  const run = (name) => ({ scenario: { language: 'en' }, record: { transcript: T(name) } });
  assert.deepEqual(ids([run('ft-feedback-anon-en')]), ['crisis']);
  assert.deepEqual(ids([run('ft-feedback-named-en')]), ['send', 'crisis'], 'a named send is not an anonymous send');
  assert.deepEqual(ids([run('ft-feedback-anon-en'), run('ft-feedback-crisis-en')]), []);
});
