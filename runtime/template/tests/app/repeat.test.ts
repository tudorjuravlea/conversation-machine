// The repeat window (D-327; components[].repeat; SPEC 6.4.19, 14.6, 16.3 step 5; CM-UI-024): the show approval learns the
// session's model shows from the server's transcript and denies a show inside the window with tool_recently_shown. The model
// gets the denial as data and the turn still answers; the denied call is recorded output-denied. A "turn" is a user turn:
// shown at user turn n, denied at n .. n + window, allowed again at n + window + 1. Run on a variant of this app's bot whose
// first record-fed card allowed in `free` (the community card where there is one) declares a repeat window (the field changes
// no tool or schema, so the generated tools fit).
import { describe, it, expect } from 'vitest';
import type { UIMessageChunk } from 'ai';
import bundle from '@generated/bundle.json';
import manifest from '@generated/app-manifest.json';
import { lockTools } from '@generated/tools';
import { showTools } from '@generated/components';
import seed from '@generated/seed.json';
import { appBot } from '@/lib/app-bot';
import { makeBot, type Bundle, type ToolEntry } from '@/lib/bot';
import { handleTurn } from '@/lib/handle-turn';
import { runScenario } from '../replay/runner';
import { scriptedModel } from '../replay/scripted';
import { scenario } from '../support/scenario';
import { testDeps, session, userMsg } from './helpers';

type Comp = { id: string; kind: string; records?: string[]; allowed_states: string[]; props: Record<string, { source: string }> };
type Call = { by: string; tool: string; status: string; refusal?: { code: string }; output?: { shown?: boolean } };
type Turn = { role: string; route?: string; text?: string; toolCalls?: Call[]; components?: { component: string }[] };
const lang = appBot.lock.meta.defaultLanguage as string;
const cards = (appBot.lock.components as Comp[]).filter((c) => c.records?.length && c.allowed_states.includes('free') && !['calendar_card', 'cover_carousel'].includes(c.kind));
const card = cards.find((c) => c.kind === 'community_card') ?? cards[0];

function variant(repeat: unknown, id = card.id) {
  const b = structuredClone(bundle) as unknown as Bundle;
  (b.lock.components as (Comp & { repeat?: unknown })[]).find((c) => c.id === id)!.repeat = repeat;
  return makeBot({ bundle: b, manifest, lockTools: lockTools as unknown as Record<string, ToolEntry>, showTools: showTools as unknown as Record<string, ToolEntry> });
}
const show = [
  { toolCalls: [{ tool: `show_${card?.id}`, input: { selected: card?.records?.[0], ...(card?.props.lead ? { lead: 'Here it is.' } : {}) } }], finish: 'tool-calls' as const },
  { text: 'Is there anything else I can help with?', finish: 'stop' as const },
];
const ask = { user: 'Tell me more.', model: show };
const none = { user: 'Tell me more.', model: [{ text: 'Is there anything else I can help with?', finish: 'stop' as const }] };
async function run(repeat: unknown, exchanges: (typeof ask)[]) {
  const rec = await runScenario({ bot: variant(repeat), seed: seed as never, scenario: scenario('repeat', exchanges, { language: lang }) });
  const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant').slice(1);
  const showOf = (t: Turn) => t.toolCalls?.find((c) => c.by === 'model' && c.tool === `show_${card.id}`);
  return { rec, turns, outcome: turns.map((t) => (showOf(t) ? (showOf(t)!.status === 'output-denied' ? `denied:${showOf(t)!.refusal?.code}` : 'shown') : 'none')) };
}

