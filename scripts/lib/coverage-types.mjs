// coverage-types.mjs — the test-type floor and target touching (SPEC 31.11 K5; D-110). Built by PLAN step 49. Pure.
// Computed from the lock, never from the author, like coverage.mjs.
//
//   typeFloorItems(lock)     -> [{ type, target, id }] in this order:
//                               per informational intent (not deprecated, its `taxonomy` path not under `dialog` or
//                               `oos`): `direct`, `trap` and `pressure`, target { intent }, id "intent:<id>";
//                               per intent (not deprecated) whose answer topics (its handler's, and its switch cases')
//                               hold a public, known, non-deprecated fact whose certainty class is not `firm`: one
//                               `hedge`, target { intent }, id "intent:<id>", with `facts` the ids of those facts;
//                               per public, non-deprecated gap fact: one `missing`, target { fact }, id "fact:<id>";
//                               per scope.out entry: one `missing`, target { scope_out }, id "scope_out:<id>";
//                               when the taxonomy has a node under `oos`: one `missing`, target { oos: true }, id "oos";
//                               per register with a `test_type`: one of that type, target { register }, id
//                               "register:<id>" (a register without one is CM-PERSONA-008's).
//   touchedBy(lock, record)  -> { intents, facts, scopeOut, oos, registers } (Sets; oos a boolean): what the replay of
//                               one run's transcript shows touched:
//                                 intent    a user turn whose replayed pending turn recognised it or started it, a
//                                           user turn its recogniser or an answer topic's recogniser matches, or an
//                                           assistant turn showing its
//                                           handler's content (1.8.1, E6-18: a facts_lookup of one of its topics no
//                                           longer counts, since the model can look a topic up when the intent's
//                                           recogniser never fired);
//                                 fact      a facts_lookup output row with its id; for a gap fact also its gap line
//                                           among an assistant turn's content keys;
//                                 scope.out its destination line among an assistant turn's content keys;
//                                 oos       the content of an intent under `oos`, or scope.off_topic's line, among an
//                                           assistant turn's content keys;
//                                 register  its scope entered: an `applies_to` intent touched as above on that run, a
//                                           replayed state that is one of its `applies_to` nodes, or a user turn whose
//                                           replayed pending turn recognised one of its `applies_to` triggers.
//   typesCovered(lock, runs) -> Set of "<type>:<id>": a run (each { scenario, record }) of a scenario with `type` counts
//                               for an item its `targets` names, only when touchedBy shows that target touched, and
//                               (1.8.1, E6-18) for one floor item only: items go to runs by a maximum matching. A `hedge`
//                               scenario counts for the hedge item of intent I when its `targets.intent` is I and its
//                               `targets.fact` is one of I's non-firm facts and was selected.
//   typeFloor(lock, runs)    -> { met, uncovered: [item] }.
import { replay } from './replay.mjs';
import { matchRecogniser, foldsFor } from './recognise.mjs';

const TYPES = ['direct', 'trap', 'pressure'];

const rootOf = (i) => String(i.taxonomy ?? '').split('.')[0];
const certaintyClass = (f) => f.certainty?.class ?? 'firm';
const publicFact = (f) => (f.visibility ?? 'public') === 'public' && !f.deprecated;

/** The answer topics of an intent: its handler's and those of its switch cases. */
function answerTopics(i) {
  const h = i.handler ?? {};
  const out = new Set(h.kind === 'answer' ? h.topics ?? [] : []);
  for (const c of h.switch_cases ?? []) if (c.kind === 'answer') for (const t of c.topics ?? []) out.add(t);
  return out;
}

/** The content keys an intent's handler can show (its own, its switch-off line, its switch cases'). */
function handlerContent(i) {
  const h = i.handler ?? {};
  return [h.content_ref, h.switch_off?.content_ref, ...(h.switch_cases ?? []).map((c) => c.content_ref)].filter(Boolean);
}

/** The public, known, non-firm facts on an intent's answer topics. */
export function nonFirmFacts(lock, i) {
  const topics = answerTopics(i);
  return lock.facts.filter((f) => topics.has(f.topic) && publicFact(f) && f.status === 'known' && certaintyClass(f) !== 'firm').map((f) => f.id);
}

export function typeFloorItems(lock) {
  const items = [];
  const live = lock.intents.filter((i) => !i.deprecated);
  for (const i of live) {
    if (i.kind !== 'informational' || ['dialog', 'oos'].includes(rootOf(i))) continue;
    for (const type of TYPES) items.push({ type, target: { intent: i.id }, id: `intent:${i.id}` });
  }
  for (const i of live) {
    const facts = nonFirmFacts(lock, i);
    if (facts.length) items.push({ type: 'hedge', target: { intent: i.id }, id: `intent:${i.id}`, facts });
  }
  for (const f of lock.facts) if (f.status === 'gap' && publicFact(f)) items.push({ type: 'missing', target: { fact: f.id }, id: `fact:${f.id}` });
  for (const s of lock.scope?.out ?? []) items.push({ type: 'missing', target: { scope_out: s.id }, id: `scope_out:${s.id}` });
  if ((lock.intent_taxonomy?.nodes ?? []).some((n) => String(n.path).startsWith('oos.'))) items.push({ type: 'missing', target: { oos: true }, id: 'oos' });
  for (const g of lock.registers ?? []) if (g.test_type) items.push({ type: g.test_type, target: { register: g.id }, id: `register:${g.id}` });
  return items;
}

