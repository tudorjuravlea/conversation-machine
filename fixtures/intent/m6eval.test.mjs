// m6eval.test.mjs — PLAN step 59 (docs/reviews/M6-EVAL.md E6-10): a protest recogniser skips a question about a thing
// and a negated phrase, and the en baseline protest corpus measures recall with paraphrases and question forms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchRecogniser, corpusFailures } from '../../scripts/lib/recognise.mjs';
import { baselinesFor } from '../../scripts/lib/profiles.mjs';

const REC = { phrases: { en: ['useless', 'ridiculous', 'kidding me', 'unfair', 'absurd', 'is a joke', 'furious', 'waste of time', 'seriously', 'thanks for nothing', 'no help at all', 'not fair', 'makes no sense', "don't accept that", 'really annoyed', 'so frustrating', 'unacceptable', 'angry about'] } };
const fires = (t, protest = true) => matchRecogniser(REC, t, 'en', [], { protest }).hit;

test('E6-10: a protest phrase does not count in a question about a thing, nor right after a negation', () => {
  for (const t of ['Is the laser cutter useless for acrylic?', 'Not ridiculous at all, thanks!', 'Are you kidding me or is it really 40 EUR?', 'Hi, is the laser cutter useless for acrylic?']) assert.equal(fires(t), false, t);
  for (const t of ['Are you kidding me?', 'Seriously?!', 'This is ridiculous.', 'THIS IS RIDICULOUS!!!', 'That makes no sense.', 'This is not fair, can I talk to a person?']) assert.equal(fires(t), true, t);
  // Without the protest option the matcher is unchanged (intents and other triggers).
  assert.equal(fires('Is the laser cutter useless for acrylic?', false), true);
});

test('E6-10: the en baseline protest corpus has paraphrases and question-form negatives, and a lock that covers them passes it', () => {
  const base = baselinesFor('en').protest;
  assert.ok(base.must_match.length >= 15, 'paraphrases measure recall');
  for (const t of ['Is the laser cutter useless for acrylic?', 'Not ridiculous at all, thanks!']) assert.ok(base.must_not_match.includes(t), t);
  assert.deepEqual(corpusFailures({ phrases: REC.phrases, corpus: { must_match: {}, must_not_match: {} } }, 'en', [], base, { protest: true }), []);
});
