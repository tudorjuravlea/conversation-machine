// policy.mjs — the tool table and the per-state tool policy (SPEC 11.1, 14.3, 16.3). Pure; G0, derive,
// G2, G4 and the runtime call it directly on the lock.
//
// toolTable(lock) -> [{ id, kind: "lock" | "facts" | "show", callable_by, component? }]
//   lock.tools in lock order, then facts_lookup, then one show_<componentId> per component.
// activeToolsFor(lock, state) -> tool ids the model may call in `state`, in tool-table order:
//   model-callable lock tools only in `free`; facts_lookup everywhere; a show tool where its component
//   lists the state in allowed_states. Flow-only tools are never model-callable.
// forcedToolFor(lock, state, recognised, { nodeTurn }) -> the one tool a step 0 must call, or null:
//   the node's show tool when the turn is a free-voice node's own lead (freeNode); otherwise the hand-off
//   card's show tool when an `offer-handoff` trigger fired and that card is allowed in the state.
// prepareStepFor(lock, state, recognised, stepIndex, { nodeTurn }) -> { activeTools, toolChoice }
//   step 0 of a forced turn: exactly the forced tool with toolChoice "required"; every other step:
//   activeToolsFor(state) with "auto".
// approvalFor(lock, state, tool, shown?) -> { decision: "approved" } | { decision: "denied", code, reason }; 1.7.0 (D-327): `shown`
//   adds the repeat window, code tool_recently_shown (see the block above approvalFor)
// isCommitShaped(lock, id) -> true for a commitment id or adapter intent, or an id that starts with a
//   write verb (never for show_ tools).
// nodeAt(lock, state) -> { flow, node } for a flow state, or null for `free` or an unknown state.
// Voice (SPEC 6.4.26, 1.4.0):
//   isLegacyVoice(lock)   schemaVersion below 1.2.0 and no `voice` section: read as `voice.default: approved` for its
//                         nodes (what they meant when frozen, 6.2), while its `answer` handlers and unrecognised messages
//                         keep their 1.3.0 meaning (model turns), so no transcript changes meaning (D-058);
//   voiceDefault(lock)    lock.voice.default, else `approved` for a lock below schema 1.2.0, else `free`;
//   voiceAt(lock, state)  the node's voice (`model` read as `free`), else its flow's, else the default; `free` state:
//                         the default;
//   alwaysApprovedKeys(lock)  the content keys shown verbatim in every voice: disclosure, opener, crisis and label
//                         entries, trigger content (and cases), commitment success, failure and refusal lines, tool
//                         refusal lines, privacy purposes, gap lines, forbidden-topic, off-topic and switched-off lines,
//                         repair ladder lines and the fallback; (1.7.0) demo preset lines;
//   freeNode(lock, state) the node at `state` when it is in free voice and its content_ref is not always approved
//                         (16.4: the model writes its text with the approved line as brief and fallback), else null.
// channelChain(lock, id) -> the hand-off channels to try, in order (1.5.0, D-069): the channel `id`, then each
//   channel's `fallback` in turn; a channel never appears twice, so a cycle ends the chain.
// 1.8.0 (SPEC 31.11 K2, K3; PLAN step 48):
//   closingStates(lock, closingId) -> the states where a closing can play, in lock order: `free` once when a `close`
//                         handler intent names it, and `<flow>/<node>` for every end node whose `closing` names it. The
//                         closing's card must be allowed in each (CM-FLOW-007);
//   shapedKeys(lock)      the content keys of the refusal shape's class (K3): kind refusal and fallback, gap lines,
//                         forbidden-topic, off-topic, switched-off and scope.out lines, tool and commitment refusal-code
//                         lines (except the engine's stale_readback), and repair.fallback; never a `handoff` scope.out
//                         destination's line or any content of kind `handoff` (the offer itself). A turn showing one shows no
//                         hand-off card unless a trigger fired on the message it answers (D-128, CM-REPAIR-008).
//                         The one definition of the class: CM-LOCK-046 (g0-voice.mjs), CM-REPAIR-008 and the runtime
//                         all read it (D-193).

