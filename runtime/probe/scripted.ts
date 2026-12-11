import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

export type Step = {
  text?: string;
  toolCalls?: { tool: string; input: unknown }[];
  finish: 'stop' | 'tool-calls';
};

export class ScriptExhausted extends Error {
  override name = 'ScriptExhausted';
}

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

export function stepToChunks(step: Step, n: number): any[] {
  const chunks: any[] = [{ type: 'stream-start', warnings: [] }];
  if (step.text !== undefined && step.text !== '') {
    chunks.push(
      { type: 'text-start', id: `t${n}` },
      { type: 'text-delta', id: `t${n}`, delta: step.text },
      { type: 'text-end', id: `t${n}` },
    );
  }
  (step.toolCalls ?? []).forEach((c, i) => {
    chunks.push({
      type: 'tool-call',
      toolCallId: `call-${n}-${i}`,
      toolName: c.tool,
      input: JSON.stringify(c.input),
    });
  });
  chunks.push({ type: 'finish', finishReason: { unified: step.finish, raw: undefined }, usage });
  return chunks;
}

/** MockLanguageModelV4 whose doStream is a function over a cursor (never an array). */
export function scriptedModel(steps: Step[]) {
  let cursor = 0;
  const model = new MockLanguageModelV4({
    doStream: async () => {
      const step = steps[cursor];
      if (!step) throw new ScriptExhausted(`script exhausted at call ${cursor + 1}`);
      const chunks = stepToChunks(step, cursor);
      cursor += 1;
      return {
        stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }),
      };
    },
  });
  return { model, consumed: () => cursor };
}
