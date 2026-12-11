// handle-turn.ts — handleTurn({ request, deps }) -> UI message stream: the whole turn pipeline (SPEC 16.3). The chat
// route and the replay runner both call it; nothing in the pipeline lives only in the route.
//
// The request carries the client's UIMessage history, the session id, `language` and `afterGesture`. Anything else in
// it (switches, a state, a slot) is never read: switches come from the session (server configuration), flow state
// and slots from the session store. The client history is only validated (step 0): the model is fed from the
// session transcript (serverHistory), and from the client the turn takes only the new user message's id and text
// (M3-EVAL E3-01, M5-EVAL E5-06).
//   0. History check (SPEC 16.3 step 6): tool names against the tool table (no dynamic-tool part) and the generated
//      schemas. A failure is one error chunk `history_invalid`: no write, no model call.
//   1. Language: a `language` in meta.languages that differs from the one in force writes a client `flag` event.
//   2. What the request is:
//        afterGesture  the gesture endpoint applied a gesture: its assistant turn is owed (with no gesture pending,
//                      the request changes nothing);
//        a user message the server has not seen: redaction (fields and shapes), language detection under
//                      match_user (a `by: detect` flag after the user turn), transition.applyUser (listen slots,
//                      recognisers, slot parsing, repair), the user turn;
//        an assistant message holding an approval response: refused with `approval_invalid` (the server decides every
//                      approval itself and never holds one for the client; a replay or forgery, E5-06);
//        anything else changes nothing.
//   3. Flow tool nodes run through DataAdapter.read (`by: flow` calls) until the flow waits for the user.
//   4. Canned short-circuit: when the lock requires an approved turn (approved lines, `voice: approved` nodes,
//      forbidden and off-topic lines, fixed trigger content, switched-off handlers, commit results), the turn streams
//      in the agent chunk shape with no model call; a node's component is rendered by the server.
//   5. Otherwise the agent runs (agent/agent.ts) on the server history; its stream goes through agent/transforms.ts
//      and toUIMessageStream({ onError, sendReasoning: false, sendSources: false }) (lib/errors.ts).
// Deployment limits (lib/limits.ts, M6-EVAL E6-05): a valid new turn (a new user message within the length cap, or an
// owed gesture turn) is refused with the limit answer, before anything is written, when the daily cap is reached; a
// turn that is about to call the model spends one unit of the daily cap. Rejected, empty and canned requests spend none.
// A user text longer than MAX_USER_TEXT (or the deployment's CM_MAX_USER_CHARS, lib/limits.ts) is refused with `message_too_long` (nothing written, no model call), and a
// turn that arrives while a gesture of the session is being applied is refused with `session_busy` (E3-03, E3-04).
//   6. The assistant turn is written to the transcript when the stream ends (nothing is written for a turn that
//      produced nothing but an error).
// 1.4.0 (PLAN step 34; SPEC 11.2, 16.4, 16.9):
//   - facts prefetch: before every model turn of a lock that prefetches (schema 1.2.0 on), the engine's selectFacts
//     picks the facts from the redacted user text of this turn (none after a gesture), the intent a chip tap routed to
//     (D-330, pending.tapped), the state and the previous server result; the result is recorded first among the turn's
//     calls as `facts_lookup` with `by: "server"` and no step, and given to the model, for this turn only, as one assistant message holding that call and its result;
//   - a free-voice node without a component is one model step with no tools; its text is held until it passes the
//     engine's node checks (textrules.mjs nodeCheckFailures, the brief's figures licensed), else the node's approved
//     line shows and the turn records `fallback: "approved"`; every free node's turn gets its brief (the approved line
//     as the meaning to convey) in the instructions;
//   - 1.5.0 (D-071): a wellbeing trigger's turn is canned: its approved line and, when it offers the hand-off, the
//     hand-off card allowed in `free`, rendered by the server (so the card has no AI summary);
//   - a user turn that fills a free-text privacy field with send_to_model false (the anonymous feedback), and every user
//     turn typed inside that field's flow (E5-04, E5-15), never reaches the model: the history shows the field's
//     placeholder in its place.
// 1.8.0 (PLAN step 48; SPEC 31.11 K2, K3):
//   - a closing (a `close` intent, or an end node with `closing`) is a canned turn composed in a fixed order: the lines owed
//     before it and its next-step line, then its link rendered by the server ("<label>: <url>"), then its card, then its
//     closing line last; the transcript turn names the closing (`closing`);
//   - a canned turn that shows a refusal-shaped line (policy.mjs shapedKeys) never shows a hand-off card unless a trigger
//     fired on the message it answers (D-128): the route to a person is in its words, and a protest on the next message
//     offers the card (transition.mjs).
// 1.7.0 (D-328; SPEC 6.4.13, 14.2): next-step chips. After an answer or content turn of an intent that declares `next`
// (pending.next, set by the engine only in `free`, after no crisis), the server appends that option_chips instance with no model
// call and no model-written label, recorded as a server-rendered component (no show call), unless the turn already holds an
// option-bearing component (a model call of the same chips included, so there is never a duplicate), a hand-off card or a
// refusal-shaped line (nextChips below). D-330: the engine also sets pending.next for a model turn in `free` that answers an
// informational intent from the facts (transition.mjs answeredIntent), so the chips follow it on the stream's finish the same way.
// 1.7.0 (PLAN step 62, D-310; SPEC 6.4.28): a user message that fires a demo preset (transition.mjs; crisis triggers
// win) is answered by a canned turn with the preset's approved line, after a `preset` event ({ kind: 'preset', preset })
// written right after the user turn (and its detect flag). From then on this session's facts are filtered by the
// preset's date (presets.mjs factDate: the prefetch here, facts_lookup in agent/tools.ts, record-fed cards in
// lib/components.ts) and its switches are store.ctx.switches as the preset set them. Only recognised user text sets a
// preset: no request field is read for it, and the clock still drives ids, tokens, limits and timestamps.
// 1.7.0 (PLAN step 68, D-327): a model turn carries `turn.shown`, the session's earlier model shows (policy.mjs shownLogOf, read
// from the session transcript) and the user-turn count; agent/agent.ts gives it to the show approval, which denies a show
// inside a component's `repeat` window with `tool_recently_shown`. Canned renders (nodes, closings, offers) are exempt.
import { convertToModelMessages, type UIMessage, type UIMessageChunk } from 'ai';
import { applyUser, applyFlag, applyToolResult, inPrivateText, privateTextField, closingParts } from '@engine/transition.mjs';
import { nodeAt, forcedToolFor, freeNode, isLegacyVoice, shapedKeys, shownLogOf, userTurnsIn } from '@engine/policy.mjs';
import { selectFacts } from '@engine/facts.mjs';
import { factDate } from '@engine/presets.mjs';
import { detectLanguage } from '@engine/text.mjs';
import { getPointer } from '@engine/json.mjs';
import { say, type Bot } from './bot';
import type { Deps } from './deps';
import type { SessionStore } from '@/agent/data';
import { append, nextTurn, nextId } from './transcript';
import { redactUserText } from './redact';
import { checkHistory } from './history';
import { onErrorFor } from './errors';
import { composedChunks, streamOf, type Piece } from './canned';
import { renderComponent, type TurnCall, type TurnState, type UiPart, type Payload } from './components';
import { buildTools, unvaultDeep } from '@/agent/tools';
import { agentSettings, createAgent as defaultCreateAgent } from '@/agent/agent';
import { turnTransform, type TurnRun } from '@/agent/transforms';
import { handoffContext, rememberHandoff as remember } from './handoff';
import { limitStream } from './limits';

