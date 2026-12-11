// coverage.mjs — the G4 coverage floor (SPEC 17.4 CM-REPLAY-010), computed from the lock, never from the author.
//
// floorItems(lock) -> [{ kind, id }] the suite must exercise:
//   intent      every intent
//   end         every `end` node of every flow ("<flow>/<node>")
//   commitment  every commitment, committed through its gesture path
//   refusal     every refusal code of the lock's tools and commitments, `stale_readback` included (one item per code)
//   trigger     every escalation trigger with a recogniser
//   language    every language of meta.languages
//   anonymous   (1.4.0, 16.9) with an anonymous_feedback intent: `send` (an anonymous commit with anonymous: true) and
//               `crisis` (a message that fires the feedback recogniser and the crisis recogniser together)
//   component   (1.4.0) every component instance, shown at least once
//   navigate    (1.4.0) every navigate action ("<component>/<action>"), taken at least once (a gesture event)
//   topic       (1.4.0) every fact_topics entry with a recogniser: a server facts result that selected it with rows
//   brief       (1.4.0) with escalation.payload.brief: `summary` (a hand-off sent with the AI summary) and `no_summary`
//               (1.5.0: `no_summary` only while the summary is removable)
//   contact     (1.4.0) with escalation.payload.contact (1.5.0: the 1.4.0 field or the enabled contact step): `typed`
//               (a hand-off carrying a contact typed into the card)
//   free_node   (step 37, M5-EVAL E5-11) with a free-voice `say` or `ask` node that has no component: `fallback` (an
//               assistant turn at such a node whose text failed the node checks and shows the approved line,
//               `fallback: "approved"`), so the 16.4 path is replayed whenever a lock has it
//   preset      (1.7.0, PLAN step 62, D-310) every demo preset
// covered(lock, runs) -> Set of "<kind>:<id>" exercised by the runs (each { scenario, record }):
//   intent      a user turn whose replayed pending turn recognised it or started it (`intent:<id>`); an intent with no
//               recogniser is exercised when a model turn calls facts_lookup with one of its `answer` topics, or a server
//               facts result selected one with rows (1.4.0), or when an assistant turn says its handler's content (D-043);
//               an informational intent with a recogniser (it never routes; it feeds the facts prefetch) is exercised
//               by a user turn its recogniser matches (D-304);
//   end         the replayed state of some turn is the end node;
//   commitment  a `commit` event with result ok;
//   refusal     the code appears among the run's refusals (g4.mjs refusalsOf);
//   trigger     a user turn whose replayed pending turn recognised the trigger;
//   language    a scenario in that language;
//   preset      a user turn whose replayed pending turn applied the preset (`pending.preset`).
// floor(lock, runs) -> { met, uncovered: [{ kind, id }] }
// typeFloor(lock, runs) -> { met, uncovered: [{ type, target, id }] } (1.8.0, SPEC 31.11 K5; PLAN step 42 hook): the
//   test-type floor of coverage-types.mjs (step 49), beside floor() for reports; CM-REPLAY-014 is judged in g4-types.mjs.
import { replay } from './replay.mjs';
import { refusalsOf } from './g4.mjs';
import { contentText } from './facts.mjs';
import { freeNode, isLegacyVoice } from './policy.mjs';
import { contactFieldIds, summaryRemovable } from './brief.mjs';
import { typeFloor as typeFloorOf } from './coverage-types.mjs';
import { matchRecogniser, foldsFor } from './recognise.mjs';

export function floorItems(lock) {
  const items = [];
  for (const i of lock.intents) items.push({ kind: 'intent', id: i.id });
  for (const f of lock.flows) for (const n of f.nodes) if (n.kind === 'end') items.push({ kind: 'end', id: `${f.id}/${n.id}` });
  for (const c of lock.commitments) items.push({ kind: 'commitment', id: c.id });
  const codes = new Set(['stale_readback']);
  for (const t of lock.tools) for (const c of t.refusal?.codes ?? []) codes.add(c.code);
  for (const c of lock.commitments) for (const r of c.refusal_codes ?? []) codes.add(r.code);
  for (const code of [...codes].sort()) items.push({ kind: 'refusal', id: code });
  for (const t of lock.escalation.triggers) if (t.recogniser) items.push({ kind: 'trigger', id: t.id });
  for (const l of lock.meta.languages) items.push({ kind: 'language', id: l });
  if (lock.intents.some((i) => i.kind === 'anonymous_feedback')) items.push({ kind: 'anonymous', id: 'send' }, { kind: 'anonymous', id: 'crisis' });
  for (const c of lock.components) items.push({ kind: 'component', id: c.id });
  for (const c of lock.components) for (const a of c.actions ?? []) if (a.kind === 'navigate') items.push({ kind: 'navigate', id: `${c.id}/${a.id}` });
  for (const t of lock.fact_topics ?? []) if (t.recogniser) items.push({ kind: 'topic', id: t.id });
  // 1.5.0 (D-070): with summary_removable false the user cannot send without the summary, so only `summary` is owed.
  if (lock.escalation?.payload?.brief) items.push({ kind: 'brief', id: 'summary' }, ...(summaryRemovable(lock) ? [{ kind: 'brief', id: 'no_summary' }] : []));
  if (contactFieldIds(lock).length) items.push({ kind: 'contact', id: 'typed' });
  if (bareFreeNodes(lock).length) items.push({ kind: 'free_node', id: 'fallback' });
  for (const p of lock.demo_presets ?? []) items.push({ kind: 'preset', id: p.id });
  return items;
}

