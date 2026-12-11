// POST /api/rating { sessionId, messageId, rating: "up" | "down", comment?, reasons? } — one per-answer rating (PLAN step 63, D-317;
// lib/ratings.ts, docs/components/ratings.md). Checks, in order: the configuration check (503); the lock opts in and a
// channel is configured (404 ratings_off); the body cap (413/400); a session this server started (403, a lookup that never
// inserts); the client rate the gestures share (429 with Retry-After); then handleRating, which reads the rated answer and
// its question from the session transcript, never from the request. The log gets event names and codes only (and the reason ids of a sent thumbs-down).
import { serverDeps } from '@/lib/server-deps';
import { readCappedJson, SESSION_ID } from '@/lib/request';
import { handleRating, ratingsOffered } from '@/lib/ratings';

export const dynamic = 'force-dynamic';

/** A rating body is small: the ids, the rating and a comment of at most 1000 characters. */
const MAX_RATING_BODY = 16 * 1024;

export async function POST(req: Request): Promise<Response> {
  const deps = serverDeps();
  if (deps.unavailable?.length) return Response.json({ ok: false, code: 'unavailable' }, { status: 503 });
  if (!ratingsOffered(deps.bot, deps.env ?? {})) return Response.json({ ok: false, code: 'ratings_off' }, { status: 404 });
  const r = await readCappedJson(req, Math.min(MAX_RATING_BODY, deps.limits?.config.maxBodyBytes ?? MAX_RATING_BODY));
  if ('status' in r) return Response.json({ ok: false, code: r.status === 413 ? 'request_too_large' : 'bad_request' }, { status: r.status });
  const sessionId = String(r.body.sessionId ?? '');
  const store = SESSION_ID.test(sessionId) ? deps.adapter.peek(sessionId) : undefined;
  if (!store?.started) return Response.json({ ok: false, code: 'unknown_session' }, { status: 403 });
  const limited = deps.limits?.gesture({ key: deps.limits.clientKey(req.headers), now: Date.now() });
  if (limited) {
    deps.log?.({ event: 'rating-limited', code: limited.code });
    return Response.json({ ok: false, code: limited.code }, { status: 429, headers: { 'Retry-After': String(limited.retryAfter ?? 60) } });
  }
  const a = await handleRating({ bot: deps.bot, store, env: deps.env ?? {}, fetch: deps.fetch, limiter: deps.ratingLimits, log: deps.log, body: r.body, now: Date.now() });
  return Response.json(a.body, { status: a.status });
}