/** The longest user text a turn takes, in Unicode code points (M3-EVAL E3-04; D-045; 1.8.1, M6-EVAL E6-22: an emoji is
 *  one character, not two code units). The body cap (lib/request.ts) bounds the bytes. */
export const MAX_USER_TEXT = 4000;

export type TurnRequest = { sessionId: string; messages?: UIMessage[]; language?: unknown; afterGesture?: unknown; [k: string]: unknown };

const errorStream = (code: string) => streamOf([{ type: 'error', errorText: code } as UIMessageChunk]);
/** The daily cap is reached (deps.limits, lib/limits.ts): the limit answer; nothing is written and no model is called. */
const dailyCapped = (deps: Deps, store: SessionStore) => {
  deps.log?.({ event: 'turn-limited', code: 'daily_cap' });
  return limitStream(deps.bot, store.ctx?.language ?? deps.bot.lock.meta.defaultLanguage, 'daily_cap');
};
const noChange = () => streamOf([]);

/** A turn that continues the client's last assistant message: its `start` chunk carries no message id. */
const continuing = (s: ReadableStream<UIMessageChunk>) => s.pipeThrough(new TransformStream<UIMessageChunk, UIMessageChunk>({
  transform(c, ctl) { if (c.type === 'start') { const { messageId: _drop, ...rest } = c as { messageId?: string }; ctl.enqueue(rest as UIMessageChunk); } else ctl.enqueue(c); },
}));

