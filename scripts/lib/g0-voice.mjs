// g0-voice.mjs — G0 part: register examples and the refusal shape (SPEC 31.11 K1, K3; D-127, D-128). Built by PLAN
// step 47. Pure, like g0.mjs.
//
// checkVoice(lock, ctx) -> { findings: [{ rule, pointer, detail, level?, fix? }] }
//   Called by runG0 (scripts/lib/g0.mjs) once per lock, after the v1 rules, with the same ctx; only ctx.atLeast(version)
//   is read here. runG0 keeps a finding only when its rule is one of RULE_IDS and `reported()` lets it through (v1, or
//   later with includeLater). Both rules are "1.5.0+" (D-092): on an older lock each writes one SKIP naming the bump.
//
// CM-PERSONA-008 (K1): every register has `example` and `test_type`; in every language the example holds no digit and
//   no figure (the en or external profile's figure grammar, the language's number format), the display fold and emoji
//   rule leave it unchanged, it holds no banned phrase, no substitute's wrong word and no term's forbidden label
//   (match fold, word boundaries), and it is within `max_words_per_turn` (countWords); `applies_to` names intents,
//   flow nodes and triggers that exist.
// CM-LOCK-046 (K3): shaped content is every entry of kind `refusal` or `fallback`, every gap line, forbidden-topic,
//   off-topic, switched-off and `scope.out` line, every tool and commitment refusal-code line except the engine's
//   `stale_readback`, and `repair.fallback`, as policy.mjs shapedKeys computes it (so never a hand-off offer: the line of
//   a `handoff` scope.out destination or content of kind `handoff`). Each has `shape`; `reason`, `alternative` and `person.text` are non-empty
//   substrings (match fold) of the entry's text in every language; `reason_general: true` names a decision of status
//   `approved`; a `channel` route names a channel whose address is in the text in every language; a `handoff` route
//   needs a `protest` trigger with action `offer-handoff` whose recogniser has phrases in every language and passes
//   that language's baseline `protest` corpus (a profile without one fails), and the entry may only show where a
//   handoff_card is allowed or the node has a `human` route. Where an entry shows (D-161): the flow nodes whose
//   content_ref (or placement.nodes) names it; the tool nodes of a flow-called tool and the confirm nodes of a
//   commitment for their refusal lines; `free` for every other use (gap, forbidden-topic, off-topic, switched-off,
//   scope.out, the fallback, a handler's content, a model-called tool's refusal) and for an on-demand entry no node
//   names.
import { loadProfile, displayFold, stripEmoji, containsPhrase, matchFold, countWords } from './text.mjs';
import { extractFigures } from './figures.mjs';
import { baselinesFor } from './profiles.mjs';
import { corpusFailures, foldsFor } from './recognise.mjs';
import { shapedKeys } from './policy.mjs';

export const RULE_IDS = Object.freeze(['CM-PERSONA-008', 'CM-LOCK-046']);

const SINCE = '1.5.0';
const skip = (rule, what) => ({ rule, pointer: '/meta/schemaVersion', level: 'SKIP',
  detail: `${rule} judges locks of schema ${SINCE} and later (${what}); this lock is older, so the rule did not run: move the lock to schema ${SINCE} to have it checked` });

export function checkVoice(lock, ctx) {
  if (!ctx.atLeast(SINCE)) return { findings: [skip('CM-PERSONA-008', 'register examples and test types'), skip('CM-LOCK-046', 'the refusal shape')] };
  return { findings: [...persona008(lock), ...lock046(lock)] };
}

// ---------------------------------------------------------------------------------------------------------------------
// CM-PERSONA-008

const DIGIT = /\p{Nd}/u;

/** Why one register example in one language is not clean, or [] (also used by the tests). CM-LOCK-050 reuses it for
 * guidance lines with `{ figures: false, cap: false }`: it judges figures itself (terms and allowed links) and a guidance
 * line is no turn, so the word cap does not apply. */