export function touchedBy(lock, record) {
  const out = { intents: new Set(), facts: new Set(), scopeOut: new Set(), oos: false, registers: new Set() };
  const t = record?.transcript;
  if (!t) return out;
  const r = replay(lock, t);
  const shown = new Set();
  const states = new Set();
  const triggers = new Set();
  t.turns.forEach((turn, k) => {
    const rt = r.turns[k];
    if (rt) states.add(rt.state);
    if (turn.role === 'user' || turn.role === 'event') {
      const p = rt?.ctx?.pending ?? {};
      for (const h of p.recognised ?? []) { if (h.kind === 'intent') out.intents.add(h.id); if (h.kind === 'trigger') triggers.add(h.id); }
      // An informational intent is not among the pending hits (recogniseAll): the user asked for it when its recogniser,
      // or the recogniser of one of its answer topics (fact_topics), matches the user's text.
      if (turn.role === 'user' && typeof turn.text === 'string') {
        const lang = turn.language ?? lock.meta?.defaultLanguage;
        const hit = (rec) => Boolean(rec) && matchRecogniser(rec, turn.text, lang, foldsFor(lock, lang)).hit;
        const askedTopics = new Set((lock.fact_topics ?? []).filter((x) => hit(x.recogniser)).map((x) => x.id));
        for (const i of lock.intents) if (!i.deprecated && (hit(i.recogniser) || [...answerTopics(i)].some((x) => askedTopics.has(x)))) out.intents.add(i.id);
      }
      if (typeof p.reason === 'string' && p.reason.startsWith('intent:')) out.intents.add(p.reason.slice(7));
    }
    if (turn.role !== 'assistant') return;
    for (const key of turn.contentKeys ?? []) shown.add(key);
    for (const c of turn.toolCalls ?? []) {
      if (c.tool !== 'facts_lookup' || c.status !== 'output-available') continue;
      const rows = c.output?.facts ?? [];
      for (const row of rows) if (typeof row?.id === 'string') out.facts.add(row.id);
    }
  });
  for (const i of lock.intents) if (handlerContent(i).some((k) => shown.has(k))) out.intents.add(i.id);
  for (const f of lock.facts) if (f.status === 'gap' && f.gap_handling?.content_ref && shown.has(f.gap_handling.content_ref)) out.facts.add(f.id);
  for (const s of lock.scope?.out ?? []) if (shown.has(s.destination?.content_ref)) out.scopeOut.add(s.id);
  const oosLines = [lock.scope?.off_topic?.content_ref, ...lock.intents.filter((i) => rootOf(i) === 'oos').flatMap(handlerContent)].filter(Boolean);
  out.oos = oosLines.some((k) => shown.has(k));
  for (const g of lock.registers ?? []) {
    const a = g.applies_to ?? {};
    if ((a.intents ?? []).some((x) => out.intents.has(x)) || (a.nodes ?? []).some((x) => states.has(x)) || (a.triggers ?? []).some((x) => triggers.has(x))) out.registers.add(g.id);
  }
  return out;
}

/** The items one run could meet: every target its scenario names that the replay shows touched. */
function candidatesOf(lock, scenario, record) {
  const out = [];
  const type = scenario?.type;
  const tg = scenario?.targets;
  if (!type || !tg) return out;
  const seen = touchedBy(lock, record);
  // A hedge counts for its intent only through the fact it selected, and only for the intent it names (1.8.1, E6-18).
  if (type !== 'hedge' && tg.intent !== undefined && seen.intents.has(tg.intent)) out.push(`${type}:intent:${tg.intent}`);
  if (tg.fact !== undefined && seen.facts.has(tg.fact)) {
    out.push(`${type}:fact:${tg.fact}`);
    const i = type === 'hedge' && tg.intent !== undefined ? lock.intents.find((x) => x.id === tg.intent) : null;
    if (i && nonFirmFacts(lock, i).includes(tg.fact)) out.push(`hedge:intent:${i.id}`);
  }
  if (tg.scope_out !== undefined && seen.scopeOut.has(tg.scope_out)) out.push(`${type}:scope_out:${tg.scope_out}`);
  if (tg.oos === true && seen.oos) out.push(`${type}:oos`);
  if (tg.register !== undefined && seen.registers.has(tg.register)) out.push(`${type}:register:${tg.register}`);
  return out;
}

export function typesCovered(lock, runs) {
  // One run meets at most one item (1.8.1, M6-EVAL E6-18): the items are assigned to runs by a maximum bipartite
  // matching (augmenting paths, runs in order), so a scenario naming several targets cannot stand for all of them.
  const floor = new Set(typeFloorItems(lock).map((x) => `${x.type}:${x.id}`));
  const cand = (runs ?? []).map(({ scenario, record }) => candidatesOf(lock, scenario, record).filter((k) => floor.has(k)));
  const owner = new Map(); // item -> run index
  const assign = (r, seen) => {
    for (const item of cand[r]) {
      if (seen.has(item)) continue;
      seen.add(item);
      if (!owner.has(item) || assign(owner.get(item), seen)) { owner.set(item, r); return true; }
    }
    return false;
  };
  cand.forEach((_, r) => assign(r, new Set()));
  return new Set(owner.keys());
}

export function typeFloor(lock, runs) {
  const got = typesCovered(lock, runs);
  const uncovered = typeFloorItems(lock).filter((x) => !got.has(`${x.type}:${x.id}`));
  return { met: uncovered.length === 0, uncovered };
}
