// The agent's two lines (PLAN step 15; SPEC 14.3, 16.3 step 5): a model call to a tool outside activeTools ends as an
// output-error with tool_not_active, with no approval call and no execution; with activeTools widened in a test double,
// toolApproval denies the tool the state forbids, and the part is output-denied with approval.reason tool_not_allowed.
import { describe, it, expect } from 'vitest';
import { ToolLoopAgent, type UIMessageChunk } from 'ai';
import { handleTurn } from '@/lib/handle-turn';
import { scriptedModel } from '../replay/scripted';
import { testDeps, session, userMsg, lock } from './helpers';

const forbiddenInFree = () => lock.components.find((c: { allowed_states: string[] }) => !c.allowed_states.includes('free'));
/** A valid model input for a component's show tool (so only the policy can refuse it). */
const validInput = (comp: { props: Record<string, { source: string; schema: { enum?: string[] } }> }) =>
  Object.fromEntries(Object.entries(comp.props).filter(([, d]) => d.source === 'model').map(([k, d]) => [k, d.schema.enum?.[0] ?? 'Here you go.']));

async function drain(s: ReadableStream<UIMessageChunk>) {
  const out: UIMessageChunk[] = [];
  for await (const c of s as unknown as AsyncIterable<UIMessageChunk>) out.push(c);
  return out;
}

function spyAgent(widen: boolean, seen: { approvals: string[]; executed: string[] }) {
  return (settings: unknown) => {
    const s = settings as { tools: Record<string, { execute?: (...a: unknown[]) => unknown }>; toolApproval: (o: { toolCall: { toolName: string } }) => unknown; prepareStep: (o: { stepNumber: number }) => { activeTools: string[] } };
    for (const [name, t] of Object.entries(s.tools)) {
      const ex = t.execute;
      if (ex) t.execute = (...a: unknown[]) => { seen.executed.push(name); return ex(...a); };
    }
    const approve = s.toolApproval;
    s.toolApproval = (o) => { seen.approvals.push(o.toolCall.toolName); return approve(o); };
    if (widen) { const prep = s.prepareStep; s.prepareStep = (o) => ({ ...prep(o), activeTools: Object.keys(s.tools) }); }
    return new ToolLoopAgent(s as never);
  };
}

describe('agent: inactive tool and toolApproval', () => {
  it('a call to a tool outside activeTools: output-error, tool_not_active, no approval call, no execution', async () => {
    const comp = forbiddenInFree();
    const tool = `show_${comp.id}`;
    const scripted = scriptedModel();
    scripted.load(0, [{ toolCalls: [{ tool, input: validInput(comp) }], finish: 'tool-calls' }, { text: 'What would you like to know?', finish: 'stop' }]);
    const seen = { approvals: [] as string[], executed: [] as string[] };
    const deps = testDeps({ model: scripted.model as never, createAgent: spyAgent(false, seen) });
    const s = session(deps);
    const chunks = await drain(await handleTurn({ request: { sessionId: s.id, messages: [s.message, userMsg('u1', 'What can you do?')] }, deps }));
    expect(seen.approvals).not.toContain(tool);
    expect(seen.executed).not.toContain(tool);
    expect(chunks.find((c) => c.type === 'tool-input-error')).toMatchObject({ errorText: 'tool_not_active' });
    const turn = s.store.transcript!.turns.at(-1)!;
    expect(turn.toolCalls.find((c: { by: string }) => c.by === 'model')).toMatchObject({ tool, status: 'output-error', refusal: { code: 'tool_not_active' } });
  });

  it('with activeTools widened, toolApproval denies the disallowed tool: output-denied, approval.reason tool_not_allowed', async () => {
    const comp = forbiddenInFree();
    const tool = `show_${comp.id}`;
    const scripted = scriptedModel();
    scripted.load(0, [{ toolCalls: [{ tool, input: validInput(comp) }], finish: 'tool-calls' }, { text: 'What would you like to know?', finish: 'stop' }]);
    const seen = { approvals: [] as string[], executed: [] as string[] };
    const deps = testDeps({ model: scripted.model as never, createAgent: spyAgent(true, seen) });
    const s = session(deps);
    const chunks = await drain(await handleTurn({ request: { sessionId: s.id, messages: [s.message, userMsg('u1', 'What can you do?')] }, deps }));
    expect(seen.approvals).toContain(tool);
    expect(seen.executed).not.toContain(tool);
    const response = chunks.find((c) => c.type === 'tool-approval-response') as { approved: boolean; reason: string };
    expect(response).toMatchObject({ approved: false, reason: 'tool_not_allowed' });
    expect(chunks.some((c) => c.type === 'tool-output-denied')).toBe(true);
    const turn = s.store.transcript!.turns.at(-1)!;
    expect(turn.toolCalls.find((c: { by: string }) => c.by === 'model')).toMatchObject({ tool, status: 'output-denied', refusal: { code: 'tool_not_allowed' } });
  });
});
