// POST /api/chat — a thin wrapper of handleTurn (SPEC 16.2): a body cap, an access check, then the pipeline with the
// real deps. Only sessionId, messages, language and afterGesture are passed on; anything else in the body (a switch, a
// state) is dropped here and would be ignored by handleTurn anyway.
// Deployment (docs/components/deploy.md): an app whose configuration check failed answers 503 before reading anything;
// the body cap is the deployment's (CM_MAX_BODY_BYTES), read as a stream that stops at the cap; and after the access
// check the limits decide (lib/limits.ts): a limited request gets the approved limit line as a canned turn (no model
// call, nothing written), or a bare 429 with Retry-After when the client sends at more than twice the rate.
// Sessions (M6-EVAL E6-02): the access check only looks the id up (adapter.peek never inserts). An id the store does not
// hold is accepted only when the page minted it (lib/session-id.ts, a valid HMAC, at most a day old); its turn 0 is
// rebuilt on a detached store, the turn runs there, and the store takes the session only when the turn was accepted
// (something was written after turn 0). A made-up id, a limited request or a refused first turn stores nothing.
import { createUIMessageStreamResponse } from 'ai';
import { handleTurn } from '@/lib/handle-turn';
import { serverDeps, sessionSwitches } from '@/lib/server-deps';
import { readCappedJson, SESSION_ID } from '@/lib/request';
import { limitStream } from '@/lib/limits';
import { newSessionStore } from '@/agent/data';
import { startSession } from '@/lib/start-session';
import { detachedDeps, mintedStart } from '@/lib/session-id';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const deps = serverDeps();
  if (deps.unavailable?.length) return new Response('unavailable', { status: 503 });
  const r = await readCappedJson(req, deps.limits?.config.maxBodyBytes);
  if ('status' in r) return new Response(r.status === 413 ? 'request too large' : 'bad request', { status: r.status });
  const body = r.body;
  const sessionId = String(body.sessionId ?? '');
  // Access check: a well-formed id of a session this server started, or one the page minted (the id is an unguessable
  // capability). Nothing is stored here.
  if (!SESSION_ID.test(sessionId)) return new Response('unknown session', { status: 403 });
  const held = deps.adapter.peek(sessionId);
  const startedAt = held?.started ? null : mintedStart(deps.secrets.token, sessionId, Date.now());
  if (!held?.started && !startedAt) return new Response('unknown session', { status: 403 });
  const store = held?.started ? held : newSessionStore(sessionId);
  if (deps.limits) {
    const userTurns = store.transcript?.turns.filter((t) => t.role === 'user').length ?? 0;
    const limited = deps.limits.chat({ key: deps.limits.clientKey(req.headers), userTurns, now: Date.now() });
    if (limited) {
      deps.log?.({ event: 'turn-limited', code: limited.code });
      if (limited.status === 429) return new Response('too many requests', { status: 429, headers: { 'Retry-After': String(limited.retryAfter ?? 60) } });
      return createUIMessageStreamResponse({ stream: limitStream(deps.bot, store.ctx?.language ?? deps.bot.lock.meta.defaultLanguage, limited.code) });
    }
  }
  const request = { sessionId, messages: body.messages as never, language: body.language, afterGesture: body.afterGesture };
  if (held?.started) return createUIMessageStreamResponse({ stream: await handleTurn({ request, deps }) });
  // A minted session's first request: turn 0 as the page showed it, then the turn, both on a detached store.
  startSession({ ...detachedDeps(deps, store), record: undefined }, { sessionId, startedAt: startedAt!, switches: sessionSwitches() });
  const stream = await handleTurn({ request, deps: detachedDeps(deps, store) });
  if ((store.transcript?.turns.length ?? 0) > 1) deps.adapter.adopt(store);
  return createUIMessageStreamResponse({ stream });
}