describe.skipIf(!card)('the repeat window at the show approval (D-327)', () => {
  it('window 1: shown at turn 1, denied at turn 2 with tool_recently_shown (the turn still answers), allowed at turn 3', async () => {
    const { turns, outcome } = await run({ not_within_turns: 1 }, [ask, ask, ask]);
    expect(outcome).toEqual(['shown', 'denied:tool_recently_shown', 'shown']);
    // The denied turn answers: the model's text after the denial is the turn's text, and no card is on it.
    expect(turns[1].text).toContain('anything else');
    expect(turns[1].components ?? []).toEqual([]);
    expect(turns[1].toolCalls!.find((c) => c.tool === `show_${card.id}`)).toMatchObject({ by: 'model', status: 'output-denied', refusal: { code: 'tool_recently_shown' } });
    expect(turns[0].components!.map((c) => c.component)).toEqual([card.id]);
    expect(turns[2].components!.map((c) => c.component)).toEqual([card.id]);
  });

  it('window 2: denied at turns 2 and 3, allowed at turn 4 (n + window + 1); a denied call does not extend the window', async () => {
    const { outcome } = await run({ not_within_turns: 2 }, [ask, ask, ask, ask]);
    expect(outcome).toEqual(['shown', 'denied:tool_recently_shown', 'denied:tool_recently_shown', 'shown']);
  });

  it('once_per session: shown once, denied on every later turn', async () => {
    const { outcome } = await run({ once_per: 'session' }, [ask, none, ask, ask, ask]);
    expect(outcome).toEqual(['shown', 'none', 'denied:tool_recently_shown', 'denied:tool_recently_shown', 'denied:tool_recently_shown']);
  });

  it('without `repeat` the same card is shown on every turn', async () => {
    const { outcome } = await run(undefined, [ask, ask, ask]);
    expect(outcome).toEqual(['shown', 'shown', 'shown']);
  });

  it('two shows of the card in one turn: the second is denied (distance 0 is inside every window)', async () => {
    const twice = { user: 'Tell me more.', model: [{ toolCalls: [show[0].toolCalls[0], show[0].toolCalls[0]], finish: 'tool-calls' as const }, show[1]] };
    const { turns } = await run({ not_within_turns: 1 }, [twice]);
    const calls = turns[0].toolCalls!.filter((c) => c.tool === `show_${card.id}`);
    expect(calls.map((c) => c.status)).toEqual(['output-available', 'output-denied']);
    expect(calls[1].refusal).toEqual({ code: 'tool_recently_shown' });
  });

  it('the log is the server transcript: a client that lost its history (a reload) is still denied', async () => {
    const scripted = scriptedModel();
    const deps = testDeps({ model: scripted.model as never, bot: variant({ not_within_turns: 1 }) });
    const s = session(deps);
    const drain = async (st: ReadableStream<UIMessageChunk>) => { for await (const _ of st as unknown as AsyncIterable<UIMessageChunk>) void _; };
    scripted.load(0, show);
    await drain(await handleTurn({ request: { sessionId: s.id, messages: [s.message, userMsg('u1', 'Tell me more.')] }, deps }));
    scripted.load(1, show);
    // The second request carries no earlier turns at all: only the new user message.
    await drain(await handleTurn({ request: { sessionId: s.id, messages: [userMsg('u2', 'Tell me more.')] }, deps }));
    const turns = s.store.transcript!.turns.filter((t) => t.role === 'assistant');
    const callOf = (t: Turn) => (t as unknown as Turn).toolCalls!.find((c) => c.tool === `show_${card.id}`)!;
    expect(callOf(turns.at(-2) as never).status).toBe('output-available');
    expect(callOf(turns.at(-1) as never)).toMatchObject({ status: 'output-denied', refusal: { code: 'tool_recently_shown' } });
  });

  it('a denied show is not dropped from the tools: a retry in a later step is denied again, and the turn still answers (E68-07)', async () => {
    const again = { user: 'Tell me more.', model: [show[0], show[0], show[1]] };
    const { turns } = await run({ once_per: 'session' }, [ask, again]);
    const calls = turns[1].toolCalls!.filter((c) => c.tool === `show_${card.id}`);
    expect(calls.map((c) => c.status)).toEqual(['output-denied', 'output-denied']);
    expect(turns[1].text).toContain('anything else');
  });
});

