// closing.test.ts — template only (PLAN step 48; SPEC 31.11 K2, K3; D-109, D-128): closings and the refusal route at
// runtime, on makerspace variants that change only lock data (no tool, no schema):
//   - "that's all, thanks" (the reserved dialog.close leaf, an informational `close` intent) ends the turn with the next
//     step, the link, the card, the closing line last, no question, no model call, state `free`;
//   - an end node with a closing (the booking's done node) plays it after the commit;
//   - a canned gap line in `free` shows no hand-off card, and a protest on the next message offers it;
//   - a protest in the same message as a request for a person takes the request's handling.
// Every transcript is G2- and G3-clean on its lock (v1 rules), and the step's own later rules (CM-TURN-008, CM-REPAIR-008)
// find nothing in it either.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { UIMessage } from 'ai';
import { fixtureBot, ENGINE_ROOT } from './support/fixture-bot';
import { runScenario, type Exchange } from './replay/runner';
import { scenario, SLOT_PICK } from './support/scenario';
import type { Bot } from '@/lib/bot';

const { judgeUi } = await import(join(ENGINE_ROOT, 'scripts/lib/g3.mjs'));
const { judgeTranscript } = await import(join(ENGINE_ROOT, 'scripts/lib/g2.mjs'));
const { canonicalHash } = await import(join(ENGINE_ROOT, 'scripts/lib/canonical.mjs'));
const seed = JSON.parse(readFileSync(join(ENGINE_ROOT, 'examples', 'makerspace', 'scenarios', 'seed', 'default.json'), 'utf8'));

const P = { class: 'default', decided: '2026-12-01' };
const NEXT = 'You can come back with another question about the space at any time.';
const LINE = 'Thank you for visiting. Goodbye.';
const PROTEST = ['not fair', 'ridiculous', 'makes no sense', 'really annoyed', 'so frustrating', 'useless', 'unacceptable', "don't accept", 'kidding me', 'angry about'];

type Lock = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Turn = { role: string; state: string; route?: string; text?: string; closing?: string; contentKeys?: string[]; components?: { component: string; props: Record<string, any> }[]; steps?: { activeTools: string[]; toolChoice: string }[] }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A makerspace variant: the closing `bye` (with `link`/`card` when given), its close intent, a protest trigger, and a
 *  content intent whose canned line is the phone gap line. `edit` changes it further. */
async function variant(opts: { link?: boolean; card?: boolean; edit?: (l: Lock) => void } = {}): Promise<Bot> {
  const base = await fixtureBot('makerspace');
  const lock: Lock = structuredClone(base.lock);
  lock.approved_content.push(
    { key: 'close.next', kind: 'answer', text: { en: NEXT }, placement: { where: 'on_demand' }, provenance: P },
    { key: 'close.line', kind: 'closing', text: { en: LINE }, placement: { where: 'on_demand' }, provenance: P },
  );
  lock.closings = [{ id: 'bye', next_step_ref: 'close.next', line_ref: 'close.line', ...(opts.link ? { link_ref: 'site' } : {}), ...(opts.card ? { component: 'forum_card' } : {}), provenance: P }];
  lock.intents.push(
    { id: 'dialog.close', kind: 'informational', description: 'The user ends the conversation.', recogniser: { phrases: { en: ["that's all", 'goodbye'] } }, handler: { kind: 'close', closing: 'bye' }, provenance: P },
    { id: 'ask_phone', kind: 'transactional', description: 'The desk phone number.', recogniser: { phrases: { en: ['phone number'] } }, handler: { kind: 'content', content_ref: 'gap.no_phone' }, provenance: P },
  );
  const ur = lock.escalation.triggers.find((t: Lock) => t.kind === 'user-request');
  lock.escalation.triggers.push({ id: 'protest', kind: 'protest', action: 'offer-handoff', channel: ur.channel, content_ref: ur.content_ref, before_any_question: false,
    recogniser: { phrases: { en: PROTEST }, negations: { en: ['not annoyed'] } }, provenance: P });
  opts.edit?.(lock);
  return { ...base, lock, lockHash: canonicalHash(lock) };
}

async function judged(bot: Bot, id: string, exchanges: Exchange[]) {
  const rec = await runScenario({ bot, seed, scenario: scenario(id, exchanges, { switches: { bookings_open: true } }) });
  const bytes = Buffer.from(JSON.stringify(rec.transcript));
  const r = judgeUi({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes });
  const findings = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  const mine = judgeTranscript({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes, includeLater: true }).findings
    .filter((f: { rule: string }) => ['CM-TURN-008', 'CM-REPAIR-008'].includes(f.rule)).map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  return { rec, findings, mine, turns: (rec.transcript as { turns: Turn[] }).turns };
}

/** The parts of the last assistant message, as the view renders them: text and cards in stream order. */
function lastParts(messages: UIMessage[]) {
  const m = [...messages].reverse().find((x) => x.role === 'assistant')!;
  return (m.parts ?? []).filter((p) => p.type === 'text' || p.type === 'data-ui').map((p) => (p.type === 'text' ? `text:${(p as { text: string }).text}` : `card:${(p as { data: { component: string } }).data.component}`));
}

