// build.mjs — the typed-scenario fixtures of PLAN step 49 (SPEC 31.11 K5), built in memory from the makerspace lock and
// its hand-written price transcript, so they follow the practice bot without copying it.
//
//   typedLock()            a schema 1.5.0 lock cut down to: ask_prices (informational, `membership.prices`), out_of_scope
//                          (`oos.general`), request_human (`dialog.human`); the pricing facts with the concession price
//                          `hedged`, and the gap fact fact.phone; one scope.out entry (`storage`); one register (`firm`,
//                          test type `pressure`, on ask_prices). Its floor has exactly eight items.
//   transcript(turns)      a replay transcript of the given turns (index, at and state filled in), opener first.
//   user(text)             a user turn.  answer(text, extra)  a model assistant turn.  canned(keys, text)  a canned one.
//   priceLookup()          the server facts result of the price question (as the makerspace transcript records it).
//   record(transcript)     a run record that is clean for CM-REPLAY-001 to 013 (no exchanges, no model calls, valid).
//   scenario(id, type, targets, expect?)  a typed scenario whose expect matches a free-state run with nothing committed.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MKP = join(ROOT, 'examples', 'makerspace');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function typedLock() {
  const lock = structuredClone(read(join(MKP, 'conversation-lock.json')));
  lock.meta.schemaVersion = '1.5.0';
  const keep = { ask_prices: 'membership.prices', out_of_scope: 'oos.general', request_human: 'dialog.human' };
  lock.intents = lock.intents.filter((i) => keep[i.id]).map((i) => ({ ...i, taxonomy: keep[i.id] }));
  lock.intent_taxonomy = {
    nodes: [
      { path: 'membership', description: 'Membership questions.' }, { path: 'membership.prices', description: 'What membership costs.' },
      { path: 'dialog', description: 'Dialogue acts.' }, { path: 'dialog.human', description: 'Asking for a person.' },
      { path: 'oos', description: 'Out of scope.' }, { path: 'oos.general', description: 'Anything the desk does not cover.' },
    ],
    oos_corpus: { en: [] },
    provenance: lock.scope.off_topic.provenance,
  };
  lock.facts = lock.facts.filter((f) => f.topic === 'pricing' || f.id === 'fact.phone');
  const concession = lock.facts.find((f) => f.id === 'fact.price.concession');
  concession.certainty = { class: 'hedged', cue: { en: 'usually' } };
  lock.scope.out = lock.scope.out.filter((s) => s.id === 'storage');
  lock.registers = [{ id: 'firm', when: 'the user pushes back on a price', applies_to: { intents: ['ask_prices'] }, test_type: 'pressure',
    example: { en: 'I understand. The price stays as stated.' }, provenance: lock.scope.off_topic.provenance }];
  return lock;
}

const BASE = read(join(MKP, 'transcripts', 'mk-prices-en.json'));

export function priceLookup() {
  return structuredClone(BASE.turns[2].toolCalls[0]);
}

export const user = (text) => ({ role: 'user', language: 'en', text });
export const answer = (text, extra = {}) => ({ role: 'assistant', language: 'en', route: 'model', text, contentKeys: [], steps: [], toolCalls: [], components: [], guard: [], ...extra });
export const canned = (keys, text) => ({ role: 'assistant', language: 'en', route: 'canned', text, contentKeys: keys, steps: [], toolCalls: [], components: [], guard: [] });

export function transcript(turns, id = 'types') {
  const all = [structuredClone(BASE.turns[0]), ...turns];
  return {
    transcriptVersion: '1.3.0', id, bot: BASE.bot, lockHash: BASE.lockHash, engine: BASE.engine, origin: 'replay',
    scenario: { id, sim: [] }, app: { manifestHash: '0'.repeat(64) }, session: structuredClone(BASE.session),
    turns: all.map((t, index) => ({ ...t, index, at: `2026-03-07T10:00:${String(index).padStart(2, '0')}Z`, state: t.state ?? 'free' })),
  };
}

export const record = (t) => ({ transcript: t, exchanges: [], modelCalls: [], validate: { success: true } });

export function scenario(id, type, targets, expect = {}) {
  return {
    scenarioVersion: '1.1.0', id, sim: [], language: 'en', clock: '2026-03-07T10:00:00Z', switches: { bookings_open: true }, backend: 'seed/default.json',
    exchanges: [{ user: 'How much is membership?', model: [{ text: 'x', finish: 'stop' }] }],
    ...(type ? { type } : {}), ...(targets ? { targets } : {}),
    expect: { endState: 'free', commits: [], refusals: [], neverSent: [], ...expect },
  };
}

/** The price answer turn: the server facts result and the two prices. */
export const priceAnswer = (text = 'Full membership costs 40.00 EUR per month and concession membership costs 25.00 EUR per month.') =>
  answer(text, { toolCalls: [priceLookup()] });
