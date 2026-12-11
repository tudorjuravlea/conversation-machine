// facts.mjs — the generated `facts_lookup` tool's output, a pure function of (lock, topic, tag, language, date,
// switches) (SPEC 11.2). G2 recomputes every recorded call from the transcript's `session.switches` and requires byte
// equality after canonical JSON (CM-TRACE-004), so a runtime cannot forge a fact.
//
// factsLookup(lock, input, language, date, switches) -> { facts: [{ id, text, value? }] } in lock order. `input` is
//   { topic, tag? } (a bare topic string is read as { topic }). Left out: internal facts (visibility: internal),
//   deprecated facts, facts outside valid_from / valid_to on `date`, facts whose `when` does not hold for
//   `switches` (a missing switch value counts as the switch's default), and, when `tag` is given, facts without it.
//   Known and conflict facts give their statement; gap facts give their gap line (the approved content named by
//   gap_handling). value, when the fact has one: { type, canonical, display } with display in the language.
//   1.8.0 (SPEC 31.1 A1, A4; PLAN step 52): a superseded fact (status `superseded`) is not licensable and is left out
//   of every row here, except, 1.8.1 (E6-12), on a date inside its own valid_to window (so of selectFacts, serverRows and every card bound to them); a row gains `certainty` (approximate,
//   hedged or attributed) when the fact's class is not firm, and none for a firm fact.
// contentText(lock, key, language) -> the approved text, or undefined.
// isPublic(fact) -> true unless the fact is internal.
// whenHolds(lock, when, switches) -> true when the SwitchCase holds for the session's switch values.
// factTopics(lock) -> the topics that hold at least one public fact, sorted by UTF-16 code unit (the input enum).
// factTags(lock) -> the tags of public facts, sorted (the optional `tag` enum).
// Server prefetch (SPEC 11.2, 1.4.0; D-059):
// selectFacts(lock, { userText, state, previousTopics, language, date, switches, tapped }) -> { topics, tags, truncated, facts }
//   1. recognise on the (redacted) user text: every intent recogniser, every fact_topics topic and tag recogniser;
//   2. topics T, ordered, no duplicates: (a) D-330: the answer handler in force of `tapped`, the intent a chip tap routed
//      to (transition.mjs pending.tapped; a tap has no text), then the answer handlers in force of the intents that fired, in lock order;
//      (b) fact_topics entries whose topic or a tag recogniser fired; (c) the node's `facts.topics` when `state` is a
//      node with `facts`; (d) when T is still empty and facts_policy.carry_over (default true): previousTopics;
//   3. tags: the tag recognisers that fired, then the node's `facts.tags` (flat, first occurrence kept);
//   4-5. rows: serverRows below; the cap is facts_policy.max_facts (default 8).
// serverRows(lock, { topics, tags }, language, date, switches) -> { facts, truncated }: for each topic in order, the
//   rows facts_lookup gives; a topic some of whose public facts carry one of `tags` keeps only those facts; a fact is
//   taken once; the first max_facts rows are kept. G2 recomputes a recorded server result's output with it.
// Fact cards (D-320): a fact may name the records it is about (`cards: [{ component, record }]`). factsLookup,
//   serverRows and selectFacts then add `cards: [{ fact, tool, selected }]` (factCards) when the rows point to any, so
//   the model sees the exact show call; a lock without fact cards gets outputs byte-identical to before.

import { matchRecogniser, foldsFor } from './recognise.mjs';

export function contentText(lock, key, language) {
  return lock.approved_content.find((c) => c.key === key)?.text?.[language];
}

export const isPublic = (f) => (f.visibility ?? 'public') === 'public';

export function whenHolds(lock, when, switches = {}) {
  if (!when) return true;
  const def = (lock.switches ?? []).find((s) => s.id === when.switch);
  const v = Object.prototype.hasOwnProperty.call(switches ?? {}, when.switch) ? switches[when.switch] : def?.default;
  return v === when.equals;
}

/** A superseded fact is out of force, except inside its own valid_to window: a supersession that takes effect later
 *  leaves the value still in force licensable until then (1.8.1, M6-EVAL E6-12). */
