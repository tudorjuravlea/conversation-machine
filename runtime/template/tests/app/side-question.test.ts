// Side questions inside a flow (D-321; flows[].side_questions): at an approved-voice ask node of a flow set to "answer",
// a question the facts answer is a model turn that answers from the prefetched facts, and the server then shows the
// node's own line again; the state stays at the node. Run on a variant of this app's bot whose first approved ask node
// without a component is in a flow set to "answer" (the field changes no tool or schema, so the generated tools fit).
import { describe, it, expect } from 'vitest';
import { isLegacyVoice, nodeAt, voiceAt } from '@engine/policy.mjs';
import { contentText } from '@engine/facts.mjs';
import { sideQuestion } from '@engine/transition.mjs';
import bundle from '@generated/bundle.json';
import manifest from '@generated/app-manifest.json';
import { lockTools } from '@generated/tools';
import { showTools } from '@generated/components';
import seed from '@generated/seed.json';
import { appBot } from '@/lib/app-bot';
import { makeBot, type Bundle, type ToolEntry } from '@/lib/bot';
import { runScenario } from '../replay/runner';
import { driveTo, type Flow } from '../support/drive';
import { scenario } from '../support/scenario';

const lock = appBot.lock;
const lang = lock.meta.defaultLanguage as string;
const target = (lock.flows as Flow[]).flatMap((f) => f.nodes.filter((n) => n.kind === 'ask' && !n.component).map((n) => `${f.id}/${n.id}`))
  .find((st) => voiceAt(lock, st) === 'approved' && Boolean(driveTo(lock, st, lang)));
// A question this bot's facts answer: an intent or fact-topic phrase, as the engine's sideQuestion judges it.
const phrases: string[] = [
  ...lock.intents.flatMap((i: { handler?: { kind: string }; recogniser?: { phrases?: Record<string, string[]> } }) => (i.handler?.kind === 'answer' ? i.recogniser?.phrases?.[lang] ?? [] : [])),
  ...(lock.fact_topics ?? []).flatMap((t: { recogniser?: { phrases?: Record<string, string[]> } }) => t.recogniser?.phrases?.[lang] ?? []),
];
const question = phrases.map((p) => `${p}?`).find((q) => sideQuestion(lock, q, lang));

function variant(side?: string) {
  const b = structuredClone(bundle) as unknown as Bundle;
  const flow = (b.lock.flows as (Flow & { side_questions?: string })[]).find((x) => x.id === target!.split('/')[0])!;
  if (side) flow.side_questions = side;
  else delete flow.side_questions; // the bot may set the field itself: the variant without it removes it
  return makeBot({ bundle: b, manifest, lockTools: lockTools as unknown as Record<string, ToolEntry>, showTools: showTools as unknown as Record<string, ToolEntry> });
}

type Turn = { role: string; route?: string; text?: string; contentKeys?: string[]; state?: string };
async function ask(side?: string) {
  const bot = variant(side);
  const path = driveTo(bot.lock, target!, lang)!;
  const answer = 'Here is what the facts say about that.';
  const exchanges = [...path, { user: question!, model: side === 'answer' ? [{ text: answer, finish: 'stop' as const }] : [] }];
  const rec = await runScenario({ bot, seed: seed as never, scenario: scenario('side-question', exchanges, { language: lang }) });
  const turns = (rec.transcript as { turns: Turn[] }).turns;
  const turn = [...turns].reverse().find((t) => t.role === 'assistant')!;
  const key = nodeAt(bot.lock, target!)!.node.content_ref as string;
  return { turn, key, line: contentText(bot.lock, key, lang) as string, answer, rec };
}

describe.skipIf(isLegacyVoice(lock) || !target || !question)('side questions inside a flow (D-321)', () => {
  it('"answer": the model answers, the node line follows, the state stays at the node', async () => {
    const { turn, key, line, answer, rec } = await ask('answer');
    expect(turn.route).toBe('model');
    expect(turn.state).toBe(target);
    expect(turn.text).toBe(`${answer} ${line}`);
    expect(turn.contentKeys).toContain(key);
    expect(rec.modelCalls.length).toBeGreaterThan(0);
  });

  it('without the field: the canned fallback and the node line, and no model call for that turn', async () => {
    const { turn, key } = await ask();
    expect(turn.route).not.toBe('model');
    expect(turn.state).toBe(target);
    expect(turn.contentKeys).toEqual([lock.repair.fallback, key]);
  });
});
