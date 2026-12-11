// components.ts — how a component appears (SPEC 14.2 to 14.8). One resolver for the show tool's `execute` and for a
// flow node with `voice: approved` (which renders the same output shape with no model call):
//   - model props (`source: model`) pass the shared figure, link, claim and markup checks; a hit is a rejection with
//     its closed code, never a rendered component;
//   - bound props come from the most recent successful call of the bound tool in the same turn, at the pointer
//     (a `bind.facts` filter keeps the rows whose fact has a listed topic and every listed tag);
//   - lock props come from approved content (and an option list from the component's options);
//   - the props validate against the generated props schema and the caps;
//   - one token per action is minted over the read-back digest and the slot version, and the instance is kept in the
//     session store so the gesture endpoint can recompute both.
// The client gets a `data-ui` part (props, labels, tokens); the transcript gets the component payload (SPEC 12.3) with
// token hashes only. Bound props never appear in the show tool's input schema, so the model cannot type them.
// 1.4.0 (PLAN step 34): the record-fed kinds take every prop but the model's `lead` from the record the model selects
// (input `selected`, an enum of the instance's records; a calendar shows all its records), resolved by the engine's
// cards.mjs for the session (language, date, switches, slots), images included; `session` props are computed by the
// engine from the session: the hand-off card's brief and quote offers (brief.mjs over the replayed transcript) and a
// confirm card's quote (its commitment's read-back slot as stored). The model-text checks are the engine's
// modelTextRejection (textrules.mjs), the copy G3's tests use.
// 1.6.0 (PLAN step 61, D-307): a carousel's `selected` is an optional list of its record ids (all when left out); an
// item ask (an `ask` action with gesture false on a kind with item asks) carries, client side only, the message for each
// item: its approved label with {item} replaced by the item's title (cards.mjs itemAsks).
import { getPointer } from '@engine/json.mjs';
import { canonicalize } from '@engine/canonical.mjs';
import { modelTextRejection } from '@engine/textrules.mjs';
import { resolveCardProps, itemAsks } from '@engine/cards.mjs';
import { factDate } from '@engine/presets.mjs';
import { buildBrief, quoteOptions, contactStep, summaryRemovable } from '@engine/brief.mjs';
import { replay } from '@engine/replay.mjs';
import { KIND_CONTRACTS } from '@engine/component-schema.mjs';
import type { SessionStore } from '@/agent/data';
import { type Bot, say } from './bot';
import { mintToken, readbackDigest, tokenHash } from './token';
import { nextId } from './transcript';

export type RejectCode = 'unknown-component' | 'not-allowed-in-state' | 'binding-unresolved' | 'schema-invalid' | 'cap-exceeded'
  | 'figure-in-model-text' | 'url-not-allowed' | 'claim-not-allowed' | 'markup-in-text';
export type Rejection = { code: RejectCode; pointer: string; message: string };

/** A tool call of the turn being written, as the transcript records it (with raw, unscrubbed values). */
export type TurnCall = {
  sdkId: string | null;
  id: string;
  tool: string;
  by: 'model' | 'flow' | 'server';
  step?: number;
  input: unknown;
  status?: 'output-available' | 'output-denied' | 'output-error';
  output?: unknown;
  error?: string;
  refusal?: { code: string; content_ref?: string };
};
/** `fields`: the string inputs an action's payload requires (a named feedback send's `name`), for the renderer.
 *  `asks` (1.6.0, D-307): an item ask's message per item id, its label with {item} filled by the item's title; the client
 *  sends it as the visitor's message and never builds one itself (client only, never in the transcript). */
export type UiAction = { id: string; kind: string; label: string; gesture: boolean; token: string; fields?: string[]; asks?: Record<string, string>; button?: string };
export type UiPart = {
  instanceId: string;
  component: string;
  kind: string;
  toolCallId: string | null;
  props: Record<string, unknown>;
  a11y: { label: string; role: string; live?: string };
  actions: UiAction[];
  /** Card inputs the renderer draws (client only, never in the transcript): the hand-off card's contact field (1.4.0),
   *  or the contact step (1.5.0): the bot's ask line, then one reply bubble per field, with the purpose and retention
   *  lines of the fields. */
  inputs?: { contact?: { label: string; kind: string }; contactStep?: ContactStepInputs };
};
export type Payload = Record<string, unknown>;
export type ContactStepInputs = { ask: string; fields: { id: string; kind: string; label: string; placeholder: string }[]; notes: string[] };

