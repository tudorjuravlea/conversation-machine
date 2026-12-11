// start-session.ts — startSession(deps) -> session id + turn 0 (SPEC 12.5). The page's server component calls it before
// any user input, and so does the replay runner. Turn 0 is the canned disclosure and opener, joined by one space, in
// state `free`, with no model call. Switch values come from the server (lib/switches.ts), never from a request.
import type { UIMessage } from 'ai';
import { newSession } from '@engine/transition.mjs';
import { say } from './bot';
import type { Deps } from './deps';
import { append, newTranscript } from './transcript';

export function startSession(deps: Deps, opts: { sessionId: string; startedAt: string; language?: string; switches: Record<string, unknown> }): { sessionId: string; message: UIMessage } {
  const { bot } = deps;
  const language = opts.language && bot.languages.includes(opts.language) ? opts.language : bot.lock.meta.defaultLanguage;
  const store = deps.adapter.session(opts.sessionId);
  if (store.started) throw new Error('session already started');
  store.started = true;
  store.ctx = newSession(bot.lock, { language, switches: { ...opts.switches } } as never);
  store.transcript = newTranscript(deps, opts.sessionId, language, opts.switches, opts.startedAt);
  const contentKeys: string[] = [...store.ctx.pending.contentKeys];
  const text = contentKeys.map((k) => say(bot, k, language)).join(' ');
  append(store, deps, { role: 'assistant', at: opts.startedAt, state: 'free', language, route: 'canned', text, contentKeys, steps: [], toolCalls: [], components: [], guard: [] });
  return { sessionId: opts.sessionId, message: { id: 'm-0', role: 'assistant', metadata: { lang: language }, parts: [{ type: 'text', text }] } };
}
