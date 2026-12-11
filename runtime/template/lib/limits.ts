// limits.ts — cost and abuse limits of a public deployment (docs/components/deploy.md). All in memory, per process:
//   limitsFromEnv(env)   the limits, from CM_RATE_PER_MIN, CM_SESSION_TURN_CAP, CM_DAILY_TURN_CAP, CM_MAX_OUTPUT_TOKENS,
//                        CM_MAX_USER_CHARS, CM_MAX_BODY_BYTES, CM_MAX_SESSIONS (the in-memory session store's size,
//                        agent/data.ts) and CM_CLIENT_IP_HEADER; a value that is not a positive
//                        integer keeps its default (a limit can be raised, never switched off by a typo)
//   clientIp(headers, h) the client address from the one header the deployment trusts, h (CM_CLIENT_IP_HEADER, default
//                        x-real-ip, the header the platform's edge sets). For h = x-forwarded-for the rightmost entry
//                        (the one the platform's proxy appended; the leftmost ones are whatever the client sent). No
//                        other header is ever read (M6-EVAL E6-04): when h is absent every client shares the key
//                        "unknown", which limits more, never less. Whether the edge overwrites h is the platform's to
//                        guarantee and the operator's to check on staging (docs/components/deploy.md).
//   limiter(limits)      { config, clientKey(headers), chat({ key, userTurns, now }), dailyFull(now), spendDaily(now),
//                        gesture({ key, now }) }
//                        clientKey is an HMAC of the address under a random per-process salt: the address itself is
//                        never stored, logged or comparable across restarts. chat() decides one chat request:
//                          rate_limited  more than ratePerMin requests from the client in the last 60 s (sliding
//                                        window); past twice the rate the answer is a bare 429 with Retry-After
//                          session_cap   the session already has sessionTurnCap user turns
//                        and returns null when the request may run. Every request counts for the rate, malformed ones
//                        included. The daily cap counts model turns only (M6-EVAL E6-05): handleTurn asks
//                        dailyFull() before it writes anything for a new turn, and calls spendDaily() when a turn is
//                        about to call the model, so a rejected, empty or canned request never spends it.
//                        The rate window keeps at most MAX_KEYS clients; past that the oldest are dropped.
//   limitStream(bot, lang, code)
//                        the answer of a limited request: the lock's approved line LIMIT_KEY as a canned turn (no model
//                        call, nothing written), or, for a lock without that line, the error code, which the view
//                        shows as its own limit label (components/thread/Thread.tsx), never as a retryable error.
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import type { UIMessageChunk } from 'ai';
import { say, type Bot } from './bot';
import { composedChunks, streamOf } from './canned';

export type Limits = {
  ratePerMin: number;
  sessionTurnCap: number;
  dailyTurnCap: number;
  maxOutputTokens: number;
  maxUserChars: number;
  maxBodyBytes: number;
  maxSessions: number;
  ipHeader: string;
};

export const DEFAULT_LIMITS: Limits = {
  ratePerMin: 10,
  sessionTurnCap: 40,
  dailyTurnCap: 1000,
  maxOutputTokens: 800,
  maxUserChars: 4000, // MAX_USER_TEXT of handle-turn.ts (D-045)
  maxBodyBytes: 64 * 1024, // MAX_BODY of request.ts
  maxSessions: 5000,
  ipHeader: 'x-real-ip',
};

/** The approved line a limited request answers with, when the lock has it. */
export const LIMIT_KEY = 'limit.reached';

export type LimitCode = 'rate_limited' | 'session_cap' | 'daily_cap';
export type Limited = { code: LimitCode; status: 200 | 429; retryAfter?: number };

const WINDOW_MS = 60_000;
/** The most clients the rate window tracks at once; past it, stale entries go first, then the oldest (E6-04). */
export const MAX_KEYS = 10_000;

/** The error codes of a limited request; the view shows them as its limit label, with no retry. */
export const LIMIT_CODES: readonly string[] = ['rate_limited', 'session_cap', 'daily_cap'];

function positiveInt(v: string | undefined, def: number): number {
  if (!v || !/^[1-9]\d{0,9}$/.test(v.trim())) return def;
  return Number(v.trim());
}