const textOf = (m: UIMessage) => (m.parts ?? []).filter((p) => p.type === 'text').map((p) => (p as { text: string }).text).join('');

/** The transcript form of a tool call (raw values; append() scrubs them). */
function callRecord(c: TurnCall) {
  const r: Record<string, unknown> = { id: c.id, tool: c.tool, by: c.by };
  if (c.by === 'model') r.step = c.step ?? 0;
  r.input = c.input ?? {};
  r.status = c.status ?? 'output-error';
  if (c.status === 'output-available') r.output = c.output;
  if (c.error && c.status === 'output-error') r.error = c.error;
  if (c.refusal) r.refusal = c.refusal;
  return r;
}

function committedSinceUser(store: SessionStore): Set<string> {
  const turns = store.transcript!.turns;
  const lastUser = turns.map((t) => t.role).lastIndexOf('user');
  return new Set(turns.slice(lastUser + 1).filter((t) => t.role === 'event' && t.kind === 'commit' && t.result === 'ok').map((t) => String(t.commitment)));
}

function routeOf(bot: Bot, state: string): 'flow' | 'canned' {
  const at = nodeAt(bot.lock, state);
  return at && at.node.kind !== 'end' ? 'flow' : 'canned';
}

/** Run the flow's tool nodes (`by: flow`) until the flow waits for the user. */
async function runFlowTools(deps: Deps, store: SessionStore, turnIndex: number, calls: TurnCall[]) {
  const lock = deps.bot.lock;
  for (let guard = 0; guard < 20 && store.ctx.pending.awaitTool; guard++) {
    const toolId = store.ctx.pending.awaitTool;
    const def = lock.tools.find((t: { id: string }) => t.id === toolId);
    const input = store.ctx.pending.awaitArgs ?? {};
    const call: TurnCall = { sdkId: null, id: nextId(store, 'tc', turnIndex), tool: toolId, by: 'flow', input };
    try {
      call.output = await deps.adapter.read(def?.adapter?.query ?? toolId, unvaultDeep(store, input));
      const ok = deps.bot.tools[toolId]?.outputSchema.safeParse(call.output).success;
      call.status = ok ? 'output-available' : 'output-error';
      if (!ok) { call.error = 'tool_output_invalid'; delete call.output; }
      // A lock refusal in the output is recorded with its code and content (SPEC 12.2, CM-COMMIT-003).
      const code = ok && def?.refusal ? getPointer(call.output, def.refusal.pointer) : undefined;
      const r = def?.refusal?.codes.find((x: { code: string }) => x.code === code);
      if (r) call.refusal = { code: r.code, content_ref: r.content_ref };
    } catch {
      call.status = 'output-error';
      call.error = 'tool_error';
    }
    calls.push(call);
    store.ctx = applyToolResult(lock, store.ctx, { tool: toolId, by: 'flow', status: call.status, output: call.output });
  }
}

/** The component kinds that stop the next-step chips: another set of options (CM-UI-006) and the hand-off card. */
const BLOCKS_NEXT = new Set(['option_chips', 'choice_list', 'handoff_card']);

