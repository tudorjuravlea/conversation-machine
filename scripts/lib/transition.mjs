// transition.mjs — the flow state machine, shared by the runtime and G2 (SPEC 6.4.15, 12.2, 16.3).
//
// Node outcome table (SPEC 6.4.15), resolved against the lock:
//   say      done                                   (does not end the assistant turn)
//   tool     ok, error, empty (when the tool declares empty_when), refused:<code> per refusal code
//   ask      filled, action:<id> per non-select action of its component
//   show     done when the component has no actions, else action:<id> per action
//   confirm  commit:ok, commit:error, commit:refused:<code> per commitment refusal code, action:<id> per
//            non-commit action
//   handoff  commit:ok, commit:error, action:dismiss
//   end      nothing; the next user turn or gesture is handled in `free`
//
// eventsFor(lock, flowId, nodeId) -> event strings.  nodeEvent(lock, state, event, ctx) -> { ok, to } or
// { ok: false, code: "event-not-allowed" | "no-edge" | "unknown-state" }.
//
// A session context (ctx) is a plain object: { state, userState, slots, slotVersion, language, switches,
// crisis, lastResults, lastResult, ladder, awaitCommit, pending, touched }. Every apply* function returns
// a new ctx and never changes its input:
//   newSession(lock, { language, switches })           turn 0 pending: the disclosure and the opener
//   applyUser(lock, ctx, { text, language, redacted })  recognisers first, then the node rules (16.3)
//   applyGesture(lock, ctx, { componentId, instanceId, action, payload })
//   applyCommit(lock, ctx, { commitment, result, refusal })
//   applyToolResult(lock, ctx, toolCall)                a `by: flow` call advances a tool node
//   applyFlag(lock, ctx, { name, value })               the session language
// `pending` describes the assistant turn the lock now requires:
//   { route: "approved" | "model", contentKeys, nodeTurn, forced, recognised, reason, component, awaitTool, trigger? }
// 1.3.0 (SPEC 6.4.13, 6.4.14, 6.4.17):
//   - a trigger fires with its case in force for the session switches (recognise.mjs triggerCase): `handoff-now`,
//     `warn-then-end` and `say` give the case's content as a canned turn, `offer-handoff` a model turn with the
//     forced hand-off card; `pending.trigger` = { id, case, action, content_ref } for CM-HANDOFF-008. Every trigger
//     kind with a recogniser is handled (crisis first); a person request at a flow node still goes to its human node;
//   - an intent whose handler is gated by an enum switch runs the switch_cases entry for the session value;
//   - every `listen` slot is filled from any user turn, in any state, when exactly one of its values matches in a
//     sentence that holds none of the profile's negations (slots.mjs listenValue).
// 1.5.0 (D-071): a `wellbeing` trigger (not crisis) gives a canned turn with its approved line and, for offer-handoff, the
// hand-off card allowed in `free` (`pending.wellbeingTurn`, `pending.component`); the flow in force is left.
// 1.4.0 (SPEC 16.9, D-055, C-47, C-48): anonymous feedback. An `anonymous_feedback` intent outranks every trigger but
// crisis (it suppresses the user-request offer for that message) and starts its flow even after a crisis. A crisis on
// the same message, or while the state is inside a feedback flow, gives a canned turn: the crisis content first, then
// the feedback flow's own line (it starts, or continues where it was), and no hand-off (`pending.anonymousCrisis`). A
// typed message at the feedback flow's confirm node commits nothing: the turn re-offers the card (canned, the node's
// line and component; `pending.reoffer`). isFeedbackFlow(lock, flowId) names such flows. The message that opens the
// flow fills the feedback slot only in the explicit form "<phrase>: <statement>" (feedbackRemainder, SPEC-ERRATA E-023).
// Step 37 (M5-EVAL E5-04, E5-09; D-067): at the ask node of a free-text privacy field the model may not see (the
// feedback), a question, an intent-firing message and a crisis message are values (a crisis then shows its content and
// the card), and the repair ladder never escalates (its lines go round).
// 1.8.0 (SPEC 31.11 K2, K3; PLAN step 48):
//   - a closing plays (a) for an intent whose handler is `close`, recognised in `free` (an informational close intent
//     is matched here too, since recogniseAll routes only the other kinds), or (b) at an `end` node with `closing`.
//     The turn is canned (the closing's approved lines, D-169): `pending.closing` = its id, `contentKeys` end with the
//     next-step line and the closing line, `pending.component` = its card. A `close` handler leaves the state `free`;
//     an end node hands over to `free` on the next message, as every end node does;
//   - closingParts(lock, id, lang) -> { closing, nextKey, nextText, linkText, component, lineKey, lineText }: the parts
//     in their fixed order; linkText is the link as the server renders it ("<label>: <url>"), or '' when there is none;
//   - a `protest` trigger yields to every other trigger on the same message (D-128): the trigger that takes the
//     message's handling is the first fired trigger that is not a protest, else the protest.
// 1.7.0 (PLAN step 62, D-310; SPEC 6.4.28): a demo preset (presets.mjs). A user message that a preset's recogniser matches,
//   when no crisis trigger fires on it and the state is not inside a private-text flow (the feedback text stays the
//   feedback), sets the session's preset (ctx.demo, ctx.switches; presets.mjs applyPreset), leaves the flow in force
//   (state `free`) and gives a canned turn with the preset's approved line (`pending.preset` = its id, reason
//   `preset:<id>`, no recognised hit kept). Precedence: crisis triggers, then presets, then everything else (the
//   anonymous feedback intent, the other triggers, forbidden topics, intents and flows).
// D-321: side questions. A flow may set `side_questions: "answer"`: at its approved-voice ask nodes (not a private-text
//   field), a message that would be unscripted there and that the facts answer (sideQuestion) routes to the model
//   (`pending.side`, reason `unscripted`), which answers from the prefetched facts; the runtime then appends the node's
//   own line. The state and the ladder are unchanged. Without the field (or "reask") the turn is the fallback line and the
//   node's line, as before.
// D-328 (lock schema 1.7.0): `pending.next` = the component id of the chips an intent declares (`intents[].next`) when its
//   handler plays as an `answer` or `content` turn in `free`, after no crisis, and none of its options leads to a line a switch has
//   turned off; the runtime appends the instance with no model call, unless the turn already holds an option-bearing component,
//   a hand-off card or a refusal-shaped line (policy.mjs shapedKeys, fallback included), and G3 judges it (CM-UI-025).
// D-330 (PLAN step 73): an informational intent never routes, so a user turn in `free` that goes to the model with no intent
//   (reason `unscripted`) owes the chips of the informational intent it answers (answeredIntent: from the user's text and the
//   lock alone, never from the model's calls), through the same nextChips. A chip tap that routes to an intent records it in
//   `pending.tapped`, so the facts prefetch of that turn (facts.mjs selectFacts `tapped`) holds the intent's answer topics.
// "approved" means the turn must be `flow` or `canned` (no model text); "model" allows a model turn.
// A refused tool result or commit at a flow node puts the refusal's approved content first in `contentKeys`,
// before the node the refusal edge leads to, so the next assistant turn says why (CM-COMMIT-003, D-033).
import { getPointer } from './json.mjs';
import { loadProfile, lastIsQuestion } from './text.mjs';
import { recogniseAll, matchRecogniser, foldsFor } from './recognise.mjs';
import { parseSlot, listenValue } from './slots.mjs';
import { nodeAt, freeNode, voiceAt, isLegacyVoice } from './policy.mjs';
import { contentText, selectFacts } from './facts.mjs';
import { presetHit, applyPreset } from './presets.mjs';