export const retired = (f, date) => f.status === 'superseded' && !(f.valid_to && date && date <= f.valid_to);

/**
 * The card calls a set of fact rows points to (D-320): for each row in order whose fact has `cards`, each
 * `{ component, record }` as `{ fact, tool: 'show_<component>', selected: record }`, a card once. A fact names the
 * records it is about (a track's mentors fact names their profile cards), so the model sees the exact show call beside
 * the fact. Empty when no row's fact has cards; outputs then carry no `cards` key, byte-identical to before.
 */
export function factCards(lock, rows) {
  const byId = new Map(lock.facts.map((f) => [f.id, f]));
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    for (const c of byId.get(row.id)?.cards ?? []) {
      const k = `${c.component}\u0000${c.record}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ fact: row.id, tool: `show_${c.component}`, selected: c.record });
    }
  }
  return out;
}

/** `{ facts }` with `cards` added when the rows point to any (D-320). */
const withCards = (lock, base) => { const cards = factCards(lock, base.facts); return cards.length ? { ...base, cards } : base; };

/** True when some fact of the lock names cards: only then does facts_lookup's output schema list `cards` (D-320). */
export const hasFactCards = (lock) => (lock.facts ?? []).some((f) => (f.cards ?? []).length > 0);

export function factsLookup(lock, input, language, date, switches = {}) {
  const { topic, tag } = typeof input === 'object' && input !== null ? input : { topic: input };
  const facts = [];
  for (const f of lock.facts) {
    if (f.topic !== topic || f.deprecated || !isPublic(f) || retired(f, date)) continue;
    if (f.valid_from && date < f.valid_from) continue;
    if (f.valid_to && date > f.valid_to) continue;
    if (!whenHolds(lock, f.when, switches)) continue;
    if (tag !== undefined && !(f.tags ?? []).includes(tag)) continue;
    if (f.status === 'gap') {
      facts.push({ id: f.id, text: contentText(lock, f.gap_handling?.content_ref, language) ?? '' });
      continue;
    }
    const entry = { id: f.id, text: f.statement?.[language] ?? '' };
    if (f.value) entry.value = { type: f.value.type, canonical: f.value.canonical, display: f.value.display?.[language] ?? '' };
    const certainty = f.certainty?.class ?? 'firm';
    if (certainty !== 'firm') entry.certainty = certainty;
    facts.push(entry);
  }
  return withCards(lock, { facts });
}

export const FACTS_POLICY_DEFAULT = Object.freeze({ max_facts: 8, carry_over: true });
const policyOf = (lock) => ({ ...FACTS_POLICY_DEFAULT, ...(lock.facts_policy ?? {}) });

export function serverRows(lock, { topics = [], tags = [] } = {}, language, date, switches = {}) {
  const rows = [];
  const seen = new Set();
  for (const topic of topics) {
    const carriers = lock.facts.filter((f) => f.topic === topic && isPublic(f) && !retired(f, date) && (f.tags ?? []).some((t) => tags.includes(t)));
    const keep = carriers.length ? new Set(carriers.map((f) => f.id)) : null;
    for (const row of factsLookup(lock, { topic }, language, date, switches).facts) {
      if (seen.has(row.id) || (keep && !keep.has(row.id))) continue;
      seen.add(row.id);
      rows.push(row);
    }
  }
  const max = policyOf(lock).max_facts;
  return { ...withCards(lock, { facts: rows.slice(0, max) }), truncated: rows.length > max };
}

export function selectFacts(lock, { userText = '', state = 'free', previousTopics = [], language, date, switches = {}, tapped } = {}) {
  const hit = (r) => Boolean(r) && Boolean(userText) && matchRecogniser(r, userText, language, foldsFor(lock, language)).hit;
  const T = [];
  const G = [];
  const addT = (x) => { if (!T.includes(x)) T.push(x); };
  const addG = (x) => { if (!G.includes(x)) G.push(x); };
  const answerTopics = (it) => {
    let h = it.handler;
    if (h?.switch_cases) {
      const sw = (lock.switches ?? []).find((x) => x.id === h.switch);
      const v = Object.prototype.hasOwnProperty.call(switches ?? {}, h.switch) ? switches[h.switch] : sw?.default;
      h = h.switch_cases.find((c) => c.equals === v) ?? h;
    }
    if (h?.kind === 'answer') for (const t of h.topics ?? []) addT(t);
  };
  const tappedIntent = tapped ? (lock.intents ?? []).find((it) => it.id === tapped) : null;
  if (tappedIntent) answerTopics(tappedIntent);
  for (const it of lock.intents ?? []) {
    if (it.deprecated || !hit(it.recogniser)) continue;
    answerTopics(it);
  }
  for (const ft of lock.fact_topics ?? []) {
    const firedTags = (ft.tags ?? []).filter((t) => hit(t.recogniser)).map((t) => t.id);
    if (hit(ft.recogniser) || firedTags.length) addT(ft.id);
    for (const t of firedTags) addG(t);
  }
  const [flowId, nodeId] = String(state).split('/');
  const node = state !== 'free' ? lock.flows?.find((f) => f.id === flowId)?.nodes.find((n) => n.id === nodeId) : null;
  if (node?.facts) { for (const t of node.facts.topics ?? []) addT(t); for (const g of node.facts.tags ?? []) addG(g); }
  if (!T.length && policyOf(lock).carry_over) for (const t of previousTopics ?? []) addT(t);
  if (!T.length) return { topics: [], tags: [], truncated: false, facts: [] };
  const { facts, truncated, cards } = serverRows(lock, { topics: T, tags: G }, language, date, switches);
  return { topics: T, tags: G, truncated, facts, ...(cards ? { cards } : {}) };
}

const byUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function factTopics(lock) {
  return [...new Set(lock.facts.filter(isPublic).map((f) => f.topic))].sort(byUnit);
}

export function factTags(lock) {
  return [...new Set(lock.facts.filter(isPublic).flatMap((f) => f.tags ?? []))].sort(byUnit);
}

/** The generated facts_lookup output schema (SchemaLite), so a component can bind to it (SPEC 22.6); `certainty` from 1.8.0. */
export const FACTS_LOOKUP_OUTPUT_SCHEMA = Object.freeze({
  type: 'object', additionalProperties: false, required: ['facts'],
  properties: {
    facts: { type: 'array', maxItems: 50, items: { type: 'object', additionalProperties: false, required: ['id', 'text'],
      properties: {
        id: { type: 'string', maxLength: 64 }, text: { type: 'string', maxLength: 2000 },
        certainty: { type: 'string', maxLength: 20, enum: ['firm', 'approximate', 'hedged', 'attributed'] },
        value: { type: 'object', additionalProperties: false, required: ['type', 'canonical', 'display'],
          properties: { type: { type: 'string', maxLength: 20 }, canonical: { type: 'string', maxLength: 120 }, display: { type: 'string', maxLength: 200 } } },
      } } },
  },
});

/** The card hints' schema (D-320): present in facts_lookup's output schema only for a lock with fact cards. */
export const FACT_CARDS_SCHEMA = Object.freeze({ type: 'array', maxItems: 50, items: { type: 'object', additionalProperties: false, required: ['fact', 'tool', 'selected'],
  properties: { fact: { type: 'string', maxLength: 64 }, tool: { type: 'string', maxLength: 70 }, selected: { type: 'string', maxLength: 64 } } } });

/** facts_lookup's output schema for this lock: FACTS_LOOKUP_OUTPUT_SCHEMA, plus an optional `cards` when a fact names cards. */
export function factsLookupOutputSchema(lock) {
  if (!hasFactCards(lock)) return FACTS_LOOKUP_OUTPUT_SCHEMA;
  return { ...FACTS_LOOKUP_OUTPUT_SCHEMA, properties: { ...FACTS_LOOKUP_OUTPUT_SCHEMA.properties, cards: FACT_CARDS_SCHEMA } };
}
