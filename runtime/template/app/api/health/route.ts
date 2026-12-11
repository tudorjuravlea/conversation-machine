// GET /api/health — the platform's health check (docs/components/deploy.md). It says whether the app can serve and
// which bot it serves: { ok, lockHash, version, engine }, never a setting, a secret or the name of a missing one (those
// go to the log once at boot, instrumentation.ts). 503 when the configuration check failed, so a deployment that is
// missing a secret never becomes the live one.
import { serverDeps } from '@/lib/server-deps';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const { bot, unavailable } = serverDeps();
  const ok = !unavailable?.length;
  return Response.json(
    { ok, lockHash: bot.lockHash, version: bot.lock.meta.version, engine: bot.engineVersion },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
