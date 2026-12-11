// drive.ts — exchanges from `free` to a flow node along default edges (shared by the free-node and side-question tests).
import { freeNode } from '@engine/policy.mjs';
import type { Exchange } from '../replay/runner';
import type { Lock } from '@/lib/bot';

export type Node = { id: string; kind: string; voice?: string; component?: string; content_ref?: string; next?: { default?: string } };
export type Flow = { id: string; nodes: Node[]; start: string };
/**
 * Exchanges from `free` to the flow node `target` along default edges (a small copy of the engine pack's driveTo, so
 * the test runs in a generated app too): the entry intent's first corpus sentence, then a value for each ask node on
 * the way (a gesture on an option list, a typed name, e-mail or text), with a free node's forced show tool scripted.
 */
export function driveTo(l: Lock, st: string, language: string): Exchange[] | null {
  const [flowId, nodeId] = st.split('/');
  const flow = (l.flows as Flow[]).find((f) => f.id === flowId);
  const intent = l.intents.find((i: { handler?: { kind: string; flow?: string }; recogniser?: unknown }) => i.handler?.kind === 'flow' && i.handler.flow === flowId && i.recogniser);
  const phrase = intent?.recogniser?.corpus?.must_match?.[language]?.[0];
  if (!flow || !phrase) return null;
  const node = (id?: string) => flow.nodes.find((n) => n.id === id);
  const settle = (id?: string) => { let n = node(id); for (let k = 0; n && k < 50 && (n.kind === 'say' || n.kind === 'tool'); k++) n = node(n.next?.default); return n; };
  const landing = (n: Node) => (n.component && freeNode(l, `${flowId}/${n.id}`) ? [{ toolCalls: [{ tool: `show_${n.component}`, input: {} }], finish: 'tool-calls' as const }, { text: '', finish: 'stop' as const }] : []);
  const VALUES: Record<string, string> = { name: 'Alex', email: 'free.node@example.org', text: 'A short note' };
  let n = settle(flow.start);
  const out: Exchange[] = [{ user: phrase, model: n ? landing(n) : [] }];
  for (let k = 0; n && k < 20; k++) {
    if (n.id === nodeId) return out;
    if (n.kind !== 'ask') return null;
    const slot = l.slots.find((x: { id: string }) => x.id === (n as unknown as { slot: string }).slot);
    const answer: Exchange = slot?.type === 'option_ref' && n.component ? { gesture: { component: n.component, action: 'select', payload: { id: '$first' } }, model: [] } : { user: VALUES[slot?.type] ?? VALUES.text, model: [] };
    n = settle(n.next?.default);
    if (n) answer.model = landing(n);
    out.push(answer);
  }
  return null;
}

