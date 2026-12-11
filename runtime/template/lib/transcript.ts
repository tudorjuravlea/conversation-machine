// transcript.ts — the transcript writer (SPEC 12): the runtime <-> gate contract. Every turn is scrubbed before it is
// stored: each value the user typed that was redacted (privacy fields and shape matches) is replaced by its
// placeholder wherever it appears (tool inputs and outputs, props, commit records), so the transcript holds
// placeholders and digests only (SPEC 12.2, 16.6). Ids come from per-turn counters (`c-<turn>-<n>`, `tc-<turn>-<n>`).
// Transcript schema 1.3.0 (SPEC 31.0; PLAN step 54): a model step that wrote text carries `text_span` [start, end], the
// characters of the turn's text it wrote (agent/transforms.ts markSpans), and a guard entry's `kind` may be `certainty`,
// `omission` or `phone` (the wire guard's layers of SPEC 31.1 A7), besides `figure`, `link` and `claim`.
import type { SessionStore } from '@/agent/data';
import type { Deps } from './deps';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Turn = Record<string, any> & { index: number; role: 'user' | 'assistant' | 'event'; at: string; state: string };
export type GuardKind = 'figure' | 'link' | 'claim' | 'certainty' | 'omission' | 'phone' | 'term';
export type StepRecord = { activeTools: string[]; toolChoice: 'auto' | 'required' | 'none'; text_span?: [number, number] };
export type Transcript = {
  transcriptVersion: string;
  id: string;
  bot: string;
  lockHash: string;
  engine: { version: string };
  app: { manifestHash: string };
  origin: 'replay' | 'recorded-live';
  scenario?: { id: string; sim: string[] };
  session: { language: string; channel: string; startedAt: string; switches: Record<string, unknown> };
  turns: Turn[];
};

export function newTranscript(deps: Deps, sessionId: string, language: string, switches: Record<string, unknown>, startedAt: string): Transcript {
  const t: Transcript = {
    // 1.4.0 adds the `preset` event (D-310); a bot without demo presets keeps writing 1.3.0, byte for byte.
    transcriptVersion: deps.bot.lock.demo_presets?.length ? '1.4.0' : '1.3.0',
    id: deps.scenario ? deps.scenario.id : sessionId,
    bot: deps.bot.lock.meta.id,
    lockHash: deps.bot.lockHash,
    engine: { version: deps.bot.engineVersion },
    app: { manifestHash: deps.bot.manifestHash },
    origin: deps.origin ?? 'recorded-live',
    session: { language, channel: deps.channel ?? 'web', startedAt, switches: { ...switches } },
    turns: [],
  };
  if (deps.origin === 'replay' && deps.scenario) t.scenario = { id: deps.scenario.id, sim: [...deps.scenario.sim] };
  return t;
}

/** The next turn's index and `at`. */
export function nextTurn(store: SessionStore, deps: Deps): { index: number; at: string } {
  const t = store.transcript!;
  const index = t.turns.length;
  return { index, at: deps.clock(index, t.session.startedAt) };
}

export function append(store: SessionStore, deps: Deps, turn: Omit<Turn, 'index' | 'at'> & { at?: string }): Turn {
  const { index, at } = nextTurn(store, deps);
  const { at: _ignored, ...rest } = turn;
  const full = scrub(store, { index, at: turn.at ?? at, ...rest }) as Turn;
  // index and at first, then role and state, the way the hand-written transcripts read.
  const { index: i, at: a, role, state, ...more } = full;
  const ordered = { index: i, role, at: a, state, ...more } as Turn;
  store.transcript!.turns.push(ordered);
  if (deps.record) {
    try { deps.record(store.transcript!); } catch (e) { deps.log?.({ event: 'record-error', name: String((e as { name?: unknown })?.name ?? 'Error').slice(0, 80) }); }
  }
  return ordered;
}

/** A per-turn counter id: `${prefix}-${turn}-${n}`, n from 1. */
export function nextId(store: SessionStore, prefix: 'c' | 'tc', turn: number): string {
  const k = `${prefix}-${turn}`;
  store.counters[k] = (store.counters[k] ?? 0) + 1;
  return `${k}-${store.counters[k]}`;
}

const bounded = (raw: string) => new RegExp(`(?<![\\p{L}\\p{N}])${raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');

/** Replace every raw value of the vault by its placeholder, deep, in strings (longest value first). */
export function scrub<T>(store: SessionStore, value: T): T {
  const pairs = [...store.vault.entries()].filter(([, raw]) => raw.length > 0).sort((a, b) => b[1].length - a[1].length);
  if (!pairs.length) return structuredClone(value);
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') { let s = v; for (const [ph, raw] of pairs) s = s.replace(bounded(raw), () => ph); return s; }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

/** The raw value behind a placeholder (server memory only), or the value itself. */
export function unvault(store: SessionStore, value: unknown): unknown {
  if (typeof value === 'string' && store.vault.has(value)) return store.vault.get(value);
  return value;
}
