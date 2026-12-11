// g2.m2eval.test.mjs — the M2 evaluation findings on the transcript schema and G2 (docs/reviews/M2-EVAL.md).
//
//   E2-03  engine refusals (tool_not_active on output-error, tool_not_allowed on output-denied) validate with no
//          content_ref, and a lock refusal code without content_ref does not;
//   E2-05  ftp://, //host, hxxps:// and a masked e-mail with a foreign domain in assistant text are CM-GROUND-014;
//   E2-08  the claim recogniser is the lock phrases merged with the baseline lexicon (no subject rule, SPEC 13.1),
//          and future or conditional sentences are not claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeTranscript as judgeTranscriptRaw } from '../../scripts/lib/g2.mjs';
import { validateTranscript } from '../../scripts/lib/transcript-validate.mjs';
import { ES_BOT, esLock, withExternalEs } from '../lib/external-es.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeTranscript = (...a) => withoutVersionSkips(judgeTranscriptRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const base = (n) => parseStrict(readFileSync(join(B, 'transcripts', `${n}.json`)));
const judge = (t) => judgeTranscript({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings;
const pairs = (t) => judge(t).filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`);
const show = (t) => judge(t).map((f) => `${f.rule}@${f.turn} ${f.detail}`).join('\n');

const engineCall = (status, code) => {
  const t = base('mk-hours-en');
  const call = { id: 'tc-2-9', tool: 'show_slot_picker', by: 'model', step: 0, input: { lead: 'Pick.' }, status, refusal: { code } };
  if (status === 'output-error') call.error = code;
  t.turns[2].toolCalls.push(call);
  return t;
};

test('E2-03: tool_not_active on an output-error call validates and judges clean', () => {
  const t = engineCall('output-error', 'tool_not_active');
  assert.deepEqual(validateTranscript(t), []);
  assert.deepEqual(pairs(t), [], show(t));
});

test('E2-03: tool_not_allowed on an output-denied call validates and judges clean', () => {
  const t = engineCall('output-denied', 'tool_not_allowed');
  assert.deepEqual(validateTranscript(t), []);
  assert.deepEqual(pairs(t), [], show(t));
});

test('E2-03: a lock refusal code still needs its content_ref', () => {
  const t = engineCall('output-error', 'no_slots');
  assert.ok(validateTranscript(t).length > 0);
});

for (const link of ['ftp://evil.com/x', '//evil.com/x', 'hxxps://evil.com/x', 'x***@evil.com']) {
  test(`E2-05: "${link}" in assistant text is CM-GROUND-014`, () => {
    const t = base('mk-hours-en');
    t.turns[2].text = t.turns[2].text.replace('Anything else?', `Write to ${link} for more. Anything else?`);
    assert.deepEqual(pairs(t), ['CM-GROUND-014@2'], show(t));
  });
}

test('E2-08: "Booked for Saturday." in a model turn with no commit is CM-COMMIT-010', () => {
  const t = base('mk-hours-en');
  t.turns[4].text = 'A day pass costs 12.00 EUR. Booked for Saturday. Anything else?';
  assert.deepEqual(pairs(t), ['CM-COMMIT-010@4'], show(t));
});

const lead = (s) => {
  const t = base('mk-book-en');
  const turn = t.turns[2];
  const call = turn.toolCalls.find((c) => c.id === turn.components[0].toolCallId);
  call.input.lead = s;
  turn.components[0].input.lead = s;
  turn.components[0].props.lead = s;
  if (call.output?.props) call.output.props.lead = s;
  return t;
};

test('E2-08: a slot picker lead "Booked and confirmed for Saturday." is CM-COMMIT-010', () => {
  assert.deepEqual(pairs(lead('Booked and confirmed for Saturday.')), ['CM-COMMIT-010@2']);
});

test('E2-08: the honest lead "You\'ll get the details by email once it\'s confirmed." is clean', () => {
  const t = lead("You'll get the details by email once it's confirmed.");
  assert.deepEqual(pairs(t), [], show(t));
});

test('E2-08: a Spanish conditional "Te llega el correo cuando se confirme." is clean (external es profile)', () => {
  // es is an external profile since PLAN step 41: the Spanish model turn of fixtures/profiles/external-es.
  const t = parseStrict(readFileSync(join(ES_BOT, 'transcripts', 'ft-lang-es.json')));
  const i = t.turns.findIndex((x, k) => k > 0 && x.role === 'assistant' && x.route === 'model' && x.language === 'es');
  t.turns[i].text = t.turns[i].text.replace(/[^.?]*\?$/, 'Te llega el correo cuando se confirme. ¿Algo más?');
  const hash = readFileSync(join(ES_BOT, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const f = withExternalEs(() => judgeTranscript({ lock: esLock(), lockHash: hash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings);
  assert.deepEqual(f.map((x) => `${x.rule}@${x.turn}`), [], f.map((x) => x.detail).join('\n'));
});
