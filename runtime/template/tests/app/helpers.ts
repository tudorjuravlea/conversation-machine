// helpers.ts — shared by the app tests. They run in a generated app against its own bot, and in the template against
// the makerspace fixture; everything bot-specific is read from the lock.
import type { UIMessage } from 'ai';
import { appBot } from '@/lib/app-bot';
import { memoryAdapter } from '@/agent/data';
import { replayClock, type Deps } from '@/lib/deps';
import seed from '@generated/seed.json';
import { setServerDeps } from '@/lib/server-deps';
import { startSession } from '@/lib/start-session';
import { serverSwitches } from '@/lib/switches';

export const SECRETS = { approval: 'app test approval key, fixed', token: 'app test token key, fixed' };

export function testDeps(over: Partial<Deps> = {}): Deps {
  const deps: Deps = { bot: appBot, adapter: memoryAdapter(seed as never), model: {} as never, secrets: SECRETS, clock: replayClock, ...over };
  setServerDeps(deps);
  return deps;
}

export function session(deps: Deps, id = 'session-test-1') {
  const { message } = startSession(deps, { sessionId: id, startedAt: '2026-03-07T10:00:00Z', switches: serverSwitches(appBot.lock) });
  return { id, message, store: deps.adapter.session(id) };
}

export const userMsg = (id: string, text: string): UIMessage => ({ id, role: 'user', parts: [{ type: 'text', text }] });

/** Parse an SSE UI message stream response into its chunks. */
export async function sseChunks(res: Response): Promise<Record<string, unknown>[]> {
  const text = await res.text();
  return text.split('\n').filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]').map((l) => JSON.parse(l.slice(6)));
}

export const lock = appBot.lock;
export const lang = appBot.lock.meta.defaultLanguage as string;
