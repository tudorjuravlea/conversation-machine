// /api/gesture (PLAN step 15, SPEC 14.5): a gesture without a valid token is refused, a reused token is refused, and a
// token minted before a slot change is refused with `stale_readback`.
import { describe, it, expect } from 'vitest';
import { POST } from '@/app/api/gesture/route';
import { renderComponent, type TurnState } from '@/lib/components';
import { testDeps, session, lang, lock, SECRETS } from './helpers';

const post = (body: unknown) => POST(new Request('http://local.test/api/gesture', { method: 'POST', body: JSON.stringify(body) }));

function shown(deps: ReturnType<typeof testDeps>, s: ReturnType<typeof session>) {
  // A component allowed in `free` with a non-commit action, rendered as the server renders it.
  const comp = lock.components.find((c: { allowed_states: string[]; actions: { kind: string }[] }) => c.allowed_states.includes('free') && c.actions.some((a) => a.kind !== 'commit'));
  expect(comp, 'a component in free with a non-commit action').toBeTruthy();
  const turn: TurnState = { index: 1, at: '2026-03-07T10:00:01Z', lang, state: 'free', calls: [], components: [], parts: new Map(), committed: new Set() };
  const input = Object.fromEntries(Object.entries(comp.props).filter(([, d]) => (d as { source: string }).source === 'model').map(([k, d]) => [k, (d as { schema: { enum?: string[] } }).schema.enum?.[0] ?? 'Here you go.']));
  const r = renderComponent({ bot: deps.bot, store: s.store, secret: SECRETS.token, turn, componentId: comp.id, modelInput: input, toolCall: { id: 'tc-1-1', sdkId: 'k1' } });
  expect(r.ok).toBe(true);
  if (!r.ok) throw new Error('not rendered');
  const action = r.part.actions.find((a) => a.kind !== 'commit')!;
  const payload = r.part.kind === 'option_chips' ? { id: (r.part.props.options as { id: string }[])[0].id } : {};
  return { part: r.part, action, payload };
}

describe('/api/gesture', () => {
  it('refuses a gesture without a valid token', async () => {
    const deps = testDeps();
    const s = session(deps);
    const { part, action, payload } = shown(deps, s);
    for (const token of [undefined, 'garbage', `${action.token}x`, action.token.replace(/^./, (c) => (c === 'A' ? 'B' : 'A'))]) {
      const res = await post({ sessionId: s.id, token, instanceId: part.instanceId, action: action.id, payload });
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ ok: false, code: 'token_invalid', continue: false });
    }
    expect(s.store.transcript!.turns.length).toBe(1);
  });

  it('takes a valid token once and refuses it when reused', async () => {
    const deps = testDeps();
    const s = session(deps);
    const { part, action, payload } = shown(deps, s);
    const body = { sessionId: s.id, token: action.token, instanceId: part.instanceId, action: action.id, payload };
    const first = await (await post(body)).json();
    expect(first).toMatchObject({ ok: true, continue: true });
    const turns = s.store.transcript!.turns.length;
    const again = await post(body);
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ ok: false, code: 'token_reused' });
    expect(s.store.transcript!.turns.length).toBe(turns);
  });

  it('refuses a token minted before a slot change with stale_readback, and writes nothing for a non-commit action', async () => {
    const deps = testDeps();
    const s = session(deps);
    const { part, action, payload } = shown(deps, s);
    s.store.ctx = { ...s.store.ctx, slotVersion: s.store.ctx.slotVersion + 1 }; // what any slot change does
    const res = await post({ sessionId: s.id, token: action.token, instanceId: part.instanceId, action: action.id, payload });
    expect(await res.json()).toMatchObject({ ok: false, code: 'stale_readback' });
    expect(s.store.transcript!.turns.length).toBe(1);
  });

  it('a token of another session is refused', async () => {
    const deps = testDeps();
    const a = session(deps, 'session-test-a');
    const b = session(deps, 'session-test-b');
    const { part, action, payload } = shown(deps, a);
    const res = await post({ sessionId: b.id, token: action.token, instanceId: part.instanceId, action: action.id, payload });
    expect(await res.json()).toMatchObject({ ok: false, code: 'token_invalid' });
  });
});
