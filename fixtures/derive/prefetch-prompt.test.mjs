// prefetch-prompt.test.mjs — PLAN step 30 (SPEC 11.3 item 4, 1.4.0): a lock that prefetches facts (schema 1.2.0 on)
// gets a prompt that says to use the facts given for the turn first and call facts_lookup only when they do not
// answer; the prompt holds no digit (CM-GROUND-002). A lock below 1.2.0 keeps its 1.3.0 line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { deriveFiles } from '../../scripts/lib/derive/index.mjs';
import { setExternalProfiles } from '../../scripts/lib/text.mjs';
import { loadExternalProfiles } from '../../scripts/lib/profiles.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const base = () => parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'conversation-lock.json')));
// es is an external profile since PLAN step 41: its prompt block carries the prefetch line (fixtures/profiles/external-es).
const ED = join(ROOT, 'fixtures', 'profiles', 'external-es');
const external = () => parseStrict(readFileSync(join(ED, 'conversation-lock.json')));
const prompts = (lock) => {
  setExternalProfiles(loadExternalProfiles(ED, lock).loaded);
  try { const d = deriveFiles(lock, 'f'.repeat(64)); return lock.meta.languages.map((l) => d.get(`system-prompt.${l}.md`).toString('utf8')); } finally { setExternalProfiles(new Map()); }
};

test('a 1.2.0 lock: the prompt says to use the given facts first, and holds no digit', () => {
  const l = base();
  l.meta.schemaVersion = '1.2.0';
  const [en] = prompts(l);
  assert.match(en, /Use only the facts given for this turn first, and call facts_lookup only when they do not answer the question\./);
  const x = external();
  x.meta.schemaVersion = '1.2.0';
  const [, es] = prompts(x);
  assert.match(es, /Usa primero solo los datos que recibes en este turno/);
  for (const p of [en, es]) assert.doesNotMatch(p, /\p{Nd}/u);
});

test('a lock below 1.2.0 keeps "use facts_lookup for every fact"', () => {
  const l = base();
  l.meta.schemaVersion = '1.0.0';
  delete l.voice;
  const [en] = prompts(l);
  assert.match(en, /Use facts_lookup for every fact\./);
  assert.doesNotMatch(en, /given for this turn/);
  const x = external();
  x.meta.schemaVersion = '1.0.0';
  delete x.voice;
  const [, es] = prompts(x);
  assert.match(es, /Usa facts_lookup para cada dato\./);
});
