// gesture.ts — handleGesture: the one endpoint for every gesture (SPEC 14.5), shared by app/api/gesture/route.ts and
// the replay runner.
//
// POST { sessionId, token, instanceId, action, payload }. Checks, in order (refusal codes in brackets):
//   no other gesture of this session is being applied (one at a time, E3-03)                           [session_busy]
//   the token's MAC under the server secret, and that it names this session, instance and action      [token_invalid]
//   single use                                                                                         [token_reused]
//   the binding: the slot version now and the read-back digest of the instance as rendered     [stale_readback]
//   a token this session minted and still holds                                                        [token_invalid]
//   the payload validates against the action's lock payload_schema, and transition() accepts it   [gesture_invalid]
// A refusal up to this point leaves the token unspent (E3-06, E3-12). The validated payload is what the gesture event
// stores; a commit action passes no client payload to DataAdapter.commit (`payload: {}`), only server-held values.
// A stale token on a commit action is a commit refused with `stale_readback` (the flow's own edge re-shows the
// read-back); on any other action nothing is written. A valid gesture writes the `gesture` event, runs
// transition(action), revokes every outstanding token when a slot changed, and for a commit action checks the
// commitment's preconditions, calls DataAdapter.commit, writes the `commit` event (and a `handoff` event for a
// hand-off card's commitment) and leaves the assistant turn owed to the next `afterGesture` chat request.
// The client controls nothing authoritative: the result is read from the session store, never from the request.
// 1.4.0 (PLAN step 34; SPEC 14.5, 6.4.17, 16.9):
//   - a `navigate` action (link-out) passes the same token checks; its payload `link` must be a link the instance
//     offers (the action's link_ref, or the selected record's links, join link or online event links; one offer needs
//     no payload); the gesture event is written and the answer carries the lock URL (`url`), never one from the client;
//     no flow event, no commit, no assistant turn;
//   - the hand-off card's `send` takes `include_summary`, `quotes` (turns the card offered) and, with
//     escalation.payload.contact, a `contact` checked against the field's shape: the value goes to the vault and the
//     gesture event holds its placeholder with a `redacted` entry; the hand-off event carries the brief built from
//     what the card rendered (brief.mjs on the replayed session, the summary unless unticked, the ticked quotes);
//   - an anonymous commitment's commit gives DataAdapter.commit only { intent, language, date, text } (a named send
//     adds the typed name, placeholdered on the gesture event); its commit event says `anonymous` and holds no record
//     (a named send: anonymous false and a record of exactly { name }).
// Step 37 (M5-EVAL; D-067): a commit or a dismiss spends its instance (every later gesture on it is `token_invalid`);
// a commit with a current token on a card rendered at a confirm node is `token_invalid` once the flow has left that
// node (a stale one stays a `stale_readback` refusal); the anonymous
// `text` is the stored slot (the card's quote), never the vault's raw value; a typed name with fewer than two letters, a
// digit, or an e-mail or phone shape is `gesture_invalid`.
// 1.6.0 (PLAN step 61, D-307): a carousel's link-out opens the link of an item the instance shows (its rendered
// `link_id`); an item ask (an `ask` action of a kind with item asks) is the visitor's own message, sent through the chat,
// so a gesture naming it is `gesture_invalid` and spends nothing.
// 1.5.0 (owner answers of 2026-12-01):
//   - the contact step (D-068): `contact` is { <field id>: text } over the step's fields, each optional; an empty text
//     is not given; a name passes the typed-name check, an e-mail or phone must be exactly one shape of its kind;
//     each value goes to the vault, the gesture event and the hand-off hold its placeholder, and only DataAdapter.commit
//     and the delivery get the values as typed;
//   - with summary_removable false (D-070), `include_summary: false` is `gesture_invalid` and the summary the card showed
//     is always sent;
//   - delivery (D-069): after DataAdapter.commit says ok, the hand-off goes to the trigger's channel, then its fallbacks
//     (lib/delivery.ts); when the chain sends live and no channel delivers, the commit is an error (the failure line);
//     the hand-off event's `channel` is the channel that delivered.
import { applyGesture, applyCommit } from '@engine/transition.mjs';
import { loadProfile, matchFold } from '@engine/text.mjs';
import { shapeMatches } from '@engine/shapes.mjs';
import { sha256 } from '@engine/canonical.mjs';
import { buildBrief, contactStep, summaryRemovable } from '@engine/brief.mjs';
import { replay } from '@engine/replay.mjs';
import { recordFor } from '@engine/cards.mjs';
import { KIND_CONTRACTS } from '@engine/component-schema.mjs';
import { nodeAt } from '@engine/policy.mjs';
import type { Deps } from './deps';
import { append } from './transcript';
import { openToken, tokenHash, readbackDigest } from './token';
import { handoffContextOf } from './handoff';
import { deliverHandoff, handoffMessage } from './delivery';

