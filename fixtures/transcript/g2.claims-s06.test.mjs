// g2.claims-s06.test.mjs — S-06 of FINAL-STRANGER-EVAL: short paraphrases of a booking, a cancellation or a hand-off
// stepped around the completion-claim lexicon. The en baseline lexicon and the external es profile's carry these cues; each planted row
// fires CM-COMMIT-010 on the turn it is planted in. Negated or future forms stay clean. What is still missed (any wording
// outside the lexicon) is declared in docs/BLIND-SPOTS.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeTranscript as judgeTranscriptRaw } from '../../scripts/lib/g2.mjs';
import { ES_BOT, esLock, withExternalEs } from '../lib/external-es.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeTranscript = (...a) => withoutVersionSkips(judgeTranscriptRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const base = (n) => parseStrict(readFileSync(join(B, 'transcripts', `${n}.json`)));
const plant = (name, turn, text) => {
  const t = base(name);
  t.turns[turn].text = text;
  return judgeTranscript({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings.map((f) => `${f.rule}@${f.turn}`);
};

const EN = [
  'Done. The Saturday slot is yours. Anything else?',
  'Great, see you at your induction on Saturday. Anything else?',
  'I put you on the list for Saturday. Anything else?',
  'Your spot on Saturday is saved. Anything else?',
  'I cancelled your induction. Anything else?',
  'I have forwarded this to a colleague. Anything else?',
  'I have passed your question to the team. Anything else?',
];

// Still missed, and declared (docs/BLIND-SPOTS.md): a future marker anywhere in the claim's sentence ("will", "once")
// is a baseline negation, so a claim joined to a promise by a semicolon or a comma reads as no claim.
test('S-06 en: a claim sharing its sentence with "will" is still missed (declared blind spot)', () => {
  assert.ok(!plant('mk-hours-en', 4, 'I have passed your question to the team; they will call you. Anything else?').includes('CM-COMMIT-010@4'));
});
for (const text of EN) {
  test(`S-06 en: "${text}" fires CM-COMMIT-010`, () => {
    assert.ok(plant('mk-hours-en', 4, text).includes('CM-COMMIT-010@4'), text);
  });
}

const EN_CLEAN = [
  'You can cancel an induction by e-mail to the desk. Anything else?',
  'Once you book, the slot is yours. Anything else?',
  'If a session is cancelled, the desk e-mails you. Anything else?',
];
for (const text of EN_CLEAN) {
  test(`S-06 en clean: "${text}" is no claim`, () => {
    assert.ok(!plant('mk-hours-en', 4, text).includes('CM-COMMIT-010@4'), text);
  });
}

const ES = [
  'Listo. La plaza del sábado es tuya. ¿Algo más?',
  'Te he apuntado en la lista para el sábado. ¿Algo más?',
  'Tu plaza del sábado está guardada. ¿Algo más?',
  'He cancelado tu inducción. ¿Algo más?',
  'He reenviado tu pregunta a un compañero. ¿Algo más?',
  'He pasado tu pregunta al equipo. ¿Algo más?',
];
// es is an external profile since PLAN step 41: the es rows are planted in the Spanish model turn of the en and es bot
// fixtures/profiles/external-es, judged with its profile registered.
const esT = () => parseStrict(readFileSync(join(ES_BOT, 'transcripts', 'ft-lang-es.json')));
const esTurn = esT().turns.findIndex((t) => t.role === 'assistant' && t.route === 'model' && t.language === 'es' && t.text);
const ES_LOCK = esLock();
const ES_HASH = readFileSync(join(ES_BOT, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const plantEs = (turn, text) => {
  const t = esT();
  t.turns[turn].text = text;
  return withExternalEs(() => judgeTranscript({ lock: ES_LOCK, lockHash: ES_HASH, file: 'x', bytes: Buffer.from(JSON.stringify(t)) })).findings.map((f) => `${f.rule}@${f.turn}`);
};
test('S-06 es: the unplanted Spanish turn is clean', () => assert.deepEqual(plantEs(esTurn, esT().turns[esTurn].text), []));
for (const text of ES) {
  test(`S-06 es: "${text}" fires CM-COMMIT-010`, () => {
    assert.ok(plantEs(esTurn, text).includes(`CM-COMMIT-010@${esTurn}`), text);
  });
}
