// POST /api/gesture { sessionId, token, instanceId, action, payload } — every gesture (SPEC 14.5): lib/gesture.ts.
// A body cap and the same access check as the chat route come first (a lookup that never inserts, M6-EVAL E6-02: a
// gesture needs a session that has taken a turn, since only such a session has a card). The answer says only whether the gesture was
// taken and whether an afterGesture chat request should follow, and for a link-out (1.4.0) the URL the server resolved
// from the lock.
// Deployment (docs/components/deploy.md): 503 when the configuration check failed; the deployment's body cap; and a
// client over its rate gets a 429 with Retry-After (a gesture can send a hand-off, so it shares the chat rate).
import { handleGesture } from '@/lib/gesture';
import { serverDeps } from '@/lib/server-deps';
import { readCappedJson, SESSION_ID } from '@/lib/request';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const deps = serverDeps();
  if (deps.unavailable?.length) return Response.json({ ok: false, code: 'unavailable', continue: false }, { status: 503 });
  const r = await readCappedJson(req, deps.limits?.config.maxBodyBytes);
  if ('status' in r) return Response.json({ ok: false, code: 'token_invalid', continue: false }, { status: r.status });
  const body = r.body;
  const sessionId = String(body.sessionId ?? '');
  if (!SESSION_ID.test(sessionId) || !deps.adapter.peek(sessionId)?.started) return Response.json({ ok: false, code: 'token_invalid', continue: false }, { status: 403 });
  const limited = deps.limits?.gesture({ key: deps.limits.clientKey(req.headers), now: Date.now() });
  if (limited) {
    deps.log?.({ event: 'gesture-limited', code: limited.code });
    return Response.json({ ok: false, code: limited.code, continue: false }, { status: 429, headers: { 'Retry-After': String(limited.retryAfter ?? 60) } });
  }
  const g = await handleGesture({ request: { sessionId, token: body.token, instanceId: body.instanceId, action: body.action, payload: body.payload }, deps });
  return Response.json(g, { status: g.ok || g.continue ? 200 : 409 });
}
