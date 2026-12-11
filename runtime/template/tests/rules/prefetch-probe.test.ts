// prefetch-probe.test.ts — the five-minute SDK probe of PLAN step 34 (as step 13 did for the agent): on the pinned
// `ai`, an assistant message holding a facts_lookup tool call and its result, appended to the history before step 0,
//   1. passes validateUIMessages with the generated tools (so the history check of SPEC 16.3 step 6 accepts it);
//   2. converts to model messages as an assistant tool-call message and a tool-result message;
//   3. is accepted by a ToolLoopAgent: the model's step-0 prompt holds the call and its result, and the step runs.
// Result recorded in docs/components/sdk-probe.md ("present": no fallback needed).
import { describe, it, expect } from 'vitest';
import { ToolLoopAgent, convertToModelMessages, safeValidateUIMessages, type UIMessage } from 'ai';
import { fixtureBot } from '../support/fixture-bot';
import { validationTools } from '@/lib/history';
import { scriptedModel } from '../replay/scripted';

describe('SDK probe: a server facts result appended before step 0', () => {
  it('validates, converts and reaches the model at step 0', async () => {
    const bot = await fixtureBot('features');
    const output = { facts: [{ id: 'fact.hours', text: 'The desk is open on weekdays.' }] };
    const history: UIMessage[] = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'When are you open?' }] },
      { id: 'prefetch-1', role: 'assistant', parts: [{ type: 'tool-facts_lookup', toolCallId: 'prefetch-1', state: 'output-available', input: { topic: 'hours' }, output } as never] },
    ];
    const v = await safeValidateUIMessages({ messages: history, tools: validationTools(bot) as never });
    expect(v.success).toBe(true);
    const messages = await convertToModelMessages(history);
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'tool']);
    const scripted = scriptedModel();
    scripted.load(0, [{ text: 'The desk is open on weekdays.', finish: 'stop' }]);
    const agent = new ToolLoopAgent({ model: scripted.model as never, instructions: 'Answer.' });
    const r = await agent.stream({ messages });
    let text = '';
    for await (const t of r.textStream) text += t;
    expect(text).toBe('The desk is open on weekdays.');
    expect(scripted.calls.length).toBe(1);
    const prompt = JSON.parse(scripted.calls[0].prompt) as { role: string; content: { type: string; toolName?: string; output?: unknown }[] }[];
    const call = prompt.find((m) => m.role === 'assistant')!.content.find((c) => c.type === 'tool-call');
    const result = prompt.find((m) => m.role === 'tool')!.content.find((c) => c.type === 'tool-result');
    expect(call?.toolName).toBe('facts_lookup');
    expect(result?.output).toEqual({ type: 'json', value: output });
  });
});