const show = (tool: string, input: Record<string, unknown>) => [{ toolCalls: [{ tool, input }], finish: 'tool-calls' as const }, { text: '', finish: 'stop' as const }];

describe('closings (SPEC 31.11 K2)', () => {
  it('a dialog.close message ends the turn: next step, link, card, closing line last, no question, no model call, state free', async () => {
    const bot = await variant({ link: true, card: true });
    const { rec, findings, mine, turns } = await judged(bot, 'cl-close', [{ user: "That's all, thanks.", model: [] }]);
    const t = turns.at(-1)!;
    expect(t).toMatchObject({ role: 'assistant', state: 'free', route: 'canned', closing: 'bye', contentKeys: ['close.next', 'close.line'] });
    expect(t.text).toBe(`${NEXT} Our website: https://makerspace.example.org/ ${LINE}`);
    expect(t.components!.map((c) => c.component)).toEqual(['forum_card']);
    expect(t.text).not.toMatch(/\?/);
    expect(lastParts(rec.messages)).toEqual([`text:${NEXT} Our website: https://makerspace.example.org/`, 'card:forum_card', `text:${LINE}`]);
    expect(rec.modelCalls).toEqual([]);
    // CM-GROUND-009 compares the turn with the closing's composition, the rendered link included.
    expect(findings).toEqual([]);
    expect(mine).toEqual([]);
  });

  it('without a link the closing turn is G2- and G3-clean, and a new message starts again from free', async () => {
    const bot = await variant({ card: true });
    const { findings, mine, turns } = await judged(bot, 'cl-close-2', [
      { user: "That's all, thanks.", model: [] },
      { user: 'When are you open?', model: [{ text: 'We open Tuesday to Friday 16:00 to 22:00. What else would you like to know?', finish: 'stop' }] },
    ]);
    expect(findings).toEqual([]);
    expect(mine).toEqual([]);
    expect(turns.filter((t) => t.role === 'user').map((t) => t.state)).toEqual(['free', 'free']);
  });

  it('an end node with a closing plays it after the booking commits', async () => {
    const bot = await variant({ edit: (l) => {
      const done = l.flows.find((f: Lock) => f.id === 'book_induction').nodes.find((n: Lock) => n.id === 'done');
      delete done.content_ref;
      done.closing = 'bye';
      l.approved_content.find((c: Lock) => c.key === 'book.done').placement = { where: 'on_demand' };
    } });
    const { findings, mine, turns } = await judged(bot, 'cl-end', [
      { user: 'Can I book a safety induction?', model: SLOT_PICK },
      { gesture: { component: 'slot_picker', action: 'select', payload: { id: '$first' } }, model: [] },
      { user: 'Alex', model: [] },
      { user: 'alex@example.org', model: [] },
      { gesture: { component: 'booking_confirm', action: 'confirm', payload: {} }, model: [] },
    ]);
    const t = turns.at(-1)!;
    expect(t).toMatchObject({ role: 'assistant', state: 'book_induction/done', route: 'canned', closing: 'bye' });
    expect(t.contentKeys!.slice(-2)).toEqual(['close.next', 'close.line']);
    expect(t.text!.endsWith(LINE)).toBe(true);
    expect(findings).toEqual([]);
    expect(mine).toEqual([]);
  });
});

describe('the refusal route (SPEC 31.11 K3, D-128)', () => {
  it('a canned gap line in free shows no hand-off card; a protest on the next message offers it', async () => {
    const bot = await variant();
    const { findings, mine, turns } = await judged(bot, 'cl-protest', [
      { user: 'What is your phone number?', model: [] },
      { user: 'This is ridiculous.', model: show('show_handoff_card', { reason: 'user-request' }) },
    ]);
    const refusal = turns[2];
    expect(refusal).toMatchObject({ role: 'assistant', route: 'canned', contentKeys: ['gap.no_phone'], components: [] });
    const offer = turns[4];
    expect(offer.steps![0]).toEqual({ activeTools: ['show_handoff_card'], toolChoice: 'required' });
    expect(offer.components!.map((c) => c.component)).toEqual(['handoff_card']);
    expect(findings).toEqual([]);
    expect(mine).toEqual([]);
  });

  it('a protest in the same message as a request for a person takes the request\'s handling', async () => {
    const bot = await variant();
    const { findings, mine, turns } = await judged(bot, 'cl-protest-person', [
      { user: 'What is your phone number?', model: [] },
      { user: 'This is not fair, can I talk to a person?', model: show('show_handoff_card', { reason: 'user-request' }) },
    ]);
    const card = turns[4].components!.find((c) => c.component === 'handoff_card')!;
    expect(card.props.brief.unresolved).toEqual([{ trigger: 'user-request', reason: 'requested' }]);
    expect(findings).toEqual([]);
    expect(mine).toEqual([]);
  });
});
