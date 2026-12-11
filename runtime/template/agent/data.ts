// data.ts — the DataAdapter (SPEC 16.7) and the one v1 adapter, `memory`, seeded from a backend seed file
// (scenarios/seed/*.json). Flow state, slots, slotVersion, outstanding tokens and commit results live in the session
// store, keyed by session id; the request never carries them (SPEC 16.2).
//
// Seed file (all keys optional):
//   { "tables":  { "<table>": [ { "id": "...", ...row } ] },
//     "queries": { "<query>": { "output": <template>, "cases": [ { "when": { "<param>": <value> }, "output": <template> } ] } },
//     "commits": { "<intent>": { "result": "ok" | "refused" | "error", "code"?: "<refusal code>" } },
//     "deliveries": { "<channel id>": "ok" | "failed" | "unconfigured" } }   (1.5.0: replay only; the runner fakes the
//                                    environment and fetch of lib/delivery.ts from it; a channel not listed delivers)
// A template is JSON whose strings may be one placeholder:
//   "{{param}}"                    the read parameter
//   "{{mask:param}}"               an e-mail parameter masked as its first letter, "***", then "@domain"
//   "{{table:name}}"               the whole table (a JSON value, not a string)
//   "{{table:name:param:field}}"   `field` of the row whose id equals the parameter
// A read with no seed entry returns {}; a commit with none is ok.
import type { Transcript } from '@/lib/transcript';

export type GestureRecord = {
  sessionId: string;
  instanceId: string;
  componentId: string;
  action: string;
  payload: Record<string, unknown>;
  tokenHash: string;
  /** Slot values the commitment reads back, resolved to the values the user typed (server memory only). */
  values: Record<string, unknown>;
};
export type CommitResult = { result: 'ok' | 'refused' | 'error'; code?: string };
/**
 * What DataAdapter.commit receives for an anonymous commitment (SPEC 16.9, CM-PRIV-008, CM-REPLAY-012): the intent, the
 * session language, the calendar date (never a time) and the redacted text; a named send adds the typed name. No
 * session id, token, instance id, other slot, context key or audience.
 */
export type AnonymousRecord = { intent: string; language: string; date: string; text: string; name?: string };

export type TokenRecord = {
  tokenHash: string;
  instanceId: string;
  action: string;
  componentId: string;
  toolCallId: string;
  readbackDigest: string;
  slotVersion: number;
};
export type Instance = {
  instanceId: string;
  component: string;
  toolCallId: string;
  /** The props the user saw, before transcript scrubbing (server memory only). */
  props: Record<string, unknown>;
  turn: number;
  /** The record the model selected (a record-fed card, 1.4.0). */
  selected?: string;
  /** The flow state the card was rendered in (M5-EVAL E5-01: a confirm card commits only while the flow is there). */
  state?: string;
  /** A commit or a dismiss on this card was applied: every later gesture on it is refused (E5-01, E5-02). */
  spent?: boolean;
};

export type SessionStore = {
  id: string;
  started: boolean;
  /** The transition() context (transition.mjs). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ctx: any;
  transcript: Transcript | null;
  tokens: Map<string, TokenRecord>;
  used: Set<string>;
  instances: Map<string, Instance>;
  /** placeholder -> the value the user typed: privacy-field values and shape matches. Never written anywhere. */
  vault: Map<string, string>;
  counters: Record<string, number>;
  /** user message id -> its redacted text, so later history never carries a raw value. */
  userTexts: Map<string, string>;
  /** A gesture was applied and its assistant turn is owed to the next afterGesture request. */
  afterGesture: boolean;
  /** A gesture of this session is being applied: other gestures and turns are refused with session_busy (E3-03). */
  busy: boolean;
  commits: { commitment: string; result: string; turn: number }[];
  gestureLog: { tokenHash: string; ok: boolean; code?: string }[];
  /** User turns whose text filled a free-text privacy field with send_to_model false (anonymous feedback, 16.9): the
   *  model history shows the field's placeholder in their place (CM-REPLAY-009). */
  hiddenTurns: Map<number, string>;
  /** Assistant message ids (`m-<turn>`) this session has rated (lib/ratings.ts, D-317): one rating each. Ids only. */
  rated?: Set<string>;
};

