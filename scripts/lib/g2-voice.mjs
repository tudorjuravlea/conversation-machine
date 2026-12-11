// g2-voice.mjs — G2 part: closings and the refusal route on the turn (SPEC 31.11 K2, K3; D-109, D-127, D-128). Built by
// PLAN step 48. Pure.
//
// judgeVoice(tc) -> { findings: [{ rule, pointer?, detail, level? }] }, called by judgeTranscript (scripts/lib/g2.mjs) once
//   per assistant turn with the turn context described in g2-attrib.mjs (t, r and i let it look at the turns around).
//   CM-TURN-008   a turn that plays a closing (its `closing` is set, or the replayed state requires one: the replay's
//                 pending.closing) names the closing the replay requires, holds next step, link, card and closing line in
//                 that order (the text: next-step line, then the link as the server renders it, then the closing line
//                 last; the content keys: the next-step key before the line key, the line key last; the closing's card
//                 among the components), asks no question, and the replayed state after it is `free` (the turn stands in
//                 `free`, or at an end node, which hands over to `free`).
//   CM-REPAIR-008 (D-128) a turn that shows a refusal-shaped line (policy.mjs shapedKeys) shows no hand-off card unless a
//                 trigger fired on the user turn it answers; when a `protest` trigger takes the handling of the user turn
//                 this turn answers (it yields to every other trigger) with no case in force (a case is CM-HANDOFF-008's)
//                 and offers the hand-off, this turn offers it: the hand-off card where one is allowed in the replayed
//                 state, otherwise a state at a `handoff` node (the node's `human` route).
import { closingParts } from './transition.mjs';
import { nodeAt, shapedKeys } from './policy.mjs';
import { countQuestions } from './text.mjs';

export const RULE_IDS = Object.freeze(['CM-TURN-008', 'CM-REPAIR-008']);

/** The user turn this assistant turn answers (the last user turn with no assistant turn after it), or -1. */
function answeredUser(t, i) {
  for (let k = i - 1; k >= 0; k--) {
    if (t.turns[k].role === 'assistant') return -1;
    if (t.turns[k].role === 'user') return k;
  }
  return -1;
}

function judgeClosing(tc, out) {
  const { lock, i, turn, rt, lang, profile, comps } = tc;
  const required = rt.pending?.closing ?? null;
  const id = turn.closing ?? required;
  if (!id) return;
  const F = (pointer, detail) => out.push({ rule: 'CM-TURN-008', pointer, detail });
  if (required && turn.closing !== required) {
    F(`/turns/${i}/closing`, `the replayed state requires closing ${required}; the turn ${turn.closing ? `names ${turn.closing}` : 'names no closing'}`);
  }
  const parts = closingParts(lock, id, lang);
  if (!parts) { F(`/turns/${i}/closing`, `the turn names closing ${id}, which the lock does not declare`); return; }
  const text = String(turn.text ?? '');
  const why = [];
  const lineAt = parts.lineText ? text.lastIndexOf(parts.lineText) : -1;
  if (!parts.lineText || lineAt < 0 || text.slice(lineAt + parts.lineText.length).trim()) why.push(`its closing line ${parts.lineKey} is not the last thing in the text`);
  const nextAt = parts.nextText ? text.indexOf(parts.nextText) : -1;
  const linkAt = parts.linkText ? text.indexOf(parts.linkText, Math.max(nextAt, 0)) : -1;
  if (parts.nextText && (nextAt < 0 || (lineAt >= 0 && nextAt > lineAt))) why.push(`its next-step line ${parts.nextKey} is missing or comes after the closing line`);
  if (parts.linkText && (linkAt < 0 || (lineAt >= 0 && linkAt > lineAt))) why.push(`its link ${parts.closing.link_ref} is missing or not between the next step and the closing line`);
  const keys = turn.contentKeys ?? [];
  if (keys.at(-1) !== parts.lineKey) why.push(`its content keys do not end with the closing line ${parts.lineKey}`);
  if (parts.nextKey && !(keys.indexOf(parts.nextKey) >= 0 && keys.indexOf(parts.nextKey) < keys.length - 1)) why.push(`its content keys do not hold the next-step line ${parts.nextKey} before the closing line`);
  if (parts.component && !(turn.components ?? []).some((p) => p.component === parts.component)) why.push(`its card ${parts.component} is not shown`);
  const other = (turn.components ?? []).filter((p) => p.component !== parts.component && comps.get(p.component));
  if (other.length) why.push(`it shows ${other.map((p) => p.component).join(', ')}, which is not the closing's card`);
  if (why.length) F(`/turns/${i}`, `closing ${id}: ${why.join('; ')}`);
  const q = profile ? countQuestions(text, profile) : 0;
  if (q) F(`/turns/${i}/text`, `closing ${id}: the turn asks ${q} question(s); a closing asks none`);
  const at = nodeAt(lock, rt.state);
  if (rt.state !== 'free' && at?.node.kind !== 'end') F(`/turns/${i}/state`, `closing ${id}: the replayed state after the turn is ${rt.state}, not free`);
}

function judgeRefusalRoute(tc, out) {
  const { lock, t, r, i, turn, rt, comps } = tc;
  const F = (pointer, detail) => out.push({ rule: 'CM-REPAIR-008', pointer, detail });
  const u = answeredUser(t, i);
  const pu = u >= 0 ? r.turns[u]?.ctx?.pending : null;
  const card = (turn.components ?? []).some((p) => comps.get(p.component)?.kind === 'handoff_card');
  // A refusal carries its route to a person in words: no card unless a trigger fired on the message it answers.
  const shaped = (turn.contentKeys ?? []).filter((k) => shapedKeys(lock).has(k));
  const triggered = Boolean(pu?.recognised?.some((h) => h.kind === 'trigger'));
  if (shaped.length && card && !triggered) {
    F(`/turns/${i}/components`, `the turn shows the refusal-shaped line ${shaped.join(', ')} with a hand-off card, but no trigger fired on the ${u >= 0 ? `user turn ${u}` : 'message'} it answers; the card waits for a protest or a request for a person (D-128)`);
  }
  // After a protest (with no case in force), this turn offers the hand-off.
  const trig = pu?.trigger;
  const kind = trig ? (lock.escalation?.triggers ?? []).find((x) => x.id === trig.id)?.kind : null;
  if (kind !== 'protest' || (trig.case !== null && trig.case !== undefined) || trig.action !== 'offer-handoff') return;
  const allowed = (lock.components ?? []).some((c) => c.kind === 'handoff_card' && (c.allowed_states ?? []).includes(rt.state));
  if (allowed ? !card : nodeAt(lock, rt.state)?.node.kind !== 'handoff') {
    F(`/turns/${i}`, `the user protested at turn ${u} (trigger ${trig.id}); this turn offers no hand-off: ${allowed ? `a hand-off card is allowed in ${rt.state} and not shown` : `no hand-off card is allowed in ${rt.state} and the turn is not at a hand-off node`}`);
  }
}

export function judgeVoice(tc) {
  const findings = [];
  judgeClosing(tc, findings);
  judgeRefusalRoute(tc, findings);
  return { findings };
}
