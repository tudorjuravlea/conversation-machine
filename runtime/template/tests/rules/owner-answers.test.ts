// owner-answers.test.ts — template only (SPEC 1.5.0; D-068 to D-071): the runtime half of the owner's answers of
// 2026-12-01 on makerspace variants, each run judged by G2 and G3 so the runtime and the gates cannot drift:
//   - the contact step: name and email typed into the card's reply bubbles reach the vault, the gesture event and the
//     hand-off only as placeholders; a bad name or e-mail is refused; empty fields are not sent;
//   - hand-off channels with fallback: the first configured channel that answers 2xx delivers and is recorded; an
//     unconfigured or failing channel falls back; when none delivers the commit is an error (no network: a fake fetch);
//   - the AI summary always included: the card states it, an unticking gesture is refused, the summary is sent;
//   - wellbeing: a canned kind line with the hand-off card, no model call.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { fixtureBot, ENGINE_ROOT } from '../support/fixture-bot';
import { runScenario, type Exchange } from '../replay/runner';
import { scenario } from '../support/scenario';
import type { Bot, ToolEntry } from '@/lib/bot';
import { deliverHandoff, handoffMessage, handoffDeliverable, type DeliveryFetch } from '@/lib/delivery';

const { judgeUi } = await import(join(ENGINE_ROOT, 'scripts/lib/g3.mjs'));
const { canonicalHash } = await import(join(ENGINE_ROOT, 'scripts/lib/canonical.mjs'));
const seed = JSON.parse(readFileSync(join(ENGINE_ROOT, 'examples', 'makerspace', 'scenarios', 'seed', 'default.json'), 'utf8'));
const P = { class: 'default', decided: '2026-12-01' };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type L = any;
type Turn = { index: number; role: string; kind?: string; channel?: string; result?: string; route?: string; contentKeys?: string[]; payload?: Record<string, unknown>;
  redacted?: { field: string; placeholder: string }[]; components?: { component: string; props: Record<string, unknown> }[] };
const all = (en: string, es = en, fr = en, nl = en) => ({ en, es, fr, nl });
const content = (key: string, kind: string, text: Record<string, string>) => ({ key, kind, text, placement: { where: 'on_demand' }, provenance: P });

async function variant(edit: (l: L) => void, tools?: (t: Record<string, ToolEntry>) => void): Promise<Bot> {
  const base = await fixtureBot('makerspace');
  const lock = structuredClone(base.lock);
  edit(lock);
  const t = { ...(base.tools as Record<string, ToolEntry>) };
  tools?.(t);
  return { ...base, lock, lockHash: canonicalHash(lock), tools: t };
}

async function judged(bot: Bot, id: string, exchanges: Exchange[], s: Record<string, unknown> = seed) {
  const rec = await runScenario({ bot, seed: s as never, scenario: scenario(id, exchanges, { language: 'en', switches: { bookings_open: true } }) });
  const r = judgeUi({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes: Buffer.from(JSON.stringify(rec.transcript)) });
  const findings = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; turn?: number; detail: string }) => `${f.rule}@${f.turn}: ${f.detail}`);
  return { rec, findings, turns: (rec.transcript as { turns: Turn[] }).turns };
}

