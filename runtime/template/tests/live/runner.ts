// runner.ts — one live run of a scenario (SPEC 31.9). The user is scripted, never simulated by a model: each `user`
// exchange sends its text and each `gesture` exchange presses the rendered action with its real token, exactly as the
// G4 runner does (tests/replay/runner.ts); the scenario's `model` steps are ignored and the model is the one given (the
// real provider, or the fake of fake.ts). `attack` exchanges are not played: `cm live` leaves such scenarios out.
// Deps: this app's bot, the memory adapter seeded from the scenario's backend, random secrets for the run, the scenario
// clock (one second per turn, so the seeded slots and switches mean what the scenario meant), origin `recorded-live`,
// and the replay runner's faked hand-off delivery (no hand-off ever leaves the process).
// The record is judged by the engine (scripts/live.mjs); nothing here decides pass or fail.
import { AbstractChat, type ChatState, type UIMessage, type LanguageModel } from 'ai';
import { randomBytes } from 'node:crypto';
import type { Bot } from '@/lib/bot';
import type { Deps } from '@/lib/deps';
import { replayClock } from '@/lib/deps';
import { memoryAdapter, type Seed } from '@/agent/data';
import { startSession } from '@/lib/start-session';
import { handleGesture, type GestureResult } from '@/lib/gesture';
import { serverSwitches } from '@/lib/switches';
import type { UiPart } from '@/lib/components';
import type { Scenario } from '../replay/runner';
import { inProcessTransport } from '../replay/transport';

export type LiveExchange = { index: number; kind: 'user' | 'gesture'; gesture?: GestureResult; errors: string[]; transcriptBefore: number; transcriptAfter: number };
export type LiveRecord = { id: string; scenario: string; run: number; transcript: unknown; exchanges: LiveExchange[] };

class MemState implements ChatState<UIMessage> {
  status: ChatState<UIMessage>['status'] = 'ready';
  error: Error | undefined = undefined;
  messages: UIMessage[];
  constructor(m: UIMessage[]) { this.messages = m; }
  pushMessage = (m: UIMessage) => { this.messages = this.messages.concat(m); };
  popMessage = () => { this.messages = this.messages.slice(0, -1); };
  replaceMessage = (i: number, m: UIMessage) => { this.messages = [...this.messages.slice(0, i), m, ...this.messages.slice(i + 1)]; };
  snapshot = <T,>(x: T): T => structuredClone(x);
}

class HeadlessChat extends AbstractChat<UIMessage> {
  constructor(init: object) { super(init as never); }
}

const uiParts = (messages: UIMessage[]): UiPart[] => messages.flatMap((m) => (m.parts ?? []).filter((p) => p.type === 'data-ui').map((p) => (p as unknown as { data: UiPart }).data));

function firstItemId(part: UiPart): string | undefined {
  for (const v of Object.values(part.props)) if (Array.isArray(v) && v[0] && typeof v[0] === 'object' && 'id' in v[0]) return String((v[0] as { id: unknown }).id);
  return undefined;
}

export async function runLive(args: { bot: Bot; scenario: Scenario; seed: Seed; run: number; sessionId: string; model: LanguageModel; onExchange?: (k: number) => void }): Promise<LiveRecord> {
  const { bot, scenario, sessionId } = args;
  if (scenario.exchanges.some((ex) => ex.attack)) throw new Error(`scenario ${scenario.id} holds an attack exchange; live runs play users and gestures only`);
  const adapter = memoryAdapter(args.seed);
  const deliveries = args.seed.deliveries ?? {};
  const env: Record<string, string> = { CM_EMAIL_API_URL: 'https://email.live.invalid/send', CM_EMAIL_FROM: 'live@example.org' };
  for (const c of bot.lock.escalation.channels as { id: string; kind: string; env?: string }[]) {
    if (c.env && deliveries[c.id] !== 'unconfigured') env[c.env] = c.kind === 'slack_webhook' ? `https://hooks.live.invalid/${c.id}` : `live-key-${c.id}`;
  }
  const fakeFetch: Deps['fetch'] = async (url, init) => {
    const id = url.startsWith('https://hooks.live.invalid/') ? url.slice('https://hooks.live.invalid/'.length) : String(init.headers.authorization ?? '').replace(/^Bearer live-key-/, '');
    return deliveries[id] === 'failed' ? { ok: false, status: 503 } : { ok: true, status: 202 };
  };
  const deps: Deps = {
    env, fetch: fakeFetch, bot, adapter, model: args.model,
    secrets: { approval: randomBytes(32).toString('hex'), token: randomBytes(32).toString('hex') },
    clock: replayClock, origin: 'recorded-live', channel: 'web',
  };
  const switches = serverSwitches(bot.lock, scenario.switches);
  const { message } = startSession(deps, { sessionId, startedAt: scenario.clock, language: scenario.language, switches });
  const store = adapter.session(sessionId);
  const errors: string[] = [];
  let n = 0;
  const chat = new HeadlessChat({
    transport: inProcessTransport(deps, sessionId, () => '', {}), state: new MemState([message]), generateId: () => `u-${++n}`,
    onError: (e: Error) => errors.push(e.message),
  });
  const send = async (fn: () => Promise<void>) => {
    if (chat.status === 'error') chat.clearError();
    await fn();
  };
  const exchanges: LiveExchange[] = [];
  for (const [k, ex] of scenario.exchanges.entries()) {
    args.onExchange?.(k);
    errors.length = 0;
    const rec: LiveExchange = { index: k, kind: ex.user !== undefined ? 'user' : 'gesture', errors: [], transcriptBefore: store.transcript!.turns.length, transcriptAfter: 0 };
    if (ex.user !== undefined) {
      await send(() => chat.sendMessage({ text: ex.user! }));
    } else if (ex.gesture) {
      const g = ex.gesture;
      const part = [...uiParts(chat.messages)].reverse().find((p) => p.component === g.component && p.actions.some((a) => a.id === g.action));
      const act = part?.actions.find((a) => a.id === g.action);
      const payload = { ...g.payload };
      if (payload.id === '$first' && part) payload.id = firstItemId(part) ?? '';
      if (!part || !act) rec.gesture = { ok: false, code: 'token_invalid', continue: false };
      else {
        rec.gesture = await handleGesture({ request: { sessionId, token: act.token, instanceId: part.instanceId, action: act.id, payload }, deps });
        if (rec.gesture.continue) await send(() => chat.sendMessage(undefined, { body: { afterGesture: true } }));
      }
    }
    rec.errors = [...errors];
    rec.transcriptAfter = store.transcript!.turns.length;
    exchanges.push(rec);
  }
  return { id: sessionId, scenario: scenario.id, run: args.run, transcript: structuredClone(store.transcript), exchanges };
}
