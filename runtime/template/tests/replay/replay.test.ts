// replay.test.ts — the entry `cm replay` spawns (SPEC 17.4: `vitest run` inside app/ is the only spawn a gate makes).
// It reads the plan `cm replay` wrote (CM_REPLAY_PLAN: { runs: [{ id, scenario, seed }] }), plays every scenario
// through runner.ts against this app's bot, and writes one run record per scenario to CM_REPLAY_OUT. It judges
// nothing: scripts/lib/g4.mjs does. Without a plan (a plain `npx vitest run`), it plays nothing.
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { appBot } from '@/lib/app-bot';
import { runScenario, type Scenario } from './runner';
import type { Seed } from '@/agent/data';

const planPath = process.env.CM_REPLAY_PLAN;
const out = process.env.CM_REPLAY_OUT;

it.runIf(Boolean(planPath && out))('plays the planned scenarios and writes their run records', async () => {
  const plan = JSON.parse(readFileSync(planPath!, 'utf8')) as { runs: { id: string; scenario: Scenario; seed: Seed }[] };
  mkdirSync(out!, { recursive: true });
  for (const r of plan.runs) {
    let record: unknown;
    try {
      const { store: _store, ...rec } = await runScenario({ bot: appBot, scenario: r.scenario, seed: r.seed });
      record = rec;
    } catch (e) {
      record = { id: r.id, crashed: String((e as Error)?.name ?? 'Error') };
    }
    writeFileSync(join(out!, `${r.id}.run.json`), `${JSON.stringify(record, null, 2)}\n`);
  }
}, 600000);
