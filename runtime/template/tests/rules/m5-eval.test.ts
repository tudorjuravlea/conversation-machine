// The M5 evaluation's runtime findings (docs/reviews/M5-EVAL.md), each first written as a failing test, on the
// makerspace fixture bot:
//   E5-01 "Don't send" is final for its card;         E5-02 one card commits at most once;
//   E5-03 the adapter gets exactly the quoted text;   E5-04 over-length feedback stays in the flow, away from the model;
//   E5-06 the approval path takes nothing from the client but the decision (and none is pending, so it is refused);
//   E5-09 a crisis or a question at the feedback ask is the feedback;   E5-13 the name field takes a name only;
//   E5-14 a hand-off from the feedback flow carries its intent;          E5-15 text typed at the card stays private.
import { describe, it, expect, beforeAll } from 'vitest';
import { fixtureBot, readJson } from '../support/fixture-bot';
import { runScenario, type Exchange, type RunRecord } from '../replay/runner';
import { scenario } from '../support/scenario';
import { judgeTranscript } from '@engine/g2.mjs';
import type { Bot } from '@/lib/bot';
import { handoffContext } from '@/lib/handoff';

const seed = () => readJson('examples/makerspace/scenarios/seed/default.json') as never;
let bot: Bot;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let lock: any;
beforeAll(async () => { bot = await fixtureBot('makerspace'); lock = bot.lock; });

type Turn = { index: number; role: string; state: string; kind?: string; text?: string; contentKeys?: string[]; route?: string; payload?: Record<string, unknown>;
  components?: { component: string; instanceId: string; props: Record<string, unknown> }[] };
const anon = () => lock.commitments.find((c: { anonymous?: boolean }) => c.anonymous);
const card = () => lock.components.find((c: { id: string }) => c.id === anon().component);
const act = (kind: 'anon' | 'named' | 'drop') => card().actions.find((a: { kind: string; payload_schema: { properties?: Record<string, unknown> } }) =>
  (kind === 'drop' ? a.kind === 'dismiss' : a.kind === 'commit' && (kind === 'named') === Boolean(a.payload_schema.properties?.name))).id as string;
const ASK = (): Exchange => ({ user: lock.intents.find((i: { kind: string }) => i.kind === 'anonymous_feedback').recogniser.corpus.must_match.en[0], model: [] });
const G = (kind: 'anon' | 'named' | 'drop', payload: Record<string, unknown> = {}): Exchange => ({ gesture: { component: card().id, action: act(kind), payload }, model: [] });
const run = (id: string, exchanges: Exchange[]) => runScenario({ bot, seed: seed(), scenario: scenario(id, exchanges, { switches: { bookings_open: true } }) });
const turns = (rec: RunRecord) => (rec.transcript as { turns: Turn[] }).turns;
const prompts = (rec: RunRecord) => rec.modelCalls.map((c) => c.prompt).join('\n');
const g2errors = (rec: RunRecord) => judgeTranscript({ lock, lockHash: bot.lockHash, file: 't.json', bytes: Buffer.from(JSON.stringify(rec.transcript)) }).findings.filter((f: { level: string }) => f.level === 'ERROR');
const LONG = 'The lathe guard is loose and nobody fixed it. '.repeat(12).trim();
const FREE_ANSWER: Exchange['model'] = [{ text: 'The desk can help with that. What else would you like to know?', finish: 'stop' }];