const DEFAULT_EVENT = { say: 'done', tool: 'ok', ask: 'filled', show: 'done', confirm: 'commit:ok', handoff: 'commit:ok' };

const clone = (x) => structuredClone(x);

function component(lock, id) {
  return lock.components.find((c) => c.id === id);
}

export function eventsFor(lock, flowId, nodeId) {
  const node = lock.flows.find((f) => f.id === flowId)?.nodes.find((n) => n.id === nodeId);
  if (!node) return [];
  const comp = node.component ? component(lock, node.component) : null;
  switch (node.kind) {
    case 'say': return ['done'];
    case 'tool': {
      const tool = lock.tools.find((t) => t.id === node.tool);
      return ['ok', 'error', ...(tool?.empty_when ? ['empty'] : []), ...(tool?.refusal?.codes ?? []).map((c) => `refused:${c.code}`)];
    }
    case 'ask': return ['filled', ...(comp?.actions ?? []).filter((a) => a.kind !== 'select').map((a) => `action:${a.id}`)];
    case 'show': return comp?.actions?.length ? comp.actions.map((a) => `action:${a.id}`) : ['done'];
    case 'confirm': {
      const c = lock.commitments.find((x) => x.id === node.commitment);
      const codes = new Set(['stale_readback', ...(c?.refusal_codes ?? []).map((r) => r.code)]);
      return ['commit:ok', 'commit:error', ...[...codes].map((code) => `commit:refused:${code}`),
        ...(comp?.actions ?? []).filter((a) => a.kind !== 'commit').map((a) => `action:${a.id}`)];
    }
    case 'handoff': return ['commit:ok', 'commit:error', 'action:dismiss'];
    default: return [];
  }
}

/** The node id an event leads to, or null. Conditions on slots and results apply to the default event. */
export function edgeTarget(node, event, ctx = {}) {
  const dflt = DEFAULT_EVENT[node.kind];
  for (const r of node.next?.on ?? []) {
    const w = r.when;
    if (w.event !== undefined) {
      if (w.event === event) return r.to;
      if (w.event === 'refused' && event.startsWith('refused:')) return r.to;
      if (w.event === 'commit:refused' && event.startsWith('commit:refused:')) return r.to;
    } else if (event === dflt) {
      if (w.slot !== undefined && ctx.slots?.[w.slot] === w.equals) return r.to;
      if (w.result !== undefined && getPointer(ctx.lastResult, w.result) === w.equals) return r.to;
    }
  }
  if (event === dflt || (node.kind === 'show' && event.startsWith('action:'))) return node.next?.default ?? null;
  return null;
}

export function nodeEvent(lock, state, event, ctx = {}) {
  const at = nodeAt(lock, state);
  if (!at) return { ok: false, code: 'unknown-state' };
  if (!eventsFor(lock, at.flow.id, at.node.id).includes(event)) return { ok: false, code: 'event-not-allowed' };
  const to = edgeTarget(at.node, event, ctx);
  if (!to) return { ok: false, code: 'no-edge' };
  return { ok: true, to: `${at.flow.id}/${to}` };
}

function freshPending(recognised = [], reason = null) {
  return { route: 'approved', contentKeys: [], nodeTurn: false, forced: null, recognised, reason, component: null, awaitTool: null };
}

function touch(ctx, kind, id) {
  if (!ctx.touched[kind].includes(id)) ctx.touched[kind].push(id);
}

