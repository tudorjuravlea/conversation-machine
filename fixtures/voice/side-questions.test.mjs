// side-questions.test.mjs — D-321 (lock schema 1.7.0, flows[].side_questions): at an approved-voice ask node, a question
// the facts answer gets a model answer, then the node's own line again (the runtime's append); the state and the repair
// ladder are unchanged. Without the field, or with "reask", the turn is the fallback line and the node's line, as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { newSession, applyUser, sideQuestion } from '../../scripts/lib/transition.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const HOURS = { phrases: { en: ['when are you open', 'opening hours'] },
  corpus: { must_match: { en: ['When are you open?', 'What are your opening hours?', 'So when are you open today?'] }, must_not_match: { en: ['I need help with something.', 'Hello there.', 'Thanks.'] } } };

/** The minimal lock at 1.2.0, its flow in approved voice, the hours intent recognised; `side` sets side_questions. */
function lock(side) {
  const l = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  l.meta.schemaVersion = '1.2.0';
  l.flows[0].voice = 'approved';
  if (side !== undefined) l.flows[0].side_questions = side;
  l.intents.find((i) => i.id === 'ask_hours').recogniser = HOURS;
  return l;
}
const atAsk = (l) => {
  const ctx = applyUser(l, newSession(l, { language: 'en' }), { text: 'I need help with a topic', language: 'en' });
  assert.equal(ctx.state, 'pick_topic/ask');
  return ctx;
};

test('the field is valid in the lock schema with "answer" and "reask", and nothing else', () => {
  assert.deepEqual(validateLock(lock('answer')), []);
  assert.deepEqual(validateLock(lock('reask')), []);
  assert.ok(validateLock(lock('always')).length > 0);
});

test('sideQuestion: true when an answer intent finds facts topics, false for a plain value', () => {
  const l = lock('answer');
  assert.equal(sideQuestion(l, 'When are you open?', 'en'), true);
  assert.equal(sideQuestion(l, 'tools', 'en'), false);
});

test('side_questions "answer": the question goes to the model, the state and ladder stay, the node is re-asked after', () => {
  const l = lock('answer');
  const ctx = applyUser(l, atAsk(l), { text: 'When are you open?', language: 'en' });
  assert.equal(ctx.state, 'pick_topic/ask');
  assert.equal(ctx.pending.route, 'model');
  assert.equal(ctx.pending.reason, 'unscripted');
  assert.equal(ctx.pending.side, true);
  assert.deepEqual(ctx.pending.contentKeys, []);
  assert.equal(ctx.ladder ?? null, null);
  // The value still fills the slot afterwards.
  const next = applyUser(l, ctx, { text: 'tools', language: 'en' });
  assert.equal(next.slots.topic, 'tools');
});

test('without the field, or "reask": the fallback line and the node line, as before (no model)', () => {
  for (const side of [undefined, 'reask']) {
    const l = lock(side);
    const ctx = applyUser(l, atAsk(l), { text: 'When are you open?', language: 'en' });
    assert.equal(ctx.pending.route, 'approved', String(side));
    assert.deepEqual(ctx.pending.contentKeys, [l.repair.fallback, 'ask.topic']);
    assert.equal(ctx.pending.side, undefined);
  }
});

test('"answer" with a question the facts do not answer still gets the fallback and the node line', () => {
  const l = lock('answer');
  const ctx = applyUser(l, atAsk(l), { text: 'Do you like jazz?', language: 'en' });
  assert.equal(ctx.pending.route, 'approved');
  assert.deepEqual(ctx.pending.contentKeys, [l.repair.fallback, 'ask.topic']);
});