/** The contact step's inputs for the card (1.5.0, D-068): approved lines only, in the turn language. */
function contactStepInputs(bot: Bot, lang: string): ContactStepInputs | null {
  const step = contactStep(bot.lock) as { ask_ref: string; fields: { field: string; label_ref: string; placeholder_ref: string }[] } | null;
  if (!step) return null;
  const fields = step.fields.map((x) => ({ x, f: bot.lock.privacy.fields.find((p: { id: string }) => p.id === x.field) })).filter(({ f }) => f);
  const notes: string[] = [];
  for (const { f } of fields) for (const ref of [f.purpose_ref, f.retention_ref]) { const t = ref ? say(bot, ref, lang) : ''; if (t && !notes.includes(t)) notes.push(t); }
  return { ask: say(bot, step.ask_ref, lang), fields: fields.map(({ x, f }) => ({ id: x.field, kind: f.kind, label: say(bot, x.label_ref, lang), placeholder: say(bot, x.placeholder_ref, lang) })), notes };
}

export type TurnState = {
  index: number;
  at: string;
  lang: string;
  state: string;
  calls: TurnCall[];
  components: Payload[];
  parts: Map<string, UiPart>;
  committed: Set<string>;
};

function depthOf(v: unknown): number {
  if (Array.isArray(v)) return 1 + Math.max(0, ...v.map(depthOf));
  if (v && typeof v === 'object') return 1 + Math.max(0, ...Object.values(v).map(depthOf));
  return 0;
}

