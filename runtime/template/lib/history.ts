// history.ts — the request history check (SPEC 16.3 step 6), before any model call. A failure refuses the turn with
// `history_invalid` (one error chunk, no tool runs, no assistant turn written):
//   1. tool names: every part whose type starts with `tool-` names a tool of the bot's tool table; a `dynamic-tool`
//      part is refused outright (v1 has no dynamic tools); a role other than user or assistant is refused (E3-17). validateUIMessages does not do this for terminal parts
//      (SDK probe g4, g7);
//   2. schemas: the history passes validateUIMessages with the generated tools, so replayed tool inputs and outputs
//      are re-checked against the frozen schemas (CM-DERIVE-007 makes sure every tool has an output schema).
import { safeValidateUIMessages, tool, type UIMessage } from 'ai';
import { z } from 'zod';
import type { Bot } from './bot';

export function historyNamesOk(messages: UIMessage[], toolNames: Set<string>): boolean {
  for (const m of messages) {
    if (m.role !== 'user' && m.role !== 'assistant') return false;
    for (const p of m.parts ?? []) {
      const type = String((p as { type?: unknown }).type ?? '');
      if (type === 'dynamic-tool') return false;
      if (type.startsWith('tool-') && !toolNames.has(type.slice(5))) return false;
    }
  }
  return true;
}

/** The server sends every tool part with `input: {}` (E3-02), so `{}` is a valid input beside the tool's own schema. */
export function validationTools(bot: Bot) {
  return Object.fromEntries(Object.entries(bot.tools).map(([id, t]) => [id, tool({ description: id, inputSchema: z.union([z.object({}).strict(), t.inputSchema as z.ZodType]), outputSchema: t.outputSchema })]));
}

const uiData = z.object({ instanceId: z.string(), component: z.string() }).passthrough();

export async function historySchemasOk(bot: Bot, messages: UIMessage[]): Promise<boolean> {
  if (!messages.length) return true;
  const r = await safeValidateUIMessages({ messages, tools: validationTools(bot) as never, dataSchemas: { ui: uiData } as never });
  return r.success;
}

export async function checkHistory(bot: Bot, messages: UIMessage[]): Promise<boolean> {
  return historyNamesOk(messages, new Set(Object.keys(bot.tools))) && (await historySchemasOk(bot, messages));
}
