// handoff.ts — why each hand-off card instance is on screen (its payload's `reason`, a trigger id, and `intent`, an
// intent id; SPEC 6.4.17, 16.6), kept beside the session store and read when its `send` gesture commits.
import { nodeAt } from '@engine/policy.mjs';
import type { SessionStore } from '@/agent/data';
import type { Bot } from './bot';

type Why = { reason: string; intent: string };
const contexts = new WeakMap<SessionStore, Map<string, Why>>();

export function handoffContext(bot: Bot, pending: { trigger?: { id: string } | null; reason?: string | null; recognised?: { kind: string; id: string }[] }, state: string, modelReason?: unknown, from?: string | null): Why {
  const lock = bot.lock;
  const triggerIds = lock.escalation.triggers.map((t: { id: string }) => t.id);
  const reason = typeof modelReason === 'string' && triggerIds.includes(modelReason) ? modelReason
    : pending.trigger?.id ?? (pending.reason === 'repair:exhausted' ? 'repetition' : 'user-request');
  const trig = lock.escalation.triggers.find((t: { id: string; kind?: string; content_ref?: string }) => t.id === reason);
  // The flow the user was in when they asked (M5-EVAL E5-14): a hand-off node borrowed from another flow (the feedback
  // flow's human route) is labelled with the intent of the flow in force, not the flow that owns the node.
  const flow = (from ? nodeAt(lock, from)?.flow : undefined) ?? nodeAt(lock, state)?.flow;
  const intent = pending.recognised?.find((r) => r.kind === 'intent')?.id
    ?? flow?.entry_intents?.[0]
    ?? lock.intents.find((i: { handler?: { kind?: string; content_ref?: string } }) => i.handler?.kind === 'handoff' && i.handler.content_ref === trig?.content_ref)?.id
    // 1.5.0 (D-071): a wellbeing hand-off is a request for a person, labelled with the lock's person-request intent (the
    // hand-off intent that answers with the user-request trigger's line).
    ?? (trig?.kind === 'wellbeing' ? personIntent(lock) : undefined)
    ?? lock.intents[0]?.id;
  return { reason, intent };
}

/** The intent a person request is filed under: the hand-off intent answering with the user-request trigger's line. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function personIntent(lock: any): string | undefined {
  const line = lock.escalation.triggers.find((t: { kind: string }) => t.kind === 'user-request')?.content_ref;
  const handoffs = lock.intents.filter((i: { handler?: { kind?: string } }) => i.handler?.kind === 'handoff');
  return (handoffs.find((i: { handler: { content_ref?: string } }) => i.handler.content_ref === line) ?? handoffs[0])?.id;
}

export function rememberHandoff(store: SessionStore, instanceId: string, why: Why) {
  if (!contexts.has(store)) contexts.set(store, new Map());
  contexts.get(store)!.set(instanceId, why);
}

export function handoffContextOf(store: SessionStore, instanceId: string): Why | undefined {
  return contexts.get(store)?.get(instanceId);
}