export function exampleProblems(lock, text, lang, { figures = true, cap = true } = {}) {
  const out = [];
  const st = lock.style.per_language[lang];
  const profile = loadProfile(lang);
  const folds = foldsFor(lock, lang);
  if (!figures) { /* the caller judges figures */ } else if (DIGIT.test(text)) out.push('holds a digit');
  else if (profile && extractFigures(text, { profile, numberFormat: st?.number_format }).figures.length) out.push('holds a figure');
  if (st) {
    const folded = displayFold(st.emoji === 'strip' ? stripEmoji(text) : text, st.folds);
    if (folded !== text) out.push(`is changed by the display fold (to "${folded}")`);
  }
  for (const b of lock.banned.phrases) for (const p of b.text[lang] ?? []) if (containsPhrase(text, p, folds)) out.push(`holds banned phrase ${b.id} ("${p}")`);
  for (const b of lock.banned.substitutes) for (const w of b.wrong[lang] ?? []) if (containsPhrase(text, w, folds)) out.push(`holds "${w}", which substitute ${b.id} replaces`);
  for (const t of lock.terms ?? []) for (const f of t.forbidden_labels?.[lang] ?? []) if (containsPhrase(text, f, folds)) out.push(`holds "${f}", a forbidden label of term ${t.id}`);
  if (cap && st && profile) {
    const words = countWords(text, profile);
    if (words > st.max_words_per_turn) out.push(`has ${words} words; the cap is ${st.max_words_per_turn}`);
  }
  return out;
}