export function newSession(lock, { language, switches = {} } = {}) {
  const key = (kind) => lock.approved_content.find((c) => c.kind === kind && c.placement.where === 'first_assistant_turn')?.key;
  const pending = freshPending([], 'first');
  pending.contentKeys = [key('disclosure'), key('opener')].filter(Boolean);
  return {
    state: 'free', userState: null, slots: {}, slotVersion: 0, language: language ?? lock.meta.defaultLanguage, switches,
    crisis: false, lastResults: {}, lastResult: null, ladder: null, awaitCommit: null, pending, errors: [],
    touched: { nodes: [], slots: [], tools: [], components: [], content: [], facts: [] },
  };
}

/** The parts of a closing in their fixed order (SPEC 31.11 K2), or null for an unknown closing. */
export function closingParts(lock, closingId, lang) {
  const c = (lock.closings ?? []).find((x) => x.id === closingId);
  if (!c) return null;
  const link = c.link_ref ? (lock.links ?? []).find((l) => l.id === c.link_ref) : null;
  return {
    closing: c,
    nextKey: c.next_step_ref ?? null,
    nextText: c.next_step_ref ? contentText(lock, c.next_step_ref, lang) ?? '' : '',
    linkText: link ? `${link.label?.[lang] ?? ''}: ${link.url}` : '',
    component: c.component ?? null,
    lineKey: c.line_ref,
    lineText: contentText(lock, c.line_ref, lang) ?? '',
  };
}

/** Make the pending turn play a closing: canned, its lines after any key already owed, its card. */
function playClosing(lock, ctx, closingId) {
  const p = ctx.pending;
  const c = (lock.closings ?? []).find((x) => x.id === closingId);
  if (!c) { ctx.errors.push(`unknown closing ${closingId}`); return ctx; }
  cannedNode(p);
  Object.assign(p, { route: 'approved', nodeTurn: false, forced: null, brief: null, closing: c.id, component: c.component ?? null });
  p.contentKeys.push(...[c.next_step_ref, c.line_ref].filter(Boolean));
  return ctx;
}

/** Enter a node and run through every node that does not end the assistant turn. */
function enter(lock, ctx, flowId, nodeId) {
  const flow = lock.flows.find((f) => f.id === flowId);
  for (let guard = 0; guard < 200; guard++) {
    const node = flow?.nodes.find((n) => n.id === nodeId);
    if (!node) { ctx.errors.push(`unknown node ${flowId}/${nodeId}`); return ctx; }
    const st = `${flowId}/${nodeId}`;
    if (ctx.state !== st) ctx.ladder = null;
    ctx.state = st;
    touch(ctx, 'nodes', st);
    const p = ctx.pending;
    // Voice (6.4.26, 16.4): a free node's approved line is the model's brief, not inserted text. A legacy lock keeps
    // its 1.3.0 reading: only a node marked `voice: model` with a component is a model turn.
    const free = freeNode(lock, st) && (node.component || !isLegacyVoice(lock));
    const lead = () => {
      if (free) {
        p.route = 'model'; p.nodeTurn = true; p.brief = node.content_ref ?? null;
        if (node.component) p.forced = `show_${node.component}`;
      } else if (node.content_ref) p.contentKeys.push(node.content_ref);
      if (node.component) p.component = node.component;
    };
    switch (node.kind) {
      case 'say':
        // A free say node writes its text in the turn and does not end it; its line joins the turn's brief.
        if (free) { p.route = 'model'; p.nodeTurn = true; p.brief = node.content_ref; } else p.contentKeys.push(node.content_ref);
        nodeId = edgeTarget(node, 'done', ctx);
        continue;
      case 'tool': {
        p.awaitTool = node.tool;
        p.awaitArgs = Object.fromEntries(Object.entries(node.args ?? {}).map(([k, v]) => [k, 'slot' in v ? ctx.slots[v.slot] : v.const]));
        return ctx;
      }
      case 'ask': case 'confirm': case 'handoff':
        lead();
        return ctx;
      case 'show': {
        lead();
        if (component(lock, node.component)?.actions?.length) return ctx;
        nodeId = edgeTarget(node, 'done', ctx);
        continue;
      }
      case 'end':
        if (node.closing) return playClosing(lock, ctx, node.closing);
        if (free) lead();
        else if (node.content_ref) p.contentKeys.push(node.content_ref);
        return ctx;
      default:
        return ctx;
    }
  }
  ctx.errors.push(`flow ${flowId} loops without a turn-ending node`);
  return ctx;
}

function leaveEndNode(lock, ctx) {
  const at = nodeAt(lock, ctx.state);
  if (at && at.node.kind === 'end') ctx.state = 'free';
}

/** The handler in force: an enum switch's case for the session value replaces the base handler. */
export function handlerFor(lock, intent, switches = {}) {
  const h = intent?.handler;
  if (!h?.switch_cases) return h;
  const sw = lock.switches.find((x) => x.id === h.switch);
  const v = Object.prototype.hasOwnProperty.call(switches ?? {}, h.switch) ? switches[h.switch] : sw?.default;
  const c = h.switch_cases.find((x) => x.equals === v);
  return c ? { ...c, switch: h.switch } : h;
}

export function isFeedbackFlow(lock, flowId) {
  return (lock.intents ?? []).some((i) => i.kind === 'anonymous_feedback' && i.handler?.kind === 'flow' && i.handler.flow === flowId);
}

/** The free-text privacy field (send_to_model false) the slot of an ask node fills, or null (the feedback text, 16.9). */
export function privateTextField(lock, slotId) {
  const slot = (lock.slots ?? []).find((s) => s.id === slotId);
  const f = slot?.privacy_ref ? (lock.privacy?.fields ?? []).find((x) => x.id === slot.privacy_ref) : null;
  return f && f.kind === 'free_text' && f.send_to_model === false ? f : null;
}

