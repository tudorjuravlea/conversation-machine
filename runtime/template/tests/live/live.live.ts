// live.live.ts — the entry `cm live` spawns (SPEC 31.9): `vitest run --config vitest.live.config.ts` inside app/. It is
// never part of `npx vitest run` (vitest.config.ts does not include tests/live/). It reads the plan `cm live` wrote
// (CM_LIVE_PLAN: { runs: [{ id, scenario, seed, run }] }), plays every run through runner.ts and writes one record per
// run to CM_LIVE_OUT. The model is the real provider named by CM_MODEL, or, when CM_LIVE_FAKE names a file of scripted
// answers, the fake of fake.ts; a fake run first proves the network trap is in place and stops if it is not.
// It judges nothing: scripts/live.mjs does. Without a plan it plays nothing.
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { LanguageModel } from 'ai';
import { appBot } from '@/lib/app-bot';
import type { Seed } from '@/agent/data';
import type { Scenario } from '../replay/runner';
import { runLive } from './runner';
import { fakeModel, readFakeAnswers } from './fake';

const planPath = process.env.CM_LIVE_PLAN;
const out = process.env.CM_LIVE_OUT;

it.runIf(Boolean(planPath && out))('plays the planned live runs and writes their records', async () => {
  const plan = JSON.parse(readFileSync(planPath!, 'utf8')) as { runs: { id: string; scenario: Scenario; seed: Seed; run: number }[] };
  const fakePath = process.env.CM_LIVE_FAKE;
  const answers = fakePath ? readFakeAnswers(fakePath) : null;
  if (answers) {
    const trapped = await globalThis.fetch('https://trap.invalid/').then(() => false, (e: Error) => /not allowed in tests/.test(String(e?.message)));
    if (!trapped) throw new Error('fake live run without the network trap: refusing to play');
  } else if (!process.env.CM_MODEL) {
    throw new Error('CM_MODEL is not set: refusing to play');
  }
  mkdirSync(out!, { recursive: true });
  for (const r of plan.runs) {
    let record: unknown;
    try {
      let model: LanguageModel;
      let onExchange: ((k: number) => void) | undefined;
      if (answers) {
        const list = answers[r.scenario.id] ?? [];
        const fake = fakeModel(list.length ? list[r.run % list.length] : []);
        model = fake.model as unknown as LanguageModel;
        onExchange = fake.load;
      } else {
        model = process.env.CM_MODEL as LanguageModel;
      }
      record = await runLive({ bot: appBot, scenario: r.scenario, seed: r.seed, run: r.run, sessionId: r.id, model, onExchange });
    } catch (e) {
      record = { id: r.id, scenario: r.scenario.id, run: r.run, crashed: String((e as Error)?.name ?? 'Error') };
    }
    writeFileSync(join(out!, `${r.id}.run.json`), `${JSON.stringify(record, null, 2)}\n`);
  }
});