/**
 * D-328: the next-step chips the turn owes, rendered by the server with the lock's own labels (no model call, no model text), or
 * null. Owed when the engine set `pending.next` (transition.mjs: an answer or content turn of the intent that declares it, in
 * `free`, after no crisis, with no option leading to a switched-off line); none when the turn already holds an option-bearing
 * component or a hand-off card, or shows a refusal-shaped line (policy.mjs shapedKeys: a refusal, a gap line, the fallback
 * of a turn that would show nothing). G3 reads the same conditions off the transcript (CM-UI-025). D-331: less the options the
 * turn already covered (pending.nextOmit); G3 judges the options shown (CM-UI-013).
 */
export function nextChips(deps: Deps, store: SessionStore, turn: TurnState, contentKeys: string[]): { part: UiPart; payload: Payload } | null {
  const { bot } = deps;
  const id: string | undefined = store.ctx.pending.next;
  if (!id) return null;
  const kindOf = (c: Payload) => bot.lock.components.find((x: { id: string }) => x.id === c.component)?.kind;
  if (turn.components.some((c) => BLOCKS_NEXT.has(kindOf(c)))) return null;
  const shaped = shapedKeys(bot.lock) as Set<string>;
  if (contentKeys.some((k) => shaped.has(k))) return null;
  const r = renderComponent({ bot, store, secret: deps.secrets.token, turn, componentId: id, modelInput: {}, toolCall: null, omitOptions: store.ctx.pending.nextOmit ?? [] });
  if (!r.ok) { deps.log?.({ event: 'component-not-rendered', name: id }); return null; }
  return { part: r.part, payload: r.payload };
}

/** Write a non-model assistant turn and stream it (SPEC 16.3 step 4). */
function cannedTurn(deps: Deps, store: SessionStore, calls: TurnCall[], lang: string): ReadableStream<UIMessageChunk> {
  const { bot } = deps;
  const lock = bot.lock;
  const ctx = store.ctx;
  const pending = ctx.pending;
  const { index, at } = nextTurn(store, deps);
  const contentKeys: string[] = [...(pending.contentKeys ?? [])];
  const texts = contentKeys.map((k) => say(bot, k, lang));
  const parts: UiPart[] = [];
  const components: Payload[] = [];
  const at0 = nodeAt(lock, ctx.state);
  // A closing (31.11 K2): its parts in their fixed order, the card between its link and its closing line.
  const closing = pending.closing ? closingParts(lock, pending.closing, lang) as { closing: { id: string }; linkText: string; component: string | null } | null : null;
  const comp = pending.component ? lock.components.find((c: { id: string }) => c.id === pending.component) as { id: string; kind: string; allowed_states: string[] } | undefined : undefined;
  // A node's own component, (1.5.0, D-071) the hand-off card a wellbeing line offers in `free`, or a closing's card.
  const wellbeingCard = pending.wellbeingTurn && comp && !at0 && comp.kind === 'handoff_card' && comp.allowed_states.includes(ctx.state);
  const closingCard = Boolean(closing && comp && closing.component === comp.id);
  // D-128: a refusal carries its route to a person in words; the hand-off card waits for a trigger (a protest).
  const shaped = shapedKeys(lock) as Set<string>;
  const heldBack = comp?.kind === 'handoff_card' && !pending.trigger && contentKeys.some((k) => shaped.has(k));
  if (comp && !heldBack && ((at0 && at0.node.component === comp.id) || wellbeingCard || closingCard)) {
    const turn = { index, at, lang, state: ctx.state, calls, components, parts: new Map(), committed: committedSinceUser(store) };
    // A record-fed closing card has no model to pick its record: it shows when it holds exactly one (D-170).
    const records = (comp as { records?: string[] }).records;
    const modelInput = closingCard && records?.length === 1 ? { selected: records[0] } : {};
    const r = renderComponent({ bot, store, secret: deps.secrets.token, turn, componentId: comp.id, modelInput, toolCall: null });
    if (r.ok) { parts.push(r.part); components.push(r.payload); remember(store, r.part.instanceId, handoffContext(bot, pending, ctx.state, undefined, ctx.userState)); }
    else deps.log?.({ event: 'component-not-rendered', name: comp.id });
  }
  // D-328: the intent's next-step chips, last.
  const next = nextChips(deps, store, { index, at, lang, state: ctx.state, calls, components, parts: new Map(), committed: committedSinceUser(store) }, contentKeys);
  if (next) { parts.push(next.part); components.push(next.payload); }
  let text: string;
  let pieces: Piece[];
  if (closing && texts.length) {
    const head = [...texts.slice(0, -1), ...(closing.linkText ? [closing.linkText] : [])].filter(Boolean);
    const line = texts[texts.length - 1];
    text = [...head, line].join(' ');
    pieces = [{ text: head.join(' ') }, ...parts.map((part) => ({ part })), { text: line }];
  } else {
    text = texts.join(' ');
    pieces = [{ text }, ...parts.map((part) => ({ part }))];
  }
  // A crisis turn is canned wherever it stands, the anonymous feedback flow included (16.9, CM-HANDOFF-009).
  append(store, deps, { role: 'assistant', state: ctx.state, language: lang, route: pending.crisisTurn ? 'canned' : routeOf(bot, ctx.state), text, ...(closing ? { closing: closing.closing.id } : {}), contentKeys, steps: [], toolCalls: calls.map(callRecord), components, guard: [] });
  return streamOf(composedChunks(`m-${index}`, pieces, lang));
}

