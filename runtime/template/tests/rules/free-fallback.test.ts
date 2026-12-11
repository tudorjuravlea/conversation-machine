// M5-EVAL E5-11 (step 37): the 16.4 path of a free-voice node without a component, on the schema 1.2.0 makerspace.
// No lock in the repository has such a node (the makerspace keeps its booking questions in approved voice, SPEC 22.1),
// so this test makes the booking's name question free in a copy of the fixture bot, runs a scripted model whose text
// fails the node checks through the real runtime, and judges the transcript the way verify does: G2 is clean, the
// coverage floor names the path and the run covers it, and a fallback turn with reworded text fires CM-GROUND-009 only.
import { describe, it, expect, beforeAll } from 'vitest';
import { judgeTranscript } from '@engine/g2.mjs';
import { floor } from '@engine/coverage.mjs';
import { judgeRun } from '@engine/g4.mjs';
import { contentText } from '@engine/facts.mjs';
import { fixtureBot, readJson } from '../support/fixture-bot';
import { runScenario, type RunRecord } from '../replay/runner';
import { scenario, SLOT_PICK } from '../support/scenario';
import type { Bot } from '@/lib/bot';

type Turn = { role: string; state: string; route?: string; text?: string; contentKeys?: string[]; fallback?: string };
const TARGET = 'book_induction/name';
let bot: Bot;
let rec: RunRecord;
let sc: ReturnType<typeof scenario>;
const g2 = (t: unknown) => judgeTranscript({ lock: bot.lock, lockHash: (t as { lockHash: string }).lockHash, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }).findings.filter((f: { level: string }) => f.level === 'ERROR');

beforeAll(async () => {
  bot = await fixtureBot('makerspace', (lock: { flows: { id: string; nodes: { id: string; voice?: string }[] }[] }) => {
    lock.flows.find((f) => f.id === 'book_induction')!.nodes.find((n) => n.id === 'name')!.voice = 'free';
  });
  sc = scenario('free-fallback', [
    { user: 'Can I book a safety induction?', model: SLOT_PICK },
    // Two questions: the node checks fail, the approved name question shows instead.
    { gesture: { component: 'slot_picker', action: 'select', payload: { id: '$first' } }, model: [{ text: 'What is your first name? And your surname?', finish: 'stop' }] },
  ], { switches: { bookings_open: true }, expect: { endState: TARGET, commits: [], refusals: [], neverSent: [] } });
  rec = await runScenario({ bot, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: sc });
});

describe('E5-11: a free-voice node without a component, replayed and judged', () => {
  it('the run falls back to the approved line, and G2 and G4 are clean', () => {
    const turns = (rec.transcript as { turns: Turn[] }).turns;
    const at = turns.filter((t) => t.role === 'assistant').at(-1)!;
    expect(at).toMatchObject({ state: TARGET, route: 'model', fallback: 'approved', text: contentText(bot.lock, 'book.ask_name', 'en') });
    expect(g2(rec.transcript)).toEqual([]);
    expect(judgeRun({ lock: bot.lock, scenario: sc, record: rec, file: 'x.json' })).toEqual([]);
  });

  it('the coverage floor asks for the path when the lock has such a node, and this run covers it', () => {
    const items = (l: unknown, runs: unknown[]) => floor(l, runs).uncovered.filter((x: { kind: string }) => x.kind === 'free_node');
    expect(items(bot.lock, [])).toEqual([{ kind: 'free_node', id: 'fallback' }]);
    expect(items(bot.lock, [{ scenario: { language: 'en' }, record: rec }])).toEqual([]);
  });

  it('a fallback turn whose text is reworded fires CM-GROUND-009 only', () => {
    const t = structuredClone(rec.transcript) as { turns: Turn[] };
    const at = t.turns.filter((x) => x.role === 'assistant').at(-1)!;
    at.text = 'What first name should we put on the booking?';
    expect([...new Set(g2(t).map((f: { rule: string }) => f.rule))]).toEqual(['CM-GROUND-009']);
  });
});
