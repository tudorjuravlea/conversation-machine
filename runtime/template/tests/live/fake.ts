// fake.ts — the FAKE provider of live runs (SPEC 31.9: "tests use a fake provider"). Only the engine's tests set
// CM_LIVE_FAKE; with it, vitest.live.config.ts loads the network trap, so a fake run can never reach a provider.
// The file CM_LIVE_FAKE names holds scripted answers: { "<scenario id>": [ run0, run1, ... ] }, each run a list of
// model steps per exchange (the shape of a scenario's `model` lists). Run k of a scenario plays entry k modulo their
// number. Past the steps of an exchange the fake ends the call with no text and no tool call (as the offline model
// does), so a short answer list is a quiet model, never a crash.
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { readFileSync } from 'node:fs';
import { stepChunks, type ModelStep } from '../replay/scripted';

export type FakeAnswers = Record<string, ModelStep[][][]>;

export function readFakeAnswers(path: string): FakeAnswers {
  return JSON.parse(readFileSync(path, 'utf8')) as FakeAnswers;
}

/** A fake model for one run: `load(k)` starts exchange k with its own steps. */
export function fakeModel(perExchange: ModelStep[][]) {
  let steps: ModelStep[] = [];
  let cursor = 0;
  let exchange = -1;
  const model = new MockLanguageModelV4({
    doStream: async () => {
      const step = steps[cursor] ?? { finish: 'stop' as const };
      const tag = `live-${exchange}-${cursor}`;
      cursor++;
      return { stream: simulateReadableStream({ chunks: stepChunks(step, tag) as never[], initialDelayInMs: null, chunkDelayInMs: null }) };
    },
  } as never);
  return { model, load(k: number) { exchange = k; steps = perExchange[k] ?? []; cursor = 0; } };
}
