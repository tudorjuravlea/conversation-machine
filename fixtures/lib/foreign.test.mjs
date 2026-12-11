// foreign.test.mjs — D-314: a message in a language the lock does not have is answered with `language.unsupported`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { foreignLanguage } from '../../scripts/lib/foreign.mjs';
import { recogniseAll } from '../../scripts/lib/recognise.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOCK = parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'conversation-lock.json')));

test('foreignLanguage: other languages are found, Romanian and English sentences are not', () => {
  const L = ['ro', 'en'];
  for (const [t, code] of [['Combien coûte le programme et comment je peux participer?', 'fr'], ['Wie kann ich mich als Mentor bewerben?', 'de'], ['¿Cómo puedo participar en el programa?', 'es'], ['Hoe kan ik me aanmelden voor het programma?', 'nl']]) assert.equal(foreignLanguage(t, L), code, t);
  for (const t of ['Cine e mentor la asta?', 'Te las să te gândești, mulțumesc pentru informații.', 'Vreau să aplic ca mentor, unde mă înscriu?', 'How much does it cost to join as a mentee?', 'I want to become a mentor, where do I sign up?', 'AI Shenanigans', 'Mersi']) assert.equal(foreignLanguage(t, L), null, t);
  // A language the lock has is never foreign.
  assert.equal(foreignLanguage('Wie kann ich mich als Mentor bewerben?', ['en', 'de']), null);
});

test('recogniseAll: only a lock with language.unsupported routes a foreign message to it', () => {
  const text = 'Bonjour, je voudrais être mentor, est-ce possible?';
  assert.equal(recogniseAll(LOCK, text, 'en').some((h) => h.id === 'language.unsupported'), false);
  const l = structuredClone(LOCK);
  l.approved_content.push({ key: 'language.unsupported', kind: 'refusal', placement: { where: 'on_demand' }, provenance: { class: 'owner', decided: '2026-12-02' }, text: { en: 'I can only answer in English.' } });
  const hit = recogniseAll(l, text, 'en').find((h) => h.id === 'language.unsupported');
  assert.deepEqual(hit, { kind: 'forbidden', id: 'language.unsupported', content_ref: 'language.unsupported', language: 'fr' });
  assert.equal(recogniseAll(l, 'When is the open evening?', 'en').some((h) => h.id === 'language.unsupported'), false);
});
