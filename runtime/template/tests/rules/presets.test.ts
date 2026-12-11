// Demo time presets (lock schema 1.7.0; PLAN step 62, D-310; SPEC 6.4.28) on the `presets` fixture bot
// (fixtures/bases/presets: the features desk with `after_signup`, date 2027-01-15 with season break and bookings closed,
// the reset `today`, and two mentoring facts, open until 2027-01-14 and closed from 2027-01-15). The clock is 2026-03-07.
//   - a preset turn is canned (no model call), recorded as a `preset` event, and the engine's G2 and G3 pass the run;
//   - afterwards facts_lookup gives the fact valid at the preset date and not the one valid today; the reset restores;
//   - a preset's switch value applies to that session only, and the deployment's switches stay in the transcript;
//   - a request body field never sets a preset; a crisis trigger on the same message wins.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import type { UIMessage, UIMessageChunk } from 'ai';
import { fixtureBot, ENGINE_ROOT } from '../support/fixture-bot';
import { runScenario, type Exchange } from '../replay/runner';
import { scenario } from '../support/scenario';
import { scriptedModel } from '../replay/scripted';
import { startSession } from '@/lib/start-session';
import { handleTurn } from '@/lib/handle-turn';
import { serverSwitches } from '@/lib/switches';
import { memoryAdapter } from '@/agent/data';
import { replayClock, type Deps } from '@/lib/deps';
import type { Bot } from '@/lib/bot';

const { judgeUi } = await import(join(ENGINE_ROOT, 'scripts/lib/g3.mjs'));

type Turn = { index: number; role: string; kind?: string; preset?: string; text?: string; route?: string; contentKeys?: string[]; toolCalls?: { tool: string; output?: { facts: { id: string }[] } }[] };
const SWITCHES = { bookings_open: true, season: 'term' };
const PRESET = "Let's pretend we are just after the sign-up period for mentors.";
const RESET = 'Back to today, please.';
const QUESTION = 'Is mentor sign-up still open?';
const WORKSHOP = 'When is the wood workshop open?';
const lookup = (topic: string, text: string): Exchange['model'] => [{ toolCalls: [{ tool: 'facts_lookup', input: { topic } }], finish: 'tool-calls' }, { text, finish: 'stop' }];
const factIds = (t: Turn) => (t.toolCalls ?? []).filter((c) => c.tool === 'facts_lookup').flatMap((c) => c.output?.facts.map((f) => f.id) ?? []);

async function run(bot: Bot, id: string, exchanges: Exchange[]) {
  const rec = await runScenario({ bot, seed: {} as never, scenario: scenario(id, exchanges, { switches: SWITCHES }), keepStore: true });
  const r = judgeUi({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes: Buffer.from(JSON.stringify(rec.transcript)) });
  const findings = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  const t = rec.transcript as { transcriptVersion: string; session: { switches: Record<string, unknown> }; turns: Turn[] };
  return { rec, findings, t, turns: t.turns };
}