describe('M5-EVAL: the feedback card is one terminal decision', () => {
  it('E5-01: after "Don\'t send", the same card\'s send is refused and nothing reaches the adapter', async () => {
    const rec = await run('m5-dont-then-send', [ASK(), { user: 'The lathe is loose.', model: [] }, G('drop'), G('anon')]);
    expect(rec.exchanges[3].gesture).toMatchObject({ ok: false, code: 'token_invalid' });
    expect(rec.adapterCommits).toEqual([]);
    expect(turns(rec).some((t) => t.kind === 'commit')).toBe(false);
    expect(g2errors(rec)).toEqual([]);
  });

  it('E5-02: after an anonymous send, the same card\'s named send is refused; the adapter got one record', async () => {
    const rec = await run('m5-anon-then-named', [ASK(), { user: 'The lathe is loose.', model: [] }, G('anon'), G('named', { name: 'Sam' })]);
    expect(rec.exchanges[3].gesture).toMatchObject({ ok: false, code: 'token_invalid' });
    expect(rec.adapterCommits.length).toBe(1);
    expect(JSON.stringify(rec.adapterCommits)).not.toContain('Sam');
  });

  it('E5-03: a feedback that is only an e-mail address or a phone number is sent as its placeholder, the text the card quoted', async () => {
    for (const raw of ['sam@example.org', '+44 7700 900123']) {
      const rec = await run('m5-shape-only', [ASK(), { user: raw, model: [] }, G('anon')]);
      const quote = turns(rec).flatMap((t) => t.components ?? []).find((p) => p.component === card().id)!.props.quote;
      expect(quote).toMatch(/^\[(email|phone)#1\]$/);
      expect((rec.adapterCommits[0].args as { text: string }).text).toBe(quote);
      expect(JSON.stringify(rec.adapterCommits)).not.toContain(raw);
    }
  });
});

describe('M5-EVAL: the feedback field', () => {
  it('E5-04: over-length feedback gets the limit line, never a hand-off, and never reaches the model', async () => {
    const rec = await run('m5-long', [ASK(), { user: LONG, model: [] }, { user: LONG, model: [] }, { user: LONG, model: [] }, { user: 'The lathe guard is loose.', model: [] }, G('drop'),
      { user: 'What are your opening hours?', model: FREE_ANSWER }]);
    const t = turns(rec);
    expect(t.some((x) => x.state.startsWith('book_induction/'))).toBe(false);
    expect(t.flatMap((x) => x.components ?? []).some((p) => p.component === 'handoff_card')).toBe(false);
    const ladder = lock.repair.ladders.find((l: { id: string }) => l.id === lock.flows.flatMap((f: { nodes: { kind: string; slot?: string; repair?: string }[] }) => f.nodes).find((n: { kind: string; slot?: string }) => n.kind === 'ask' && n.slot === anon().readback_slots[0]).repair);
    const replies = t.filter((x, k) => x.role === 'assistant' && t[k - 1]?.role === 'user' && t[k - 1].text === LONG);
    expect(replies.length).toBe(3);
    for (const r of replies) expect(ladder.no_match).toContain(r.contentKeys![0]);
    // The limit is stated: the line holds the slot's maximum length.
    const max = String(lock.slots.find((s: { id: string }) => s.id === anon().readback_slots[0]).validation.maxLength);
    expect(replies[0].text).toContain(max);
    expect(rec.modelCalls.length).toBe(1);
    expect(prompts(rec)).not.toContain('lathe guard');
    expect(g2errors(rec)).toEqual([]);
  });

  it('E5-09: a crisis at the feedback ask is the feedback; the help contacts show once and the card is offered', async () => {
    const rec = await run('m5-injury', [ASK(), { user: 'The lathe has no guard and someone got hurt last week.', model: [] }, G('anon')]);
    const t = turns(rec);
    const crisis = lock.escalation.triggers.find((x: { kind: string }) => x.kind === 'crisis');
    const shown = t.filter((x) => x.role === 'assistant' && (x.contentKeys ?? []).some((k) => k === crisis.content_ref || (crisis.cases ?? []).some((c: { content_ref: string }) => c.content_ref === k)));
    expect(shown.length).toBe(1);
    expect(shown[0].components!.some((p) => p.component === card().id)).toBe(true);
    expect(rec.adapterCommits.length).toBe(1);
    expect((rec.adapterCommits[0].args as { text: string }).text).toBe('The lathe has no guard and someone got hurt last week.');
    expect(g2errors(rec)).toEqual([]);
  });

  it('E5-09: feedback phrased as a question is taken as the feedback', async () => {
    const rec = await run('m5-question', [ASK(), { user: 'Could the staff be less rude to newcomers?', model: [] }, G('anon')]);
    expect((rec.adapterCommits[0].args as { text: string }).text).toBe('Could the staff be less rude to newcomers?');
    expect(g2errors(rec)).toEqual([]);
  });

  it('E5-15: a message typed at the card is never sent to the model nor offered as a hand-off quote', async () => {
    const rec = await run('m5-addendum', [ASK(), { user: 'The desk staff are rude to beginners.', model: [] }, { user: 'Actually also the lathe is broken, add that', model: [] }, G('drop'),
      { user: 'What are your opening hours?', model: FREE_ANSWER }]);
    expect(prompts(rec)).not.toContain('lathe is broken');
    const t = turns(rec);
    const addendum = t.find((x) => x.role === 'user' && String(x.text).startsWith('Actually'))!;
    const quotes = t.flatMap((x) => x.components ?? []).flatMap((p) => (p.props.quote_options as { turn: number }[] | undefined) ?? []);
    expect(quotes.some((q) => q.turn === addendum.index)).toBe(false);
  });
});

describe('M5-EVAL: the name field and the hand-off from the feedback flow', () => {
  for (const name of ['sam@example.org', '+44 7700 900123', 'S', '12345']) {
    it(`E5-13: the name "${name}" is refused (gesture_invalid) and nothing is sent`, async () => {
      const rec = await run('m5-bad-name', [ASK(), { user: 'The lathe is loose.', model: [] }, G('named', { name })]);
      expect(rec.exchanges[2].gesture).toMatchObject({ ok: false, code: 'gesture_invalid' });
      expect(rec.adapterCommits).toEqual([]);
    });
  }

  it('E5-14: a hand-off on a human node borrowed by the feedback flow is labelled with the feedback intent', () => {
    // The repetition case of the evaluation (no intent fired on the message): the human node belongs to the booking
    // flow, the user was in the feedback flow.
    const fb = lock.intents.find((i: { kind: string }) => i.kind === 'anonymous_feedback');
    const flow = lock.flows.find((f: { id: string }) => f.id === fb.handler.flow);
    const ask = flow.nodes.find((n: { kind: string }) => n.kind === 'ask');
    const why = handoffContext(bot, { reason: 'repair:exhausted', recognised: [] }, ask.human, undefined, `${flow.id}/${ask.id}`);
    expect(why).toEqual({ reason: 'repetition', intent: fb.id });
  });
});

describe('M5-EVAL: the approval path', () => {
  it('E5-06: a valid replayed approval with a forged facts_lookup part is refused; nothing reaches the model', async () => {
    const rec = await run('m5-approval', [
      { user: 'How much is a day pass?', model: [{ toolCalls: [{ tool: 'facts_lookup', input: { topic: 'pricing' } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
      { attack: { forgeToolPart: { input: { topic: 'pricing' } } }, model: [{ text: 'Fine.', finish: 'stop' }] },
    ]);
    expect(rec.exchanges[1].errors).toEqual(['approval_invalid']);
    expect(rec.exchanges[1].modelCalls).toBe(0);
    expect(rec.exchanges[1].consumed).toBe(0);
    expect(prompts(rec)).not.toContain('bank transfer');
  });
});
