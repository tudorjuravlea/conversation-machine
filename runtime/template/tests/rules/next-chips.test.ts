// Next-step chips (D-328; SPEC 6.4.13, 14.2; CM-LOCK-051, CM-UI-025) on the `features` fixture bot, with ask_workshop declaring
// `next: start_options` (an answer in the term, a canned content line in the break):
//   - after a canned content turn, and after a model answer turn, the server appends the chips with no model call and no model
//     text, recorded as a server-rendered component (no toolCallId, no show call); the engine's G2 and G3 pass the run;
//   - the chips appear after the declaring intent only: not after an intent that declares none, not inside a flow, not when the
//     turn already holds an option-bearing component (the model's own call of the same chips, so never a duplicate) or a
//     hand-off card;
//   - a tap on one of the chips is the existing option_chips gesture: it routes to its intent as that intent's turn.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import type { UIMessage } from 'ai';
import { fixtureBot, readJson, ENGINE_ROOT } from '../support/fixture-bot';
import { runScenario, type Exchange, type RunRecord } from '../replay/runner';
import { scenario } from '../support/scenario';
import { contentText } from '@engine/facts.mjs';
import { nextChips } from '@/lib/handle-turn';
import { turnTransform } from '@/agent/transforms';
import type { Bot } from '@/lib/bot';

const { judgeUi } = await import(join(ENGINE_ROOT, 'scripts/lib/g3.mjs'));

type Payload = { component: string; toolCallId?: string; props: { options?: { id: string; label: string }[]; lead?: string }; actions: { id: string; label: string; tokenHash?: string }[] };
type Turn = { index: number; role: string; route?: string; text?: string; contentKeys?: string[]; state: string; components: Payload[]; toolCalls: { tool: string; by: string }[] };
const CHIPS = 'start_options';
const WORKSHOP = 'When is the wood workshop open?';
const ANSWER = 'The wood workshop is open during term. Anything else?';
const facts = (topic: string, text: string): Exchange['model'] => [{ toolCalls: [{ tool: 'facts_lookup', input: { topic } }], finish: 'tool-calls' }, { text, finish: 'stop' }];

const declaring = (lock: { intents: { id: string; next?: string }[] }) => { lock.intents.find((i) => i.id === 'ask_workshop')!.next = CHIPS; };
let botOf: Promise<Bot> | undefined;
const bot = () => (botOf ??= fixtureBot('features', declaring as never));

async function run(id: string, exchanges: Exchange[], switches: Record<string, unknown> = { season: 'break', bookings_open: true }) {
  const b = await bot();
  const rec = await runScenario({ bot: b, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: scenario(id, exchanges, { switches }) });
  const r = judgeUi({ lock: b.lock, lockHash: b.lockHash, file: `${id}.json`, bytes: Buffer.from(JSON.stringify(rec.transcript)) });
  const findings = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant');
  return { rec, findings, turns, last: turns.at(-1)!, b };
}
const chipsOf = (t: Turn) => t.components.filter((c) => c.component === CHIPS);
const calls = (rec: RunRecord, exchange: number) => rec.exchanges[exchange].modelCalls;
const parts = (rec: RunRecord) => (rec.messages.filter((m: UIMessage) => m.role === 'assistant').at(-1)!.parts ?? []).map((p) => p.type);