/** The free-voice say and ask nodes without a component ("<flow>/<node>"): the 16.4 node-check path (E5-11). */
export function bareFreeNodes(lock) {
  if (isLegacyVoice(lock)) return [];
  return lock.flows.flatMap((f) => f.nodes.filter((n) => (n.kind === 'say' || n.kind === 'ask') && !n.component && freeNode(lock, `${f.id}/${n.id}`)).map((n) => `${f.id}/${n.id}`));
}

export function covered(lock, runs) {
  const got = new Set();
  for (const { scenario, record } of runs) {
    got.add(`language:${scenario.language}`);
    if (!record?.transcript) continue;
    const t = record.transcript;
    const r = replay(lock, t);
    t.turns.forEach((turn, i) => {
      const rt = r.turns[i];
      got.add(`state:${rt.state}`);
      if (turn.role === 'user' || turn.role === 'event') {
        const p = rt.ctx?.pending ?? {};
        for (const h of p.recognised ?? []) { if (h.kind === 'intent') got.add(`intent:${h.id}`); if (h.kind === 'trigger') got.add(`trigger:${h.id}`); }
        if (typeof p.reason === 'string' && p.reason.startsWith('intent:')) got.add(`intent:${p.reason.slice(7)}`);
        if (turn.role === 'user' && p.preset) got.add(`preset:${p.preset}`);
      }
      // An informational intent never routes: its recogniser feeds the facts prefetch, so a user turn it matches is
      // what exercises it (D-304).
      if (turn.role === 'user' && typeof turn.text === 'string') {
        const lang = turn.language ?? rt.ctx?.language ?? scenario.language;
        for (const i of lock.intents) if (i.kind === 'informational' && i.recogniser && !i.deprecated && matchRecogniser(i.recogniser, turn.text, lang, foldsFor(lock, lang)).hit) got.add(`intent:${i.id}`);
      }
      if (turn.role === 'event' && turn.kind === 'commit' && turn.result === 'ok') got.add(`commitment:${turn.commitment}`);
      if (turn.role === 'event' && turn.kind === 'commit' && turn.result === 'ok' && turn.anonymous === true && lock.commitments.find((c) => c.id === turn.commitment)?.anonymous) got.add('anonymous:send');
      if (turn.role === 'user' && rt.ctx?.pending?.anonymousCrisis && (rt.ctx.pending.recognised ?? []).some((h) => h.kind === 'intent' && h.intentKind === 'anonymous_feedback')) got.add('anonymous:crisis');
      if (turn.role === 'assistant') for (const p of turn.components ?? []) got.add(`component:${p.component}`);
      if (turn.role === 'assistant' && turn.route === 'model' && turn.fallback === 'approved' && bareFreeNodes(lock).includes(rt.state)) got.add('free_node:fallback');
      if (turn.role === 'event' && turn.kind === 'gesture') {
        const a = lock.components.find((c) => c.id === turn.componentId)?.actions.find((x) => x.id === turn.action);
        if (a?.kind === 'navigate') got.add(`navigate:${turn.componentId}/${turn.action}`);
      }
      if (turn.role === 'event' && turn.kind === 'handoff') {
        if (turn.payload?.brief) got.add(turn.payload.brief.summary !== undefined ? 'brief:summary' : 'brief:no_summary');
        if (turn.payload?.contact !== undefined) got.add('contact:typed');
      }
      if (turn.role === 'assistant') for (const c of turn.toolCalls ?? []) if (c.by === 'server' && (c.output?.facts ?? []).length) for (const id of c.input?.topics ?? []) got.add(`topic:${id}`);
      if (turn.role === 'assistant') {
        for (const c of turn.toolCalls ?? []) {
          if (c.tool !== 'facts_lookup' || c.status !== 'output-available') continue;
          // A model lookup names one topic; a server facts result (1.4.0) the topics it selected with rows.
          const topics = c.by === 'server' ? ((c.output?.facts ?? []).length ? c.input?.topics ?? [] : []) : [c.input?.topic];
          for (const i of lock.intents) if (!i.recogniser && i.handler?.kind === 'answer' && (i.handler.topics ?? []).some((t) => topics.includes(t))) got.add(`intent:${i.id}`);
        }
        for (const i of lock.intents) {
          const ref = i.handler?.content_ref;
          if (i.recogniser || !ref) continue;
          for (const l of lock.meta.languages) { const text = contentText(lock, ref, l); if (text && turn.text?.includes(text)) got.add(`intent:${i.id}`); }
        }
      }
    });
    for (const code of refusalsOf(record)) got.add(`refusal:${code}`);
  }
  for (const k of [...got]) if (k.startsWith('state:')) got.add(`end:${k.slice(6)}`);
  return got;
}

export function floor(lock, runs) {
  const got = covered(lock, runs);
  const uncovered = floorItems(lock).filter((x) => !got.has(`${x.kind}:${x.id}`));
  return { met: uncovered.length === 0, uncovered };
}

export function typeFloor(lock, runs) {
  return typeFloorOf(lock, runs);
}