/**
 * A flow whose words stay with the user (M5-EVAL E5-04, E5-15; D-067): an anonymous feedback flow, or any flow with an
 * ask node for a free-text privacy field the model may not see. Every message typed while the state is in such a flow
 * is kept out of every model history and every hand-off quote, whether or not it filled the slot.
 */
export function isPrivateTextFlow(lock, flowId) {
  const flow = (lock.flows ?? []).find((f) => f.id === flowId);
  return Boolean(flow) && (isFeedbackFlow(lock, flowId) || flow.nodes.some((n) => n.kind === 'ask' && privateTextField(lock, n.slot)));
}

/** Whether a turn's state lies inside a private-text flow. */
export function inPrivateText(lock, state) {
  const f = String(state ?? 'free').split('/')[0];
  return f !== 'free' && String(state).includes('/') && isPrivateTextFlow(lock, f);
}

/** Turn a pending free-node turn into the canned form (the approved line), for the crisis exception and re-offers. */
function cannedNode(p) {
  if (p.route === 'model' && p.nodeTurn) { if (p.brief) p.contentKeys.push(p.brief); p.route = 'approved'; p.nodeTurn = false; p.forced = null; p.brief = null; }
}

function startIntent(lock, ctx, intentId, text = '') {
  const intent = lock.intents.find((i) => i.id === intentId);
  const h = handlerFor(lock, intent, ctx.switches);
  const p = ctx.pending;
  if (!h) { p.route = 'model'; return ctx; }
  p.reason = `intent:${intent.id}`;
  if (h.switch && h.switch_off && ctx.switches?.[h.switch] === false) { p.contentKeys = [h.switch_off.content_ref]; return ctx; }
  if (h.kind === 'close') { ctx.state = 'free'; ctx.ladder = null; return playClosing(lock, ctx, h.closing); }
  if (h.kind === 'flow') {
    if (ctx.crisis && intent.kind !== 'anonymous_feedback') { p.route = 'model'; p.reason = 'flow-refused-after-crisis'; return ctx; }
    const flow = lock.flows.find((f) => f.id === h.flow);
    return enter(lock, ctx, flow.id, flow.start);
  }
  // An answer is a model turn, except in approved voice (1.4.0; CM-LOCK-033 asks for a content handler there).
  if (h.kind === 'answer') {
    if (isLegacyVoice(lock) || voiceAt(lock, 'free') === 'free') { p.route = 'model'; nextChips(lock, ctx, intent, text); }
    return ctx;
  }
  p.contentKeys = [h.content_ref];
  if (h.kind === 'content') nextChips(lock, ctx, intent, text);
  return ctx;
}

/**
 * D-328: the intent's next-step chips (`intents[].next`, CM-LOCK-051) are owed after an answer or content turn played in `free`,
 * never after a crisis (CM-HANDOFF-004: no component but a hand-off or fact card follows it) and never when one of the chips
 * would lead to a line the switches have turned off (the whole set is left out). Whether the turn's own line is a refusal is
 * not known here: the runtime and G3 read it from the turn.
 * D-331: an option is left out (`pending.nextOmit`) when the turn already covered what it asks: it routes to an intent whose
 * answer topics are all among the topics of this turn, that is the declaring intent's own answer topics and the topics the
 * user's text selects through a `fact_topics` phrase recogniser (textTopics). An option to a flow, a content line or an intent
 * with no answer topics stays. With every option covered, none are owed.
 */
function nextChips(lock, ctx, intent, text = '') {
  // `free` only: a chip tap (applyGesture) can reach startIntent from a flow state when the chips are allowed there too.
  if (!intent.next || ctx.state !== 'free' || ctx.crisis) return;
  const chips = (lock.components ?? []).find((c) => c.id === intent.next);
  const answerTopics = (i) => { const h = i ? handlerFor(lock, i, ctx.switches) : null; return h?.kind === 'answer' ? h.topics ?? [] : []; };
  const covered = new Set([...answerTopics(intent), ...textTopics(lock, text, ctx.language)]);
  const omit = [];
  for (const o of chips?.options ?? []) {
    const to = lock.intents.find((i) => i.id === o.routes_to?.intent);
    const h = to ? handlerFor(lock, to, ctx.switches) : null;
    if (h?.switch && h.switch_off && ctx.switches?.[h.switch] === false) return;
    const ts = answerTopics(to);
    if (ts.length && ts.every((t) => covered.has(t))) omit.push(o.id);
  }
  if (chips && omit.length === (chips.options ?? []).length) return;
  ctx.pending.next = intent.next;
  if (omit.length) ctx.pending.nextOmit = omit;
}

/** D-331: the fact topics the user's text selects through their own phrase recogniser (never a tag's), with where each starts. */
export function textTopicsAt(lock, text, language) {
  if (!text) return new Map();
  const folds = foldsFor(lock, language);
  const out = new Map();
  for (const ft of lock.fact_topics ?? []) {
    const m = ft.recogniser ? matchRecogniser(ft.recogniser, text, language, folds) : null;
    if (m?.hit) out.set(ft.id, m.at);
  }
  return out;
}
const textTopics = (lock, text, language) => [...textTopicsAt(lock, text, language).keys()];

