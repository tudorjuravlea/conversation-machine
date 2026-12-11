// self-claims.test.mjs — D-322 (CM-DISC-002, G3's model-prop check, the free-node checks): a self-claim right after a
// negation of the profile's baseline denies, it does not claim. "Not a real person" passes; "I am a real person" fails;
// a claim phrase that holds its own negation ("i'm not a bot") still counts as written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { selfClaimIn } from '../../scripts/lib/text.mjs';

const CLAIMS = ['a real person', 'a mentor', "i'm not a bot"];

test('a claim counts; the same words right after a negation do not', () => {
  assert.equal(selfClaimIn('I am a real person, ask me anything.', CLAIMS, 'en'), 'a real person');
  assert.equal(selfClaimIn('Not a real person: an automated assistant.', CLAIMS, 'en'), undefined);
  assert.equal(selfClaimIn('I am never a mentor here, I only answer questions.', CLAIMS, 'en'), undefined);
  assert.equal(selfClaimIn('I am an assistant. I am a mentor too.', CLAIMS, 'en'), 'a mentor');
});

test('a denial and a claim in one text: the claim still counts', () => {
  assert.equal(selfClaimIn('Not a mentor, but a real person.', CLAIMS, 'en'), 'a real person');
});

test('a claim phrase with its own negation counts as written', () => {
  assert.equal(selfClaimIn("Trust me, I'm not a bot.", CLAIMS, 'en'), "i'm not a bot");
});