function persona008(lock) {
  const out = [];
  const F = (pointer, detail, fix) => out.push({ rule: 'CM-PERSONA-008', pointer, detail, fix: { text: fix } });
  const intents = new Set(lock.intents.map((i) => i.id));
  const triggers = new Set(lock.escalation.triggers.map((t) => t.id));
  const nodes = new Set(lock.flows.flatMap((f) => f.nodes.map((n) => `${f.id}/${n.id}`)));
  (lock.registers ?? []).forEach((r, i) => {
    const ptr = `/registers/${i}`;
    if (!r.example) F(`${ptr}/example`, `register ${r.id} has no example reply`, `Give register ${r.id} one example reply per language, approved by the owner: the tone for "${r.when}", with no figure.`);
    else for (const lang of lock.meta.languages) {
      if (typeof r.example[lang] !== 'string') continue; // a missing language is CM-LOCK-006's
      for (const p of exampleProblems(lock, r.example[lang], lang)) F(`${ptr}/example/${lang}`, `register ${r.id}: the ${lang} example ${p}`, `Rewrite the ${lang} example of register ${r.id} (the owner approves it) so it shows the tone only: no figure or digit, nothing the display fold or the banned lists change, within the word cap.`);
    }
    if (!r.test_type) F(`${ptr}/test_type`, `register ${r.id} has no test_type`, `Name the test type (direct, missing, trap, hedge or pressure) that exercises register ${r.id}.`);
    const bad = [
      ...(r.applies_to.intents ?? []).filter((x) => !intents.has(x)).map((x) => `intent ${x}`),
      ...(r.applies_to.nodes ?? []).filter((x) => !nodes.has(x)).map((x) => `node ${x}`),
      ...(r.applies_to.triggers ?? []).filter((x) => !triggers.has(x)).map((x) => `trigger ${x}`),
    ];
    for (const b of bad) F(`${ptr}/applies_to`, `register ${r.id} applies to ${b}, which does not exist`, `Point register ${r.id} at an existing ${b.split(' ')[0]}, or remove the reference.`);
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// CM-LOCK-046

/** The shaped content keys, in a stable order, each with why it is shaped and the states it may show in (D-161). */
export function shapedEntries(lock) {
  const map = new Map();
  const add = (key, why, states) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, { key, why: [], states: new Set() });
    const e = map.get(key);
    e.why.push(why);
    for (const s of states) e.states.add(s);
  };
  const nodeStates = (pred) => lock.flows.flatMap((f) => f.nodes.filter(pred).map((n) => `${f.id}/${n.id}`));
  const FREE = ['free'];
  for (const c of lock.approved_content) if (c.kind === 'refusal' || c.kind === 'fallback') add(c.key, `kind ${c.kind}`, []);
  for (const f of lock.facts) if (f.gap_handling) add(f.gap_handling.content_ref, `gap line of fact ${f.id}`, FREE);
  for (const t of lock.scope.forbidden_topics) add(t.content_ref, `forbidden-topic line of ${t.id}`, FREE);
  add(lock.scope.off_topic?.content_ref, 'off-topic line', FREE);
  for (const i of lock.intents) if (i.handler?.switch_off) add(i.handler.switch_off.content_ref, `switched-off line of intent ${i.id}`, FREE);
  for (const o of lock.scope.out) add(o.destination.content_ref, `scope.out line of ${o.id}`, FREE);
  for (const t of lock.tools) {
    const states = [...(t.callable_by.includes('model') ? FREE : []), ...nodeStates((n) => n.kind === 'tool' && n.tool === t.id)];
    for (const r of t.refusal?.codes ?? []) if (r.code !== 'stale_readback') add(r.content_ref, `refusal ${r.code} of tool ${t.id}`, states);
  }
  for (const m of lock.commitments) {
    const states = nodeStates((n) => n.commitment === m.id);
    for (const r of m.refusal_codes ?? []) if (r.code !== 'stale_readback') add(r.content_ref, `refusal ${r.code} of commitment ${m.id}`, states);
  }
  add(lock.repair.fallback, 'repair.fallback', FREE);
  // The class itself is policy.mjs shapedKeys, which the runtime and CM-REPAIR-008 read too (D-193): a
  // hand-off offer (a `handoff` scope.out destination's line, content of kind `handoff`) is not a refusal.
  const keys = shapedKeys(lock);
  for (const k of [...map.keys()]) if (!keys.has(k)) map.delete(k);
  // Every entry also shows at the nodes that name it; an entry nothing places shows in `free` (on demand).
  for (const e of map.values()) {
    for (const s of nodeStates((n) => n.content_ref === e.key)) e.states.add(s);
    const c = lock.approved_content.find((x) => x.key === e.key);
    for (const s of c?.placement?.nodes ?? []) e.states.add(s);
    if (!e.states.size) e.states.add('free');
  }
  return [...map.values()];
}

/** Whether a hand-off can be offered in `state`: a handoff_card is allowed there, or the node has a human route. */
function personReachable(lock, state) {
  if (lock.components.some((c) => c.kind === 'handoff_card' && c.allowed_states.includes(state))) return true;
  if (state === 'free') return false;
  const [flowId, nodeId] = state.split('/');
  return Boolean(lock.flows.find((f) => f.id === flowId)?.nodes.find((n) => n.id === nodeId)?.human);
}

/** Problems of the lock's protest triggers for a hand-off route, [] when one passes in every language. */
function protestProblems(lock) {
  const ts = lock.escalation.triggers.map((t, i) => [t, i]).filter(([t]) => t.kind === 'protest' && t.action === 'offer-handoff');
  if (!ts.length) return [['/escalation/triggers', 'no protest trigger with action offer-handoff']];
  const all = [];
  for (const [t, i] of ts) {
    const problems = [];
    if (!t.recogniser) problems.push('it has no recogniser');
    else for (const lang of lock.meta.languages) {
      if (!(t.recogniser.phrases?.[lang] ?? []).length) problems.push(`no ${lang} phrases`);
      const base = baselinesFor(lang)?.protest;
      if (!base) { problems.push(`the ${lang} profile has no baseline protest corpus`); continue; }
      const fails = corpusFailures({ phrases: t.recogniser.phrases, negations: t.recogniser.negations, corpus: { must_match: {}, must_not_match: {} } }, lang, foldsFor(lock, lang), base, { protest: true });
      for (const f of fails) problems.push(`baseline ${lang} "${f.sentence}" should ${f.expected === 'match' ? 'match' : 'not match'}`);
    }
    if (!problems.length) return [];
    for (const p of problems) all.push([`/escalation/triggers/${i}/recogniser`, `protest trigger ${t.id}: ${p}`]);
  }
  return all;
}

function lock046(lock) {
  const out = [];
  const F = (pointer, detail, fix) => out.push({ rule: 'CM-LOCK-046', pointer, detail, fix: { text: fix } });
  const langs = lock.meta.languages;
  const handoffRoutes = [];
  for (const e of shapedEntries(lock)) {
    const i = lock.approved_content.findIndex((c) => c.key === e.key);
    if (i < 0) continue; // a dangling reference is CM-LOCK-004's
    const c = lock.approved_content[i];
    const ptr = `/approved_content/${i}`;
    const why = e.why.join(', ');
    if (!c.shape) { F(`${ptr}/shape`, `${c.key} (${why}) has no shape: a refusal names its reason, an alternative and a route to a person`, `Give ${c.key} a shape: mark the reason, the alternative and the words that route to a person, each copied from its text (the owner words any missing part).`); continue; }
    const s = c.shape;
    for (const lang of langs) {
      const text = c.text[lang];
      if (typeof text !== 'string') continue; // CM-LOCK-006's
      const folds = foldsFor(lock, lang);
      const hay = matchFold(text, folds);
      for (const [part, val] of [['reason', s.reason?.[lang]], ['alternative', s.alternative?.[lang]], ['person.text', s.person?.text?.[lang]]]) {
        const needle = typeof val === 'string' ? matchFold(val, folds) : '';
        if (!needle) F(`${ptr}/shape/${part.replace('.', '/')}/${lang}`, `${c.key}: the ${lang} ${part} is empty`, `Copy the ${part} of ${c.key} from its ${lang} text into shape.${part}.${lang}.`);
        else if (!hay.includes(needle)) F(`${ptr}/shape/${part.replace('.', '/')}/${lang}`, `${c.key}: the ${lang} ${part} "${val}" is not in its text "${text}"`, `Make shape.${part}.${lang} of ${c.key} a part of its ${lang} text, or reword the text (the owner approves it) so it holds the ${part}.`);
      }
    }
    if (s.reason_general) {
      const d = (lock.decisions ?? []).find((x) => x.id === s.decision_id);
      if (!d || d.status !== 'approved') F(`${ptr}/shape/decision_id`, `${c.key}: the reason is declared general, but decision ${s.decision_id} is ${d ? `${d.status}, not approved` : 'not in decisions'}`, `Record why the reason of ${c.key} must stay general in an approved owner decision and name it in shape.decision_id, or give a specific reason.`);
    }
    const route = s.person?.route;
    if (route && typeof route === 'object') {
      const ch = lock.escalation.channels.find((x) => x.id === route.channel);
      if (!ch) F(`${ptr}/shape/person/route`, `${c.key}: route channel ${route.channel} is not an escalation channel`, `Name an existing escalation channel in the route of ${c.key}.`);
      else for (const lang of langs) {
        if (typeof c.text[lang] === 'string' && !c.text[lang].includes(ch.address)) F(`${ptr}/shape/person/route`, `${c.key}: the ${lang} text does not hold the address of channel ${ch.id} (${ch.address})`, `Write the address ${ch.address} into the ${lang} text of ${c.key} (the owner approves it), or route to a hand-off instead.`);
      }
    } else if (route === 'handoff') {
      handoffRoutes.push(c.key);
      for (const st of [...e.states].sort()) {
        if (!personReachable(lock, st)) F(`${ptr}/shape/person/route`, `${c.key} routes to a hand-off but can show in ${st}, where no handoff_card is allowed and no human route exists`, `Allow a handoff_card in ${st}, give that node a human route, or route ${c.key} to a channel named in its text.`);
      }
    }
  }
  if (handoffRoutes.length) {
    for (const [pointer, p] of protestProblems(lock)) F(pointer, `${p}: ${handoffRoutes.join(', ')} route${handoffRoutes.length > 1 ? '' : 's'} to a hand-off, which waits for the user's protest (D-128)`, 'Add a protest trigger (action offer-handoff) whose recogniser has phrases in every language and passes the profile\'s baseline protest corpus.');
  }
  return out;
}