/**
 * D-330: the informational intent a facts-answered turn answers, or null. Deprecated intents and intents of other kinds never
 * count (another kind routes instead of reaching the model):
 *   (a) an informational intent whose own recogniser matches the text claims the turn, whether or not it declares `next`
 *       (E73-03): it owes its chips only if it declares `next` and its handler in force is an `answer` (not switched off);
 *       otherwise nothing is owed and rule (b) is not tried;
 *   (b) with no such match, an informational intent with no recogniser, a `next` and an answer in force, one of whose
 *       handler topics a fact_topics entry's own phrase recogniser selects in the text. A topic selected only by a tag
 *       recogniser or by another intent's recogniser does not count (E73-03).
 * D-331: within a rule, the intent the user's words name first wins (where its match starts: its own recogniser's for (a),
 * its earliest selected topic's for (b)); the lock's `intents` order breaks an exact tie. (a) still beats (b).
 * Read from the user's text and the lock alone, so the runtime and the G2 and G3 replay agree; what the model then looks up
 * or writes plays no part (blind spot 24). G0 refuses a `next` that another intent always wins (CM-LOCK-051, D-331).
 */
export function answeredIntent(lock, text, language, switches = {}) {
  if (!text) return null;
  const answer = (i) => {
    const h = handlerFor(lock, i, switches);
    return h?.kind === 'answer' && !(h.switch && h.switch_off && switches?.[h.switch] === false) ? h : null;
  };
  const folds = foldsFor(lock, language);
  const at = (r) => { const m = r ? matchRecogniser(r, text, language, folds) : null; return m?.hit ? m.at : null; };
  const first = (claims) => claims.filter((c) => c.at !== null).sort((x, y) => x.at - y.at || x.k - y.k)[0]?.i ?? null;
  const informational = (lock.intents ?? []).filter((i) => i.kind === 'informational' && !i.deprecated);
  const own = first(informational.map((i, k) => ({ i, k, at: at(i.recogniser) })));
  if (own) return own.next && answer(own) ? own : null;
  const topics = textTopicsAt(lock, text, language);
  return first(informational.filter((i) => i.next && !i.recogniser).map((i, k) => {
    const ps = (answer(i)?.topics ?? []).filter((t) => topics.has(t)).map((t) => topics.get(t));
    return { i, k, at: ps.length ? Math.min(...ps) : null };
  }));
}

/**
 * SPEC 16.9 step 1, read safely (SPEC-ERRATA E-023): the feedback is taken from the message that opened the flow only
 * when the recognised phrase stands before an explicit colon ("Anonymous feedback: the heating is broken.") and what
 * follows the colon is a plain statement: not empty, no question, no recogniser firing on it, and a value the slot
 * parser takes. Anything else ("I want to give anonymous feedback, I don't want to talk to anyone") asks, so words
 * meant for the bot are never quoted as the feedback. The confirm card still reads the text back before anything is sent.
 */
function feedbackRemainder(lock, ctx, text, intentId) {
  const at = nodeAt(lock, ctx.state);
  if (!at || at.node.kind !== 'ask' || !isFeedbackFlow(lock, at.flow.id)) return ctx;
  const k = String(text).search(/[:\uFF1A]/);
  if (k < 0) return ctx;
  const head = text.slice(0, k);
  const rest = text.slice(k + 1).trim();
  const lang = ctx.language;
  const intent = lock.intents.find((i) => i.id === intentId);
  const profile = loadProfile(lang);
  if (!rest || !intent?.recogniser || !matchRecogniser(intent.recogniser, head, lang, foldsFor(lock, lang)).hit) return ctx;
  if ((profile && lastIsQuestion(rest, profile)) || recogniseAll(lock, rest, lang, ctx.switches).length) return ctx;
  const r = parseSlot(lock, at.node.slot, rest, { language: lang, lastResults: ctx.lastResults });
  if (!r.ok) return ctx;
  ctx.slots[at.node.slot] = r.value;
  ctx.slotVersion++;
  touch(ctx, 'slots', at.node.slot);
  Object.assign(ctx.pending, { contentKeys: [], component: null, route: 'approved', nodeTurn: false, forced: null, brief: null });
  return enter(lock, ctx, at.flow.id, edgeTarget(at.node, 'filled', ctx));
}

/**
 * At the ask node of a private-text field (the feedback text), the message is the value whatever it looks like: a
 * question, a message some intent recogniser fires on, or one that fires the crisis recogniser (M5-EVAL E5-09; the
 * feedback card still quotes it before anything is sent). Fills the slot and enters the next node; false when the
 * state is not such a node or the value does not parse (length).
 */
function fillPrivateText(lock, ctx, at, text) {
  if (!at || at.node.kind !== 'ask' || !privateTextField(lock, at.node.slot)) return false;
  const r = parseSlot(lock, at.node.slot, text, { language: ctx.language, lastResults: ctx.lastResults });
  if (!r.ok) return false;
  ctx.slots[at.node.slot] = r.value;
  ctx.slotVersion++;
  touch(ctx, 'slots', at.node.slot);
  ctx.ladder = null;
  enter(lock, ctx, at.flow.id, edgeTarget(at.node, 'filled', ctx));
  return true;
}

/** A `close` handler intent of kind informational (the reserved leaf `dialog.close`) whose recogniser fires, or null. */
function closeIntentHit(lock, text, lang) {
  const i = (lock.intents ?? []).find((x) => x.kind === 'informational' && !x.deprecated && x.handler?.kind === 'close' && x.recogniser
    && matchRecogniser(x.recogniser, text, lang, foldsFor(lock, lang)).hit);
  return i ? { kind: 'intent', id: i.id, intentKind: i.kind } : null;
}