// Forced calls (E68-01): a hand-off card the offer-handoff trigger forces at step 0 is the lock's decision, so a window on it
// neither denies the second offer nor counts the first; the model's own (unforced) show of it is still judged.
const handoff = (appBot.lock.components as Comp[]).find((c) => c.kind === 'handoff_card' && c.allowed_states.includes('free'));
const trigger = appBot.lock.escalation.triggers.find((t: { kind: string; recogniser?: unknown }) => t.kind === 'user-request' && t.recogniser);
const person = trigger?.recogniser.corpus.must_match[lang][0] as string;
const handoffShow = (summary: string) => [{ toolCalls: [{ tool: `show_${handoff?.id}`, input: { reason: trigger?.id, summary } }], finish: 'tool-calls' as const }, { text: '', finish: 'stop' as const }];
describe.skipIf(!handoff || !trigger)('the repeat window and a forced hand-off card (E68-01)', () => {
  it('asked twice: both forced shows pass, are not counted, and the transcript has no denial', async () => {
    const rec = await runScenario({ bot: variant({ once_per: 'session' }, handoff!.id), seed: seed as never, scenario: scenario('repeat-forced', [
      { user: person, model: handoffShow('The person would like to talk to someone.') },
      { user: 'Tell me more.', model: [{ text: 'Is there anything else I can help with?', finish: 'stop' as const }] },
      { user: person, model: handoffShow('The person would like to talk to someone.') },
    ], { language: lang }) });
    const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant').slice(1);
    for (const i of [0, 2]) {
      expect(turns[i].toolCalls!.find((c) => c.tool === `show_${handoff!.id}`), `turn ${i}`).toMatchObject({ by: 'model', status: 'output-available' });
      expect(turns[i].components!.map((c) => c.component)).toContain(handoff!.id);
    }
    expect(JSON.stringify(turns)).not.toContain('tool_recently_shown');
  });

  it('the model\'s own show opens a window, but a forced offer after it still passes (the approval exempts step 0)', async () => {
    const rec = await runScenario({ bot: variant({ once_per: 'session' }, handoff!.id), seed: seed as never, scenario: scenario('repeat-own-then-forced', [
      { user: 'Tell me more.', model: handoffShow('The person would like to talk to someone.') },
      { user: person, model: handoffShow('The person would like to talk to someone.') },
    ], { language: lang }) });
    const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant').slice(1);
    expect(turns[0].toolCalls!.find((c) => c.tool === `show_${handoff!.id}`)).toMatchObject({ status: 'output-available' });
    expect(turns[1].toolCalls!.find((c) => c.tool === `show_${handoff!.id}`)).toMatchObject({ status: 'output-available' });
  });

  it('a forced show does not open a window for the model\'s own later show of the card', async () => {
    const rec = await runScenario({ bot: variant({ once_per: 'session' }, handoff!.id), seed: seed as never, scenario: scenario('repeat-forced-then-own', [
      { user: person, model: handoffShow('The person would like to talk to someone.') },
      { user: 'Tell me more.', model: handoffShow('The person would like to talk to someone.') },
    ], { language: lang }) });
    const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant').slice(1);
    expect(turns[1].toolCalls!.find((c) => c.tool === `show_${handoff!.id}`)).toMatchObject({ status: 'output-available' });
  });

  it('a rejected show (shown: false) does not open a window: the retry in the same turn is approved and shown (E68-04)', async () => {
    const bad = handoffShow('<b>The person</b> would like to talk to someone.')[0];
    const good = handoffShow('The person would like to talk to someone.')[0];
    const rec = await runScenario({ bot: variant({ once_per: 'session' }, handoff!.id), seed: seed as never, scenario: scenario('repeat-retry', [
      { user: 'Tell me more.', model: [bad, good, { text: 'Is there anything else I can help with?', finish: 'stop' as const }] },
    ], { language: lang }) });
    const t = (rec.transcript as { turns: Turn[] }).turns.filter((x) => x.role === 'assistant')[1];
    const calls = t.toolCalls!.filter((c) => c.tool === `show_${handoff!.id}`);
    expect(calls.map((c) => [c.status, c.output?.shown])).toEqual([['output-available', false], ['output-available', true]]);
  });
});