const WRITE_VERBS = ['book', 'buy', 'cancel', 'commit', 'confirm', 'create', 'delete', 'order', 'pay', 'post', 'purchase',
  'register', 'remove', 'reserve', 'save', 'send', 'sign', 'submit', 'transfer', 'update', 'write'];

export function nodeAt(lock, state) {
  if (!state || state === 'free') return null;
  const [flowId, nodeId] = state.split('/');
  const flow = lock.flows.find((f) => f.id === flowId);
  const node = flow?.nodes.find((n) => n.id === nodeId);
  return node ? { flow, node } : null;
}

const semverLess = (v, w) => {
  const a = String(v ?? '0.0.0').split('.').map(Number);
  const b = w.split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== b[k]) return (a[k] || 0) < b[k];
  return false;
};
export function isLegacyVoice(lock) {
  return !lock.voice && semverLess(lock.meta?.schemaVersion, '1.2.0');
}
export function voiceDefault(lock) {
  return lock.voice?.default ?? (semverLess(lock.meta?.schemaVersion, '1.2.0') ? 'approved' : 'free');
}
const norm = (v) => (v === 'model' ? 'free' : v);
export function voiceAt(lock, state) {
  const at = nodeAt(lock, state);
  if (!at) return voiceDefault(lock);
  return norm(at.node.voice) ?? at.flow.voice ?? voiceDefault(lock);
}
export function alwaysApprovedKeys(lock) {
  const k = new Set();
  const add = (x) => { if (x) k.add(x); };
  for (const c of lock.approved_content ?? []) if (['disclosure', 'opener', 'crisis', 'label'].includes(c.kind)) add(c.key);
  for (const t of lock.escalation?.triggers ?? []) { add(t.content_ref); for (const c of t.cases ?? []) add(c.content_ref); }
  for (const m of lock.commitments ?? []) { add(m.success_ref); add(m.failure_ref); for (const r of m.refusal_codes ?? []) add(r.content_ref); }
  for (const t of lock.tools ?? []) for (const r of t.refusal?.codes ?? []) add(r.content_ref);
  for (const f of lock.privacy?.fields ?? []) { add(f.purpose_ref); add(f.retention_ref); }
  const contact = lock.escalation?.payload?.contact;
  add(contact?.ask_ref);
  for (const f of contact?.fields ?? []) { add(f.label_ref); add(f.placeholder_ref); }
  for (const f of lock.facts ?? []) add(f.gap_handling?.content_ref);
  for (const f of lock.scope?.forbidden_topics ?? []) add(f.content_ref);
  add(lock.scope?.off_topic?.content_ref);
  for (const i of lock.intents ?? []) add(i.handler?.switch_off?.content_ref);
  for (const l of lock.repair?.ladders ?? []) for (const x of [...(l.no_match ?? []), ...(l.no_input ?? [])]) add(x);
  add(lock.repair?.fallback);
  // 1.7.0 (D-310): a demo preset's confirmation line is always shown verbatim.
  for (const p of lock.demo_presets ?? []) add(p.content_ref);
  return k;
}
export function channelChain(lock, id) {
  const out = [];
  let c = (lock.escalation?.channels ?? []).find((x) => x.id === id);
  while (c && !out.includes(c)) {
    out.push(c);
    c = c.fallback ? lock.escalation.channels.find((x) => x.id === c.fallback) : undefined;
  }
  return out;
}
export function closingStates(lock, closingId) {
  const out = [];
  if ((lock.intents ?? []).some((i) => i.handler?.kind === 'close' && i.handler.closing === closingId)) out.push('free');
  for (const f of lock.flows ?? []) for (const n of f.nodes) if (n.kind === 'end' && n.closing === closingId) out.push(`${f.id}/${n.id}`);
  return out;
}
export function shapedKeys(lock) {
  const k = new Set();
  const add = (x) => { if (x) k.add(x); };
  for (const c of lock.approved_content ?? []) if (c.kind === 'refusal' || c.kind === 'fallback') add(c.key);
  for (const f of lock.facts ?? []) add(f.gap_handling?.content_ref);
  for (const f of lock.scope?.forbidden_topics ?? []) add(f.content_ref);
  add(lock.scope?.off_topic?.content_ref);
  // A scope.out entry whose destination is the hand-off says the offer itself (D-168): not a refusal.
  for (const o of lock.scope?.out ?? []) if (o.destination?.kind !== 'handoff') add(o.destination?.content_ref);
  for (const i of lock.intents ?? []) add(i.handler?.switch_off?.content_ref);
  for (const t of lock.tools ?? []) for (const r of t.refusal?.codes ?? []) if (r.code !== 'stale_readback') add(r.content_ref);
  for (const m of lock.commitments ?? []) for (const r of m.refusal_codes ?? []) if (r.code !== 'stale_readback') add(r.content_ref);
  add(lock.repair?.fallback);
  // A hand-off line is the offer, never the refusal, even where an author reused it for one of the places above.
  for (const c of lock.approved_content ?? []) if (c.kind === 'handoff') k.delete(c.key);
  return k;
}
export function freeNode(lock, state) {
  const at = nodeAt(lock, state);
  if (!at || voiceAt(lock, state) !== 'free') return null;
  if (at.node.content_ref && alwaysApprovedKeys(lock).has(at.node.content_ref)) return null;
  return at.node;
}