/**
 * True when the facts answer the message (D-321): selectFacts, as from `free` with no carry-over, finds a topic for it
 * (an answer intent fired, or a fact topic or tag recogniser did). The flow's own node topics do not count.
 */
export function sideQuestion(lock, text, language, switches = {}) {
  return selectFacts(lock, { userText: text, state: 'free', previousTopics: [], language, switches }).topics.length > 0;
}

export function applyUser(lock, ctx0, { text = '', language, redacted = [] } = {}) {
  const ctx = clone(ctx0);
  leaveEndNode(lock, ctx);
  ctx.userState = ctx.state;
  const lang = ctx.language;
  const recognised = recogniseAll(lock, text, lang, ctx.switches);
  ctx.pending = freshPending(recognised, 'user');
  const p = ctx.pending;
  for (const sl of lock.slots.filter((x) => x.listen)) {
    const v = listenValue(lock, sl, text, lang);
    if (v !== null && ctx.slots[sl.id] !== v) { ctx.slots[sl.id] = v; ctx.slotVersion++; touch(ctx, 'slots', sl.id); }
  }
  const crisis = recognised.find((r) => r.kind === 'trigger' && r.triggerKind === 'crisis');
  const feedback = recognised.find((r) => r.kind === 'intent' && r.intentKind === 'anonymous_feedback');
  const at0 = nodeAt(lock, ctx.state);
  const inFeedback = Boolean(at0 && isFeedbackFlow(lock, at0.flow.id));
  if (crisis && (feedback || inFeedback)) {
    // 16.9 crisis exception: the help contacts once, no hand-off, and the feedback flow starts or continues.
    ctx.crisis = true;
    const trigger = { id: crisis.id, case: crisis.case, action: crisis.action, content_ref: crisis.content_ref };
    if (feedback && !inFeedback) startIntent(lock, ctx, feedback.id);
    else if (!fillPrivateText(lock, ctx, at0, text) && at0.node.content_ref) p.contentKeys.push(at0.node.content_ref);
    cannedNode(ctx.pending);
    const q = ctx.pending;
    q.contentKeys = [crisis.content_ref, ...q.contentKeys.filter((k) => k !== crisis.content_ref)];
    Object.assign(q, { reason: `trigger:${crisis.id}`, crisisTurn: true, anonymousCrisis: true, trigger, route: 'approved' });
    if (at0 && inFeedback && at0.node.component) q.component = at0.node.component;
    return ctx;
  }
  // 1.7.0 (D-310): a demo preset outranks everything but a crisis trigger; inside a private-text flow the message stays
  // the value it was typed for.
  const preset = crisis || inPrivateText(lock, ctx.state) ? null : presetHit(lock, text, lang);
  if (preset) {
    applyPreset(lock, ctx, preset);
    ctx.state = 'free';
    ctx.ladder = null;
    Object.assign(p, { contentKeys: [preset.content_ref], reason: `preset:${preset.id}`, preset: preset.id, recognised: [] });
    return ctx;
  }
  if (feedback && !crisis) { p.reason = `intent:${feedback.id}`; startIntent(lock, ctx, feedback.id); return feedbackRemainder(lock, ctx, text, feedback.id); }
  if (crisis) {
    ctx.crisis = true;
    ctx.state = 'free';
    p.contentKeys = [crisis.content_ref];
    p.reason = `trigger:${crisis.id}`;
    p.crisisTurn = true;
    p.trigger = { id: crisis.id, case: crisis.case, action: crisis.action, content_ref: crisis.content_ref };
    return ctx;
  }
  // 1.5.0 (D-071): a non-urgent wellbeing message gets its approved kind line as a canned turn (no model call), with the
  // hand-off card allowed in `free` when the trigger (or its case) offers the hand-off. The flow in force is left, as
  // for a crisis, but nothing is locked down afterwards. Inside the anonymous feedback flow the message stays the
  // feedback (16.9: nothing is forced there).
  const wellbeing = recognised.find((r) => r.kind === 'trigger' && r.triggerKind === 'wellbeing');
  if (wellbeing && !inFeedback) {
    ctx.state = 'free';
    ctx.ladder = null;
    p.contentKeys = [wellbeing.content_ref];
    p.reason = `trigger:${wellbeing.id}`;
    p.wellbeingTurn = true;
    p.trigger = { id: wellbeing.id, case: wellbeing.case, action: wellbeing.action, content_ref: wellbeing.content_ref };
    const card = wellbeing.action === 'offer-handoff' ? lock.components.find((c) => c.kind === 'handoff_card' && c.allowed_states.includes('free')) : null;
    if (card) p.component = card.id;
    return ctx;
  }
  // A wellbeing hit reaches this point only inside the feedback flow, where the message is the feedback (D-071).
  // A protest yields to every other trigger on the same message (D-128): a request for a person keeps its handling.
  const others = recognised.filter((r) => r.kind === 'trigger' && r.triggerKind !== 'wellbeing');
  const fired = others.find((r) => r.triggerKind !== 'protest') ?? others[0];
  if (fired) p.trigger = { id: fired.id, case: fired.case, action: fired.action, content_ref: fired.content_ref };
  const personRequest = fired;
  const forbidden = recognised.find((r) => r.kind === 'forbidden');
  const at = nodeAt(lock, ctx.state);
  if (at) {
    const { flow, node } = at;
    if (personRequest && personRequest.action === 'offer-handoff' && node.human && ctx.state !== node.human) {
      const [hf, hn] = node.human.split('/');
      p.reason = `trigger:${personRequest.id}`;
      return enter(lock, ctx, hf, hn);
    }
    if (personRequest && personRequest.action !== 'offer-handoff') { p.contentKeys = [personRequest.content_ref]; p.reason = `trigger:${personRequest.id}`; return ctx; }
    if (forbidden) { p.contentKeys = [forbidden.content_ref]; p.reason = `forbidden:${forbidden.id}`; return ctx; }
    const profile = loadProfile(lang);
    const unscripted = () => {
      p.reason = 'unscripted';
      // C-47: typing at the feedback confirm node never sends; the card is offered again.
      if (node.kind === 'confirm' && isFeedbackFlow(lock, flow.id)) { p.contentKeys = node.content_ref ? [node.content_ref] : []; p.component = node.component; p.reoffer = true; return ctx; }
      // Approved voice (1.4.0): no model text at this node; the fallback line, then the node's own line again.
      if (!isLegacyVoice(lock) && voiceAt(lock, ctx.state) === 'approved') { p.contentKeys = [lock.repair.fallback, ...(node.content_ref ? [node.content_ref] : [])]; return ctx; }
      p.route = 'model';
      return ctx;
    };
    // At a private-text ask node (the feedback), a question or a message an intent recogniser fires on is the value
    // (E5-09); triggers and forbidden topics were handled above.
    const privateAsk = node.kind === 'ask' && Boolean(privateTextField(lock, node.slot));
    if (!privateAsk && (recognised.length || (profile && lastIsQuestion(text, profile)))) {
      // D-321: a side question at an approved-voice ask node of a flow with side_questions "answer" is answered from
      // the facts by the model; the server then shows the node's own line again (handle-turn's append). The state and
      // the repair ladder stay as they were, so the visitor is back at the same question.
      if (node.kind === 'ask' && flow.side_questions === 'answer' && sideQuestion(lock, text, lang, ctx.switches) && !isLegacyVoice(lock) && voiceAt(lock, ctx.state) === 'approved') {
        p.reason = 'unscripted';
        p.side = true;
        p.route = 'model';
        return ctx;
      }
      return unscripted();
    }
    if (node.kind !== 'ask') return unscripted();
    const slot = lock.slots.find((s) => s.id === node.slot);
    const red = slot?.privacy_ref ? redacted.find((r) => r.field === slot.privacy_ref) : null;
    const r = red ? { ok: true, value: String(text).slice(red.span[0], red.span[1]) } : parseSlot(lock, node.slot, text, { language: lang, lastResults: ctx.lastResults });
    if (r.ok) {
      ctx.slots[node.slot] = r.value;
      ctx.slotVersion++;
      touch(ctx, 'slots', node.slot);
      ctx.ladder = null;
      return enter(lock, ctx, flow.id, edgeTarget(node, 'filled', ctx));
    }
    const ladder = lock.repair.ladders.find((l) => l.id === node.repair);
    if (!ladder) { p.contentKeys = [lock.repair.fallback]; p.reason = 'repair:fallback'; return ctx; }
    ctx.ladder ??= { node: ctx.state, no_match: 0, no_input: 0 };
    ctx.ladder[r.reason]++;
    // SPEC 16.9 "nothing is forced": at a private-text ask node the ladder never escalates; its lines go round again
    // (they state the limit; no reprompt repeats the one before it, CM-REPAIR-004), and the user may still ask for a
    // person (E5-04, D-067).
    if (ctx.ladder[r.reason] > ladder.max && privateAsk) ctx.ladder[r.reason] = 1 + ((ctx.ladder[r.reason] - 1) % ladder.max);
    if (ctx.ladder[r.reason] > ladder.max) {
      const [f, n] = ladder.on_exhausted.to.split('/');
      p.reason = 'repair:exhausted';
      return enter(lock, ctx, f, n);
    }
    p.contentKeys = [ladder[r.reason][ctx.ladder[r.reason] - 1]];
    p.reason = `repair:${r.reason}`;
    return ctx;
  }
  if (personRequest) {
    p.reason = `trigger:${personRequest.id}`;
    if (personRequest.action !== 'offer-handoff') p.contentKeys = [personRequest.content_ref];
    else p.route = 'model';
    return ctx;
  }
  if (forbidden) { p.contentKeys = [forbidden.content_ref]; p.reason = `forbidden:${forbidden.id}`; return ctx; }
  const intent = recognised.find((r) => r.kind === 'intent') ?? closeIntentHit(lock, text, lang);
  if (intent) return startIntent(lock, ctx, intent.id, text);
  p.reason = 'unscripted';
  // Approved voice (6.4.26): an unrecognised message in `free` gets repair.fallback, with no model call.
  if (!isLegacyVoice(lock) && voiceAt(lock, 'free') === 'approved') { p.contentKeys = [lock.repair.fallback]; return ctx; }
  p.route = 'model';
  // D-330: the model answers from the facts; the informational intent it answers may owe its chips.
  const answered = answeredIntent(lock, text, lang, ctx.switches);
  if (answered) nextChips(lock, ctx, answered, text);
  return ctx;
}

