// proposal.test.mjs — the proposed corpus diff (SPEC 31.8 step 4; PLAN step 55).
//   - per near miss: RFC 6902 operations adding the turn, placeholders as typed, to the intent's must-match, and the
//     nearest sibling's must-match sentences to its must-not-match (each sentence proposed once);
//   - per new cluster: a candidate intent at a placeholder path under oos.candidates, its turns as must-match, and the
//     taxonomy nodes it needs;
//   - the document is valid against corpus-diff.schema.json and never edits the lock it was given;
//   - applied, the proposal passes through the same gate code as a hand edit: the schema check accepts it and
//     CM-LOCK-007's corpus check refuses it until the owner adds a phrase;
//   - a merge or a split is recorded as a mappings row that CM-INTENT-008 accepts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { cluster, ngrams, proposal, mappingOps } from '../../scripts/lib/discover.mjs';
import { storeEntries } from '../../scripts/lib/analytics.mjs';
import { stopWords } from '../../scripts/lib/markers.mjs';
import { applyPatch } from '../../scripts/lib/json-patch.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';
import { corpusFailures } from '../../scripts/lib/recognise.mjs';
import { checkIntents } from '../../scripts/lib/g0-intents.mjs';
import { canonicalBytes } from '../../scripts/lib/canonical.mjs';
import { DAY, discoverLock, storeBot } from './lib.mjs';

const require = createRequire(import.meta.url);
const ROOT = new URL('../../', import.meta.url).pathname;

function build(lockIn) {
  const { lock, batch } = storeBot(lockIn ? { lock: lockIn } : {});
  const turns = storeEntries(batch).flatMap((e) => e.observed.turns.filter((x) => x.role === 'user' && x.noMatch)
    .map((x) => ({ pointer: `${e.batch}/${e.transcript.id}#${x.i}`, text: e.transcript.turns[x.i].text, lang: x.lang })));
  const before = canonicalBytes(lock).toString();
  const doc = proposal({ lock, store: [batch.batch], ngrams: { en: ngrams({ turns, lang: 'en', stopWords: stopWords('en') }) }, clusters: cluster({ lock, turns }), date: DAY });
  assert.equal(canonicalBytes(lock).toString(), before, 'the lock is never edited');
  return { lock, doc, batch: batch.batch };
}

const allOps = (doc) => [...doc.near_misses.flatMap((n) => n.ops), ...doc.clusters.flatMap((c) => c.ops)];

test('the document is valid against corpus-diff.schema.json', () => {
  const Ajv2020 = require('ajv/dist/2020.js');
  const validate = new Ajv2020({ strict: true, allErrors: true }).compile(JSON.parse(readFileSync(join(ROOT, 'corpus-diff.schema.json'), 'utf8')));
  const { doc, batch } = build();
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  assert.equal(doc.bot, 'minimal-desk');
  assert.deepEqual(doc.store, [batch]);
  assert.deepEqual(doc.ngrams.en[2][0], { gram: 'bike parking', count: 3, samples: [`${batch}/d1#3`, `${batch}/d2#3`, `${batch}/d3#3`] });
});

test('near misses: the turn to must-match, the nearest sibling\'s must-match to must-not-match, each sentence once', () => {
  const { lock, doc } = build();
  const room = lock.intents.findIndex((i) => i.id === 'book_room');
  const topic = lock.intents.findIndex((i) => i.id === 'ask_topic');
  assert.deepEqual(doc.near_misses.map((n) => [n.intent, n.jaccard]), [['book_room', 0.6667], ['book_room', 0.5278], ['ask_topic', 0.5]]);
  assert.deepEqual(doc.near_misses[0].ops, [
    { op: 'add', path: `/intents/${room}/recogniser/corpus/must_match/en/-`, value: 'book room' },
    ...['I need help with something.', 'Can you help with a topic?', 'I want to pick a topic.'].map((value) => ({ op: 'add', path: `/intents/${room}/recogniser/corpus/must_not_match/en/-`, value })),
  ]);
  assert.deepEqual(doc.near_misses[1].ops, [{ op: 'add', path: `/intents/${room}/recogniser/corpus/must_match/en/-`, value: 'booking a room' }]);
  // ask_topic already holds "When are you open?" and the like; book_room's sentences are added.
  assert.deepEqual(doc.near_misses[2].ops, [
    { op: 'add', path: `/intents/${topic}/recogniser/corpus/must_match/en/-`, value: 'topic help' },
    ...['I want to book a room.', 'Can I book a room?', 'Room booking please.'].map((value) => ({ op: 'add', path: `/intents/${topic}/recogniser/corpus/must_not_match/en/-`, value })),
  ]);
});

