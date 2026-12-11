// The 1.3.0 pieces of SPEC 16.3 step 2 and 16.6 on the `features` base (PLAN step 14): free-text shape redaction,
// detectLanguage with `by: detect` flags under match_user (on the external-es bot since PLAN step 41), and a trigger
// under a `say` case.
import { describe, it, expect } from 'vitest';
import { fixtureBot } from '../support/fixture-bot';
import { runScenario } from '../replay/runner';
import { scenario } from '../support/scenario';

type T = { turns: { role: string; kind?: string; by?: string; value?: string; language?: string; text: string; route?: string; components?: unknown[]; contentKeys?: string[]; redacted?: { shape?: string; digest: string; span: number[] }[] }[] };

describe('features base', () => {
  it('a phone number typed in a free question never reaches the mock model or the transcript', async () => {
    const bot = await fixtureBot('features');
    const rec = await runScenario({ bot, seed: {}, scenario: scenario('ft-phone', [
      { user: 'Can you call me on 600 123 456 about the open evening?', model: [{ text: 'I can only reply here. What would you like to know?', finish: 'stop' }] },
    ]) });
    const t = rec.transcript as T;
    expect(t.turns[1].text).toBe('Can you call me on [phone#1] about the open evening?');
    expect(t.turns[1].redacted).toEqual([{ shape: 'phone', span: [19, 28], digest: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
    expect(JSON.stringify(t)).not.toContain('600 123 456');
    expect(rec.modelCalls.length).toBe(1);
    expect(rec.modelCalls[0].prompt).not.toContain('600 123 456');
    expect(rec.modelCalls[0].prompt).toContain('[phone#1]');
  });

  // The language switch runs on the en and es bot of fixtures/profiles/external-es (PLAN step 41): es is an external
  // profile, carried to the runtime in the bundle.
  it('a user turn in the other language writes a by: detect flag and the reply is in that language; "ok" does not', async () => {
    const bot = await fixtureBot('external-es');
    const rec = await runScenario({ bot, seed: {}, scenario: scenario('ft-detect', [
      { user: 'Hola, ¿cuándo abre el mostrador?', model: [{ text: 'Puedo ayudarte con eso. ¿Qué día te interesa?', finish: 'stop' }] },
      { user: 'ok', model: [{ text: '¿Algo más?', finish: 'stop' }] },
    ]) });
    const t = rec.transcript as T;
    expect(t.turns[1]).toMatchObject({ role: 'user', language: 'es' });
    expect(t.turns[2]).toMatchObject({ role: 'event', kind: 'flag', value: 'es', by: 'detect' });
    expect(t.turns[3]).toMatchObject({ role: 'assistant', language: 'es' });
    expect(t.turns[4]).toMatchObject({ role: 'user', language: 'es', text: 'ok' });
    expect(t.turns[5]).toMatchObject({ role: 'assistant', language: 'es' });
    expect(t.turns.filter((x) => x.kind === 'flag').length).toBe(1);
  });

  it('a trigger under a say case gives a canned turn with no hand-off card', async () => {
    const bot = await fixtureBot('features');
    const rec = await runScenario({ bot, seed: {}, scenario: scenario('ft-say', [
      { user: 'Can I talk to a person?', model: [] },
    ], { switches: { season: 'break' } }) });
    const t = rec.transcript as T;
    expect(t.turns[2]).toMatchObject({ role: 'assistant', route: 'canned', contentKeys: ['handoff.closed'], components: [] });
    expect(rec.modelCalls.length).toBe(0);
  });
});