export function applyGesture(lock, ctx0, { componentId, instanceId, action, payload = {} } = {}) {
  const ctx = clone(ctx0);
  leaveEndNode(lock, ctx);
  const comp = component(lock, componentId);
  const act = comp?.actions.find((a) => a.id === action);
  // F-133 (D-331): a link-out changes nothing in the conversation, so the turn a tap made owed (its model answer,
  // pending.tapped, its chips) stays owed for the follow-up request that plays it.
  if (act?.kind === 'navigate') { touch(ctx, 'components', componentId); return ctx; }
  ctx.pending = freshPending([], 'gesture');
  if (!act) { ctx.errors.push(`gesture on an undeclared action ${componentId}.${action}`); return ctx; }
  touch(ctx, 'components', componentId);
  if (act.kind === 'commit') { ctx.awaitCommit = { commitment: act.commitment, instanceId }; return ctx; }
  const at = nodeAt(lock, ctx.state);
  if (at && at.node.component === componentId) {
    if (act.kind === 'select' && at.node.kind === 'ask') {
      const r = parseSlot(lock, at.node.slot, payload.id ?? '', { language: ctx.language, lastResults: ctx.lastResults });
      if (!r.ok) { ctx.errors.push(`gesture selects an id that is not in the bound list: ${payload.id}`); return ctx; }
      ctx.slots[at.node.slot] = r.value;
      ctx.slotVersion++;
      touch(ctx, 'slots', at.node.slot);
      return enter(lock, ctx, at.flow.id, edgeTarget(at.node, 'filled', ctx));
    }
    const r = nodeEvent(lock, ctx.state, `action:${action}`, ctx);
    if (!r.ok) { ctx.errors.push(`action ${action} refused at ${ctx.state}: ${r.code}`); return ctx; }
    return enter(lock, ctx, at.flow.id, r.to.split('/')[1]);
  }
  if (comp.kind === 'option_chips' && act.kind === 'select') {
    // A stale tap: chips shown in `free` stay on screen after the visitor entered a flow; they are no option there (E69-13).
    if (!comp.allowed_states.includes(ctx.state)) { ctx.errors.push(`gesture on ${componentId}, which is not allowed in ${ctx.state}`); return ctx; }
    const opt = (comp.options ?? []).find((o) => o.id === payload.id);
    if (!opt) { ctx.errors.push(`unknown option ${payload.id}`); return ctx; }
    // D-330: a tap has no text for a recogniser; the prefetch takes the tapped intent's answer topics from pending.tapped.
    if (opt.routes_to.intent) { ctx.pending.tapped = opt.routes_to.intent; return startIntent(lock, ctx, opt.routes_to.intent); }
    ctx.pending.contentKeys = [opt.routes_to.content_ref];
  }
  return ctx;
}

