// brief.mjs — the hand-off brief (SPEC 6.4.17, 14.1, 1.4.0; C-45 widened by the owner). Pure: a function of the lock,
// a transcript-shaped session and its replay, so G2 and G3 recompute what the runtime built (CM-HANDOFF-010). Copied
// into the generated app from PLAN step 34 (SPEC 11.1).
//
// buildBrief(lock, t, r, upTo) -> { context: [{ id, value }], intents, language, unresolved }
//   over turns 0 .. upTo - 1 of transcript `t`, with `r` = replay(lock, t):
//   context     each escalation.payload.context entry whose slot is filled at upTo, as { id, value id } (D-061: a list,
//               so the brief keeps one fixed shape whatever context ids a lock declares);
//   intents     ids of the intents whose recogniser fired on a user turn, first-seen order, at most 10;
//   language    the language in force at upTo;
//   unresolved  at most 10 rows, first-seen order, no duplicates:
//               { intent, reason: "no_facts" }  an answer intent fired and the next model turn's server facts result
//                                               was empty;
//               { fact, reason: "gap" }         a gap fact among the rows of any facts_lookup result;
//               { intent, reason: "refused", code }  a tool refusal (a `by: flow` result) or a refused commit inside
//                                               the flow that intent started;
//               { trigger, reason: "requested" } the last trigger that fired before upTo (the one that opened the
//                                               hand-off).
// quoteOptions(lock, t, upTo) -> [{ turn, text }]: the last `quotes_max` user turns before upTo, as stored (already
//   redacted), each cut to 300 characters at a word boundary; never a turn typed inside a private-text flow (the
//   anonymous feedback) or one whose next assistant turn is inside it (D-067).
// cutAtWord(text, max) -> the text, or its longest prefix of at most `max` characters that ends at a word boundary.
// 1.5.0 (owner answers of 2026-12-01; D-068, D-070):
// contactStep(lock) -> the contact step: { ask_ref, fields: [{ field, label_ref, placeholder_ref }] } when
//   escalation.payload.contact has the step form with `enabled: true`, else null. The card shows the ask line as the
//   bot's own bubble and each field as an input inside the user's own outgoing bubble.
// contactFieldIds(lock) -> the privacy field ids a hand-off contact may carry: the enabled step's fields, or the
//   1.4.0 single `field`; [] when neither is in force.
// summaryRemovable(lock) -> false only when escalation.payload.brief.summary_removable is false: the AI summary the
//   card shows is always sent, the card has no tick to clear it and states that a summary is attached.
import { matchRecogniser, foldsFor } from './recognise.mjs';
import { toolEvent, inPrivateText } from './transition.mjs';

export const BRIEF_MAX = 10;
export const QUOTE_MAX_CHARS = 300;

export function contactStep(lock) {
  const c = lock.escalation?.payload?.contact;
  return c && Array.isArray(c.fields) && c.enabled === true ? { ask_ref: c.ask_ref, fields: c.fields } : null;
}

export function contactFieldIds(lock) {
  const c = lock.escalation?.payload?.contact;
  if (!c) return [];
  if (typeof c.field === 'string') return [c.field];
  return contactStep(lock)?.fields.map((f) => f.field) ?? [];
}

export function summaryRemovable(lock) {
  return lock.escalation?.payload?.brief?.summary_removable !== false;
}

export function cutAtWord(text, max = QUOTE_MAX_CHARS) {
  const s = String(text);
  if (s.length <= max) return s;
  const head = s.slice(0, max + 1);
  const k = head.search(/\s\S*$/);
  return (k > 0 ? head.slice(0, k) : s.slice(0, max)).trimEnd();
}

export function quoteOptions(lock, t, upTo) {
  const n = lock.escalation?.payload?.brief?.quotes_max ?? 0;
  if (!n) return [];
  // A message typed inside a private-text flow (the anonymous feedback, 16.9), or one that led into it with its text, is
  // never offered as a quote, whether or not it filled the slot (M5-EVAL E5-04, E5-15; D-067).
  const turns = t.turns.slice(0, upTo);
  const nextState = (k) => turns.slice(k + 1).find((x) => x.role === 'assistant')?.state;
  const kept = turns.filter((x, k) => x.role === 'user' && !inPrivateText(lock, x.state) && !inPrivateText(lock, nextState(k)));
  return kept.slice(-n).map((x) => ({ turn: x.index, text: cutAtWord(x.text) }));
}

export function buildBrief(lock, t, r, upTo) {
  const at = r.turns[Math.max(0, upTo - 1)]?.ctx ?? {};
  const slots = at.slots ?? {};
  const context = (lock.escalation?.payload?.context ?? []).filter((c) => slots[c.slot] !== undefined).map((c) => ({ id: c.id, value: slots[c.slot] }));
  const intents = [];
  const unresolved = [];
  const seen = new Set();
  const add = (row) => { const k = JSON.stringify(row); if (!seen.has(k) && unresolved.length < BRIEF_MAX) { seen.add(k); unresolved.push(row); } };
  const gapFacts = new Set(lock.facts.filter((f) => f.status === 'gap').map((f) => f.id));
  let pendingAnswers = [];
  let flowIntent = null; // [flowId, intentId]: the intent that started the flow in force
  let trigger = null;
  for (let k = 0; k < upTo && k < t.turns.length; k++) {
    const turn = t.turns[k];
    const ctx = r.turns[k]?.ctx;
    if (turn.role === 'user') {
      const lang = turn.language ?? ctx?.language;
      const fired = (lock.intents ?? []).filter((it) => !it.deprecated && it.recogniser && matchRecogniser(it.recogniser, turn.text, lang, foldsFor(lock, lang)).hit);
      for (const it of fired) if (!intents.includes(it.id) && intents.length < BRIEF_MAX) intents.push(it.id);
      pendingAnswers = fired.filter((it) => it.handler?.kind === 'answer').map((it) => it.id);
      const flowStarter = fired.find((it) => it.handler?.kind === 'flow');
      if (flowStarter) flowIntent = [flowStarter.handler.flow, flowStarter.id];
      if (ctx?.pending?.trigger) trigger = ctx.pending.trigger.id;
      continue;
    }
    const flowOf = () => {
      const f = String(ctx?.state ?? 'free').split('/')[0];
      if (f === 'free') return null;
      if (flowIntent?.[0] === f) return flowIntent[1];
      return lock.flows.find((x) => x.id === f)?.entry_intents?.[0] ?? null;
    };
    if (turn.role === 'assistant') {
      const server = (turn.toolCalls ?? []).find((c) => c.by === 'server');
      if (server && pendingAnswers.length && !(server.output?.facts ?? []).length) for (const id of pendingAnswers) add({ intent: id, reason: 'no_facts' });
      pendingAnswers = [];
      for (const c of turn.toolCalls ?? []) {
        if (c.tool === 'facts_lookup') for (const row of c.output?.facts ?? []) if (gapFacts.has(row.id)) add({ fact: row.id, reason: 'gap' });
        if (c.by === 'flow') {
          const ev = toolEvent(lock, c);
          const intent = flowOf();
          if (ev.startsWith('refused:') && intent) add({ intent, reason: 'refused', code: ev.slice('refused:'.length) });
        }
      }
    } else if (turn.role === 'event' && turn.kind === 'commit' && turn.result === 'refused') {
      const intent = flowOf();
      if (intent && turn.refusal?.code) add({ intent, reason: 'refused', code: turn.refusal.code });
    }
  }
  if (trigger) add({ trigger, reason: 'requested' });
  return { context, intents, language: at.language ?? t.session?.language, unresolved };
}