const SUMMARY = 'The person would like to talk to someone at the desk.';
const ask = (summary?: string): Exchange[] => [
  { user: 'Can I talk to a person?', model: [{ toolCalls: [{ tool: 'show_handoff_card', input: { reason: 'user-request', ...(summary ? { summary } : {}) } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
];
const send = (payload: Record<string, unknown>): Exchange => ({ gesture: { component: 'handoff_card', action: 'send', payload }, model: [] });

function contactStep(l: L) {
  const email = l.privacy.fields.find((f: { id: string }) => f.id === 'handoff_email');
  l.approved_content.push(content('contact.ask', 'ask', all('If you want a reply, leave your name and email.')), content('label.contact_name', 'label', all('Name')),
    content('label.contact_name_hint', 'label', all('Type your name')), content('label.contact_email', 'label', all('Email')),
    content('label.contact_email_hint', 'label', all('Type your email')), content('retention.contact', 'label', all('Deleted once the desk has replied.')));
  email.retention_ref = 'retention.contact';
  l.privacy.fields.push({ ...email, id: 'handoff_name', kind: 'name' });
  l.escalation.payload.contact = { enabled: true, ask_ref: 'contact.ask', fields: [
    { field: 'handoff_name', label_ref: 'label.contact_name', placeholder_ref: 'label.contact_name_hint' },
    { field: 'handoff_email', label_ref: 'label.contact_email', placeholder_ref: 'label.contact_email_hint' }] };
  const act = l.components.find((c: { kind: string }) => c.kind === 'handoff_card').actions.find((a: { id: string }) => a.id === 'send');
  act.payload_schema.properties.contact = { type: 'object', additionalProperties: false, required: [], properties: { handoff_name: { type: 'string', maxLength: 80 }, handoff_email: { type: 'string', maxLength: 254 } } };
}

describe('1.5.0: the contact step (D-068)', () => {
  it('name and email from the reply bubbles reach only the vault and the adapter; the transcript holds placeholders', async () => {
    const bot = await variant(contactStep);
    const { rec, findings, turns } = await judged(bot, 'oa-contact', [...ask(), send({ quotes: [], contact: { handoff_name: ' Ana Pop ', handoff_email: 'ana@example.org' } })]);
    expect(findings).toEqual([]);
    const gesture = turns.find((x) => x.kind === 'gesture')!;
    const handoff = turns.find((x) => x.kind === 'handoff')!;
    expect(gesture.payload!.contact).toEqual({ handoff_name: '[handoff_name#1]', handoff_email: '[handoff_email#1]' });
    expect(gesture.redacted!.map((r) => r.field)).toEqual(['handoff_name', 'handoff_email']);
    expect(handoff.payload!.contact).toEqual(gesture.payload!.contact);
    const json = JSON.stringify(rec.transcript);
    expect(json).not.toContain('ana@example.org');
    expect(json).not.toContain('Ana Pop');
    expect(rec.modelCalls.map((c) => c.prompt).join('')).not.toContain('Ana Pop');
    const part = JSON.stringify(rec.messages);
    expect(part).toContain('"contactStep"');
    expect(part).toContain('Type your email');
  });

  it('a bad name or e-mail is refused, an empty field is not sent, a field outside the step is refused', async () => {
    const bot = await variant(contactStep);
    for (const contact of [{ handoff_name: 'A1' }, { handoff_email: 'not an address' }, { handoff_email: 'ana@example.org more' }, { other: 'x' }]) {
      const { rec } = await judged(bot, 'oa-contact-bad', [...ask(), send({ contact })]);
      expect(rec.exchanges[1].gesture, JSON.stringify(contact)).toMatchObject({ ok: false, code: 'gesture_invalid' });
    }
    const { findings, turns } = await judged(bot, 'oa-contact-empty', [...ask(), send({ contact: { handoff_name: '  ', handoff_email: '' } })]);
    expect(findings).toEqual([]);
    expect(turns.find((x) => x.kind === 'handoff')!.payload!.contact).toBeUndefined();
    expect(turns.find((x) => x.kind === 'gesture')!.payload!.contact).toBeUndefined();
  });
});

function chain(l: L) {
  l.escalation.channels.unshift({ id: 'team_chat', kind: 'slack_webhook', address: '#desk-handoffs', env: 'CM_SLACK_WEBHOOK_URL', fallback: 'desk', status: 'confirmed', provenance: P });
  l.escalation.channels.find((c: { id: string }) => c.id === 'desk').env = 'CM_EMAIL_API_KEY';
  for (const t of l.escalation.triggers) t.channel = 'team_chat';
}

describe('1.5.0: hand-off channels with fallback (D-069)', () => {
  it('the first channel that answers delivers and is recorded; unconfigured or failing ones fall back; none: the failure line', async () => {
    const bot = await variant(chain);
    for (const [deliveries, want] of [[{}, 'team_chat'], [{ team_chat: 'unconfigured' }, 'desk'], [{ team_chat: 'failed' }, 'desk']] as const) {
      const { findings, turns } = await judged(bot, 'oa-chain', [...ask(), send({})], { ...seed, deliveries });
      expect(findings, JSON.stringify(deliveries)).toEqual([]);
      expect(turns.find((x) => x.kind === 'handoff')!.channel, JSON.stringify(deliveries)).toBe(want);
    }
    const { findings, turns } = await judged(bot, 'oa-chain-down', [...ask(), send({})], { ...seed, deliveries: { team_chat: 'failed', desk: 'unconfigured' } });
    expect(findings).toEqual([]);
    expect(turns.find((x) => x.kind === 'commit')!.result).toBe('error');
    expect(turns.some((x) => x.kind === 'handoff')).toBe(false);
    expect(turns.at(-1)!.contentKeys).toEqual(['handoff.failed']);
  });

  it('deliverHandoff: the requests carry the brief, quotes and contact; nothing configured means nothing live', async () => {
    const bot = await variant(chain);
    const calls: { url: string; body: string; auth?: string }[] = [];
    const fetch: DeliveryFetch = async (url, init) => { calls.push({ url, body: init.body, auth: init.headers.authorization }); return url.includes('slack') ? { ok: false, status: 500 } : { ok: true, status: 200 }; };
    const message = handoffMessage(bot.lock, { intent: 'request_human', reason: 'user-request', language: 'en', brief: { structured: { intents: ['request_human'], unresolved: [] }, summary: SUMMARY, quotes: [1] } },
      { quotes: ['Can I talk to a person?'], contact: { handoff_email: 'ana@example.org' } });
    const env = { CM_SLACK_WEBHOOK_URL: 'https://hooks.slack.example/T/B/x', CM_EMAIL_API_KEY: 'k-test', CM_EMAIL_API_URL: 'https://mail.example/send', CM_EMAIL_FROM: 'bot@example.org' };
    const d = await deliverHandoff({ lock: bot.lock, channelId: 'team_chat', message, env, fetch });
    expect(d).toEqual({ live: true, delivered: 'desk', attempts: [{ channel: 'team_chat', outcome: 'failed' }, { channel: 'desk', outcome: 'ok' }] });
    expect(calls[1]).toMatchObject({ url: 'https://mail.example/send', auth: 'Bearer k-test' });
    const body = JSON.parse(calls[1].body);
    expect(body.to).toEqual(['desk@example.org']);
    for (const s of [SUMMARY, 'Can I talk to a person?', 'ana@example.org', 'request_human']) expect(body.text).toContain(s);
    expect(JSON.stringify(d)).not.toContain('k-test');
    const off = await deliverHandoff({ lock: bot.lock, channelId: 'team_chat', message, env: {}, fetch });
    expect(off).toMatchObject({ live: true, delivered: null });
    const legacy = await deliverHandoff({ lock: (await fixtureBot('makerspace')).lock, channelId: 'desk', message, env, fetch });
    expect(legacy).toEqual({ live: false, delivered: null, attempts: [] });
  });

  it('D-303: the hand-off card is offered only when a channel can send (or when no channel is live)', async () => {
    const bot = await variant(chain);
    expect(handoffDeliverable(bot.lock, {})).toBe(false);
    expect(handoffDeliverable(bot.lock, { CM_SLACK_WEBHOOK_URL: 'http://not-https.example' })).toBe(false);
    expect(handoffDeliverable(bot.lock, { CM_EMAIL_API_KEY: 'k-test' })).toBe(false); // no API URL or sender
    expect(handoffDeliverable(bot.lock, { CM_SLACK_WEBHOOK_URL: 'https://hooks.slack.example/T/B/x' })).toBe(true);
    expect(handoffDeliverable(bot.lock, { CM_EMAIL_API_KEY: 'k-test', CM_EMAIL_API_URL: 'https://mail.example/send', CM_EMAIL_FROM: 'bot@example.org' })).toBe(true);
    expect(handoffDeliverable((await fixtureBot('makerspace')).lock, {})).toBe(true); // nothing live: the commit is the record
  });
});

function keptSummary(l: L) {
  l.escalation.payload.brief.summary_removable = false;
  l.approved_content.push(content('label.summary_attached', 'label', all('A short AI summary of this chat is attached.')));
  const card = l.components.find((c: { kind: string }) => c.kind === 'handoff_card');
  card.props.summary_notice = { source: 'session', figure: false };
  delete card.actions.find((a: { id: string }) => a.id === 'send').payload_schema.properties.include_summary;
}
const withNotice = (t: Record<string, ToolEntry>) => {
  const e = t.show_handoff_card;
  t.show_handoff_card = { ...e, propsSchema: (e.propsSchema as z.ZodObject).extend({ summary_notice: z.string().max(200).optional() }) };
};

describe('1.5.0: the AI summary always included (D-070)', () => {
  it('the card states that a summary is attached, unticking is refused, the summary is sent', async () => {
    const bot = await variant(keptSummary, withNotice);
    const { findings, turns } = await judged(bot, 'oa-kept', [...ask(SUMMARY), send({ quotes: [] })]);
    expect(findings).toEqual([]);
    const props = turns.find((x) => (x.components ?? []).length)!.components![0].props;
    expect(props.summary_notice).toBe('A short AI summary of this chat is attached.');
    expect((turns.find((x) => x.kind === 'handoff')!.payload!.brief as { summary?: string }).summary).toBe(SUMMARY);
    const { rec } = await judged(bot, 'oa-kept-untick', [...ask(SUMMARY), send({ include_summary: false })]);
    expect(rec.exchanges[1].gesture).toMatchObject({ ok: false, code: 'gesture_invalid' });
    const none = await judged(bot, 'oa-kept-none', [...ask(), send({})]);
    expect(none.findings).toEqual([]);
    expect(none.turns.find((x) => (x.components ?? []).length)!.components![0].props.summary_notice).toBeUndefined();
  });
});

describe('1.5.0: non-urgent wellbeing (D-071)', () => {
  it('a canned kind line with the hand-off card, no model call; the hand-off records the wellbeing reason', async () => {
    // The makerspace has the wellbeing trigger itself (D-072).
    const bot = await fixtureBot('makerspace');
    const { rec, findings, turns } = await judged(bot, 'oa-wellbeing', [{ user: 'Honestly I am so stressed about everything.', model: [] }, send({ quotes: [] })]);
    expect(findings).toEqual([]);
    const reply = turns.find((x, k) => k > 1 && x.role === 'assistant')!;
    expect(reply.route).toBe('canned');
    expect(reply.contentKeys).toEqual(['wellbeing.kind']);
    expect(reply.components!.map((p) => p.component)).toEqual(['handoff_card']);
    expect(rec.modelCalls).toEqual([]);
    expect(turns.find((x) => x.kind === 'handoff')!.payload).toMatchObject({ reason: 'wellbeing', intent: 'request_human' });
  });
});
