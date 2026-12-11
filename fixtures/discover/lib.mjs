// lib.mjs — test helper for the discovery fixtures (PLAN step 55; SPEC 31.8). Synthetic only: the analytics desk lock
// (fixtures/analytics/lib.mjs) with must-match corpora, recorded-live sessions whose no-match turns hold three near
// misses, two new clusters and some noise, and a bot folder whose analytics store is built from them with a fixed day.
// Nothing here is a real conversation.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deskLock, lockHashOf, transcript, makeBot } from '../analytics/lib.mjs';
import { ingest } from '../../scripts/lib/analytics.mjs';
import { canonicalize } from '../../scripts/lib/canonical.mjs';

export const DAY = '2026-11-30';

/** The desk lock with must-match corpora on its two routing intents (both under desk.help, so they are siblings). */
export function discoverLock() {
  const l = deskLock();
  const room = l.intents.find((i) => i.id === 'book_room');
  room.recogniser.corpus.must_match.en = ['I want to book a room.', 'Can I book a room?', 'Room booking please.'];
  return l;
}

const FALLBACK = ['a', "I can't help with that here, but a person at the desk can.", { route: 'canned', keys: ['fallback.generic'] }];
const OPEN = ['a', 'Hello. What would you like to know?', { route: 'canned', keys: ['opener.scope'] }];
const say = (...texts) => [OPEN, ...texts.flatMap((t) => [['u', t], FALLBACK])];

/**
 * The sessions. No-match user turns: three near misses ("book room" and "booking a room" of book_room, "topic help" of
 * ask_topic at a mean Jaccard of exactly 0.5), two clusters (bike parking, lost keys, one with a figure that the store
 * holds as <NUM>), and noise that forms no group ("the blue one", "what about that"). "Can I book a room?" matches and
 * is not a no-match.
 */
export function discoverSessions(hash) {
  return [
    transcript('d1', hash, say('book room', 'Is there bike parking?', 'I lost my keys.')),
    transcript('d2', hash, say('booking a room', 'bike parking', 'the blue one')),
    transcript('d3', hash, say('topic help', 'Any bike parking spaces?', 'lost keys')),
    transcript('d4', hash, say('Can I book a room?', 'I lost 2 keys.', 'what about that')),
  ];
}

/** A bot folder with the lock, its history and an analytics store of one batch built on DAY; returns { dir, lock, batch }. */
export function storeBot({ lock = discoverLock(), sessions } = {}) {
  const hash = lockHashOf(lock);
  const { dir } = makeBot(lock);
  const { batch } = ingest({ lock, history: new Map([[hash, lock]]), transcripts: sessions ?? discoverSessions(hash), created: DAY });
  const store = join(dir, '.analytics', 'store');
  mkdirSync(store, { recursive: true });
  writeFileSync(join(store, `${batch.batch}.json`), canonicalize(batch));
  return { dir, lock, batch };
}