/**
 * The server facts prefetch of one model turn (SPEC 11.2), or null for a lock below schema 1.2.0 (D-059). The selection
 * is the engine's selectFacts on what G2 replays: the redacted text of the user turn since the last assistant turn
 * (none after a gesture), the intent a chip tap routed to (D-330: its answer topics), the state, and the topics of the latest
 * server result of the session. Its call is recorded
 * first among the turn's model-visible calls; the UI message it returns is appended to the model's history.
 */
function prefetchFor(deps: Deps, store: SessionStore, turn: TurnRun): UIMessage | null {
  const lock = deps.bot.lock;
  if (isLegacyVoice(lock)) return null;
  const turns = store.transcript!.turns;
  const lastUser = turns.map((t) => t.role).lastIndexOf('user');
  const lastAssistant = turns.map((t) => t.role).lastIndexOf('assistant');
  const userText = lastUser > lastAssistant ? String(turns[lastUser].text ?? '') : '';
  const prev = [...turns].reverse().flatMap((t) => (t.role === 'assistant' ? (t.toolCalls ?? []) : [])).find((c) => c.by === 'server');
  const sel = selectFacts(lock, { userText, state: turn.state, previousTopics: prev?.input?.topics ?? [], tapped: store.ctx.pending.tapped, language: turn.lang, date: factDate(store.ctx, turn.at.slice(0, 10)), switches: store.ctx.switches } as never) as { topics: string[]; tags: string[]; truncated: boolean; facts: unknown[]; cards?: unknown[] };
  const input = { topics: sel.topics, tags: sel.tags, truncated: sel.truncated };
  // D-320: the card calls the rows point to, only when there are any (a lock without fact cards records { facts }).
  const output = sel.cards ? { facts: sel.facts, cards: sel.cards } : { facts: sel.facts };
  const call: TurnCall = { sdkId: null, id: nextId(store, 'tc', turn.index), tool: 'facts_lookup', by: 'server', input, status: 'output-available', output };
  turn.calls.push(call);
  return { id: `prefetch-${turn.index}`, role: 'assistant', parts: [{ type: 'tool-facts_lookup', toolCallId: call.id, state: 'output-available', input, output } as never] } as UIMessage;
}

