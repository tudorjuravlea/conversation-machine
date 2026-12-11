// Turn 0, the slot version and token revocation, and redaction (PLAN step 14).
import { describe, it, expect } from 'vitest';
import { fixtureBot, readJson } from '../support/fixture-bot';
import { runScenario } from '../replay/runner';
import { scenario, SLOT_PICK } from '../support/scenario';
import { startSession } from '@/lib/start-session';
import { memoryAdapter } from '@/agent/data';
import { replayClock, type Deps } from '@/lib/deps';

const seed = () => readJson('examples/makerspace/scenarios/seed/default.json') as never;

describe('turn 0 (SPEC 12.5)', () => {
  it('is canned, in state free, with the disclosure and the opener, and calls no model', async () => {
    const bot = await fixtureBot('makerspace');
    const adapter = memoryAdapter();
    const deps = { bot, adapter, model: { get specificationVersion(): never { throw new Error('no model may be touched'); } } as never, secrets: { approval: 'a b c', token: 'd e f' }, clock: replayClock } as Deps;
    const { message } = startSession(deps, { sessionId: 's1', startedAt: '2026-03-07T10:00:00Z', switches: {} });
    const t0 = adapter.session('s1').transcript!.turns[0];
    expect(t0).toMatchObject({ index: 0, role: 'assistant', state: 'free', route: 'canned', contentKeys: ['disclosure.ai', 'opener.scope'], steps: [], toolCalls: [] });
    expect(t0.at).toBe('2026-03-07T10:00:00Z');
    expect((message.parts[0] as { text: string }).text).toBe(t0.text);
  });
});

describe('slot version and tokens (SPEC 14.5)', () => {
  it('a slot change increments slotVersion and revokes every outstanding token', async () => {
    const bot = await fixtureBot('makerspace');
    const rec = await runScenario({ bot, seed: seed(), keepStore: true, scenario: scenario('slot-version', [
      { user: 'Can I book a safety induction?', model: SLOT_PICK },
    ]) });
    const store = rec.store!;
    expect(store.ctx.slotVersion).toBe(0);
    expect(store.tokens.size).toBe(1); // the slot picker's select
    const rec2 = await runScenario({ bot, seed: seed(), keepStore: true, scenario: scenario('slot-version-2', [
      { user: 'Can I book a safety induction?', model: SLOT_PICK },
      { gesture: { component: 'slot_picker', action: 'select', payload: { id: 's-1' } }, model: [] },
    ]) });
    expect(rec2.store!.ctx.slotVersion).toBe(1);
    expect(rec2.store!.tokens.size).toBe(0);
  });
});

describe('redaction (SPEC 16.6)', () => {
  it('an email typed in state free never reaches the model or the transcript: a placeholder and a digest only', async () => {
    const bot = await fixtureBot('makerspace');
    const rec = await runScenario({ bot, seed: seed(), scenario: scenario('redact-free', [
      { user: 'My email is ana.lopez@example.org, when are you open?', model: [{ text: 'You can ask me about our hours. What would you like to know?', finish: 'stop' }] },
      { user: 'Thanks. Is there anything for kids?', model: [{ text: 'Let me know what you need. Anything else?', finish: 'stop' }] },
    ]) });
    const json = JSON.stringify(rec.transcript);
    expect(json).not.toContain('ana.lopez@example.org');
    for (const c of rec.modelCalls) expect(c.prompt).not.toContain('ana.lopez');
    expect(rec.modelCalls.length).toBe(2);
    const user = (rec.transcript as { turns: { role: string; text: string; redacted?: { shape?: string; digest: string }[] }[] }).turns[1];
    expect(user.text).toBe('My email is [email#1], when are you open?');
    expect(user.redacted).toEqual([{ shape: 'email', span: [12, 21], digest: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
    expect(rec.redactedRaw).toEqual(['ana.lopez@example.org']);
  });
});
