// offline-model.ts — the model the app uses when no model is configured (CM_MODEL unset): every call ends at once
// with no text and no tool call. Approved and flow turns need no model at all; a forced turn falls back to its node's
// approved line with the component rendered by the server (SPEC 16.4); an open question gets no model text. It lets the
// preview run the whole booking path offline, and it can never make a provider call.
import type { LanguageModel } from 'ai';

const usage = { inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 0, text: 0, reasoning: undefined } };

export function offlineModel(): LanguageModel {
  const finish = () => new ReadableStream({
    start(c) {
      c.enqueue({ type: 'stream-start', warnings: [] });
      c.enqueue({ type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage });
      c.close();
    },
  });
  return {
    specificationVersion: 'v4',
    provider: 'offline',
    modelId: 'offline',
    supportedUrls: {},
    doGenerate: async () => { throw new Error('offline model: generate is not used'); },
    doStream: async () => ({ stream: finish() }),
  } as unknown as LanguageModel;
}