/** The model turn (SPEC 16.3 steps 5 to 8). */
async function modelTurn(deps: Deps, store: SessionStore, history: UIMessage[], calls: TurnCall[], lang: string): Promise<ReadableStream<UIMessageChunk>> {
  const { bot } = deps;
  const lock = bot.lock;
  const ctx = store.ctx;
  const pending = ctx.pending;
  const state: string = ctx.state;
  const recognised = pending.recognised ?? [];
  const nodeTurn = !!pending.nodeTurn;
  const { index, at } = nextTurn(store, deps);
  const messageId = `m-${index}`;
  const node = nodeTurn ? freeNode(lock, state) : null;
  const turn: TurnRun = {
    index, at, lang, state, calls, components: [], parts: new Map(), committed: committedSinceUser(store),
    step: 0, steps: [], texts: [], guard: [], contentKeys: [], forced: forcedToolFor(lock, state, recognised, { nodeTurn }), forcedShown: false, usedFallback: false, errors: [],
    // D-327: the model shows of this session so far, for the repeat window at the show approval (agent/agent.ts).
    shown: { log: shownLogOf(store.transcript!.turns), now: userTurnsIn(store.transcript!.turns) },
    // 16.4: a free node without a component holds its text for the node checks.
    nodeCheck: node && !node.component && node.content_ref ? { ask: node.kind === 'ask', briefKey: String(node.content_ref) } : null,
  };
  // 11.2: the facts prefetch, recorded before every model step and given to the model for this turn only.
  const prefetch = prefetchFor(deps, store, turn);
  const tools = buildTools(deps, store, turn);
  const factory = deps.createAgent ?? defaultCreateAgent;
  const brief = node?.content_ref ? { text: say(bot, node.content_ref, lang), ask: node.kind === 'ask' } : null;
  const agent = factory(agentSettings({ deps, turn, tools, state, recognised, nodeTurn, brief })) as { stream: (o: { messages: unknown }) => Promise<{ toUIMessageStream: (o: unknown) => ReadableStream<UIMessageChunk> }> };

  const at0 = nodeAt(lock, state);
  const append0 = at0 && at0.node.kind === 'ask' && pending.reason === 'unscripted' && !freeNode(lock, state) && at0.node.content_ref
    ? { text: say(bot, at0.node.content_ref, lang), contentKeys: [at0.node.content_ref] } : null;
  const fallback = () => {
    const ref: string | undefined = nodeTurn ? at0?.node.content_ref : pending.trigger?.content_ref;
    const comp: string | undefined = turn.forced?.replace(/^show_/, '');
    const r = comp ? renderComponent({ bot, store, secret: deps.secrets.token, turn, componentId: comp, modelInput: {}, toolCall: null }) : null;
    if (r?.ok) remember(store, r.part.instanceId, handoffContext(bot, pending, state, undefined, ctx.userState));
    if (!ref && !r?.ok) return empty(); // nothing else to show: never silence (S-03)
    return { text: ref ? say(bot, ref, lang) : '', contentKeys: ref ? [ref] : [], ...(r?.ok ? { part: r.part, payload: r.payload } : {}) };
  };
  // A turn that would show nothing (S-03): the lock's approved fallback line (`repair.fallback`) and, as its next move,
  // the first no-match line of the lock's repair ladder (a question; CM-TURN-003). Both are approved content.
  const empty = () => {
    const keys = [lock.repair?.fallback, lock.repair?.ladders?.[0]?.no_match?.[0]].filter((k): k is string => typeof k === 'string');
    return { text: keys.map((k) => say(bot, k, lang)).join(' '), contentKeys: keys };
  };
  const pointers = { figure: say(bot, 'label.figure_pointer', lang), link: say(bot, 'label.link_pointer', lang), claim: say(bot, 'label.claim_pointer', lang) };

  let result;
  try {
    // The prefetch goes after the history, the last thing before step 0.
    const withFacts = prefetch ? [...history, prefetch] : history;
    const messages = await convertToModelMessages(withFacts, { tools } as never);
    result = await agent.stream({ messages });
  } catch (e) {
    return errorStream(onErrorFor(deps.log)(e));
  }
  const ui = result.toUIMessageStream({ onError: onErrorFor(deps.log), generateMessageId: () => messageId, sendReasoning: false, sendSources: false });
  const writer = new TransformStream<UIMessageChunk, UIMessageChunk>({
    transform(c, ctl) { ctl.enqueue(c.type === 'start' ? ({ ...c, messageMetadata: { lang } } as UIMessageChunk) : c); },
    flush() {
      for (const part of turn.parts.values()) remember(store, part.instanceId, handoffContext(bot, pending, state, part.props.reason, ctx.userState));
      const produced = turn.calls.some((c) => c.by === 'model') || turn.texts.some(Boolean) || turn.components.length > 0;
      if (!produced && turn.errors.length) return;
      if (!produced && !turn.steps.length) return;
      append(store, deps, {
        role: 'assistant', state: store.ctx.state, language: lang, route: 'model', text: turn.texts.filter(Boolean).join(' '),
        contentKeys: turn.contentKeys, steps: turn.steps, toolCalls: turn.calls.map(callRecord), components: turn.components, guard: turn.guard,
        ...(turn.nodeFallback ? { fallback: 'approved' } : {}),
      });
    },
  });
  const prefixKeys: string[] = [...(pending.contentKeys ?? [])];
  const prefix = prefixKeys.length ? { text: prefixKeys.map((k) => say(bot, k, lang)).join(' '), contentKeys: prefixKeys } : null;
  return ui.pipeThrough(turnTransform({ bot, store, turn, messageId, fallback, empty, append: append0, pointers, prefix, next: () => nextChips(deps, store, turn, turn.contentKeys) })).pipeThrough(writer);
}

