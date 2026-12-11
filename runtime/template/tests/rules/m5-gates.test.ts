// m5-gates.test.ts — template only (PLAN step 34): every 1.4.0 path the runtime now takes writes a transcript G2 and G3
// judge clean on the makerspace lock (and a free-node variant), so the runtime and the gates cannot drift: the facts
// prefetch, a free node's checked text and its fallback, the six cards and a link-out, the hand-off brief with and
// without the summary and a typed contact, anonymous feedback (anonymous, named, a typed "yes", a same-message crisis).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureBot, ENGINE_ROOT } from '../support/fixture-bot';
import { runScenario, type Exchange } from '../replay/runner';
import { scenario, SLOT_PICK } from '../support/scenario';
import { makeBot, type Bot, type ToolEntry } from '@/lib/bot';

const { judgeUi } = await import(join(ENGINE_ROOT, 'scripts/lib/g3.mjs'));
const { canonicalHash } = await import(join(ENGINE_ROOT, 'scripts/lib/canonical.mjs'));
const seed = JSON.parse(readFileSync(join(ENGINE_ROOT, 'examples', 'makerspace', 'scenarios', 'seed', 'default.json'), 'utf8'));

async function judged(bot: Bot, id: string, exchanges: Exchange[], language = 'en') {
  const rec = await runScenario({ bot, seed, scenario: scenario(id, exchanges, { language, switches: { bookings_open: true } }) });
  const bytes = Buffer.from(JSON.stringify(rec.transcript));
  const r = judgeUi({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes });
  const findings = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  return { rec, findings, ran: r.ran };
}

const show = (tool: string, input: Record<string, unknown>, after = '') => [{ toolCalls: [{ tool, input }], finish: 'tool-calls' as const }, { text: after, finish: 'stop' as const }];

