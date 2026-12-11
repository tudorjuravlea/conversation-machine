// session-id.ts — session ids the page mints without storing anything (M6-EVAL E6-02).
//
// The page renders turn 0 on a detached store and hands the view a signed id; nothing enters the session store until
// the first chat request of that id passes the access check, the rate limit and the request checks, and is accepted
// as a turn (app/api/chat/route.ts). So a page load, a made-up id or a malformed request never takes a place in the
// store, and only accepted turns, which the limits bound, can push an older conversation out.
//   mintSessionId(secret, nowMs, nonce?) -> "c<ms base 36>-<16 hex nonce>-<16 char HMAC>" (at most 64 characters, the
//                                          SESSION_ID shape of lib/request.ts)
//   mintedStart(secret, id, nowMs)       -> the ISO start time the id carries, when its HMAC is valid and it is at most
//                                          MAX_AGE_MS old; else null. The HMAC is compared in constant time.
//   detachedDeps(deps, store)            -> deps whose adapter serves `store` for every id and stores nothing, so
//                                          startSession and handleTurn can run on a session that is not in the store yet.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { DataAdapter, SessionStore } from '@/agent/data';
import type { Deps } from './deps';

/** A minted id that has not started a conversation within a day is refused (a stale page reloads). */
export const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MINTED = /^c([0-9a-z]{1,11})-([0-9a-f]{16})-([A-Za-z0-9_-]{16})$/;

const mac = (secret: string, body: string) => createHmac('sha256', secret).update(`cm-session:${body}`).digest('base64url').slice(0, 16);

export function mintSessionId(secret: string, nowMs: number, nonce: string = randomBytes(8).toString('hex')): string {
  const body = `${Math.floor(nowMs).toString(36)}-${nonce}`;
  return `c${body}-${mac(secret, body)}`;
}

export function mintedStart(secret: string, id: string, nowMs: number): string | null {
  const m = MINTED.exec(id);
  if (!m) return null;
  const want = Buffer.from(mac(secret, `${m[1]}-${m[2]}`));
  const got = Buffer.from(m[3]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const at = parseInt(m[1], 36);
  if (!Number.isSafeInteger(at) || at > nowMs + 60_000 || nowMs - at > MAX_AGE_MS) return null;
  return new Date(at).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function detachedDeps(deps: Deps, store: SessionStore): Deps {
  const adapter: DataAdapter = {
    read: (q, p) => deps.adapter.read(q, p),
    commit: (i, g) => deps.adapter.commit(i, g),
    session: () => store,
    peek: () => store,
    adopt: () => {},
  };
  return { ...deps, adapter };
}