test('new clusters: a candidate intent under oos.candidates with its turns as must-match, placeholders as typed', () => {
  const { doc } = build();
  assert.deepEqual(doc.clusters.map((c) => [c.id, c.path, c.turns.length]), [['c1', 'oos.candidates.c1', 3], ['c2', 'oos.candidates.c2', 3]]);
  const add = (c) => c.ops.find((o) => o.path === '/intents/-').value;
  assert.deepEqual(add(doc.clusters[1]).recogniser.corpus.must_match.en, ['I lost <NUM> keys.', 'I lost my keys.', 'lost keys']);
  assert.equal(add(doc.clusters[0]).id, 'oos.candidates.c1');
  assert.equal(add(doc.clusters[0]).taxonomy, 'oos.candidates.c1');
  assert.deepEqual(add(doc.clusters[0]).provenance, { class: 'inferred', decided: DAY });
  // The taxonomy nodes the candidates need, each proposed once (the first cluster carries the shared parents).
  const nodes = doc.clusters.map((c) => c.ops.filter((o) => o.path === '/intent_taxonomy/nodes/-').map((o) => o.value.path));
  assert.deepEqual(nodes, [['oos', 'oos.candidates', 'oos.candidates.c1'], ['oos.candidates.c2']]);
  for (const c of doc.clusters) assert.equal(c.named_by, undefined);
});

test('applied, the proposal meets the same gate code as a hand edit: schema accepted, corpus check refuses until a phrase is added', () => {
  const { lock, doc } = build();
  const applied = applyPatch(lock, allOps(doc));
  assert.deepEqual(validateLock(applied), []);
  const room = applied.intents.find((i) => i.id === 'book_room');
  assert.deepEqual(corpusFailures(room.recogniser, 'en').map((f) => f.sentence), ['book room', 'booking a room']);
  const cand = applied.intents.find((i) => i.id === 'oos.candidates.c2');
  assert.equal(corpusFailures(cand.recogniser, 'en').length, 3);
  // The owner's edit: a phrase that takes the near misses. The same check now passes.
  room.recogniser.phrases.en.push('book room', 'booking a room');
  assert.deepEqual(corpusFailures(room.recogniser, 'en'), []);
});

test('a merge and a split are recorded as mappings rows CM-INTENT-008 accepts', () => {
  const lock = discoverLock();
  const ctx = { atLeast: () => true };
  const i008 = (l) => checkIntents(l, ctx).findings.filter((f) => f.rule === 'CM-INTENT-008');
  const merge = mappingOps(lock, { kind: 'merge', from: ['book_room'], to: 'ask_topic', date: DAY, decision_id: 'DEC-001', change_note: 'Room bookings go through the topic flow.' });
  const m = applyPatch(lock, merge);
  assert.deepEqual(m.intent_taxonomy.mappings, [{ from: 'book_room', to: ['ask_topic'], relation: 'broadMatch', date: DAY, decision_id: 'DEC-001', change_note: 'Room bookings go through the topic flow.' }]);
  assert.equal(m.intents.find((i) => i.id === 'book_room').deprecated, true);
  assert.equal(m.intents.find((i) => i.id === 'book_room').replaced_by, 'ask_topic');
  assert.deepEqual(i008(m), []);
  const split = mappingOps(lock, { kind: 'split', from: 'ask_topic', to: ['book_room', 'ask_hours'], date: DAY, decision_id: 'DEC-001', change_note: 'Split.' });
  const s = applyPatch(lock, split);
  assert.deepEqual(s.intent_taxonomy.mappings.map((r) => [r.from, r.to, r.relation]), [['ask_topic', ['book_room', 'ask_hours'], 'narrowMatch']]);
  assert.equal(s.intents.find((i) => i.id === 'ask_topic').deprecated, true);
  assert.deepEqual(i008(s), []);
  // A second record appends to the rows already there.
  assert.equal(applyPatch(m, mappingOps(m, { kind: 'split', from: 'ask_topic', to: ['book_room', 'ask_hours'], date: DAY, decision_id: 'DEC-001', change_note: 'Split.' })).intent_taxonomy.mappings.length, 2);
  assert.throws(() => mappingOps(lock, { kind: 'split', from: 'ask_topic', to: ['book_room'], date: DAY, decision_id: 'DEC-001', change_note: 'x' }), /at least two/);
  assert.throws(() => mappingOps(lock, { kind: 'merge', from: ['nope'], to: 'ask_topic', date: DAY, decision_id: 'DEC-001', change_note: 'x' }), /not an intent/);
});
