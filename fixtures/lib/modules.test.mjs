// modules.test.mjs — PLAN step 5: slots, recognisers and facts_lookup (SPEC 6.3, 11.2, 13.3, 16.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSlot } from '../../scripts/lib/slots.mjs';
import { matchRecogniser, corpusFailures, recogniseAll } from '../../scripts/lib/recognise.mjs';
import { factsLookup } from '../../scripts/lib/facts.mjs';
import { canonicalize } from '../../scripts/lib/canonical.mjs';
import { minimalLock, syntheticLock } from './synthetic.mjs';

const syn = syntheticLock();
const items = { items: [{ id: 'a', label: 'Red box' }, { id: 'b', label: 'Blue box' }] };

test('option_ref accepts an id or the exact folded label, and nothing else', () => {
  assert.deepEqual(parseSlot(syn, 'item', 'a', { language: 'en', lastResults: { list_items: items } }), { ok: true, value: 'a' });
  assert.deepEqual(parseSlot(syn, 'item', '  RED BÖX ', { language: 'en', lastResults: { list_items: items } }), { ok: true, value: 'a' });
  assert.equal(parseSlot(syn, 'item', 'red', { language: 'en', lastResults: { list_items: items } }).ok, false);
  assert.equal(parseSlot(syn, 'item', 'c', { language: 'en', lastResults: { list_items: items } }).ok, false);
});

test('enum by label or synonym; name refuses a question; empty input is no_input', () => {
  const l = minimalLock();
  assert.deepEqual(parseSlot(l, 'topic', 'Tools please', { language: 'en' }), { ok: true, value: 'tools' });
  assert.deepEqual(parseSlot(l, 'topic', 'a room', { language: 'en' }), { ok: true, value: 'rooms' });
  assert.deepEqual(parseSlot(l, 'topic', 'kitchens', { language: 'en' }), { ok: false, reason: 'no_match' });
  assert.deepEqual(parseSlot(l, 'topic', '   ', { language: 'en' }), { ok: false, reason: 'no_input' });
  assert.equal(parseSlot(syn, 'first_name', 'how long is it?', { language: 'en' }).ok, false);
  assert.deepEqual(parseSlot(syn, 'first_name', 'Sam', { language: 'en' }), { ok: true, value: 'Sam' });
});

test('a negation suppresses a phrase only in its own sentence', () => {
  const rec = minimalLock().escalation.triggers[1].recogniser;
  assert.equal(matchRecogniser(rec, "I don't need to talk to a person.", 'en').hit, false);
  assert.equal(matchRecogniser(rec, "I don't need help. Can I talk to a person?", 'en').hit, true);
  assert.equal(matchRecogniser(rec, 'Can I TALK to a pérson?', 'en').hit, true);
});

test('the minimal lock recognisers pass their own corpora; a broken one is reported', () => {
  const l = minimalLock();
  for (const t of l.escalation.triggers) assert.deepEqual(corpusFailures(t.recogniser, 'en'), [], t.id);
  const bad = structuredClone(l.escalation.triggers[0].recogniser);
  bad.corpus.must_not_match.en.push('An accident of history.');
  assert.equal(corpusFailures(bad, 'en').length, 1);
});

test('recogniseAll returns triggers before intents, honouring negations', () => {
  const l = minimalLock();
  assert.deepEqual(recogniseAll(l, 'Someone is hurt, I need help with a topic', 'en').map((h) => h.id), ['crisis', 'ask_topic']);
  assert.deepEqual(recogniseAll(l, "I don't need to talk to a person", 'en'), []);
});

test('facts_lookup output is byte-identical across runs and omits a fact outside its validity dates', () => {
  const a = canonicalize(factsLookup(syn, 'hours', 'en', '2026-03-07'));
  const b = canonicalize(factsLookup(syn, 'hours', 'en', '2026-03-07'));
  assert.equal(a, b);
  const out = factsLookup(syn, 'hours', 'en', '2026-03-07');
  assert.deepEqual(out.facts.map((f) => f.id), ['fact.hours', 'fact.parking']);
  assert.equal(out.facts[1].text, "I can't help with that here, but a person at the desk can.");
  assert.deepEqual(factsLookup(syn, 'hours', 'en', '2025-06-01').facts.map((f) => f.id), ['fact.hours', 'fact.old', 'fact.parking']);
});