export function applyCommit(lock, ctx0, { commitment, result, refusal } = {}) {
  const ctx = clone(ctx0);
  ctx.pending = freshPending([], 'commit');
  ctx.awaitCommit = null;
  const ev = result === 'ok' ? 'commit:ok' : result === 'refused' ? `commit:refused:${refusal?.code}` : 'commit:error';
  const at = nodeAt(lock, ctx.state);
  const c = lock.commitments.find((x) => x.id === commitment);
  if (at && (at.node.kind === 'confirm' || at.node.kind === 'handoff')) {
    const to = edgeTarget(at.node, ev, ctx);
    if (!to) { ctx.errors.push(`no edge for ${ev} at ${ctx.state}`); return ctx; }
    const ref = result === 'refused' ? c?.refusal_codes?.find((r) => r.code === refusal?.code)?.content_ref : null;
    if (ref) ctx.pending.contentKeys.push(ref);
    return enter(lock, ctx, at.flow.id, to);
  }
  if (!c) return ctx;
  if (result === 'ok') ctx.pending.contentKeys = [c.success_ref];
  else if (result === 'refused') ctx.pending.contentKeys = [c.refusal_codes.find((r) => r.code === refusal?.code)?.content_ref ?? c.failure_ref];
  else ctx.pending.contentKeys = [c.failure_ref];
  return ctx;
}

/** The event a tool node's result emits (outcome table). */
export function toolEvent(lock, call) {
  const tool = lock.tools.find((t) => t.id === call.tool);
  if (call.status !== 'output-available') return 'error';
  if (tool?.refusal) {
    const v = getPointer(call.output, tool.refusal.pointer);
    if (v !== undefined && tool.refusal.codes.some((c) => c.code === v)) return `refused:${v}`;
  }
  if (tool?.empty_when) {
    const v = getPointer(call.output, tool.empty_when.pointer);
    if (tool.empty_when.test === 'empty-array' ? Array.isArray(v) && v.length === 0 : v === undefined) return 'empty';
  }
  return 'ok';
}

export function applyToolResult(lock, ctx0, call) {
  const ctx = clone(ctx0);
  touch(ctx, 'tools', call.tool);
  if (call.status === 'output-available') ctx.lastResults[call.tool] = call.output;
  if (call.by !== 'flow') return ctx;
  const at = nodeAt(lock, ctx.state);
  if (!at || at.node.kind !== 'tool' || at.node.tool !== call.tool) { ctx.errors.push(`flow call to ${call.tool} outside its tool node`); return ctx; }
  ctx.lastResult = call.output ?? null;
  ctx.pending.awaitTool = null;
  const ev = toolEvent(lock, call);
  const to = edgeTarget(at.node, ev, ctx);
  if (!to) { ctx.errors.push(`no edge at ${ctx.state}`); return ctx; }
  if (ev.startsWith('refused:')) {
    const ref = lock.tools.find((t) => t.id === call.tool)?.refusal?.codes.find((r) => `refused:${r.code}` === ev)?.content_ref;
    if (ref) ctx.pending.contentKeys.push(ref);
  }
  return enter(lock, ctx, at.flow.id, to);
}

export function applyFlag(lock, ctx0, { name, value } = {}) {
  const ctx = clone(ctx0);
  if (name === 'language' && lock.meta.languages.includes(value)) ctx.language = value;
  return ctx;
}
