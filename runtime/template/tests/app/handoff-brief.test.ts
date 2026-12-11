// The hand-off brief and contact (PLAN step 34; SPEC 6.4.17, 14.5, 16.6): the hand-off card shows the brief built by
// the engine from the session, the AI summary under its label and the quotes it offers; Send carries only choices.
// With include_summary false no summary is sent; only ticked quotes the card offered are sent; a contact is taken only
// from the card's own field, checked against the field's shape, placeholdered on the gesture event with a redaction
// entry, and given to the adapter; a summary with a figure is rejected by the show tool's shared checks.
import { describe, it, expect } from 'vitest';
import { buildBrief, quoteOptions, contactStep, summaryRemovable } from '@engine/brief.mjs';
import { replay } from '@engine/replay.mjs';
import { appBot } from '@/lib/app-bot';
import { runScenario, type Exchange } from '../replay/runner';
import { scenario } from '../support/scenario';
import seed from '@generated/seed.json';

const lock = appBot.lock;
const lang = lock.meta.defaultLanguage as string;
const brief = lock.escalation.payload.brief;
const card = lock.components.find((c: { kind: string; allowed_states: string[] }) => c.kind === 'handoff_card' && c.allowed_states.includes('free'));
const trigger = lock.escalation.triggers.find((t: { kind: string; recogniser?: unknown }) => t.kind === 'user-request' && t.recogniser);
const ask = trigger?.recogniser.corpus.must_match[lang][0] as string;
// The bot's own hand-off shape: a removable summary or not (D-070); one contact field, a contact step of several fields
// (D-068), or none. The e-mail field is typed into when there is one, else the first field.
const removable = summaryRemovable(lock);
const step = contactStep(lock) as { fields: { field: string }[] } | null;
const kindOf = (fid: string) => lock.privacy.fields.find((f: { id: string }) => f.id === fid)?.kind as string | undefined;
const stepField = step && (step.fields.find((f) => kindOf(f.field) === 'email') ?? step.fields[0]).field;
const contactField = (stepField ?? lock.escalation.payload.contact?.field) as string | undefined;
const typed = contactField && kindOf(contactField) === 'name' ? 'Ana Pop' : 'ana@example.org';
const contactOf = (text: string) => (stepField ? { [stepField]: text } : text);
type Turn = { index: number; role: string; kind?: string; payload?: Record<string, unknown>; redacted?: { field: string; placeholder: string; digest: string }[]; components?: { component: string; props: Record<string, unknown> }[]; toolCalls?: { tool: string; output?: { shown?: boolean; rejected?: { code: string }[] } }[] };
const SUMMARY = 'The person would like to talk to someone at the desk.';

function exchanges(summary: string, send: Record<string, unknown>): Exchange[] {
  return [
    { user: 'When are you open?', model: [{ text: 'I can help with that. What else would you like to know?', finish: 'stop' }] },
    { user: ask, model: [{ toolCalls: [{ tool: `show_${card.id}`, input: { reason: trigger.id, summary } }], finish: 'tool-calls' }, { text: '', finish: 'stop' }] },
    { gesture: { component: card.id, action: 'send', payload: send }, model: [] },
  ];
}

describe.skipIf(!brief || !card || !trigger)('hand-off brief and contact', () => {
  it('the card shows the engine\'s brief and quote offers; include_summary false sends no summary when the lock lets it be removed; the ticked quote and a typed contact are sent', async () => {
    const send = { ...(removable ? { include_summary: false } : {}), quotes: [1], ...(contactField ? { contact: contactOf(typed) } : {}) };
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('hb-1', exchanges(SUMMARY, send), { language: lang }) });
    const t = rec.transcript as { turns: Turn[] };
    const shownAt = t.turns.findIndex((x) => (x.components ?? []).some((p) => p.component === card.id));
    const props = t.turns[shownAt].components!.find((p) => p.component === card.id)!.props;
    const r = replay(lock, rec.transcript as never);
    expect(props.brief).toEqual(buildBrief(lock, rec.transcript as never, r, shownAt));
    expect(props.quote_options).toEqual(quoteOptions(lock, rec.transcript as never, shownAt));
    expect(props.summary).toBe(SUMMARY);
    const gesture = t.turns.find((x) => x.kind === 'gesture')!;
    const handoff = t.turns.find((x) => x.kind === 'handoff')!;
    expect(handoff, 'the send was accepted').toBeTruthy();
    if (contactField) {
      const stored = gesture.payload!.contact as string | Record<string, string>;
      const placeholder = (typeof stored === 'string' ? stored : stored[stepField!]) as string;
      expect(placeholder).toMatch(/^\[[a-z_]+#\d+\]$/);
      expect(gesture.redacted).toEqual([{ field: contactField, placeholder, digest: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
      expect(handoff.payload!.contact).toEqual(stored);
    }
    const sent = handoff.payload!.brief as { structured: unknown; summary?: string; quotes: number[] };
    if (removable) expect(sent.summary).toBeUndefined();
    else expect(sent.summary).toBe(SUMMARY);
    expect(sent.quotes).toEqual([1]);
    expect(sent.structured).toEqual(buildBrief(lock, rec.transcript as never, r, handoff.index));
    expect(JSON.stringify(rec.transcript)).not.toContain(typed);
    expect(rec.modelCalls.map((c) => c.prompt).join('')).not.toContain(typed);
  });

  it('with the summary kept, it is sent; a quote the card did not offer or a contact of the wrong shape is refused', async () => {
    const ok = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('hb-2', exchanges(SUMMARY, { ...(removable ? { include_summary: true } : {}), quotes: [] }), { language: lang }) });
    const handoff = (ok.transcript as { turns: Turn[] }).turns.find((x) => x.kind === 'handoff')!;
    expect((handoff.payload!.brief as { summary?: string }).summary).toBe(SUMMARY);
    expect(handoff.payload!.contact).toBeUndefined();
    const bad: Record<string, unknown>[] = [{ quotes: [99] }];
    if (contactField) bad.push({ contact: contactOf(typed === 'Ana Pop' ? 'A1' : 'not an address') }, { contact: contactOf(`${typed} and more 12`) });
    if (!removable) bad.push({ include_summary: false });
    for (const send of bad) {
      const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('hb-3', exchanges(SUMMARY, send), { language: lang }) });
      expect(rec.exchanges[2].gesture, JSON.stringify(send)).toMatchObject({ ok: false, code: 'gesture_invalid' });
      expect((rec.transcript as { turns: Turn[] }).turns.some((x) => x.kind === 'handoff')).toBe(false);
    }
  });

  it('a summary with a figure is rejected by the show tool and never shown', async () => {
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('hb-4', exchanges('They want to pay 40 EUR today.', {}).slice(0, 2), { language: lang }) });
    const t = rec.transcript as { turns: Turn[] };
    const call = t.turns.flatMap((x) => x.toolCalls ?? []).find((c) => c.tool === `show_${card.id}`)!;
    expect(call.output).toMatchObject({ shown: false, rejected: [{ code: 'figure-in-model-text' }] });
    expect(JSON.stringify(rec.messages)).not.toContain('40 EUR');
  });
});