export function limitsFromEnv(env: Record<string, string | undefined>): Limits {
  const header = (env.CM_CLIENT_IP_HEADER ?? '').trim().toLowerCase();
  return {
    ratePerMin: positiveInt(env.CM_RATE_PER_MIN, DEFAULT_LIMITS.ratePerMin),
    sessionTurnCap: positiveInt(env.CM_SESSION_TURN_CAP, DEFAULT_LIMITS.sessionTurnCap),
    dailyTurnCap: positiveInt(env.CM_DAILY_TURN_CAP, DEFAULT_LIMITS.dailyTurnCap),
    maxOutputTokens: positiveInt(env.CM_MAX_OUTPUT_TOKENS, DEFAULT_LIMITS.maxOutputTokens),
    maxUserChars: positiveInt(env.CM_MAX_USER_CHARS, DEFAULT_LIMITS.maxUserChars),
    maxBodyBytes: positiveInt(env.CM_MAX_BODY_BYTES, DEFAULT_LIMITS.maxBodyBytes),
    maxSessions: positiveInt(env.CM_MAX_SESSIONS, DEFAULT_LIMITS.maxSessions),
    ipHeader: /^[a-z0-9-]{1,64}$/.test(header) ? header : DEFAULT_LIMITS.ipHeader,
  };
}

const rightmost = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean).at(-1);

export function clientIp(headers: Headers, header: string): string {
  const v = headers.get(header);
  if (!v) return 'unknown';
  return (header === 'x-forwarded-for' ? rightmost(v) : v.trim()) || 'unknown';
}

export type Limiter = ReturnType<typeof limiter>;

export function limiter(config: Limits, salt: Buffer = randomBytes(32)) {
  const hits = new Map<string, number[]>();
  let day = '';
  let taken = 0;
  const rollDay = (now: number) => {
    const today = new Date(now).toISOString().slice(0, 10);
    if (today !== day) { day = today; taken = 0; }
  };

  /** Record one request of `key` at `now`; the number of requests in the window, this one included. */
  const hit = (key: string, now: number) => {
    const ts = (hits.get(key) ?? []).filter((t) => t > now - WINDOW_MS);
    ts.push(now);
    hits.delete(key);
    hits.set(key, ts); // the Map's order is the order of each key's latest request
    if (hits.size > MAX_KEYS) {
      for (const [k, t] of hits) if ((t.at(-1) ?? 0) <= now - WINDOW_MS) hits.delete(k);
      while (hits.size > MAX_KEYS) hits.delete(hits.keys().next().value!);
    }
    return ts;
  };
  const rate = (key: string, now: number): Limited | null => {
    const ts = hit(key, now);
    if (ts.length <= config.ratePerMin) return null;
    const retryAfter = Math.max(1, Math.ceil((ts[0] + WINDOW_MS - now) / 1000));
    return { code: 'rate_limited', status: ts.length > 2 * config.ratePerMin ? 429 : 200, retryAfter };
  };

  return {
    config,
    clientKey(headers: Headers): string {
      return createHmac('sha256', salt).update(clientIp(headers, config.ipHeader)).digest('base64url').slice(0, 22);
    },
    chat({ key, userTurns, now }: { key: string; userTurns: number; now: number }): Limited | null {
      const r = rate(key, now);
      if (r) return r;
      if (userTurns >= config.sessionTurnCap) return { code: 'session_cap', status: 200 };
      return null;
    },
    /** The daily cap is reached: no new turn is taken today (this process). */
    dailyFull(now: number = Date.now()): boolean {
      rollDay(now);
      return taken >= config.dailyTurnCap;
    },
    /** One model turn starts: it counts against the daily cap. */
    spendDaily(now: number = Date.now()): void {
      rollDay(now);
      taken++;
    },
    /** The number of rate-window clients tracked (tests). */
    trackedKeys: () => hits.size,
    gesture({ key, now }: { key: string; now: number }): Limited | null {
      const r = rate(key, now);
      return r ? { ...r, status: 429 } : null;
    },
  };
}

/**
 * The approved line for one limit (D-309): a lock may give each cause its own line, so the visitor is told the true
 * reason; a cause without one falls back to LIMIT_KEY. `model_limit` is the model provider's refusal (lib/errors.ts).
 */
export const LIMIT_KEYS: Record<LimitCode | 'model_limit', string> = { rate_limited: 'limit.rate', session_cap: 'limit.session', daily_cap: 'limit.daily', model_limit: 'limit.model' };
export function limitText(bot: Bot, lang: string, code: LimitCode | 'model_limit'): string {
  return say(bot, LIMIT_KEYS[code], lang) || say(bot, LIMIT_KEY, lang);
}

export function limitStream(bot: Bot, lang: string, code: LimitCode): ReadableStream<UIMessageChunk> {
  const text = limitText(bot, lang, code);
  if (!text) return streamOf([{ type: 'error', errorText: code } as UIMessageChunk]);
  return streamOf(composedChunks(`limit-${randomUUID()}`, [{ text }], lang));
}