describe('next-step chips after the declaring intent (D-328)', () => {
  it('a canned content turn (the closed-workshop line): the chips follow it, with no model call and no model text', async () => {
    const { rec, findings, last, b } = await run('nc-canned', [{ user: WORKSHOP, model: [] }]);
    expect(last).toMatchObject({ route: 'canned', state: 'free', contentKeys: ['workshop.closed'], text: contentText(b.lock, 'workshop.closed', 'en') });
    expect(chipsOf(last)).toHaveLength(1);
    expect(calls(rec, 0)).toBe(0);
    // Recorded as a server-rendered component: no show call behind it, the lock's labels, one action with a token hash.
    const c = chipsOf(last)[0];
    expect(c.toolCallId).toBeUndefined();
    expect(last.toolCalls).toEqual([]);
    expect(c.props.options!.map((o) => o.id)).toEqual(['opt.prices', 'opt.book', 'opt.visit']);
    expect(c.props.options!.map((o) => o.label)).toEqual(['opt.prices', 'opt.book', 'opt.visit'].map((k) => contentText(b.lock, k, 'en')));
    expect(c.actions.map((a) => [a.id, Boolean(a.tokenHash)])).toEqual([['select', true]]);
    expect(parts(rec)).toEqual(['step-start', 'text', 'data-ui']);
    expect(findings).toEqual([]);
  });

  it('a model answer turn: the chips follow the model text; the model is called once and never writes a label', async () => {
    const { rec, findings, last } = await run('nc-model', [{ user: WORKSHOP, model: facts('workshop', ANSWER) }], { season: 'term', bookings_open: true });
    expect(last).toMatchObject({ route: 'model', state: 'free', text: ANSWER });
    expect(chipsOf(last)).toHaveLength(1);
    expect(chipsOf(last)[0].toolCallId).toBeUndefined();
    expect(last.toolCalls.map((c) => c.tool)).toEqual(['facts_lookup']);
    expect(calls(rec, 0)).toBeGreaterThan(0);
    expect(parts(rec).at(-1)).toBe('data-ui');
    expect(findings).toEqual([]);
  });

  it('an intent that declares none gets no chips; the declaring one still does afterwards', async () => {
    const { findings, turns } = await run('nc-only', [
      { user: 'Can I talk to a person?', model: [{ toolCalls: [{ tool: 'show_handoff_card', input: { reason: 'user-request' } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
      { user: WORKSHOP, model: [] },
    ]);
    expect(chipsOf(turns[1])).toEqual([]);
    expect(chipsOf(turns[2])).toHaveLength(1);
    expect(findings).toEqual([]);
  });

  it('no duplicate: a model turn that calls the same chips itself keeps its own and gets no second set', async () => {
    const { findings, last } = await run('nc-dup', [{ user: WORKSHOP, model: [{ toolCalls: [{ tool: `show_${CHIPS}`, input: { lead: 'Pick one.' } }], finish: 'tool-calls' }, { text: ANSWER, finish: 'stop' }] }], { season: 'term', bookings_open: true });
    expect(chipsOf(last)).toHaveLength(1);
    expect(chipsOf(last)[0].toolCallId).toBeDefined();
    expect(findings).toEqual([]);
  });

  it('a model turn that shows a hand-off card gets no chips', async () => {
    const { findings, last } = await run('nc-card', [{ user: WORKSHOP, model: [{ toolCalls: [{ tool: 'show_handoff_card', input: { reason: 'gap' } }], finish: 'tool-calls' }, { text: ANSWER, finish: 'stop' }] }], { season: 'term', bookings_open: true });
    expect(last.components.map((c) => c.component)).toEqual(['handoff_card']);
    expect(findings).toEqual([]);
  });

  it('inside a flow the chips never show, even for the declaring intent', async () => {
    const { findings, last } = await run('nc-flow', [
      { user: 'Can I book a safety induction?', model: [{ toolCalls: [{ tool: 'show_slot_picker', input: { lead: 'Here are the next induction slots.' } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
      { user: WORKSHOP, model: [] },
    ]);
    expect(last.state).not.toBe('free');
    expect(chipsOf(last)).toEqual([]);
    expect(findings).toEqual([]);
  });

  it('a tap on a chip is the existing option_chips gesture: it plays the intent it routes to, and that intent declares none', async () => {
    const { rec, findings, turns } = await run('nc-tap', [
      { user: WORKSHOP, model: [] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.visit' } }, model: facts('visiting', 'You can visit during opening hours. Anything else?') },
    ]);
    expect(rec.gestureLog.map((g) => g.ok)).toEqual([true]);
    expect(turns).toHaveLength(3);
    expect(turns[2].route).toBe('model');
    expect(chipsOf(turns[2])).toEqual([]);
    expect(findings).toEqual([]);
  });

  it('a tap that routes to the declaring intent shows its chips again, as for the typed question', async () => {
    const b = await fixtureBot('features', (lock: { intents: { id: string; next?: string }[]; components: { id: string; options: { id: string; routes_to: { intent: string } }[] }[] }) => {
      declaring(lock);
      lock.components.find((c) => c.id === CHIPS)!.options.find((o) => o.id === 'opt.visit')!.routes_to = { intent: 'ask_workshop' };
    });
    const rec = await runScenario({ bot: b, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: scenario('nc-tap2', [
      { user: WORKSHOP, model: [] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.visit' } }, model: [] },
    ], { switches: { season: 'break', bookings_open: true } }) });
    const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant');
    expect(turns).toHaveLength(3);
    expect(turns[2]).toMatchObject({ route: 'canned', contentKeys: ['workshop.closed'] });
    expect(chipsOf(turns[2])).toHaveLength(1);
  });
});

// --- fix round: where the chips are not owed (E69-01 to E69-07, E69-12) -----------------------------------------------------
// Each run is judged by the engine's G2 and G3 as well: the server and the gates must agree.
const TERM = { season: 'term', bookings_open: true };
const BREAK = { season: 'break', bookings_open: true };
const HURT = 'Someone is hurt in the wood shop.';

describe('no chips after a crisis, a refusal or a fallback; the options must be playable (D-328 fix round)', () => {
  it('E69-01: after a crisis line the declaring intent shows no chips, canned (break) and model (term), and G2 agrees', async () => {
    for (const [id, sw, model] of [['nc-crisis-canned', BREAK, []], ['nc-crisis-model', TERM, facts('workshop', ANSWER)]] as const) {
      const { findings, turns, last } = await run(id, [{ user: HURT, model: [] }, { user: WORKSHOP, model: [...model] }], { ...sw });
      expect(turns).toHaveLength(3);
      expect(last.components.map((c) => c.component)).not.toContain(CHIPS);
      expect(findings, id).toEqual([]);
    }
  });

  it('E69-02: a model that is offline (script exhausted) shows its fallback lines and no chips; the gates agree', async () => {
    const { findings, last } = await run('nc-offline', [{ user: WORKSHOP, model: [] }], { ...TERM });
    expect(last.contentKeys).toContain('fallback.generic');
    expect(chipsOf(last)).toEqual([]);
    expect(findings).toEqual([]);
  });

  it('E69-03: a model turn that said nothing is the fallback line, with no chips', async () => {
    const { findings, last } = await run('nc-empty', [{ user: WORKSHOP, model: [{ text: '', finish: 'stop' }] }], { ...TERM });
    expect(last.contentKeys).toContain('fallback.generic');
    expect(chipsOf(last)).toEqual([]);
    expect(findings).toEqual([]);
  });

  it('E69-03: a content line that is a refusal (a switch case made one) shows no chips', async () => {
    const b = await fixtureBot('features', ((lock: { intents: { id: string; next?: string; handler: { switch_cases: { content_ref: string }[] } }[] }) => {
      const i = lock.intents.find((x) => x.id === 'ask_workshop')!;
      i.next = CHIPS;
      i.handler.switch_cases[0].content_ref = 'fallback.offtopic';
    }) as never);
    const rec = await runScenario({ bot: b, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: scenario('nc-refusal', [{ user: WORKSHOP, model: [] }], { switches: { ...BREAK } }) });
    const last = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant').at(-1)!;
    expect(last.contentKeys).toEqual(['fallback.offtopic']);
    expect(chipsOf(last)).toEqual([]);
    const r = judgeUi({ lock: b.lock, lockHash: b.lockHash, file: 'nc-refusal.json', bytes: Buffer.from(JSON.stringify(rec.transcript)) });
    expect([...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string }) => f.rule)).toEqual([]);
  });

  it('E69-06: with the bookings switched off, none of the chips are shown (one of them would lead to the closed line)', async () => {
    const { findings, last } = await run('nc-switched', [{ user: WORKSHOP, model: [] }], { season: 'break', bookings_open: false });
    expect(last.contentKeys).toEqual(['workshop.closed']);
    expect(chipsOf(last)).toEqual([]);
    expect(findings).toEqual([]);
  });

  it('E69-12: the chips of a Spanish visitor carry the Spanish labels of the lock', async () => {
    const b = await fixtureBot('external-es', declaring as never);
    const rec = await runScenario({ bot: b, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: scenario('nc-es', [{ user: '¿Cuándo abre el taller de madera?', model: [] }], { language: 'es', switches: { ...BREAK } }) });
    const last = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant').at(-1)!;
    expect(last.contentKeys).toEqual(['workshop.closed']);
    const c = chipsOf(last)[0];
    expect(c.props.options!.map((o) => o.label)).toEqual(['opt.prices', 'opt.book', 'opt.visit'].map((k) => contentText(b.lock, k, 'es')));
    expect(c.props.options![0].label).not.toBe(contentText(b.lock, 'opt.prices', 'en'));
    const r = judgeUi({ lock: b.lock, lockHash: b.lockHash, file: 'nc-es.json', bytes: Buffer.from(JSON.stringify(rec.transcript)) });
    expect([...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string }) => f.rule)).toEqual([]);
  });

  it('E69-07: a turn that holds a choice_list (a set of options of its own) gets no chips beside it', async () => {
    const b = await bot();
    const logged: unknown[] = [];
    const store = { ctx: { pending: { next: CHIPS } } } as never;
    const own = { component: 'slot_picker', toolCallId: 'tc-1-1' } as never;
    const turn = { index: 1, at: '2026-03-07T10:00:00Z', lang: 'en', state: 'free', calls: [], components: [own], parts: new Map(), committed: new Set() } as never;
    const deps = { bot: b, secrets: { token: 'x'.repeat(40) }, log: (e: unknown) => logged.push(e) } as never;
    expect(nextChips(deps, store, turn, [])).toBeNull();
    expect(logged).toEqual([]); // blocked before any render was tried
  });

  it('E69-07: a turn that errored with nothing else to show gets no chips (it would look produced, and is not recorded)', async () => {
    const b = await bot();
    const run1 = async (chunks: Record<string, unknown>[]) => {
      let asked = 0;
      const turn = { index: 1, at: '2026-03-07T10:00:00Z', lang: 'en', state: 'free', calls: [], components: [], parts: new Map(), committed: new Set(), step: 0, steps: [], texts: [], guard: [], contentKeys: [], forced: null, forcedShown: false, usedFallback: false, errors: [] } as never as { errors: string[]; components: unknown[] };
      const store = { ctx: { switches: {} }, transcript: { turns: [], session: { switches: {} } } } as never;
      const pointers = { figure: 'f', link: 'l', claim: 'c' };
      const ts = turnTransform({ bot: b, store, turn: turn as never, messageId: 'm1', fallback: (() => ({ text: '', contentKeys: [] })) as never, append: null, pointers, next: () => { asked++; return null; } });
      const w = ts.writable.getWriter();
      const reader = ts.readable.getReader();
      const drain = (async () => { while (!(await reader.read()).done); })();
      for (const c of chunks) await w.write(c as never);
      await w.close();
      await drain;
      return { asked, turn };
    };
    const errored = await run1([{ type: 'start' }, { type: 'error', errorText: 'turn_error' }, { type: 'finish' }]);
    expect(errored.turn.errors).toEqual(['turn_error']);
    expect(errored.asked).toBe(0);
    const fine = await run1([{ type: 'start' }, { type: 'text-start', id: 't1' }, { type: 'text-delta', id: 't1', delta: 'Hello.' }, { type: 'text-end', id: 't1' }, { type: 'finish' }]);
    expect(fine.asked).toBe(1);
  });

  it('E69-13: a tap on the free chips after the visitor entered a flow is refused (gesture_invalid); the flow goes on, no chips in it', async () => {
    const b = await fixtureBot('features', ((lock: { intents: { id: string; next?: string }[] }) => {
      declaring(lock);
      lock.intents.find((i) => i.id === 'ask_prices')!.next = CHIPS;
    }) as never);
    const rec = await runScenario({ bot: b, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: scenario('nc-stale', [
      { user: WORKSHOP, model: [] },
      { user: 'Can I book a safety induction?', model: [{ toolCalls: [{ tool: 'show_slot_picker', input: { lead: 'Here are the next induction slots.' } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.prices' } }, model: [] },
    ], { switches: { ...BREAK } }) });
    const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant');
    expect(rec.gestureLog.map((g) => g.ok)).toEqual([false]);
    expect(rec.gestureLog[0].code).toBe('gesture_invalid');
    expect(turns).toHaveLength(3); // the opener, the closed line, the slot picker: the tap added no turn
    expect(turns.at(-1)!.state).not.toBe('free');
    expect(turns.at(-1)!.components.map((c) => c.component)).toEqual(['slot_picker']);
    const r = judgeUi({ lock: b.lock, lockHash: b.lockHash, file: 'nc-stale.json', bytes: Buffer.from(JSON.stringify(rec.transcript)) });
    expect([...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; detail: string }) => `${f.rule}: ${f.detail}`)).toEqual([]);
  });
});

// --- D-330 (PLAN step 73): chips after a facts-answered turn ------------------------------------------------------------------
// On the makerspace bot (lock schema 1.5.0, facts prefetch, fact_topics with recognisers), ask_hours is informational with no
// recogniser: it never routes, the model answers it from the prefetched facts. With `next: start_options` on it, the engine
// names it as the intent a turn answers when the prefetch selects its topic hours, and the server appends its chips on the
// stream's finish, exactly as for a routed answer. A tap on a chip that routes to an informational intent is a model turn whose
// prefetch holds that intent's topics. Every run is judged by the engine's G2 and G3: the server and the gates agree.
type MkLock = { intents: { id: string; next?: string }[] };
const HOURS_Q = 'When are you open?';
const HOURS_A = 'We are open Tuesday to Friday from 16:00 to 22:00, and Saturday and Sunday from 10:00 to 18:00. Anything else?';
type ServerCall = { tool: string; by: string; input: { topics: string[] } };
async function runMk(id: string, edit: (l: MkLock) => void, exchanges: Exchange[], switches: Record<string, unknown> = { bookings_open: true }) {
  const b = await fixtureBot('makerspace', edit as never);
  const rec = await runScenario({ bot: b, seed: readJson('examples/makerspace/scenarios/seed/default.json') as never, scenario: scenario(id, exchanges, { switches }) });
  const r = judgeUi({ lock: b.lock, lockHash: b.lockHash, file: `${id}.json`, bytes: Buffer.from(JSON.stringify(rec.transcript)) });
  const findings = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  const turns = (rec.transcript as { turns: Turn[] }).turns.filter((t) => t.role === 'assistant');
  return { rec, findings, turns, last: turns.at(-1)! };
}
const hoursNext = (l: MkLock) => { l.intents.find((i) => i.id === 'ask_hours')!.next = CHIPS; };
const serverTopics = (t: Turn) => (t.toolCalls as unknown as ServerCall[]).find((c) => c.by === 'server')?.input.topics;

describe('next-step chips after a facts-answered turn (D-330)', () => {
  it('a question the facts answer for ask_hours: its chips follow the model text, with no show call and one model call', async () => {
    const { rec, findings, last } = await runMk('tc-hours', hoursNext, [{ user: HOURS_Q, model: [{ text: HOURS_A, finish: 'stop' }] }]);
    expect(last).toMatchObject({ route: 'model', state: 'free', text: HOURS_A });
    expect(serverTopics(last)).toEqual(['hours']);
    expect(chipsOf(last)).toHaveLength(1);
    expect(chipsOf(last)[0].toolCallId).toBeUndefined();
    expect(last.toolCalls.map((c) => c.by)).toEqual(['server']);
    expect(calls(rec, 0)).toBe(1);
    expect(parts(rec).at(-1)).toBe('data-ui');
    expect(findings).toEqual([]);
  });

  it('a question the facts answer for an intent that declares none, and the same bot with no next: no chips', async () => {
    const other = await runMk('tc-prices', hoursNext, [{ user: 'How much is a day pass?', model: [{ text: 'A day pass costs 12.00 EUR and covers hand tools only. Anything else?', finish: 'stop' }] }]);
    expect(serverTopics(other.last)).toEqual(['pricing']);
    expect(chipsOf(other.last)).toEqual([]);
    expect(other.findings).toEqual([]);
    const none = await runMk('tc-none', () => {}, [{ user: HOURS_Q, model: [{ text: HOURS_A, finish: 'stop' }] }]);
    expect(chipsOf(none.last)).toEqual([]);
    expect(none.findings).toEqual([]);
  });

  it('the same exclusions: an offline model (fallback line), a hand-off card the model shows, a switched-off option', async () => {
    const offline = await runMk('tc-offline', hoursNext, [{ user: HOURS_Q, model: [] }]);
    expect(offline.last.contentKeys).toContain('fallback.generic');
    expect(chipsOf(offline.last)).toEqual([]);
    expect(offline.findings).toEqual([]);
    const card = await runMk('tc-card', hoursNext, [{ user: HOURS_Q, model: [{ toolCalls: [{ tool: 'show_handoff_card', input: { reason: 'gap', summary: 'The visitor asked about the opening hours.' } }], finish: 'tool-calls' }, { text: HOURS_A, finish: 'stop' }] }]);
    expect(card.last.components.map((c) => c.component)).toEqual(['handoff_card']);
    expect(card.findings).toEqual([]);
    const off = await runMk('tc-off', hoursNext, [{ user: HOURS_Q, model: [{ text: HOURS_A, finish: 'stop' }] }], { bookings_open: false });
    expect(chipsOf(off.last)).toEqual([]);
    expect(off.findings).toEqual([]);
  });

  it('a tap on a chip that routes to an informational intent: a model turn with that intent\'s topics prefetched', async () => {
    const { rec, findings, turns } = await runMk('tc-tap', hoursNext, [
      { user: HOURS_Q, model: [{ text: HOURS_A, finish: 'stop' }] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.visit' } }, model: [{ text: 'You are welcome at the open evening. Anything else?', finish: 'stop' }] },
    ]);
    expect(rec.gestureLog.map((g) => g.ok)).toEqual([true]);
    expect(turns).toHaveLength(3);
    expect(turns[2].route).toBe('model');
    expect(serverTopics(turns[2])).toEqual(['visiting', 'contact']); // ask_visit's topics, not the carry-over of hours
    expect(chipsOf(turns[2])).toEqual([]); // ask_visit declares none
    expect(findings).toEqual([]);
  });

  it('a tap that routes to an informational intent that declares chips: that intent\'s own chips follow its answer', async () => {
    // Here ask_visit declares the same chips one of whose options leads back to it: CM-LOCK-051 refuses that in a lock, but the
    // makerspace has one chips instance and a bot variant may add no component; the run shows the tapped intent's chips owed.
    const { findings, turns } = await runMk('tc-tap-next', (l) => { hoursNext(l); l.intents.find((i) => i.id === 'ask_visit')!.next = CHIPS; }, [
      { user: HOURS_Q, model: [{ text: HOURS_A, finish: 'stop' }] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.visit' } }, model: [{ text: 'You are welcome at the open evening. Anything else?', finish: 'stop' }] },
    ]);
    expect(serverTopics(turns[2])).toEqual(['visiting', 'contact']);
    expect(chipsOf(turns[2])).toHaveLength(1);
    expect(chipsOf(turns[2])[0].toolCallId).toBeUndefined();
    expect(findings).toEqual([]);
  });

  it('F-133: a link-out between the tap and its answer loses nothing: the answer, its prefetched topics and its chips', async () => {
    const { rec, findings, turns } = await runMk('tc-tap-link', (l) => { hoursNext(l); l.intents.find((i) => i.id === 'ask_visit')!.next = CHIPS; }, [
      { user: HOURS_Q, model: [{ toolCalls: [{ tool: 'show_evening_cover', input: { lead: 'Here is the open evening.', selected: 'cover.open_evening' } }], finish: 'tool-calls' }, { text: HOURS_A, finish: 'stop' }] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.visit' }, linkOutFirst: { component: 'evening_cover', action: 'open_link' } }, model: [{ text: 'You are welcome at the open evening. Anything else?', finish: 'stop' }] },
    ]);
    expect(rec.exchanges[1].linkOut).toMatchObject({ ok: true, continue: false });
    expect(turns).toHaveLength(3);
    expect(turns[2]).toMatchObject({ route: 'model', text: 'You are welcome at the open evening. Anything else?' });
    expect(serverTopics(turns[2])).toEqual(['visiting', 'contact']);
    expect(chipsOf(turns[2])).toHaveLength(1);
    expect(findings).toEqual([]);
  });

  it('D-331: a chip whose topic the answer just covered is left out, the gates agree, and a tap on it is refused', async () => {
    const q = 'When are you open, and how much is a day pass?';
    const { rec, findings, turns, last } = await runMk('tc-omit', hoursNext, [
      { user: q, model: [{ text: 'We are open Tuesday to Friday from 16:00 to 22:00. A day pass costs 12.00 EUR. Anything else?', finish: 'stop' }] },
      { gesture: { component: CHIPS, action: 'select', payload: { id: 'opt.prices' } }, model: [] },
    ]);
    expect(serverTopics(turns[1])).toEqual(['hours', 'pricing']);
    const ids = ((chipsOf(turns[1])[0].props as { options: { id: string }[] }).options).map((o) => o.id);
    expect(ids).not.toContain('opt.prices');
    expect(ids.length).toBeGreaterThan(0);
    expect(rec.exchanges[1].gesture).toMatchObject({ ok: false, code: 'gesture_invalid' });
    expect(last).toBe(turns[1]);
    expect(findings).toEqual([]);
  });
});