/**
 * The model's history, built from the session transcript (never from the client): every user turn as stored
 * (redacted, a private-text turn as its placeholder), every assistant turn's text as sent. Nothing of the client's
 * messages is taken (E3-01, E5-06).
 */
function serverHistory(store: SessionStore): UIMessage[] {
  const out: UIMessage[] = [];
  for (const t of store.transcript!.turns) {
    if ((t.role !== 'user' && t.role !== 'assistant') || typeof t.text !== 'string' || !t.text) continue;
    const text = t.role === 'user' && store.hiddenTurns.has(t.index) ? store.hiddenTurns.get(t.index)! : t.text;
    out.push({ id: `h-${t.index}`, role: t.role, parts: [{ type: 'text', text }] } as UIMessage);
  }
  return out;
}

export async function handleTurn({ request, deps }: { request: TurnRequest; deps: Deps }): Promise<ReadableStream<UIMessageChunk>> {
  const { bot } = deps;
  const lock = bot.lock;
  const store = deps.adapter.session(String(request.sessionId ?? ''));
  if (!store.started || !store.transcript) return errorStream('turn_error');
  const messages = Array.isArray(request.messages) ? (request.messages as UIMessage[]) : [];
  if (store.busy) { deps.log?.({ event: 'turn-refused', code: 'session_busy' }); return errorStream('session_busy'); }

  // 0. History check, before anything is written or any model is called.
  let historyOk = false;
  try { historyOk = await checkHistory(bot, messages); } catch { historyOk = false; }
  if (!historyOk) { deps.log?.({ event: 'history-refused', code: 'history_invalid' }); return errorStream('history_invalid'); }

  // 1. Language from the client: a closed set; a change is a flag event.
  if (typeof request.language === 'string' && bot.languages.includes(request.language) && request.language !== store.ctx.language) {
    store.ctx = applyFlag(lock, store.ctx, { name: 'language', value: request.language });
    append(store, deps, { role: 'event', state: store.ctx.state, kind: 'flag', name: 'language', value: request.language, by: 'client' });
  }

  const last = messages[messages.length - 1];
  const calls: TurnCall[] = [];

  // 2a. After a gesture: the turn the gesture made owed. Without one, nothing changes. The client has no new user
  // message, so the turn continues its last assistant message (no message id of its own).
  if (request.afterGesture === true) {
    if (!store.afterGesture) return noChange();
    if (deps.limits?.dailyFull()) return dailyCapped(deps, store);
    store.afterGesture = false;
    const lang = store.ctx.language;
    await runFlowTools(deps, store, nextTurn(store, deps).index, calls);
    if (store.ctx.pending.route === 'model') { deps.limits?.spendDaily(); return continuing(await modelTurn(deps, store, serverHistory(store), calls, lang)); }
    return continuing(cannedTurn(deps, store, calls, lang));
  }

  // 2b. A new user message.
  if (last && last.role === 'user' && !store.userTexts.has(last.id)) {
    const inForce: string = store.ctx.language;
    const raw = textOf(last);
    if ([...raw].length > (deps.limits?.config.maxUserChars ?? MAX_USER_TEXT)) { deps.log?.({ event: 'turn-refused', code: 'message_too_long' }); return errorStream('message_too_long'); }
    if (deps.limits?.dailyFull()) return dailyCapped(deps, store);
    const { text, redacted } = redactUserText(lock, store, raw, inForce, deps.observe?.redacted);
    store.userTexts.set(last.id, text);
    let lang = inForce;
    if (lock.meta.language_policy?.reply === 'match_user') lang = detectLanguage(text, inForce, lock);
    const before = store.ctx.slotVersion;
    const beforeSlots = { ...store.ctx.slots };
    store.ctx = applyUser(lock, { ...store.ctx, language: lang }, { text, language: lang, redacted } as never);
    for (const e of store.ctx.errors.splice(0)) deps.log?.({ event: 'transition-error', name: String(e).slice(0, 80) });
    const userTurn = append(store, deps, { role: 'user', state: store.ctx.userState, language: lang, text, ...(redacted.length ? { redacted } : {}) });
    // 16.9: the text that filled a free-text field the model may not see stays out of every model history, and so does
    // every message typed inside its flow, parsed or not (M5-EVAL E5-04, E5-15; D-067).
    for (const sl of lock.slots) {
      const f = sl.privacy_ref && lock.privacy.fields.find((x: { id: string }) => x.id === sl.privacy_ref);
      if (f && f.kind === 'free_text' && f.send_to_model === false && store.ctx.slots[sl.id] !== undefined && store.ctx.slots[sl.id] !== beforeSlots[sl.id]) store.hiddenTurns.set(userTurn.index, `[${f.id}]`);
    }
    if (!store.hiddenTurns.has(userTurn.index) && inPrivateText(lock, store.ctx.userState)) {
      const at = nodeAt(lock, store.ctx.userState);
      const field = at?.flow.nodes.map((n: { kind: string; slot?: string }) => (n.kind === 'ask' ? privateTextField(lock, n.slot) : null)).find(Boolean);
      store.hiddenTurns.set(userTurn.index, `[${field?.id ?? 'private'}]`);
    }
    if (lang !== inForce) append(store, deps, { role: 'event', state: store.ctx.state, kind: 'flag', name: 'language', value: lang, by: 'detect' });
    // 1.7.0 (D-310): the demo preset this message applied is recorded right after it.
    if (store.ctx.pending.preset) append(store, deps, { role: 'event', state: store.ctx.state, kind: 'preset', preset: store.ctx.pending.preset });
    if (store.ctx.slotVersion !== before) store.tokens.clear();
    await runFlowTools(deps, store, nextTurn(store, deps).index, calls);
    if (store.ctx.pending.route === 'model') { deps.limits?.spendDaily(); return modelTurn(deps, store, serverHistory(store), calls, lang); }
    return cannedTurn(deps, store, calls, lang);
  }

  // 2c. An approval response in the history (M5-EVAL E5-06, D-067): every approval is decided by the server's
  // toolApproval in the step that asked for it, so the server never holds a call waiting for the client. A client
  // approval response is therefore a replay or a forgery, valid signature or not: it is refused with `approval_invalid`,
  // nothing is written and no model is called, so no client tool part can reach a prompt.
  if (last && last.role === 'assistant' && (last.parts ?? []).some((p) => (p as { state?: string }).state === 'approval-responded')) {
    deps.log?.({ event: 'turn-refused', code: 'approval_invalid' });
    return errorStream('approval_invalid');
  }
  return noChange();
}