export type GestureRequest = { sessionId?: unknown; token?: unknown; instanceId?: unknown; action?: unknown; payload?: unknown };
export type GestureResult = { ok: boolean; code?: 'token_invalid' | 'token_reused' | 'stale_readback' | 'gesture_invalid' | 'session_busy'; continue: boolean; url?: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Lockish = any;

/** The link ids a link-out on this instance may open (SPEC 14.1, 14.5): the action's link_ref, or the selected record's
 *  (1.6.0: a carousel's, the links of the items it shows, from the props the server rendered). */
export function linkOffers(lock: Lockish, comp: Lockish, act: Lockish, selected: string | undefined, shown?: Record<string, unknown>): string[] {
  if (act.link_ref) return [act.link_ref];
  if (comp.kind === 'cover_carousel') return ((shown?.items ?? []) as { link_id?: string }[]).map((x) => x.link_id).filter((x): x is string => typeof x === 'string');
  if (comp.kind === 'calendar_card') return (comp.records ?? []).map((id: string) => recordFor(lock, id)).filter((r: Lockish) => r?.where?.kind === 'online').map((r: Lockish) => r.where.link);
  const rec = selected && (comp.records ?? []).includes(selected) ? recordFor(lock, selected) : null;
  if (!rec) return [];
  if (comp.kind === 'community_card') return rec.join ? [rec.join] : [];
  if (comp.kind === 'profile_card') return rec.links ?? [];
  return [];
}

/** A typed value of a privacy field into the vault: its placeholder and the gesture event's redaction entry. */
function vaultValue(store: Lockish, field: string, raw: string): { placeholder: string; entry: { field: string; placeholder: string; digest: string } } {
  let placeholder = '';
  for (const [ph, v] of store.vault as Map<string, string>) if (v === raw && ph.startsWith(`[${field}#`)) placeholder = ph;
  if (!placeholder) {
    store.counters[`ph:${field}`] = (store.counters[`ph:${field}`] ?? 0) + 1;
    placeholder = `[${field}#${store.counters[`ph:${field}`]}]`;
    store.vault.set(placeholder, raw);
  }
  return { placeholder, entry: { field, placeholder, digest: sha256(matchFold(raw)) } };
}

/** A typed name is refused (E5-13): fewer than two letters, a digit, `@`, `<` or `>`, or an e-mail or phone shape. */
function nameRejected(lock: Lockish, raw: string): boolean {
  const shapes: string[] = lock.privacy.redact_shapes ?? ['email', 'phone'];
  const shaped = (lock.meta.languages as string[]).some((g) => (shapeMatches(raw, loadProfile(g), shapes) as unknown[]).length > 0);
  return (raw.match(/\p{L}/gu) ?? []).length < 2 || /\p{Nd}/u.test(raw) || /[@<>]/.test(raw) || shaped;
}

/** A typed e-mail or phone is exactly one shape of its kind in the session language. */
function shapeOk(kind: string, raw: string, language: string): boolean {
  const m = shapeMatches(raw, loadProfile(language), [kind]) as { start: number; end: number }[];
  return Boolean(raw) && m.length === 1 && m[0].start === 0 && m[0].end === raw.length;
}

type Schema = { type?: string; const?: unknown; properties?: Record<string, Schema>; required?: string[]; items?: Schema; enum?: string[];
  maxLength?: number; minLength?: number; minimum?: number; maximum?: number; minItems?: number; maxItems?: number };

/** A value against a SchemaLite schema (SPEC 6.3; objects never take undeclared keys). */
export function fitsSchemaLite(s: Schema | undefined, v: unknown): boolean {
  if (!s) return false;
  if ('const' in s) return JSON.stringify(s.const) === JSON.stringify(v);
  switch (s.type) {
    case 'object': {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
      const o = v as Record<string, unknown>;
      const props = s.properties ?? {};
      return Object.keys(o).every((k) => k in props && fitsSchemaLite(props[k], o[k])) && (s.required ?? []).every((k) => k in o);
    }
    case 'string':
      return typeof v === 'string' && v.length <= (s.maxLength ?? 0) && v.length >= (s.minLength ?? 0) && (!s.enum || s.enum.includes(v));
    case 'integer':
    case 'number':
      return typeof v === 'number' && Number.isFinite(v) && (s.type === 'number' || Number.isInteger(v)) && v >= (s.minimum ?? -Infinity) && v <= (s.maximum ?? Infinity);
    case 'boolean':
      return typeof v === 'boolean';
    case 'array':
      return Array.isArray(v) && v.length >= (s.minItems ?? 0) && v.length <= (s.maxItems ?? Infinity) && v.every((x) => fitsSchemaLite(s.items, x));
    default:
      return false;
  }
}

export async function handleGesture({ request, deps }: { request: GestureRequest; deps: Deps }): Promise<GestureResult> {
  const { bot } = deps;
  const lock = bot.lock;
  const store = deps.adapter.session(String(request.sessionId ?? ''));
  const refuse = (code: GestureResult['code'], hash?: string): GestureResult => {
    store.gestureLog.push({ tokenHash: hash ?? '', ok: false, code });
    deps.log?.({ event: 'gesture-refused', code });
    return { ok: false, code, continue: false };
  };
  if (!store.started || !store.transcript) return refuse('token_invalid');
  if (store.busy) return refuse('session_busy');
  const instanceId = String(request.instanceId ?? '');
  const action = String(request.action ?? '');
  const payload = (request.payload === undefined ? {} : request.payload) as Record<string, unknown>;
  const b = openToken(deps.secrets.token, request.token);
  if (!b || b.sessionId !== store.id || b.instanceId !== instanceId || b.actionId !== action) return refuse('token_invalid');
  const h = tokenHash(String(request.token));
  if (store.used.has(h)) return refuse('token_reused', h);
  const inst = store.instances.get(instanceId);
  // One card, one terminal decision (M5-EVAL E5-01, E5-02): after a commit or a dismiss on it, every token is dead.
  if (!inst || inst.spent) return refuse('token_invalid', h);
  const comp = lock.components.find((c: { id: string }) => c.id === inst.component);
  const act = comp?.actions.find((a: { id: string }) => a.id === action);
  if (!act) return refuse('token_invalid', h);
  const stale = b.slotVersion !== store.ctx.slotVersion || b.readbackDigest !== readbackDigest(inst.props);
  const held = store.tokens.get(h);
  if (!stale && !held) return refuse('token_invalid', h);
  if (!fitsSchemaLite(act.payload_schema, payload)) return refuse('gesture_invalid', h);
  if (act.kind === 'ask' && (KIND_CONTRACTS as Record<string, { itemAsk?: string }>)[comp.kind]?.itemAsk) return refuse('gesture_invalid', h);
  // D-331: a chip tap picks an option the instance shows (the server's next-step chips may leave some out).
  if (comp.kind === 'option_chips' && act.kind === 'select' && !((inst.props.options ?? []) as { id: string }[]).some((o) => o.id === payload.id)) return refuse('gesture_invalid', h);
  // A card rendered at a confirm node commits only while the flow is still at that node (E5-01). A stale token is left
  // to the stale_readback refusal below, which says why.
  const at = inst.state ? nodeAt(lock, inst.state) : null;
  if (act.kind === 'commit' && !stale && at && at.node.kind === 'confirm' && at.node.component === inst.component && store.ctx.state !== inst.state) return refuse('token_invalid', h);
  if (stale && act.kind !== 'commit') { store.used.add(h); store.tokens.delete(h); return refuse('stale_readback', h); }
  // Link-outs (1.4.0): a link the instance offers, resolved from the lock; nothing else happens.
  if (act.kind === 'navigate') {
    const offers = linkOffers(lock, comp, act, inst.selected, inst.props);
    const want = typeof payload.link === 'string' ? payload.link : offers.length === 1 ? offers[0] : '';
    const link = offers.includes(want) ? lock.links.find((l: { id: string }) => l.id === want) : undefined;
    if (!link) return refuse('gesture_invalid', h);
    store.ctx = applyGesture(lock, store.ctx, { componentId: inst.component, instanceId, action, payload: { link: want } } as never);
    store.ctx.errors?.splice(0);
    store.used.add(h);
    store.tokens.delete(h);
    append(store, deps, { role: 'event', state: store.ctx.state, kind: 'gesture', componentId: inst.component, instanceId, action, payload: { link: want }, tokenHash: h });
    store.gestureLog.push({ tokenHash: h, ok: true });
    return { ok: true, continue: false, url: String(link.url) };
  }
  // The hand-off card's choices (6.4.17): quotes the card offered, a contact only through its own field.
  const redacted: { field: string; placeholder: string; digest: string }[] = [];
  let stored = payload;
  let rawContact: string | Record<string, string> | undefined;
  if (comp.kind === 'handoff_card' && act.kind === 'commit') {
    const offered = new Set(((inst.props.quote_options ?? []) as { turn: number }[]).map((q) => q.turn));
    const quotes = (payload.quotes ?? []) as number[];
    if (!Array.isArray(quotes) || quotes.some((q) => !offered.has(q)) || new Set(quotes).size !== quotes.length) return refuse('gesture_invalid', h);
    if (!summaryRemovable(lock) && payload.include_summary === false) return refuse('gesture_invalid', h);
    const step = contactStep(lock) as { fields: { field: string }[] } | null;
    if (payload.contact !== undefined && step) {
      // The contact step (1.5.0): each field optional; a value only as typed into its own reply bubble.
      const given = payload.contact as Record<string, unknown>;
      if (!given || typeof given !== 'object' || Array.isArray(given)) return refuse('gesture_invalid', h);
      const placeholders: Record<string, string> = {};
      const raws: Record<string, string> = {};
      for (const [fid, v] of Object.entries(given)) {
        const field = step.fields.some((x) => x.field === fid) ? lock.privacy.fields.find((f: { id: string }) => f.id === fid) : undefined;
        if (!field || typeof v !== 'string') return refuse('gesture_invalid', h);
        const raw = v.trim();
        if (!raw) continue;
        if (field.kind === 'name' ? nameRejected(lock, raw) : !shapeOk(field.kind, raw, store.ctx.language)) return refuse('gesture_invalid', h);
        const vv = vaultValue(store, field.id, raw);
        redacted.push(vv.entry);
        placeholders[fid] = vv.placeholder;
        raws[fid] = raw;
      }
      const { contact: _given, ...rest } = payload;
      stored = Object.keys(placeholders).length ? { ...rest, contact: placeholders } : rest;
      if (Object.keys(raws).length) rawContact = raws;
    } else if (payload.contact !== undefined) {
      const fieldId = lock.escalation.payload.contact?.field;
      const field = lock.privacy.fields.find((f: { id: string }) => f.id === fieldId);
      const raw = String(payload.contact).trim();
      const m = field ? shapeMatches(raw, loadProfile(store.ctx.language), [field.kind]) as { start: number; end: number }[] : [];
      if (!field || !raw || m.length !== 1 || m[0].start !== 0 || m[0].end !== raw.length) return refuse('gesture_invalid', h);
      const v = vaultValue(store, field.id, raw);
      rawContact = raw;
      redacted.push(v.entry);
      stored = { ...payload, contact: v.placeholder };
    }
  }
  // A named feedback send (16.9, D-062): only the name typed into the card.
  const anonymous = act.kind === 'commit' && lock.commitments.find((c: { id: string }) => c.id === act.commitment)?.anonymous === true;
  let rawName: string | undefined;
  if (anonymous && payload.name !== undefined) {
    const raw = String(payload.name).trim();
    // A name, not a contact or a code (E5-13): two letters at least, no digit, no e-mail or phone shape of any language.
    if (nameRejected(lock, raw)) return refuse('gesture_invalid', h);
    const field = lock.privacy.fields.find((f: { kind: string }) => f.kind === 'name')?.id ?? 'name';
    const v = vaultValue(store, field, raw);
    rawName = raw;
    redacted.push(v.entry);
    stored = { ...payload, name: v.placeholder };
  }
  const ctx1 = applyGesture(lock, store.ctx, { componentId: inst.component, instanceId, action, payload } as never);
  if (ctx1.errors.length) {
    for (const e of ctx1.errors.splice(0)) deps.log?.({ event: 'transition-error', name: String(e).slice(0, 80) });
    return refuse('gesture_invalid', h);
  }
  store.used.add(h);
  store.tokens.delete(h);
  // A commit or a dismiss decides the card: its other tokens die with it (E5-01, E5-02).
  if (act.kind === 'commit' || act.kind === 'dismiss') {
    inst.spent = true;
    for (const [k, v] of store.tokens) if ((v as { instanceId?: string }).instanceId === instanceId) store.tokens.delete(k);
  }
  store.busy = true;
  try {
    return await applied({ deps, store, ctx1, inst, comp, act, instanceId, action, payload: stored, h, stale, redacted, rawContact, rawName, anonymous });
  } finally {
    store.busy = false;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function applied(a: { deps: Deps; store: any; ctx1: any; inst: any; comp: any; act: any; instanceId: string; action: string; payload: Record<string, unknown>; h: string; stale: boolean;
  redacted: { field: string; placeholder: string; digest: string }[]; rawContact?: string | Record<string, string>; rawName?: string; anonymous: boolean }): Promise<GestureResult> {
  const { deps, store, ctx1, inst, comp, act, instanceId, action, payload, h, stale, redacted, rawContact, rawName, anonymous } = a;
  const lock = deps.bot.lock;
  const before = store.ctx.slotVersion;
  store.ctx = ctx1;
  const gesture = append(store, deps, { role: 'event', state: ctx1.state, kind: 'gesture', componentId: inst.component, instanceId, action, payload, tokenHash: h, ...(redacted.length ? { redacted } : {}) });
  if (ctx1.slotVersion !== before) store.tokens.clear();
  store.gestureLog.push({ tokenHash: h, ok: !stale, ...(stale ? { code: 'stale_readback' as const } : {}) });

  if (act.kind === 'commit') {
    const c = lock.commitments.find((x: { id: string }) => x.id === act.commitment);
    const values = Object.fromEntries((c.readback_slots ?? []).map((s: string) => [s, store.vault.get(String(ctx1.slots[s])) ?? ctx1.slots[s]]));
    let result: { result: 'ok' | 'refused' | 'error'; code?: string };
    if (stale) result = { result: 'refused', code: 'stale_readback' };
    else if ((c.preconditions ?? []).some((s: string) => ctx1.slots[s] === undefined)) result = { result: 'error' };
    else {
      const record = anonymous
        // 16.9: no session id, token, instance id, other slot, context key or audience; the date, never a time.
        // The text is the slot as stored and quoted on the card, never the vault's raw value (E5-03): a feedback that is
        // only an e-mail address is sent as its placeholder.
        ? { intent: c.adapter.intent, language: ctx1.language, date: gesture.at.slice(0, 10), text: String(ctx1.slots[c.readback_slots[0]] ?? ''), ...(rawName !== undefined ? { name: rawName } : {}) }
        : { sessionId: store.id, instanceId, componentId: inst.component, action, tokenHash: h, values,
          // The one declared exception (14.5): the hand-off card's choices; the contact as typed (server memory only).
          payload: comp.kind === 'handoff_card' ? { ...(payload.include_summary !== undefined ? { include_summary: payload.include_summary } : {}), quotes: payload.quotes ?? [], ...(rawContact !== undefined ? { contact: rawContact } : {}) } : {} };
      try { result = await deps.adapter.commit(c.adapter.intent, record as never); }
      catch { result = { result: 'error' }; }
      if (result.result === 'refused' && !(c.refusal_codes ?? []).some((r: { code: string }) => r.code === result.code)) result = { result: 'error' };
    }
    // The hand-off as sent (6.4.17), then its delivery along the channel chain (1.5.0, D-069).
    let handoff: { channel: string; payload: Record<string, unknown> } | null = null;
    if (comp.kind === 'handoff_card' && result.result === 'ok') {
      handoff = handoffEvent(lock, store, inst, instanceId, payload, ctx1);
      const quotes = ((payload.quotes ?? []) as number[]).map((k) => String(store.transcript!.turns[k]?.text ?? ''));
      const contact = typeof rawContact === 'string' ? { [String(lock.escalation.payload.contact?.field)]: rawContact } : rawContact;
      const d = await deliverHandoff({ lock, channelId: handoff.channel, message: handoffMessage(lock, handoff.payload, { quotes, contact }), env: deps.env ?? {}, fetch: deps.fetch });
      for (const x of d.attempts) deps.log?.({ event: 'handoff-delivery', name: x.channel, code: x.outcome });
      if (d.live && !d.delivered) result = { result: 'error' };
      else if (d.delivered) handoff.channel = d.delivered;
    }
    const ctx2 = applyCommit(lock, store.ctx, { commitment: c.id, result: result.result, refusal: result.code ? { code: result.code } : undefined } as never);
    for (const e of ctx2.errors.splice(0)) deps.log?.({ event: 'transition-error', name: String(e).slice(0, 80) });
    store.ctx = ctx2;
    // An anonymous send records no record (a named one exactly { name }); every other commit its read-back slots.
    const record = anonymous
      ? (rawName !== undefined && result.result === 'ok' ? { name: payload.name } : undefined)
      : result.result === 'ok' && (c.readback_slots ?? []).length ? Object.fromEntries(c.readback_slots.map((s: string) => [s, ctx1.slots[s]])) : undefined;
    append(store, deps, {
      role: 'event', state: ctx2.state, kind: 'commit', commitment: c.id, instanceId, gestureTurn: gesture.index, result: result.result,
      ...(result.code ? { refusal: { code: result.code } } : {}), ...(anonymous ? { anonymous: rawName === undefined } : {}), ...(record ? { record } : {}),
    });
    store.commits.push({ commitment: c.id, result: result.result, turn: gesture.index });
    if (handoff && result.result === 'ok') append(store, deps, { role: 'event', state: ctx2.state, kind: 'handoff', channel: handoff.channel, payload: handoff.payload });
  }
  store.afterGesture = true;
  return { ok: !stale, ...(stale ? { code: 'stale_readback' as const } : {}), continue: true };
}

/**
 * The hand-off event of a sent hand-off card (6.4.17): the payload fields, the context keys, the brief (structured from
 * the replayed session so far, the summary the card showed unless unticked where that is allowed, the ticked quotes)
 * and the contact placeholders typed into the card; the channel of the trigger that opened it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function handoffEvent(lock: Lockish, store: any, inst: any, instanceId: string, payload: Record<string, unknown>, ctx: any): { channel: string; payload: Record<string, unknown> } {
  const why = handoffContextOf(store, instanceId) ?? { reason: 'user-request', intent: lock.intents[0]?.id };
  const fields: string[] = lock.escalation.payload.fields ?? [];
  const p: Record<string, unknown> = {};
  if (fields.includes('intent')) p.intent = why.intent;
  if (fields.includes('reason')) p.reason = why.reason;
  if (fields.includes('language')) p.language = ctx.language;
  for (const k of lock.escalation.payload.context ?? []) if (ctx.slots[k.slot] !== undefined) p[k.id] = ctx.slots[k.slot];
  if (fields.includes('brief')) {
    const t = store.transcript!;
    const keep = !summaryRemovable(lock) || payload.include_summary !== false;
    const summary = keep && typeof inst.props.summary === 'string' ? inst.props.summary : undefined;
    p.brief = { structured: buildBrief(lock, t, replay(lock, t), t.turns.length), ...(summary !== undefined ? { summary } : {}), quotes: [...((payload.quotes ?? []) as number[])] };
  }
  if (payload.contact !== undefined && lock.escalation.payload.contact) p.contact = payload.contact;
  const trig = lock.escalation.triggers.find((t: { id: string }) => t.id === why.reason);
  return { channel: trig?.channel ?? lock.escalation.channels[0]?.id, payload: p };
}
