// tools.ts — the bot's tool table as AI SDK tools (SPEC 11.1, 11.2, 14.2): every lock tool (its `execute` reads
// through DataAdapter.read with the adapter query), facts_lookup (the engine's facts.mjs, a pure function of the lock,
// topic, tag, language, date and server switches), and one show tool per component (its `execute` is the component
// resolver). Every tool carries the generated input and output schemas. Which of them the model may call in a step is
// prepareStep's business (activeTools), never the tool list's.
import { tool, type ToolSet } from 'ai';
import { factsLookup } from '@engine/facts.mjs';
import { factDate } from '@engine/presets.mjs';
import type { Deps } from '@/lib/deps';
import type { SessionStore } from './data';
import { renderComponent, type TurnState, type TurnCall } from '@/lib/components';
import { handoffDeliverable } from '@/lib/delivery';
import { nextId, unvault } from '@/lib/transcript';

/** The turn's record of one call, created the first time the call is seen (execute or stream). */
export function callFor(store: SessionStore, turn: TurnState, sdkId: string, toolName: string, by: 'model' | 'flow', step?: number): TurnCall {
  let c = turn.calls.find((x) => x.sdkId === sdkId);
  if (!c) {
    c = { sdkId, id: nextId(store, 'tc', turn.index), tool: toolName, by, ...(by === 'model' ? { step: step ?? 0 } : {}), input: {} };
    turn.calls.push(c);
  }
  return c;
}

export function unvaultDeep(store: SessionStore, v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => unvaultDeep(store, x));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unvaultDeep(store, x)]));
  return unvault(store, v);
}

export function buildTools(deps: Deps, store: SessionStore, turn: TurnState & { step: number }): ToolSet {
  const { bot } = deps;
  const lock = bot.lock;
  const tools: ToolSet = {};
  const record = (sdkId: string, name: string, input: unknown, output: unknown) => {
    const c = callFor(store, turn, sdkId, name, 'model', turn.step);
    c.input = input;
    c.status = 'output-available';
    c.output = output;
  };
  for (const t of lock.tools) {
    const e = bot.tools[t.id];
    tools[t.id] = tool({
      description: t.description?.[turn.lang] ?? t.id,
      inputSchema: e.inputSchema,
      outputSchema: e.outputSchema,
      execute: async (input: unknown, { toolCallId }: { toolCallId: string }) => {
        const out = await deps.adapter.read(t.adapter?.query ?? t.id, unvaultDeep(store, input));
        record(toolCallId, t.id, input, out);
        return out;
      },
    } as never);
  }
  const facts = bot.tools.facts_lookup;
  tools.facts_lookup = tool({
    description: 'Look up the facts of one topic.',
    inputSchema: facts.inputSchema,
    outputSchema: facts.outputSchema,
    execute: async (input: { topic: string; tag?: string }, { toolCallId }: { toolCallId: string }) => {
      const out = factsLookup(lock, input, turn.lang, factDate(store.ctx, turn.at.slice(0, 10)), store.ctx.switches);
      record(toolCallId, 'facts_lookup', input, out);
      return out;
    },
  } as never);
  // A hand-off card with no configured channel is not offered (D-303): the form could not be sent.
  const handoffOk = handoffDeliverable(lock, deps.env ?? {});
  for (const c of lock.components) {
    if (c.kind === 'handoff_card' && !handoffOk) continue;
    const id = `show_${c.id}`;
    const e = bot.tools[id];
    tools[id] = tool({
      description: c.description?.[turn.lang] ?? id,
      inputSchema: e.inputSchema,
      outputSchema: e.outputSchema,
      execute: async (input: Record<string, unknown>, { toolCallId }: { toolCallId: string }) => {
        const call = callFor(store, turn, toolCallId, id, 'model', turn.step);
        const r = renderComponent({ bot, store, secret: deps.secrets.token, turn, componentId: c.id, modelInput: input, toolCall: { id: call.id, sdkId: toolCallId } });
        record(toolCallId, id, input, r.output);
        if (r.ok) { turn.parts.set(toolCallId, r.part); turn.components.push(r.payload); }
        return r.output;
      },
    } as never);
  }
  return tools;
}