export function toolTable(lock) {
  return [
    ...lock.tools.map((t) => ({ id: t.id, kind: 'lock', callable_by: [...t.callable_by] })),
    { id: 'facts_lookup', kind: 'facts', callable_by: ['model'] },
    ...lock.components.map((c) => ({ id: `show_${c.id}`, kind: 'show', callable_by: ['model'], component: c.id })),
  ];
}

export function isCommitShaped(lock, id) {
  if (id.startsWith('show_')) return false;
  if (lock.commitments.some((c) => c.id === id || c.adapter?.intent === id)) return true;
  return WRITE_VERBS.some((v) => id === v || id.startsWith(`${v}_`));
}

export function activeToolsFor(lock, state) {
  return toolTable(lock).filter((t) => {
    if (t.kind === 'lock') return state === 'free' && t.callable_by.includes('model');
    if (t.kind === 'facts') return true;
    return lock.components.find((c) => c.id === t.component)?.allowed_states.includes(state) ?? false;
  }).map((t) => t.id);
}

export function forcedToolFor(lock, state, recognised = [], { nodeTurn = false } = {}) {
  if (nodeTurn) {
    const at = nodeAt(lock, state);
    if (at && freeNode(lock, state) && at.node.component) return `show_${at.node.component}`;
  }
  if (recognised.some((r) => r.kind === 'trigger' && r.action === 'offer-handoff')) {
    const card = lock.components.find((c) => c.kind === 'handoff_card' && c.allowed_states.includes(state));
    if (card) return `show_${card.id}`;
  }
  return null;
}

export function prepareStepFor(lock, state, recognised = [], stepIndex = 0, opts = {}) {
  const forced = forcedToolFor(lock, state, recognised, opts);
  if (forced && stepIndex === 0) return { activeTools: [forced], toolChoice: 'required' };
  // 16.4 (1.4.0): a free node without a component is one step with no tools.
  if (opts.nodeTurn && stepIndex === 0) { const n = freeNode(lock, state); if (n && !n.component) return { activeTools: [], toolChoice: 'none' }; }
  return { activeTools: activeToolsFor(lock, state), toolChoice: 'auto' };
}