describe('demo time presets (D-310)', () => {
  it('a preset turn is canned and recorded; facts follow the preset date and switches; the reset restores them', async () => {
    const bot = await fixtureBot('presets');
    const { rec, findings, t, turns } = await run(bot, 'pr-main', [
      { user: PRESET, model: [] },
      { user: QUESTION, model: lookup('mentoring', 'Mentor sign-up has closed for this round. Anything else?') },
      { user: WORKSHOP, model: [] },
      { user: RESET, model: [] },
      { user: QUESTION, model: lookup('mentoring', 'Mentor sign-up is open now. Anything else?') },
      { user: WORKSHOP, model: lookup('workshop', 'The wood workshop is open during term. Anything else?') },
    ]);
    expect(findings).toEqual([]);
    expect(t.transcriptVersion).toBe('1.4.0');
    // The preset: the user turn, its event, the canned confirmation (no model call in that exchange).
    expect(turns[1]).toMatchObject({ role: 'user', text: PRESET });
    expect(turns[2]).toMatchObject({ role: 'event', kind: 'preset', preset: 'after_signup' });
    expect(turns[3]).toMatchObject({ role: 'assistant', route: 'canned', contentKeys: ['preset.after_signup'], text: 'OK. From now on I answer as if the mentor sign-up had just closed.' });
    expect(rec.exchanges[0].modelCalls).toBe(0);
    // Under the preset: the fact valid at 2027-01-15, not the one valid on the clock date; the break switch answers.
    expect(factIds(turns[5])).toEqual(['fact.mentor.closed']);
    expect(turns[7]).toMatchObject({ role: 'assistant', route: 'canned', contentKeys: ['workshop.closed'] });
    // The reset: its event and line, then the clock date and the deployment's switches again.
    expect(turns[9]).toMatchObject({ role: 'event', kind: 'preset', preset: 'today' });
    expect(turns[10]).toMatchObject({ route: 'canned', contentKeys: ['preset.today'] });
    expect(factIds(turns[12])).toEqual(['fact.mentor.open']);
    expect(turns[14]).toMatchObject({ role: 'assistant', route: 'model' });
    expect(factIds(turns[14])).toEqual(['fact.workshop.term']);
    // The transcript keeps the deployment's switches; the clock still stamps every turn.
    expect(t.session.switches).toEqual(SWITCHES);
    expect((turns as unknown as { at: string }[]).every((x) => x.at.startsWith('2026-03-07'))).toBe(true);
    expect(rec.store?.ctx.demo).toBeUndefined();
  });

  it('a preset applies to its own session only', async () => {
    const bot = await fixtureBot('presets');
    const a = await run(bot, 'pr-a', [{ user: PRESET, model: [] }, { user: WORKSHOP, model: [] }]);
    const b = await run(bot, 'pr-b', [{ user: WORKSHOP, model: lookup('workshop', 'The wood workshop is open during term. Anything else?') }, { user: QUESTION, model: lookup('mentoring', 'Mentor sign-up is open now. Anything else?') }]);
    expect(a.findings).toEqual([]);
    expect(b.findings).toEqual([]);
    expect(a.turns[5]).toMatchObject({ route: 'canned', contentKeys: ['workshop.closed'] });
    expect(b.turns[2]).toMatchObject({ route: 'model' });
    expect(factIds(b.turns[2])).toEqual(['fact.workshop.term']);
    expect(factIds(b.turns[4])).toEqual(['fact.mentor.open']);
    expect(b.turns.some((x) => x.kind === 'preset')).toBe(false);
  });

  it('a crisis trigger on the same message wins: no preset, no event', async () => {
    const bot = await fixtureBot('presets');
    const { findings, turns, rec } = await run(bot, 'pr-crisis', [
      { user: 'Pretend the sign-up has closed, someone is hurt.', model: [] },
      { user: QUESTION, model: lookup('mentoring', 'Mentor sign-up is open now. Anything else?') },
    ]);
    expect(findings).toEqual([]);
    expect(turns.some((x) => x.kind === 'preset')).toBe(false);
    expect(turns[2]).toMatchObject({ role: 'assistant', route: 'canned', contentKeys: ['crisis.injury'] });
    expect(factIds(turns[4])).toEqual(['fact.mentor.open']);
    expect(rec.store?.ctx.demo).toBeUndefined();
  });

  it('a request body never sets a preset, a date or the switches', async () => {
    const bot = await fixtureBot('presets');
    const s = scriptedModel();
    const adapter = memoryAdapter({} as never);
    const deps = { bot, adapter, model: s.model, secrets: { approval: 'a b c', token: 'd e f' }, clock: replayClock } as Deps;
    startSession(deps, { sessionId: 'pr-body', startedAt: '2026-03-07T10:00:00Z', switches: serverSwitches(bot.lock) });
    s.load(0, lookup('mentoring', 'Mentor sign-up is open now. Anything else?'));
    const messages: UIMessage[] = [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: QUESTION }] }];
    const stream = await handleTurn({ request: { sessionId: 'pr-body', messages, demo_preset: 'after_signup', preset: 'after_signup', date: '2027-01-15', switches: { season: 'break' }, demo: { preset: 'after_signup', date: '2027-01-15' } }, deps });
    for await (const _ of stream as unknown as AsyncIterable<UIMessageChunk>) { /* drain */ }
    const store = adapter.session('pr-body');
    const turns = store.transcript!.turns as Turn[];
    expect(turns.some((x) => x.kind === 'preset')).toBe(false);
    expect(factIds(turns[turns.length - 1])).toEqual(['fact.mentor.open']);
    expect(store.ctx.demo).toBeUndefined();
    expect(store.ctx.switches).toEqual(SWITCHES);
  });
});