describe('1.4.0 runtime paths are G2- and G3-clean', () => {
  it('prefetched answers (the makerspace is English only since PLAN step 41)', async () => {
    const bot = await fixtureBot('makerspace');
    for (const [lang, q, a] of [
      ['en', 'When are you open?', 'We open Tuesday to Friday 16:00 to 22:00. What else would you like to know?'],
    ]) {
      const { findings, ran } = await judged(bot, `g-pf-${lang}`, [{ user: q, model: [{ text: a, finish: 'stop' }] }], lang);
      expect(findings, lang).toEqual([]);
      expect(ran, lang).toBe(true);
    }
  });

  it('every card, and a link-out', async () => {
    const bot = await fixtureBot('makerspace');
    const cards = bot.lock.components.filter((c: { records?: string[]; allowed_states: string[] }) => c.records && c.allowed_states.includes('free'));
    for (const c of cards) {
      const input = { ...(!['calendar_card', 'cover_carousel'].includes(c.kind) ? { selected: c.records[0] } : {}), ...(c.props.lead ? { lead: 'Here it is.' } : {}) };
      const ex: Exchange[] = [{ user: 'Tell me more.', model: show(`show_${c.id}`, input, c.actions.length ? '' : 'What else would you like to know?') }];
      const nav = c.actions.find((a: { kind: string }) => a.kind === 'navigate');
      if (nav && c.kind === 'community_card') ex.push({ gesture: { component: c.id, action: nav.id, payload: {} }, model: [] });
      const { findings } = await judged(bot, `g-card-${c.id}`, ex);
      expect(findings, c.id).toEqual([]);
    }
  });

  it('the hand-off brief: summary unticked with a contact, summary kept without one', async () => {
    const bot = await fixtureBot('makerspace');
    for (const [id, send] of [['g-hb-1', { include_summary: false, quotes: [1], contact: 'ana@example.org' }], ['g-hb-2', { include_summary: true, quotes: [] }]] as const) {
      const { findings, rec } = await judged(bot, id, [
        { user: 'When are you open?', model: [{ text: 'I can help with that. What else would you like to know?', finish: 'stop' }] },
        { user: 'Can I talk to a person?', model: show('show_handoff_card', { reason: 'user-request', summary: 'The person would like to talk to someone at the desk.' }) },
        { gesture: { component: 'handoff_card', action: 'send', payload: send as Record<string, unknown> }, model: [] },
      ]);
      expect(findings, id).toEqual([]);
      expect((rec.transcript as { turns: { kind?: string }[] }).turns.some((t) => t.kind === 'handoff')).toBe(true);
    }
  });

  it('anonymous feedback: anonymous, named, a typed "yes", and a crisis on the same message', async () => {
    const bot = await fixtureBot('makerspace');
    const cases: [string, Exchange[], string][] = [
      ['g-an-anon', [{ user: 'I want to give anonymous feedback.', model: [] }, { user: 'The heating in the wood room is broken.', model: [] }, { gesture: { component: 'feedback_confirm', action: 'send_anon', payload: {} }, model: [] }], 'en'],
      ['g-an-named', [{ user: 'I want to give anonymous feedback.', model: [] }, { user: 'The heating in the wood room is broken.', model: [] }, { gesture: { component: 'feedback_confirm', action: 'send_named', payload: { name: 'Sam' } }, model: [] }], 'en'],
      ['g-an-yes', [{ user: 'I want to give anonymous feedback.', model: [] }, { user: 'The heating in the wood room is broken.', model: [] }, { user: 'yes', model: [] }, { gesture: { component: 'feedback_confirm', action: 'dont_send', payload: {} }, model: [] }], 'en'],
      ['g-an-crisis', [{ user: 'I want to give anonymous feedback. Someone is hurt in the wood shop.', model: [] }, { user: 'The first aid kit was empty.', model: [] }, { gesture: { component: 'feedback_confirm', action: 'send_anon', payload: {} }, model: [] }], 'en'],
      ['g-an-colon', [{ user: 'Anonymous feedback: the lathe guard is loose.', model: [] }, { gesture: { component: 'feedback_confirm', action: 'send_anon', payload: {} }, model: [] }], 'en'],
    ];
    for (const [id, ex, lang] of cases) {
      const { findings } = await judged(bot, id, ex, lang);
      expect(findings, id).toEqual([]);
    }
  });

  it('the booking with the pick node prefetching its topic', async () => {
    const bot = await fixtureBot('makerspace');
    const { findings } = await judged(bot, 'g-book-en', [
      { user: 'Can I book a safety induction?', model: SLOT_PICK },
      { gesture: { component: 'slot_picker', action: 'select', payload: { id: '$first' } }, model: [] },
      { user: 'Alex', model: [] },
      { user: 'alex@example.org', model: [] },
      { gesture: { component: 'booking_confirm', action: 'confirm', payload: {} }, model: [] },
    ]);
    expect(findings).toEqual([]);
  });

  it('a free node without a component: its checked text, and its fallback', async () => {
    const base = await fixtureBot('makerspace');
    const lock = structuredClone(base.lock);
    lock.flows.find((f: { id: string }) => f.id === 'book_induction').nodes.find((n: { id: string }) => n.id === 'name').voice = 'free';
    const bot: Bot = { ...base, lock, lockHash: canonicalHash(lock), tools: base.tools as Record<string, ToolEntry> };
    void makeBot;
    for (const [id, text] of [['g-free-ok', 'Which first name should go on the booking?'], ['g-free-fb', 'It costs 99 EUR. What is your name? And your age?']]) {
      const { findings, rec } = await judged(bot, id, [
        { user: 'Can I book a safety induction?', model: SLOT_PICK },
        { gesture: { component: 'slot_picker', action: 'select', payload: { id: '$first' } }, model: [{ text, finish: 'stop' }] },
      ]);
      expect(findings, id).toEqual([]);
      const last = (rec.transcript as { turns: { role: string; fallback?: string }[] }).turns.at(-1)!;
      expect(last.fallback, id).toBe(id === 'g-free-fb' ? 'approved' : undefined);
    }
  });
});