function capViolation(props: unknown, caps: { max_bytes: number; max_depth: number; max_items: number; max_string: number }): string | null {
  if (Buffer.byteLength(canonicalize(props), 'utf8') > caps.max_bytes) return 'bytes';
  if (depthOf(props) > caps.max_depth) return 'depth';
  let bad: string | null = null;
  const walk = (v: unknown) => {
    if (bad) return;
    if (typeof v === 'string' && v.length > caps.max_string) bad = 'string length';
    else if (Array.isArray(v)) { if (v.length > caps.max_items) bad = 'items'; v.forEach(walk); }
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(props);
  return bad;
}

/** The shared checks on one model-written string prop (SPEC 14.2 step 2): the engine's modelTextRejection. */
export function checkModelText(bot: Bot, value: string, lang: string, committed: Set<string>, pointer: string): Rejection | null {
  const r = modelTextRejection(bot.lock, value, lang, committed) as { code: RejectCode; message: string } | null;
  return r ? { code: r.code, pointer, message: r.message } : null;
}

/** The session props a kind's contract names (SPEC 6.4.17, 14.1, 16.9), computed from the session as G2 and G3 do. */
function sessionProp(bot: Bot, store: SessionStore, turn: TurnState, comp: { id: string; kind: string }, name: string): unknown {
  const lock = bot.lock;
  const t = store.transcript!;
  if (comp.kind === 'handoff_card') {
    if (name === 'brief') return buildBrief(lock, t, replay(lock, t), turn.index);
    if (name === 'quote_options') return quoteOptions(lock, t, turn.index);
  }
  if (comp.kind === 'confirm_card') {
    const c = lock.commitments.find((x: { component: string }) => x.component === comp.id);
    const slot = c?.readback_slots?.[0];
    return slot === undefined ? undefined : store.ctx.slots[slot];
  }
  return undefined;
}

export type Resolved =
  | { ok: true; part: UiPart; payload: Payload; output: { shown: true; props: Record<string, unknown> } }
  | { ok: false; output: { shown: false; rejected: Rejection[] } };

/**
 * Resolve and render one component. `toolCall` is the show call's transcript id and SDK id (model turns), or null
 * for a flow node's own component. `modelInput` is what the model sent (or the server's lead for a flow node).
 */
export function renderComponent(args: {
  bot: Bot; store: SessionStore; secret: string; turn: TurnState; componentId: string;
  modelInput: Record<string, unknown>; toolCall: { id: string; sdkId: string } | null;
  /** D-331: option ids the server's next-step chips leave out (pending.nextOmit). */
  omitOptions?: string[];
}): Resolved {
  const { bot, store, turn, componentId, modelInput } = args;
  const lock = bot.lock;
  const comp = lock.components.find((c: { id: string }) => c.id === componentId);
  const reject = (code: RejectCode, pointer: string, message: string): Resolved => ({ ok: false, output: { shown: false, rejected: [{ code, pointer, message: message.slice(0, 160) }] } });
  if (!comp) return reject('unknown-component', '', `no component ${componentId}`);
  const entry = bot.tools[`show_${componentId}`];
  const props: Record<string, unknown> = {};
  const bindings: Record<string, { toolCallId: string; pointer: string }> = {};
  const rejected: Rejection[] = [];
  // A record-fed card (1.4.0): the record's props for the session, before the model's lead.
  const card = comp.records ? resolveCardProps(lock, comp, modelInput.selected, { language: turn.lang, date: factDate(store.ctx, turn.at.slice(0, 10)), switches: store.ctx.switches, slots: store.ctx.slots } as never) as Record<string, unknown> | null : null;
  if (comp.records && !card) return reject('binding-unresolved', '/selected', `no record ${String(modelInput.selected ?? '')} of ${componentId}`);
  for (const [name, def] of Object.entries(comp.props ?? {}) as [string, { source: string; content_ref?: string; bind?: { tool: string; pointer: string; facts?: { topics?: string[]; tags?: string[] } } }][]) {
    if (card && def.source !== 'model') {
      if (card[name] !== undefined) props[name] = structuredClone(card[name]);
      continue;
    }
    if (def.source === 'session') {
      if (comp.kind === 'handoff_card' && name === 'summary_notice') continue; // after the model's summary, below
      const v = sessionProp(bot, store, turn, comp, name);
      if (v !== undefined) props[name] = structuredClone(v);
      continue;
    }
    if (def.source === 'model') {
      const v = modelInput[name];
      if (v === undefined) continue;
      if (typeof v === 'string') {
        const r = checkModelText(bot, v, turn.lang, turn.committed, `/${name}`);
        if (r) { rejected.push(r); continue; }
      }
      props[name] = v;
    } else if (def.source === 'lock') {
      if (def.content_ref) props[name] = say(bot, def.content_ref, turn.lang);
      else if (name === 'options') props[name] = (comp.options ?? []).filter((o: { id: string }) => !(args.omitOptions ?? []).includes(o.id)).map((o: { id: string; label_ref: string }) => ({ id: o.id, label: say(bot, o.label_ref, turn.lang) }));
    } else if (def.source === 'bound' && def.bind) {
      // The latest same-turn result that holds something for this prop (D-305): a bound fact list skips results whose
      // rows are all on other topics or tags, and an empty list is unresolved, so a card is never drawn without rows.
      const f = def.bind.facts;
      const rowsOf = (v: unknown) => (f && Array.isArray(v) ? (v as { id: string }[]).filter((row) => {
        const fact = lock.facts.find((x: { id: string }) => x.id === row.id);
        return fact && (!f.topics || f.topics.includes(fact.topic)) && (f.tags ?? []).every((t) => (fact.tags ?? []).includes(t));
      }) : v);
      let call: TurnCall | undefined;
      let value: unknown;
      for (const c of [...turn.calls].reverse()) {
        if (c.tool !== def.bind.tool || c.status !== 'output-available') continue;
        const v = rowsOf(getPointer(c.output, def.bind.pointer));
        if (v === undefined || (f && Array.isArray(v) && !v.length)) continue;
        call = c; value = v; break;
      }
      if (value === undefined) {
        const what = f ? ` with ${[...(f.topics ?? []).map((t) => `topic ${t}`), ...(f.tags ?? []).map((t) => `tag ${t}`)].join(', ')}` : '';
        rejected.push({ code: 'binding-unresolved', pointer: `/${name}`, message: `no same-turn result of ${def.bind.tool}${what} at ${def.bind.pointer}: call it first` });
        continue;
      }
      props[name] = structuredClone(value);
      bindings[name] = { toolCallId: call!.id, pointer: def.bind.pointer };
    }
  }
  if (rejected.length) return { ok: false, output: { shown: false, rejected: rejected.slice(0, 5) } };
  // 1.5.0 (D-070): a summary the user cannot remove is announced on the card, only when there is one.
  if (comp.kind === 'handoff_card' && comp.props?.summary_notice && !summaryRemovable(lock) && typeof props.summary === 'string') props.summary_notice = say(bot, 'label.summary_attached', turn.lang);
  if (entry?.propsSchema && !entry.propsSchema.safeParse(props).success) return reject('schema-invalid', '', 'the resolved props do not validate');
  // A record-fed kind nests deeper than the lock's max_depth bound by its own contract (14.1); G3 allows the same.
  const contractDepth = (KIND_CONTRACTS as Record<string, { depth?: number }>)[comp.kind]?.depth ?? 0;
  const cap = capViolation(props, { ...comp.caps, max_depth: Math.max(comp.caps.max_depth, contractDepth) });
  if (cap) return reject('cap-exceeded', '', `the props exceed the ${cap} cap`);

  const instanceId = nextId(store, 'c', turn.index);
  const digest = readbackDigest(props);
  const slotVersion = store.ctx.slotVersion;
  const sdkId = args.toolCall?.sdkId ?? '';
  const actions: UiAction[] = [];
  const actionPayload: { id: string; label: string; tokenHash: string }[] = [];
  for (const a of comp.actions ?? []) {
    store.counters.nonce = (store.counters.nonce ?? 0) + 1;
    const token = mintToken(args.secret, { sessionId: store.id, instanceId, actionId: a.id, toolCallId: sdkId, readbackDigest: digest, slotVersion, nonce: `${instanceId}:${a.id}:${store.counters.nonce}` });
    const h = tokenHash(token);
    store.tokens.set(h, { tokenHash: h, instanceId, action: a.id, componentId, toolCallId: sdkId, readbackDigest: digest, slotVersion });
    const label = say(bot, a.label_ref, turn.lang);
    const fields = Object.entries((a.payload_schema?.properties ?? {}) as Record<string, { type?: string }>).filter(([k, d]) => d.type === 'string' && (a.payload_schema?.required ?? []).includes(k)).map(([k]) => k);
    const asks = a.kind === 'ask' && a.gesture === false ? itemAsks(comp, props, label) as Record<string, string> | null : null;
    // D-313: an item ask may show a short approved button label; the message it sends stays the filled label.
    const button = asks && a.button_ref ? say(bot, a.button_ref, turn.lang) : '';
    actions.push({ id: a.id, kind: a.kind, label, gesture: a.gesture === true, token, ...(fields.length ? { fields } : {}), ...(asks ? { asks } : {}), ...(button ? { button } : {}) });
    actionPayload.push({ id: a.id, label, tokenHash: h });
  }
  store.instances.set(instanceId, { instanceId, component: componentId, toolCallId: sdkId, props: structuredClone(props), turn: turn.index, state: store.ctx.state, ...(typeof modelInput.selected === 'string' ? { selected: modelInput.selected } : {}) });
  const a11y: UiPart['a11y'] = { label: say(bot, comp.a11y.label_ref, turn.lang), role: comp.a11y.role };
  if (comp.a11y.live) a11y.live = comp.a11y.live;
  const contactField = comp.kind === 'handoff_card' ? lock.privacy.fields.find((f: { id: string }) => f.id === lock.escalation.payload.contact?.field) : null;
  const step = comp.kind === 'handoff_card' ? contactStepInputs(bot, turn.lang) : null;
  const part: UiPart = { instanceId, component: componentId, kind: comp.kind, toolCallId: args.toolCall?.sdkId ?? null, props, a11y, actions,
    ...(contactField ? { inputs: { contact: { label: say(bot, contactField.purpose_ref, turn.lang), kind: contactField.kind } } } : {}),
    ...(step ? { inputs: { contactStep: step } } : {}) };
  const payload: Payload = {
    instanceId, component: componentId, ...(args.toolCall ? { toolCallId: args.toolCall.id } : {}),
    input: structuredClone(modelInput), props: structuredClone(props), a11y: { ...a11y }, bindings, actions: actionPayload,
  };
  return { ok: true, part, payload, output: { shown: true, props } };
}
