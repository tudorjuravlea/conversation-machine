// The three pure pieces the SDK probe made necessary (PLAN step 14; SPEC 16.3 steps 5 to 7): the inactive-tool
// transform, the history name check and the onError code mapper.
import { describe, it, expect } from 'vitest';
import type { UIMessage, UIMessageChunk } from 'ai';
import { fixtureBot, readJson } from '../support/fixture-bot';
import { runScenario } from '../replay/runner';
import { scenario } from '../support/scenario';
import { turnTransform, type TurnRun } from '@/agent/transforms';
import { historyNamesOk } from '@/lib/history';
import { errorCode, onErrorFor, HistoryInvalid } from '@/lib/errors';
import { newSessionStore } from '@/agent/data';
import { handleTurn } from '@/lib/handle-turn';
import { startSession } from '@/lib/start-session';
import { memoryAdapter } from '@/agent/data';
import { replayClock, type Deps } from '@/lib/deps';

const seed = () => readJson('examples/makerspace/scenarios/seed/default.json') as never;
const SDK_TEXT = /unavailable tool|NoSuchTool|Available tools/i;

async function collect(stream: ReadableStream<UIMessageChunk>) {
  const out: UIMessageChunk[] = [];
  for await (const c of stream as unknown as AsyncIterable<UIMessageChunk>) out.push(c);
  return out;
}

describe('inactive-tool transform (16.3 step 5)', () => {
  it('turns a recorded tool-input-error chunk into tool_not_active and records output-error with the refusal', async () => {
    const bot = await fixtureBot('makerspace');
    const store = newSessionStore('s');
    store.transcript = { turns: [] } as never;
    store.ctx = { switches: {} };
    const turn: TurnRun = { index: 1, at: '2026-03-07T10:00:01Z', lang: 'en', state: 'free', calls: [], components: [], parts: new Map(), committed: new Set(), step: 0,
      steps: [{ activeTools: ['facts_lookup', 'show_start_options'], toolChoice: 'auto' }], texts: [], guard: [], contentKeys: [], forced: null, forcedShown: false, usedFallback: false, errors: [] };
    // Chunks as the SDK emitted them in the probe (d1) for a call to a tool outside activeTools.
    const recorded: UIMessageChunk[] = [
      { type: 'start', messageId: 'm-1' }, { type: 'start-step' },
      { type: 'tool-input-error', toolCallId: 'k1', toolName: 'show_booking_confirm', input: {}, errorText: "AI_NoSuchToolError: Model tried to call unavailable tool 'show_booking_confirm'. Available tools: facts_lookup, show_start_options." } as UIMessageChunk,
      { type: 'finish-step' }, { type: 'finish' },
    ];
    const src = new ReadableStream<UIMessageChunk>({ start(c) { recorded.forEach((x) => c.enqueue(x)); c.close(); } });
    const out = await collect(src.pipeThrough(turnTransform({ bot, store, turn, messageId: 'm-1', fallback: () => ({ text: '', contentKeys: [] }), append: null, pointers: { figure: 'f', link: 'l', claim: 'c' } })));
    const err = out.find((c) => c.type === 'tool-input-error') as { errorText: string };
    expect(err.errorText).toBe('tool_not_active');
    expect(JSON.stringify(out)).not.toMatch(SDK_TEXT);
    expect(turn.calls[0]).toMatchObject({ tool: 'show_booking_confirm', status: 'output-error', error: 'tool_not_active', refusal: { code: 'tool_not_active' } });
  });

  it('end to end: a model call in state free to a show tool not active there is refused, never executed, and no SDK text is left anywhere', async () => {
    const bot = await fixtureBot('makerspace');
    const rec = await runScenario({ bot, seed: seed(), scenario: scenario('inactive', [
      { user: 'What can you do?', model: [{ toolCalls: [{ tool: 'show_booking_confirm', input: {} }], finish: 'tool-calls' }, { text: 'I can help with membership, visits and inductions. What would you like to know?', finish: 'stop' }] },
    ]) });
    const turns = (rec.transcript as { turns: { toolCalls?: unknown[] }[] }).turns;
    // 1.4.0: the server facts prefetch comes first (SPEC 11.2), then the refused model call.
    expect(turns[2].toolCalls.map((c: { by: string }) => c.by)).toEqual(['server', 'model']);
    expect(turns[2].toolCalls[1]).toEqual({ id: 'tc-2-2', tool: 'show_booking_confirm', by: 'model', step: 0, input: {}, status: 'output-error', error: 'tool_not_active', refusal: { code: 'tool_not_active' } });
    expect(JSON.stringify(rec.transcript)).not.toMatch(SDK_TEXT);
    expect(JSON.stringify(rec.messages)).not.toMatch(SDK_TEXT);
    expect(rec.exchanges[0].consumed).toBe(2);
  });
});

