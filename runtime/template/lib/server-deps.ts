// server-deps.ts — the real deps of the routes and the page (SPEC 16.2): this app's bot, one in-memory DataAdapter for
// the process (seeded from generated/seed.json), the model named by CM_MODEL (an AI SDK model id; unset: the offline
// model), the approval and token secrets from CM_APPROVAL_SECRET and CM_TOKEN_SECRET (unset: random per process, so
// tokens and approvals never outlive the process), the live clock, and, when CM_RECORD_DIR is set, the live transcript
// sink (lib/record.ts: each session's transcript to <CM_RECORD_DIR>/<session id>.json), and (1.5.0) the process
// environment and fetch for live hand-off delivery (lib/delivery.ts). Tests replace them with setServerDeps().
// Deployment (docs/components/deploy.md): CM_MODEL=offline selects the offline model explicitly; the cost and abuse
// limits come from the environment (lib/limits.ts); CM_MODEL_BASE_URL with CM_MODEL_API_KEY reaches CM_MODEL through an
// OpenAI-compatible endpoint instead of the AI Gateway; in production the configuration check (lib/config-check.ts) names
// what is missing in `unavailable` (the routes then fail closed), and CM_RECORD_DIR records only with
// CM_RECORD_IN_PRODUCTION=1. Per-answer ratings (D-317, lib/ratings.ts) take their cap from CM_RATINGS_PER_SESSION_MIN and
// CM_RATINGS_DAILY_CAP and their channel from the environment.
import { randomBytes } from 'node:crypto';
import seed from '@generated/seed.json';
import { appBot } from './app-bot';
import { memoryAdapter, type Seed } from '@/agent/data';
import { liveClock, type Deps } from './deps';
import { offlineModel } from './offline-model';
import { recordSink } from './record';
import { limiter, limitsFromEnv } from './limits';
import { configProblems, recordDirOf, OFFLINE_MODEL } from './config-check';
import { serverSwitches } from './switches';
import { ratingLimiter, ratingCaps } from './ratings';
import switchConfig from '@/app/config/switches.json';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';

const g = globalThis as unknown as { __cmDeps?: Deps };

export function serverDeps(): Deps {
  if (!g.__cmDeps) {
    const env = process.env;
    const recordDir = recordDirOf(env);
    const model = env.CM_MODEL?.trim();
    const limits = limitsFromEnv(env);
    g.__cmDeps = {
      bot: appBot,
      adapter: memoryAdapter(seed as Seed, { maxSessions: limits.maxSessions }),
      model: (!model || model === OFFLINE_MODEL ? offlineModel() : modelOf(model, env)) as Deps['model'],
      secrets: {
        approval: process.env.CM_APPROVAL_SECRET || randomBytes(32).toString('hex'),
        token: process.env.CM_TOKEN_SECRET || randomBytes(32).toString('hex'),
      },
      clock: liveClock,
      origin: 'recorded-live',
      ...(recordDir ? { record: recordSink(recordDir) } : {}),
      log: (r) => console.info(JSON.stringify({ cm: r })),
      env: process.env,
      fetch: (url, init) => globalThis.fetch(url, init),
      limits: limiter(limits),
      ratingLimits: ratingLimiter(ratingCaps(env)),
      unavailable: configProblems(env),
    };
  }
  return g.__cmDeps;
}

/** CM_MODEL as an AI Gateway model id, or, with CM_MODEL_BASE_URL set, a chat model on that OpenAI-compatible endpoint. */
export function modelOf(id: string, env: Record<string, string | undefined>) {
  const baseURL = env.CM_MODEL_BASE_URL?.trim();
  if (!baseURL) return id;
  return createOpenAICompatible({ name: 'compatible', baseURL, apiKey: env.CM_MODEL_API_KEY?.trim() }).chatModel(id);
}

export function setServerDeps(deps: Deps | undefined) {
  g.__cmDeps = deps;
}

/** Switch values in force for new sessions: lock defaults, app/config/switches.json, then CM_SWITCH_<ID>. */
export function sessionSwitches(): Record<string, unknown> {
  return serverSwitches(appBot.lock, switchConfig as Record<string, unknown>, process.env);
}