export interface DataAdapter {
  read(query: string, params: unknown): Promise<unknown>;
  commit(intent: string, gesture: GestureRecord | AnonymousRecord): Promise<CommitResult>;
  session(id: string): SessionStore;
  /** The session `id` when the store holds it, else undefined: a lookup that never inserts (M6-EVAL E6-02). */
  peek(id: string): SessionStore | undefined;
  /** Put a session started outside the store (a detached store, lib/session-id.ts) into it. */
  adopt(store: SessionStore): void;
}

export type Seed = {
  tables?: Record<string, Record<string, unknown>[]>;
  queries?: Record<string, { output?: unknown; cases?: { when: Record<string, unknown>; output: unknown }[] }>;
  commits?: Record<string, CommitResult>;
  deliveries?: Record<string, 'ok' | 'failed' | 'unconfigured'>;
};

function mask(v: unknown): string {
  const s = String(v ?? '');
  const at = s.indexOf('@');
  return at > 0 ? `${s[0]}***${s.slice(at)}` : '***';
}

function fill(t: unknown, params: Record<string, unknown>, seed: Seed): unknown {
  if (Array.isArray(t)) return t.map((x) => fill(x, params, seed));
  if (t && typeof t === 'object') return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, fill(v, params, seed)]));
  if (typeof t !== 'string') return t;
  const m = /^\{\{([^}]+)\}\}$/.exec(t);
  if (!m) return t;
  const [head, ...rest] = m[1].split(':');
  if (head === 'mask') return mask(params[rest[0]]);
  if (head === 'table') {
    const rows = seed.tables?.[rest[0]] ?? [];
    if (rest.length === 1) return structuredClone(rows);
    const row = rows.find((r) => r.id === params[rest[1]]);
    return row?.[rest[2]] ?? '';
  }
  return params[head] ?? '';
}

export function newSessionStore(id: string): SessionStore {
  return {
    id, started: false, ctx: null, transcript: null, tokens: new Map(), used: new Set(), instances: new Map(), vault: new Map(),
    counters: {}, userTexts: new Map(), afterGesture: false, busy: false, commits: [], gestureLog: [], hiddenTurns: new Map(),
  };
}

/** maxSessions bounds the store (a public deployment: CM_MAX_SESSIONS, lib/limits.ts): past it the least recently used
 *  session is dropped, and a later request for it is an unknown session. Unset: unbounded (replay, tests).
 *  The routes look sessions up with peek(), which never inserts, and a session enters the store only after its first
 *  accepted turn (adopt(), app/api/chat/route.ts), so made-up ids can never evict a live conversation (M6-EVAL E6-02). */
export function memoryAdapter(seed: Seed = {}, opts: { maxSessions?: number } = {}): DataAdapter {
  const sessions = new Map<string, SessionStore>();
  /** Insert or touch `s`: the Map's order is the recency order; past maxSessions the least recently used is dropped. */
  const put = (s: SessionStore) => {
    if (opts.maxSessions) sessions.delete(s.id);
    sessions.set(s.id, s);
    if (opts.maxSessions && sessions.size > opts.maxSessions) sessions.delete(sessions.keys().next().value!);
  };
  return {
    async read(query, params) {
      const q = seed.queries?.[query];
      if (!q) return {};
      const p = (params ?? {}) as Record<string, unknown>;
      const hit = (q.cases ?? []).find((c) => Object.entries(c.when).every(([k, v]) => p[k] === v));
      return fill(hit ? hit.output : q.output ?? {}, p, seed);
    },
    async commit(intent) {
      return structuredClone(seed.commits?.[intent] ?? { result: 'ok' });
    },
    session(id) {
      const s = sessions.get(id) ?? newSessionStore(id);
      put(s);
      return s;
    },
    peek(id) {
      const s = sessions.get(id);
      if (s) put(s);
      return s;
    },
    adopt(store) {
      put(store);
    },
  };
}
