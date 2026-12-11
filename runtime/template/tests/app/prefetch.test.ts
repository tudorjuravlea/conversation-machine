// The facts prefetch (PLAN step 34; SPEC 11.2, 16.3 step 5): before every model turn of a lock that prefetches, the
// server selects the facts (selectFacts), records them first among the turn's calls as a `by: "server"` facts_lookup
// result with no step, and the mock model's step-0 messages hold exactly that call and its result. A turn whose message
// names no topic records an empty selection. Everything bot-specific is read from this app's lock.
import { describe, it, expect } from 'vitest';
import { isLegacyVoice } from '@engine/policy.mjs';
import { selectFacts } from '@engine/facts.mjs';
import { appBot } from '@/lib/app-bot';
import { runScenario } from '../replay/runner';
import { scenario } from '../support/scenario';
import seed from '@generated/seed.json';

const lock = appBot.lock;
const lang = lock.meta.defaultLanguage as string;
const topic = (lock.fact_topics ?? []).find((t: { recogniser?: { corpus?: { must_match?: Record<string, string[]> } } }) => t.recogniser?.corpus?.must_match?.[lang]?.length);
const ask = topic?.recogniser.corpus.must_match[lang][0] as string | undefined;
type Call = { tool: string; by: string; step?: number; input: { topics: string[] }; output: { facts: unknown[] } };
type Prompt = { role: string; content: { type: string; toolName?: string; toolCallId?: string; output?: { value?: unknown } }[] | string }[];

describe.skipIf(isLegacyVoice(lock) || !ask)('facts prefetch', () => {
  it('the server result is recorded first with no step, and the model gets exactly it before step 0', async () => {
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('pf-1', [{ user: ask!, model: [{ text: 'Here is what the desk says.', finish: 'stop' }] }], { language: lang }) });
    const t = rec.transcript as { turns: { role: string; route?: string; toolCalls?: Call[] }[] };
    const turn = t.turns.find((x) => x.role === 'assistant' && x.route === 'model')!;
    const server = turn.toolCalls!.filter((c) => c.by === 'server');
    expect(server.length).toBe(1);
    expect(turn.toolCalls![0]).toBe(server[0]);
    expect(server[0]).toMatchObject({ tool: 'facts_lookup', status: 'output-available' });
    expect(server[0].step).toBeUndefined();
    expect(server[0].input.topics).toContain(topic.id);
    const want = selectFacts(lock, { userText: ask!, state: 'free', previousTopics: [], language: lang, date: '2026-03-07', switches: (rec.transcript as { session: { switches: Record<string, unknown> } }).session.switches });
    expect(server[0].output).toEqual({ facts: want.facts });
    const prompt = JSON.parse(rec.modelCalls[0].prompt) as Prompt;
    const parts = prompt.flatMap((m) => (Array.isArray(m.content) ? m.content.map((c) => ({ role: m.role, ...c })) : []));
    const calls = parts.filter((p) => p.type === 'tool-call' && p.toolName === 'facts_lookup');
    const results = parts.filter((p) => p.type === 'tool-result' && p.toolName === 'facts_lookup');
    expect(calls.length).toBe(1);
    expect(results.length).toBe(1);
    expect(results[0].output?.value).toEqual(server[0].output);
    // The pair is the last thing before step 0: after the user's message.
    expect(prompt.at(-1)!.role).toBe('tool');
  });

  it('a message that names no topic records an empty selection, and the next turn does not chain carry-over', async () => {
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('pf-2', [
      { user: 'Hello there.', model: [{ text: 'Hello. What would you like to know?', finish: 'stop' }] },
    ], { language: lang }) });
    const t = rec.transcript as { turns: { role: string; route?: string; toolCalls?: Call[] }[] };
    const server = t.turns.flatMap((x) => (x.role === 'assistant' ? x.toolCalls ?? [] : [])).filter((c) => c.by === 'server');
    expect(server).toEqual([expect.objectContaining({ input: { topics: [], tags: [], truncated: false }, output: { facts: [] } })]);
  });
});
