// deps.ts — everything handleTurn, startSession and handleGesture take from outside (SPEC 16.2: pure apart from
// deps). The route passes real ones; the replay runner passes a scripted model, a seeded memory adapter, fixed
// secrets, a fixed clock and the counter-based ids (SPEC 12.4, 17.2).
import type { LanguageModel } from 'ai';
import type { Bot } from './bot';
import type { DataAdapter } from '@/agent/data';

export type ModelCallRecord = { turn: number; step: number };
export type Deps = {
  bot: Bot;
  adapter: DataAdapter;
  model: LanguageModel;
  secrets: { approval: string; token: string };
  /** The `at` of turn `index` of a session that started at `startedAt`. */
  clock: (index: number, startedAt: string) => string;
  /** Builds the ToolLoopAgent; tests replace it to prove a canned turn never builds one. */
  createAgent?: (settings: unknown) => unknown;
  origin?: 'replay' | 'recorded-live';
  scenario?: { id: string; sim: string[] };
  channel?: string;
  maxSteps?: number;
  /** The live transcript sink (lib/record.ts; CM_RECORD_DIR): called with the whole transcript after each turn. */
  record?: (transcript: import('./transcript').Transcript) => void;
  /** Server-side log: names and codes only, never inputs, approvals or user text (SPEC 16.3 step 7). `status` is an
   *  outside service's HTTP status (or 'network'), for a failed rating send (D-318). */
  log?: (record: { event: string; name?: string; code?: string; status?: number | 'network'; reasons?: string[] }) => void;
  /** 1.5.0 (D-069): where hand-off secrets live (the server environment; never the lock) and how they are sent. Unset:
   *  no channel is configured, so a chain that needs live sending reports the failure line. */
  env?: Record<string, string | undefined>;
  fetch?: import('./delivery').DeliveryFetch;
  /** Cost and abuse limits of a public deployment (lib/limits.ts; CM_RATE_PER_MIN and the rest). Unset: no limits
   *  (the replay runner and most tests), and the user text cap is MAX_USER_TEXT. */
  limits?: import('./limits').Limiter;
  /** The per-answer ratings' own cap (lib/ratings.ts; CM_RATINGS_PER_SESSION_MIN, CM_RATINGS_DAILY_CAP). Unset: no cap. */
  ratingLimits?: import('./ratings').RatingLimiter;
  /** The settings a production deployment is missing (lib/config-check.ts), names only. Non-empty: the app fails closed. */
  unavailable?: string[];
  /** Test observers (replay): raw values the runtime redacted, model calls. Never set in production. */
  observe?: { redacted?: (raw: string) => void };
};

/** The live clock: seconds precision, UTC. */
export const liveClock = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** The replay clock: the scenario clock plus one second per turn (SPEC 12.4). */
export const replayClock = (index: number, startedAt: string) => new Date(Date.parse(startedAt) + index * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
