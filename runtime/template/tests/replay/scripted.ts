// scripted.ts — the scripted mock model (SPEC 17.2 step 1): MockLanguageModelV4 from `ai/test` with a FUNCTION
// doStream (the array form is unsafe past its end: SDK probe a3) that keeps a cursor over the current exchange's model
// steps, turns the next step into stream parts and returns them through simulateReadableStream with both delays null.
// Past the end it throws the named ScriptExhausted. Every call is recorded with its tools, toolChoice and prompt.
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

export type ModelStep = { text?: string; toolCalls?: { tool: string; input: unknown }[]; finish: 'stop' | 'tool-calls' };
export class ScriptExhausted extends Error {
  override name = 'ScriptExhausted';
}
export type ModelCall = { exchange: number; tools: string[]; toolChoice: string; prompt: string };

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

export function stepChunks(step: ModelStep, tag: string): unknown[] {
  const chunks: unknown[] = [{ type: 'stream-start', warnings: [] }];
  if (step.text) chunks.push({ type: 'text-start', id: `t-${tag}` }, { type: 'text-delta', id: `t-${tag}`, delta: step.text }, { type: 'text-end', id: `t-${tag}` });
  (step.toolCalls ?? []).forEach((c, i) => chunks.push({ type: 'tool-call', toolCallId: `call-${tag}-${i}`, toolName: c.tool, input: JSON.stringify(c.input ?? {}) }));
  chunks.push({ type: 'finish', finishReason: { unified: step.finish, raw: undefined }, usage });
  return chunks;
}

export function scriptedModel() {
  let steps: ModelStep[] = [];
  let cursor = 0;
  let exchange = -1;
  let exhausted = 0;
  const calls: ModelCall[] = [];
  const model = new MockLanguageModelV4({
    doStream: async (options: { tools?: { name: string }[]; toolChoice?: { type: string; toolName?: string }; prompt: unknown }) => {
      calls.push({
        exchange,
        tools: (options.tools ?? []).map((t) => t.name).sort(),
        toolChoice: options.toolChoice?.type ?? 'auto',
        prompt: JSON.stringify(options.prompt),
      });
      const step = steps[cursor];
      if (!step) { exhausted++; throw new ScriptExhausted(`script exhausted at step ${cursor + 1} of exchange ${exchange}`); }
      const tag = `${exchange}-${cursor}`;
      cursor++;
      return { stream: simulateReadableStream({ chunks: stepChunks(step, tag) as never[], initialDelayInMs: null, chunkDelayInMs: null }) };
    },
  } as never);
  return {
    model,
    calls,
    /** Start an exchange with its own steps; returns what the previous one left. */
    load(n: number, next: ModelStep[]) { exchange = n; steps = next; cursor = 0; exhausted = 0; },
    consumed: () => cursor,
    exhausted: () => exhausted,
  };
}
