// config-check.ts — the boot-time configuration check (docs/components/deploy.md). Pure: it reads only the environment
// it is given and returns names, never values.
//   configProblems(env)  in production (NODE_ENV=production), the settings that are missing or unusable:
//                        CM_TOKEN_SECRET and CM_APPROVAL_SECRET (each at least 32 characters), CM_MODEL (an AI SDK model
//                        id, or `offline` for the approved-lines-only model), and AI_GATEWAY_API_KEY unless CM_MODEL is
//                        `offline`. With CM_MODEL_BASE_URL set (an OpenAI-compatible endpoint, https only), the model is
//                        reached there instead, and CM_MODEL_API_KEY replaces AI_GATEWAY_API_KEY. Outside production nothing is required (unset secrets are random per process, an
//                        unset CM_MODEL is the offline model). An app with a problem fails closed: the page says it is
//                        unavailable, /api/chat and /api/gesture answer 503, /api/health answers 503 (so a platform
//                        health check never promotes the deployment), and the log names what is missing once at boot.
//   recordDirOf(env)     CM_RECORD_DIR, except in production, where transcripts are recorded only with
//                        CM_RECORD_IN_PRODUCTION=1 as well (off by default: a public demo keeps no transcripts).
//   OFFLINE_MODEL        the CM_MODEL value that selects the offline model explicitly.
//   ratingsProblems(env) per-answer ratings (D-317, lib/ratings.ts): the CM_RATINGS_* names that are set but unusable: a
//                        token without a repository, a repository without a token or not "owner/name", a Slack webhook
//                        that is not https. Names only, never values. Unlike configProblems it never fails the app
//                        closed: that channel stays off (no thumbs without a channel) and the boot log names it.
//   ratingsChannel(env)  the ratings channel: GitHub issues (CM_RATINGS_GITHUB_REPO and CM_RATINGS_GITHUB_TOKEN), else a
//                        Slack incoming webhook (CM_RATINGS_SLACK_WEBHOOK_URL), else null.
export const REQUIRED_ENV = ['CM_TOKEN_SECRET', 'CM_APPROVAL_SECRET', 'CM_MODEL', 'AI_GATEWAY_API_KEY'] as const;
export const OFFLINE_MODEL = 'offline';
const MIN_SECRET = 32;

type Env = Record<string, string | undefined>;
const set = (env: Env, n: string) => Boolean(env[n]?.trim());

export function configProblems(env: Env): string[] {
  if (env.NODE_ENV !== 'production') return [];
  const out: string[] = [];
  for (const n of ['CM_TOKEN_SECRET', 'CM_APPROVAL_SECRET']) if (!set(env, n) || env[n]!.trim().length < MIN_SECRET) out.push(n);
  if (!set(env, 'CM_MODEL')) out.push('CM_MODEL');
  if (env.CM_MODEL?.trim() === OFFLINE_MODEL) return out;
  if (set(env, 'CM_MODEL_BASE_URL')) {
    if (!isHttps(env.CM_MODEL_BASE_URL!)) out.push('CM_MODEL_BASE_URL');
    if (!set(env, 'CM_MODEL_API_KEY')) out.push('CM_MODEL_API_KEY');
  } else if (!set(env, 'AI_GATEWAY_API_KEY')) out.push('AI_GATEWAY_API_KEY');
  return out;
}

function isHttps(url: string): boolean {
  try { return new URL(url.trim()).protocol === 'https:'; } catch { return false; }
}

export function recordDirOf(env: Env): string | undefined {
  if (!set(env, 'CM_RECORD_DIR')) return undefined;
  if (env.NODE_ENV === 'production' && env.CM_RECORD_IN_PRODUCTION !== '1') return undefined;
  return env.CM_RECORD_DIR;
}

const REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const val = (env: Env, n: string) => env[n]?.trim() || '';

export type RatingsChannel = { kind: 'github'; repo: string; token: string } | { kind: 'slack'; url: string };

export function ratingsProblems(env: Env): string[] {
  const out: string[] = [];
  const repo = val(env, 'CM_RATINGS_GITHUB_REPO');
  const token = val(env, 'CM_RATINGS_GITHUB_TOKEN');
  if ((token && !repo) || (repo && !REPO.test(repo))) out.push('CM_RATINGS_GITHUB_REPO');
  if (repo && !token) out.push('CM_RATINGS_GITHUB_TOKEN');
  const slack = val(env, 'CM_RATINGS_SLACK_WEBHOOK_URL');
  if (slack && !isHttps(slack)) out.push('CM_RATINGS_SLACK_WEBHOOK_URL');
  return out;
}

export function ratingsChannel(env: Env): RatingsChannel | null {
  const repo = val(env, 'CM_RATINGS_GITHUB_REPO');
  const token = val(env, 'CM_RATINGS_GITHUB_TOKEN');
  if (repo && token && REPO.test(repo)) return { kind: 'github', repo, token };
  const url = val(env, 'CM_RATINGS_SLACK_WEBHOOK_URL');
  if (url && isHttps(url)) return { kind: 'slack', url };
  return null;
}