describe('history name check (16.3 step 6)', () => {
  const user = (id: string): UIMessage => ({ id, role: 'user', parts: [{ type: 'text', text: 'hi' }] });
  const names = new Set(['facts_lookup', 'show_slot_picker', 'list_induction_slots']);
  it('refuses a terminal part for a tool outside the tool table, and any dynamic-tool part; passes tool-table names', () => {
    const unknown: UIMessage = { id: 'a', role: 'assistant', parts: [{ type: 'tool-book_induction', toolCallId: 'x', state: 'output-available', input: {}, output: { ok: true } } as never] };
    const dynamic: UIMessage = { id: 'a', role: 'assistant', parts: [{ type: 'dynamic-tool', toolName: 'facts_lookup', toolCallId: 'x', state: 'output-available', input: {}, output: {} } as never] };
    const fine: UIMessage = { id: 'a', role: 'assistant', parts: [{ type: 'tool-facts_lookup', toolCallId: 'x', state: 'output-available', input: { topic: 'hours' }, output: { facts: [] } } as never] };
    expect(historyNamesOk([user('u'), unknown], names)).toBe(false);
    expect(historyNamesOk([user('u'), dynamic], names)).toBe(false);
    expect(historyNamesOk([user('u'), fine], names)).toBe(true);
  });

  it('through handleTurn: one error chunk history_invalid, no model call, nothing written', async () => {
    const bot = await fixtureBot('makerspace');
    const adapter = memoryAdapter(seed());
    let built = 0;
    const deps = { bot, adapter, model: {} as never, secrets: { approval: 'a b c', token: 'd e f' }, clock: replayClock, createAgent: () => { built++; throw new Error('no agent'); } } as Deps;
    const { message } = startSession(deps, { sessionId: 's', startedAt: '2026-03-07T10:00:00Z', switches: {} });
    for (const bad of [
      { type: 'tool-book_induction', toolCallId: 'x', state: 'output-available', input: {}, output: { ok: true } },
      { type: 'dynamic-tool', toolName: 'facts_lookup', toolCallId: 'x', state: 'output-available', input: {}, output: {} },
    ]) {
      const out = await collect(await handleTurn({ request: { sessionId: 's', messages: [message, { id: 'a1', role: 'assistant', parts: [bad as never] }, user('u1')] }, deps }));
      expect(out).toEqual([{ type: 'error', errorText: 'history_invalid' }]);
    }
    expect(built).toBe(0);
    expect(adapter.session('s').transcript!.turns.length).toBe(1);
  });
});

describe('onError code mapper (16.3 step 7)', () => {
  it('maps an approval-signature error to approval_invalid, a history refusal to history_invalid, anything else to turn_error, and leaks nothing', () => {
    const logged: unknown[] = [];
    const map = onErrorFor((r) => logged.push(r));
    const sig = Object.assign(new Error('invalid signature for approval aitxt-123 input {"lead":"secret value"}'), { name: 'AI_InvalidToolApprovalSignatureError' });
    const other = new TypeError('Cannot read properties of undefined (reading "request") at /srv/app/x.ts:12');
    expect(map(sig)).toBe('approval_invalid');
    expect(map(new HistoryInvalid('bad'))).toBe('history_invalid');
    expect(map(other)).toBe('turn_error');
    expect(errorCode('a string')).toBe('turn_error');
    const all = JSON.stringify(logged);
    expect(all).not.toContain('secret value');
    expect(all).not.toContain('aitxt-123');
    expect(all).not.toContain('/srv/app');
  });
});