// 1.7.0 (PLAN step 68, D-327; SPEC 6.4.19, 14.6, 16.3): the repeat window of a component.
// A "turn" for the window is a user turn: the number of `user` turns in the session transcript up to the call (an
// assistant turn after a gesture has no user turn of its own, so it shares its predecessor's number). A component with
// `repeat` is shown by a model show call at turn n; that call is in the window while now - n <= not_within_turns
// (`not_within_turns: 1`: denied at n and n + 1, allowed at n + 2), and for ever with `once_per: session`.
// Only MODEL show calls count (toolCalls `by: model`, `show_<id>`, output-available, `shown: true`): a flow node's render,
// a closing's card, a server-attached card and a forced call are the lock's decisions, are never denied by the window and do not
// count toward it. The log is read from the session transcript (server state), never from the client.
//   shownLogOf(turns) -> [{ component, at }] the shows so far, `at` the user-turn count they were made in;
//   userTurnsIn(turns) -> the user-turn count; repeatBlocks(repeat, atList, now) -> true when `now` is in the window.
// A forced call (E68-01; D-327): step 0 of a forced turn has exactly one active tool and `toolChoice: required` (a free-voice
// node's card, an offer-handoff card; forcedToolFor). The lock demanded it, so the window neither denies it nor counts it;
// the transcript says so itself (steps[0]), so G3 and shownLogOf need no extra field. isModelShow is the one test of
// "a show the window counts", shared by shownLogOf and G3: a model call of a show tool that succeeded, not forced.
export const isForcedCall = (turn, c) => c.by === 'model' && c.step === 0 && turn.steps?.[0]?.toolChoice === 'required'
  && turn.steps[0].activeTools?.length === 1 && turn.steps[0].activeTools[0] === c.tool;
export const isModelShow = (turn, c) => c.by === 'model' && c.tool.startsWith('show_') && c.status === 'output-available'
  && c.output?.shown === true && !isForcedCall(turn, c);
export const userTurnsIn = (turns) => turns.filter((t) => t.role === 'user').length;
export function shownLogOf(turns) {
  const log = [];
  let at = 0;
  for (const t of turns) {
    if (t.role === 'user') at++;
    if (t.role !== 'assistant') continue;
    for (const c of t.toolCalls ?? []) if (isModelShow(t, c)) log.push({ component: c.tool.slice(5), at });
  }
  return log;
}
export function repeatBlocks(repeat, atList, now) {
  if (!repeat || !atList.length) return false;
  if (repeat.once_per === 'session') return true;
  return atList.some((a) => now - a <= repeat.not_within_turns);
}

// approvalFor(lock, state, tool, shown?) -> { decision, code?, reason? }. `shown` is { log, now } (the shows so far,
// this turn's earlier ones included, and the current user-turn count); without it the window is not checked (derive,
// G2 and G4 judge the state policy alone). A denial carries its engine code: tool_not_allowed or tool_recently_shown.
/** @param {{ log: { component: string, at: number }[], now: number } | null | undefined} [shown] */
export function approvalFor(lock, state, tool, shown = null) {
  if (activeToolsFor(lock, state).includes(tool)) {
    const comp = tool.startsWith('show_') ? lock.components.find((c) => `show_${c.id}` === tool) : null;
    if (comp?.repeat && shown && repeatBlocks(comp.repeat, shown.log.filter((x) => x.component === comp.id).map((x) => x.at), shown.now)) {
      return { decision: 'denied', code: 'tool_recently_shown', reason: `tool ${tool} was shown inside its repeat window (${comp.repeat.once_per ? 'once per session' : `not within ${comp.repeat.not_within_turns} turns`})` };
    }
    return { decision: 'approved' };
  }
  const known = toolTable(lock).find((t) => t.id === tool);
  if (!known) return { decision: 'denied', code: 'tool_not_allowed', reason: `tool ${tool} is not in the tool table` };
  return { decision: 'denied', code: 'tool_not_allowed', reason: `tool ${tool} is not allowed in state ${state}` };
}
