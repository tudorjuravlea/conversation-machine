// Free-voice nodes without a component (PLAN step 34; SPEC 16.4, 1.4.0): one model step with no tools, the text held
// until it passes the node checks; on a failure the node's approved line shows instead, the turn stays `route: model`
// and records `fallback: "approved"`. Run on a variant of this app's bot whose first approved `ask` node without a
// component, and a `say` node, are made free (voice changes no tool or schema, so the generated tools still fit).
import { describe, it, expect } from 'vitest';
import { isLegacyVoice, nodeAt } from '@engine/policy.mjs';
import { contentText } from '@engine/facts.mjs';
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

// The first ask node without a component that the driver reaches.
const target = (lock.flows as Flow[]).flatMap((f) => f.nodes.filter((n) => n.kind === 'ask' && !n.component).map((n) => `${f.id}/${n.id}`))
  .find((st) => Boolean(driveTo(lock, st, lang)));

function variant(): typeof appBot {
  const b = structuredClone(bundle) as unknown as Bundle;
  const [f, n] = target!.split('/');
  const node = (b.lock.flows as Flow[]).find((x) => x.id === f)!.nodes.find((x) => x.id === n)!;
  node.voice = 'free';
  return makeBot({ bundle: b, manifest, lockTools: lockTools as unknown as Record<string, ToolEntry>, showTools: showTools as unknown as Record<string, ToolEntry> });
}

type Turn = { role: string; route?: string; text?: string; contentKeys?: string[]; fallback?: string; steps?: { activeTools: string[]; toolChoice: string }[]; state?: string };

async function land(text: string) {
  const bot = variant();
  const path = driveTo(bot.lock, target!, lang)!;
  const last = path[path.length - 1];
  const exchanges = [...path.slice(0, -1), { ...last, model: [...(last.model ?? []), { text, finish: 'stop' as const }] }];
  const rec = await runScenario({ bot, seed: seed as never, scenario: scenario('free-node', exchanges, { language: lang }) });
  const turns = (rec.transcript as { turns: Turn[] }).turns;
  const turn = [...turns].reverse().find((t) => t.role === 'assistant')!;
  return { bot, rec, turn, line: contentText(bot.lock, nodeAt(bot.lock, target!)!.node.content_ref, lang) as string };
}

describe.skipIf(isLegacyVoice(lock) || !target)('free-voice node without a component', () => {
  it('a text that passes the node checks shows, in one tool-less step', async () => {
    const { turn, rec } = await land('Which first name would you like on it?');
    expect(turn.route).toBe('model');
    expect(turn.fallback).toBeUndefined();
    expect(turn.text).toBe('Which first name would you like on it?');
    expect(turn.steps).toEqual([{ activeTools: [], toolChoice: 'none', text_span: [0, turn.text.length] }]);
    expect(rec.modelCalls.at(-1)).toMatchObject({ tools: [], toolChoice: 'none' });
    expect(rec.modelCalls.at(-1)!.prompt).toContain('Say this in your own words');
  });

  it('two questions fall back to the approved line', async () => {
    const { turn, line } = await land('What is your first name? And your surname?');
    expect(turn).toMatchObject({ route: 'model', fallback: 'approved', text: line });
    expect(turn.contentKeys).toContain(nodeAt(lock, target!)!.node.content_ref);
  });

  it('an unlicensed figure falls back to the approved line, and the figure never shows', async () => {
    const { turn, line, rec } = await land('It costs 99 EUR. What is your first name?');
    expect(turn).toMatchObject({ route: 'model', fallback: 'approved', text: line });
    expect(JSON.stringify(rec.messages)).not.toContain('99 EUR');
  });

  it('a completion claim or a link falls back too', async () => {
    for (const text of ['Your booking is confirmed. What is your first name?', 'See https://unlisted.example.net. What is your first name?']) {
      const { turn, line } = await land(text);
      expect(turn, text).toMatchObject({ fallback: 'approved', text: line });
    }
  });
});
