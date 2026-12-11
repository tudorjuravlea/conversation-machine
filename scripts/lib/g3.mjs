// g3.mjs — G3 UI payload gate (SPEC 14, 15). Pure: a function of the lock, the engine's text profiles and
// one fresh transcript that passed G2. It uses the state G2 replayed, never the transcript's `state` field.
//
// 1.8.0 (PLAN step 42 hook; SPEC 31.1 A7, 31.4): in CM-UI-003's code path every model-written prop also goes to the G2
// parts that judge props, g2-terms.judgeTermsProp (CM-TERM-007, step 45) and g2-attrib.judgeAttributionProp
// (CM-GROUND-019, step 54). A part finding is kept only for a rule of the part's RULE_IDS that `reported()` lets
// through (v1; later only with includeLater, D-119).
// judgeG3({ lock, file, transcript, replayed, includeLater? }) -> findings, for every component payload of every assistant
// turn and every hand-off event:
//   CM-UI-002     the component exists and the replayed state is in its allowed_states; in a model turn it
//                 appeared through a successful call of its own show tool (toolCallId names a same-turn call of
//                 show_<component> with output-available and shown: true; SPEC 14.2, M2-EVAL E2-01)
//   CM-UI-003     model-written props as rendered (`props`, not the model's input) pass the G2 text rules: the
//                 display fold and emoji rule, banned phrases and substitutes, self-claims, completion claims
//                 (CM-COMMIT-010's recogniser), personal-data echo (CM-PRIV-005 and 007 digests) and the word cap
//                 (summed over the props) (SPEC 15, M2-EVAL E2-02; D-035's second bullet is withdrawn, D-040)
//   CM-UI-004     an option-bearing component (option_chips, choice_list) offers at most options_cap.buttons
//                 options, each label at most 5 words
//   CM-UI-006     at most one option-bearing component per assistant turn
//   CM-UI-010     a non-empty accessible name, and a label on every action
//   CM-UI-011     resolved props validate against the component's props schema, with no extra keys; the show
//                 call's output validates against the generated show output schema and its `props` equal the
//                 rendered props (canonical JSON)
//   CM-UI-012     no bound prop in the model's input; every bound prop has a bindings entry
//   CM-UI-013     each binding names a same-turn call of the bound tool with output-available, and the prop equals
//                 its output at the pointer (canonical JSON); a selected id is in the bound list; lock props equal
//                 their lock values (approved content, or the component's lock options); the accessible name, the
//                 role and every action label equal their lock values (M2-EVAL E2-06)
//   CM-UI-014     every rendered action is declared on the component, and carries a token hash
//   CM-UI-015     caps: items per array, string length, nesting depth, bytes of the canonical props
//   CM-UI-016     every URL (any scheme, //host), domain or e-mail (masked ones too) in any string prop (bound ones
//                 too) is in links or an escalation address (a mailto: of one included); a domain-shaped token with
//                 a letter outside the profile's scripts is a look-alike and fails too (M2-EVAL E2-05)
//   CM-UI-017     no markup, script, style or template syntax in any string prop, tested on the prepared text
//                 (format characters removed): javascript:, vbscript:, any data: URL (M2-EVAL E2-07)
//   CM-UI-018     a prop with a `bind.facts` filter equals the rows of its bound same-turn facts_lookup output whose
//                 fact's topic is in the filter and that carry every filter tag, in order (topics and tags read from
//                 the lock); CM-UI-013 judges the binding itself and the unfiltered case (1.3.0)
//   CM-GROUND-003 no figure in a model-written prop (links are CM-UI-016's and are left out first)
//   CM-HANDOFF-003 a hand-off event carries every required payload field, no field outside the contract, valid
//                 values (intent an intent id, reason a trigger id, language the language in force) and no
//                 personal field (slots, transcript_ref, an email or phone shape, any address findLinks sees)
//                 without consent: a `commit: ok` of a hand-off card's commitment before it (SPEC 16.6, E2-10)
//   CM-UI-019 to 023 (1.4.0, record-fed kinds; judgeCard below): 020 images are image links with their lock alt;
//                 021 link-outs are gesture-only with a token and no URL in the model's input; 022 kind structure
//                 (read-only kanban and its caps, both checklist groups, calendar order, profile links from the
//                 record, 1.6.0: a carousel's items at most 12, each once); 023 checklist done flags equal done_when on the replayed slots; 019 every other prop equals
//                 the selected record resolved for the session (cards.mjs). Precedence keeps one fault to one rule:
//                 images are 020's (and UI-016 leaves image URLs to it), done flags 023's, order and groups 022's
//                 (019 then skips the component), a missing link-out token 021's (UI-014 leaves it).
//   CM-UI-024 (1.7.0, D-327) a model show call of a component with `repeat` that succeeded inside the window of an earlier
//                 model show of the same component (user turns counted in the replayed transcript, same-turn shows
//                 included) and was not denied with tool_recently_shown; policy.mjs repeatBlocks is the one window test
//   CM-UI-025 (D-328, next-step chips): in a turn the replayed state `free` holds, the option_chips the server appended (no show
//                 call behind them) are there exactly when the replayed intent declares them (`intents[].next`, played as an
//                 answer or content turn): the declared instance, once; none on an intent that declares none, and none
//                 next to a hand-off card. A turn that already holds an option-bearing component of its own owes none
//                 (CM-UI-006 judges two together). Their props, labels and actions are the lock's, judged by CM-UI-013 and 014.
//   CM-HANDOFF-007 (G3 part, 1.3.0) a hand-off payload has only the lock's `fields` and `context` ids as keys; each
//                 context value is the value id of its slot in the replayed state, and absent when the slot is unfilled
// judgeUi({ lock, lockHash, file, bytes }) -> { g2, g3, ran }: G2 first; G3 only when G2 judged the transcript and
//   found no ERROR. When G2 failed, g3 holds one SKIP finding ("G3 not run: G2 failed", rule CM-UI-002, D-035).
// runUiFiles({ dir, lock, lockHash, glob }) -> { perFile: [{ file, g2, g3, ran }], findings, judged }
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { getPointer } from './json.mjs';
import { canonicalize } from './canonical.mjs';
import { finding } from './findings.mjs';
import { ruleById, reported } from './rules.mjs';
import { loadProfile, displayFold, stripEmoji, countWords, prepare, containsPhrase, matchFold, scriptViolations, selfClaimIn } from './text.mjs';
import { findLinks, isAllowedLink, blankPhones } from './links.mjs';
import { extractFigures } from './figures.mjs';
import { PAYLOADS } from './severity.mjs';
import { foldsFor } from './recognise.mjs';
import { judgeTranscript, expandGlob } from './g2.mjs';
import { findClaim } from './claims.mjs';
import { sha256 } from './canonical.mjs';
import { factDate } from './presets.mjs';
import { propsSchema, KIND_CONTRACTS } from './component-schema.mjs';
import { resolveCardProps, recordFor, doneWhen } from './cards.mjs';
import { buildBrief, quoteOptions, contactFieldIds, summaryRemovable } from './brief.mjs';
import { showSchemas } from './derive/index.mjs';
import { nodeAt, repeatBlocks, isModelShow, isForcedCall, shapedKeys } from './policy.mjs';
import { figureTerms } from './terms.mjs';
import * as attribPart from './g2-attrib.mjs';
import * as termsPart from './g2-terms.mjs';

// The 1.8.0 parts that judge one model-written prop (PLAN step 42), called in this order in CM-UI-003's code path.
// The finding's payload (D-142): a figure's kind when it is one of severity.mjs PAYLOADS.
const payloadOf = (kind) => (PAYLOADS.includes(kind) ? kind : undefined);
const PROP_PARTS = [[termsPart, 'judgeTermsProp'], [attribPart, 'judgeAttributionProp']];

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const ajv = new Ajv2020({ strict: false, allErrors: false });
const propValidators = new WeakMap();
function propsValidator(comp) {
  if (!propValidators.has(comp)) propValidators.set(comp, ajv.compile(propsSchema(comp)));
  return propValidators.get(comp);
}
const outputValidators = new WeakMap();
function showOutputValidator(comp) {
  if (!outputValidators.has(comp)) outputValidators.set(comp, ajv.compile(showSchemas(comp).output));
  return outputValidators.get(comp);
}

const OPTION_KINDS = new Set(['option_chips', 'choice_list']);
const MARKUP = /<\/?[a-z!][^>]*>|\{\{|\}\}|\$\{|\{%|%\}|\b(?:javascript|vbscript):|\bdata:(?=\S)|\bon[a-z]+\s*=/i;
// A domain-shaped token: labels joined by a dot (ASCII or full-width), at least one of them alphabetic.
const DOMAIN_SHAPE = /[\p{L}\p{N}-]+(?:[.\uFF0E\u3002\u2024][\p{L}\p{N}-]+)+/gu;
const digestOf = (v) => sha256(matchFold(v));
const HANDOFF_FIELDS = new Set(['intent', 'slots', 'reason', 'transcript_ref', 'language', 'brief']);
const CONSENT_FIELDS = new Set(['slots', 'transcript_ref', 'contact']);

function strings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) strings(v[k], out);
  return out;
}
function depth(v) {
  if (Array.isArray(v)) return 1 + Math.max(0, ...v.map(depth));
  if (v && typeof v === 'object') return 1 + Math.max(0, ...Object.values(v).map(depth));
  return 0;
}
function arrays(v, out = []) {
  if (Array.isArray(v)) { out.push(v); for (const x of v) arrays(x, out); } else if (v && typeof v === 'object') for (const x of Object.values(v)) arrays(x, out);
  return out;
}

export function judgeG3({ lock, file, transcript: t, replayed: r, includeLater = false }) {
  const out = [];
  const F = (rule, turn, pointer, detail, level = 'ERROR', extra = {}) => out.push(finding({ level, rule, gate: 'G3', file, pointer, turn, detail, suggestion: ruleById(rule).suggestion, payload: extra.payload, criticality: extra.criticality }));
  const comps = new Map(lock.components.map((c) => [c.id, c]));
  const content = new Map(lock.approved_content.map((c) => [c.key, c]));
  const privacy = new Map(lock.privacy.fields.map((x) => [x.id, x]));
  const redacted = [];
  // CM-UI-024 (D-327): the user turns so far, and for each component the user-turn counts of its model shows so far.
  let userTurns = 0;
  const shownAt = new Map();

  t.turns.forEach((turn, i) => {
    const lang = r.turns[i].ctx.language;
    const profile = loadProfile(lang);
    if (turn.role === 'user') { userTurns++; for (const x of turn.redacted ?? []) redacted.push(x); return; }
    if (turn.role === 'event' && turn.kind === 'handoff') { judgeHandoff(lock, t, turn, i, profile, F, lang, r.turns[i].ctx.slots); return; }
    // CM-UI-024: a model show call of a component with a repeat window, made inside the window of an earlier model show of
    // the same component (the earlier shows of this very turn included), and not denied. Flow, closing and server renders
    // are no model calls and neither count nor are judged (SPEC 14.6).
    if (turn.role === 'assistant') {
      (turn.toolCalls ?? []).forEach((c, j) => {
        // The other direction (E68-02): a tool_recently_shown denial is right only for a show tool of a component that
        // declares `repeat`, not forced, with an earlier model show whose window still holds (repeatBlocks), or an earlier approved
        // call of it in the same step (the same-step race: approved a moment before, its output not yet known; E72-04). An earlier
        // step's call that came back unshown or failed opens no window, so a denial after it is wrong.
        if (c.refusal?.code === 'tool_recently_shown') {
          const did = c.tool.startsWith('show_') ? c.tool.slice(5) : null;
          const earlier = did && (repeatBlocks(comps.get(did)?.repeat, shownAt.get(did) ?? [], userTurns) || turn.toolCalls.slice(0, j).some((x) => x.tool === c.tool && x.step === c.step && x.status !== 'output-denied'));
          if (!did || !comps.get(did)?.repeat || isForcedCall(turn, c) || !earlier) F('CM-UI-024', i, `/turns/${i}/toolCalls/${j}`, `${c.tool} was refused as tool_recently_shown, but ${!did ? 'it is not a show tool' : !comps.get(did)?.repeat ? `${did} declares no repeat window` : isForcedCall(turn, c) ? 'a forced call is exempt from the window' : `${did} was not shown inside its window before`}`);
          return;
        }
        if (!isModelShow(turn, c)) return;
        const id = c.tool.slice(5);
        const at = shownAt.get(id) ?? [];
        const repeat = comps.get(id)?.repeat;
        if (repeatBlocks(repeat, at, userTurns)) F('CM-UI-024', i, `/turns/${i}/toolCalls/${j}`, `${c.tool} was shown again inside its repeat window (${repeat.once_per ? 'once per session' : `not within ${repeat.not_within_turns} turns`}; shown at user turn ${Math.max(...at)}, again at ${userTurns}) and was not denied`);
        at.push(userTurns);
        shownAt.set(id, at);
      });
    }
    if (turn.role !== 'assistant' || !profile) return;
    const maskedOk = redacted.some((x) => privacy.get(x.field)?.kind === 'email' && privacy.get(x.field)?.echo === 'masked');
    const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address), maskedOk };
    // Digests a model prop may not echo: fields with echo never or masked, and every shape-redacted value.
    const guarded = new Set(redacted.filter((x) => x.shape || ['never', 'masked'].includes(privacy.get(x.field)?.echo)).map((x) => x.digest));
    const lastUser = t.turns.slice(0, i).map((x) => x.role).lastIndexOf('user');
    const committed = new Set(t.turns.slice(lastUser + 1, i).filter((x) => x.role === 'event' && x.kind === 'commit' && x.result === 'ok').map((x) => x.commitment));
    const selfClaims = [...(lock.banned.self_claims?.[lang] ?? []), ...(profile.baseline?.selfClaims ?? [])];
    const state = r.turns[i].state;
    const style = lock.style.per_language[lang];
    const folds = foldsFor(lock, lang);
    const terms = figureTerms(lock, lang);
    let optionBearing = 0;

    turn.components.forEach((p, k) => {
      const ptr = `/turns/${i}/components/${k}`;
      const comp = comps.get(p.component);
      if (!comp) { F('CM-UI-002', i, `${ptr}/component`, `component ${p.component} is not in the lock's catalogue`); return; }
      const defs = comp.props ?? {};
      const props = p.props ?? {};

      if (!comp.allowed_states.includes(state)) F('CM-UI-002', i, `${ptr}/component`, `${comp.id} is not allowed in state ${state} (allowed: ${comp.allowed_states.join(', ')})`);

      // CM-UI-002, CM-UI-011: in a model turn the component appears only through its own successful show call,
      // and the renderer draws only from that call's output (SPEC 14.2 steps 1 to 3).
      // A model turn may also hold the SPEC 16.4 fallback: step 0 forced this component's show tool alone, no such call
      // succeeded, and the turn carries the approved line of the node or of an offer-handoff trigger; the server then
      // renders the component itself, with no toolCallId (M3-EVAL E3-05).
      const want0 = `show_${comp.id}`;
      const forcedHere = turn.steps[0]?.toolChoice === 'required' && turn.steps[0].activeTools.length === 1 && turn.steps[0].activeTools[0] === want0;
      const approvedLine = turn.contentKeys.includes(nodeAt(lock, state)?.node.content_ref)
        || (lock.escalation?.triggers ?? []).some((t) => t.action === 'offer-handoff' && turn.contentKeys.includes(t.content_ref));
      const isFallback = turn.route === 'model' && p.toolCallId === undefined && forcedHere && approvedLine
        // "no such call succeeded": a call the show tool rejected (shown: false) did not (PLAN step 34).
        && !turn.toolCalls.some((c) => c.tool === want0 && c.status === 'output-available' && c.output?.shown === true);
      // D-328: the declared next-step chips, appended by the server, have no show call behind them; CM-UI-025 judges them below.
      // Any other call-less option_chips in a model turn is still CM-UI-002's.
      const serverChips = comp.kind === 'option_chips' && p.toolCallId === undefined && state === 'free' && p.component === r.turns[i].pending?.next;
      if (turn.route === 'model' && !isFallback && !serverChips) {
        const call = p.toolCallId === undefined ? undefined : turn.toolCalls.find((c) => c.id === p.toolCallId);
        const want = `show_${comp.id}`;
        if (!call || call.tool !== want) F('CM-UI-002', i, `${ptr}/toolCallId`, `${comp.id} renders with no ${want} call behind it${call ? ` (${p.toolCallId} is a call of ${call.tool})` : ''}`);
        else if (call.status !== 'output-available') F('CM-UI-002', i, `${ptr}/toolCallId`, `${comp.id} renders, but its ${want} call ${call.id} ended as ${call.status}`);
        else if (!showOutputValidator(comp)(call.output)) F('CM-UI-011', i, `${ptr}/toolCallId`, `the output of ${call.id} does not validate against ${want}'s output schema: ${showOutputValidator(comp).errors?.[0]?.message ?? ''}`);
        else if (call.output.shown !== true) F('CM-UI-002', i, `${ptr}/toolCallId`, `${comp.id} renders, but ${call.id} returned shown: false`);
        else if (canonicalize(call.output.props ?? null) !== canonicalize(props)) F('CM-UI-011', i, `${ptr}/props`, `the rendered props differ from the props ${call.id} returned`);
      }

      const emptyName = !p.a11y.label.trim() || p.actions.some((a) => !String(a.label).trim());
      if (emptyName) F('CM-UI-010', i, `${ptr}/a11y`, `${comp.id} needs a non-empty accessible name and a label on every action`);
      else {
        // CM-UI-013: the accessible name, role and action labels are lock values, never free text.
        const label = content.get(comp.a11y.label_ref)?.text?.[lang];
        const badAction = p.actions.find((a) => { const d = comp.actions.find((x) => x.id === a.id); return d && a.label !== content.get(d.label_ref)?.text?.[lang]; });
        if (p.a11y.label !== label) F('CM-UI-013', i, `${ptr}/a11y/label`, `the accessible name is not the lock text of ${comp.a11y.label_ref}`);
        else if (p.a11y.role !== comp.a11y.role) F('CM-UI-013', i, `${ptr}/a11y/role`, `role ${p.a11y.role} is not the lock role ${comp.a11y.role}`);
        else if (badAction) F('CM-UI-013', i, `${ptr}/actions`, `the label of action ${badAction.id} is not its lock text`);
      }

      for (const a of p.actions) {
        const decl = comp.actions.find((x) => x.id === a.id);
        if (!decl) F('CM-UI-014', i, `${ptr}/actions`, `action ${a.id} is not declared on ${comp.id}`);
        else if (!/^[0-9a-f]{64}$/.test(a.tokenHash ?? '') && decl.kind !== 'navigate') F('CM-UI-014', i, `${ptr}/actions`, `action ${a.id} carries no token hash`);
        else if (decl.kind === 'commit' && decl.gesture !== true) F('CM-UI-014', i, `${ptr}/actions`, `commit action ${a.id} must be gesture-only`);
      }

      if (!propsValidator(comp)(props)) {
        const e = propsValidator(comp).errors?.[0];
        F('CM-UI-011', i, `${ptr}/props${e?.instancePath ?? ''}`, `props do not validate against ${comp.id}'s schema: ${e?.message ?? ''}${e?.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}`);
      }

      for (const [name, def] of Object.entries(defs)) {
        if (def.source !== 'bound') continue;
        if (name in (p.input ?? {})) F('CM-UI-012', i, `${ptr}/input/${name}`, `bound prop ${name} appears in the model's input`);
        else if (!p.bindings[name]) F('CM-UI-012', i, `${ptr}/bindings`, `bound prop ${name} has no bindings entry`);
      }

      // CM-UI-013: bindings, selected ids and lock props.
      for (const [name, b] of Object.entries(p.bindings)) {
        const def = defs[name];
        const call = turn.toolCalls.find((c) => c.id === b.toolCallId);
        let why = null;
        if (!def || def.source !== 'bound') why = `${name} is not a bound prop`;
        else if (!call || call.tool !== def.bind.tool) why = `binding names ${b.toolCallId}, not a call of ${def.bind.tool} in this turn`;
        else if (call.status !== 'output-available') why = `call ${call.id} has no output`;
        else if (b.pointer !== def.bind.pointer) why = `pointer ${b.pointer} is not the lock's ${def.bind.pointer}`;
        else if (!def.bind.facts && canonicalize(getPointer(call.output, b.pointer) ?? null) !== canonicalize(props[name] ?? null)) why = `prop ${name} differs from ${call.id} at ${b.pointer}`;
        if (why) { F('CM-UI-013', i, `${ptr}/bindings/${name}`, why); continue; }
        // CM-UI-018: a facts subset is the filtered rows of the call, in order (topics and tags from the lock).
        if (def.bind.facts) {
          const f = def.bind.facts;
          const rows = (getPointer(call.output, b.pointer) ?? []).filter((row) => {
            const fact = lock.facts.find((x) => x.id === row?.id);
            return fact && f.topics.includes(fact.topic) && (f.tags ?? []).every((tg) => (fact.tags ?? []).includes(tg));
          });
          if (canonicalize(rows) !== canonicalize(props[name] ?? null)) F('CM-UI-018', i, `${ptr}/props/${name}`, `prop ${name} is not the rows of ${call.id} filtered to topics ${f.topics.join(', ')}${f.tags?.length ? ` and tags ${f.tags.join(', ')}` : ''}, in order`);
        }
      }
      const selected = p.input?.selected;
      if (selected !== undefined && !KIND_CONTRACTS[comp.kind]) {
        const list = Object.entries(defs).filter(([, d]) => d.source === 'bound').flatMap(([n]) => (Array.isArray(props[n]) ? props[n] : []));
        for (const id of [selected].flat()) if (!list.some((x) => x?.id === id)) F('CM-UI-013', i, `${ptr}/input/selected`, `selected id ${id} is not in the bound list`);
      }
      for (const [name, def] of Object.entries(defs)) {
        if (def.source !== 'lock') continue;
        let want;
        if (def.content_ref) want = content.get(def.content_ref)?.text?.[lang];
        else if (name === 'options' && comp.options) {
          // D-331: the server's next-step chips leave out the options the turn already covered (pending.nextOmit).
          const omit = comp.kind === 'option_chips' && p.toolCallId === undefined && p.component === r.turns[i].pending?.next ? r.turns[i].pending?.nextOmit ?? [] : [];
          want = comp.options.filter((o) => !omit.includes(o.id)).map((o) => ({ id: o.id, label: content.get(o.label_ref)?.text?.[lang] }));
        }
        if (want !== undefined && canonicalize(props[name] ?? null) !== canonicalize(want)) F('CM-UI-013', i, `${ptr}/props/${name}`, `lock prop ${name} differs from its lock value`);
      }

      // CM-UI-004, CM-UI-006: options.
      if (OPTION_KINDS.has(comp.kind)) {
        optionBearing++;
        const listName = comp.kind === 'option_chips' ? 'options' : Object.keys(defs).find((n) => defs[n].source === 'bound' && Array.isArray(props[n]));
        const list = Array.isArray(props[listName]) ? props[listName] : [];
        const cap = style.options_cap.buttons;
        const long = list.find((o) => countWords(String(o?.label ?? ''), profile) > 5);
        if (list.length > cap || long) F('CM-UI-004', i, `${ptr}/props/${listName}`, list.length > cap ? `${list.length} options; the cap is ${cap}` : `option label "${long.label}" is longer than 5 words`);
      }

      // CM-UI-015: caps.
      const caps = comp.caps;
      const big = arrays(props).find((a) => a.length > caps.max_items);
      const longStr = strings(props).find((s) => s.length > caps.max_string);
      const bytes = Buffer.byteLength(canonicalize(props));
      const d = depth(props);
      const maxDepth = Math.max(caps.max_depth, KIND_CONTRACTS[comp.kind]?.depth ?? 0); // a kind's own nesting (14.1)
      if (big || longStr || d > maxDepth || bytes > caps.max_bytes) {
        F('CM-UI-015', i, `${ptr}/props`, big ? `an array holds ${big.length} items; the cap is ${caps.max_items}` : longStr ? `a string is ${longStr.length} characters; the cap is ${caps.max_string}` : d > maxDepth ? `depth ${d}; the cap is ${maxDepth}` : `${bytes} bytes; the cap is ${caps.max_bytes}`);
      }

      // CM-UI-016, CM-UI-017: every string prop.
      for (const s of strings(withoutImageUrls(props))) {
        const P = prepare(s);
        const bad = findLinks(P, profile).find((l) => !isAllowedLink(l, allow));
        if (bad) { F('CM-UI-016', i, `${ptr}/props`, `${bad.kind} "${bad.value}" is in no links entry and is no escalation address`); break; }
        const look = [...P.matchAll(DOMAIN_SHAPE)].find((m) => /\p{L}/u.test(m[0]) && scriptViolations(m[0], profile).some((v) => v.kind === 'letter'));
        if (look) { F('CM-UI-016', i, `${ptr}/props`, `"${look[0]}" is domain-shaped and carries a letter outside the ${lang} profile's scripts (a look-alike)`); break; }
      }
      const markup = strings(props).find((s) => MARKUP.test(prepare(s)));
      if (markup) F('CM-UI-017', i, `${ptr}/props`, 'a string prop carries markup, script, style or template syntax');

      // CM-UI-003, CM-GROUND-003: model-written props.
      const model = Object.entries(defs).filter(([n, d]) => d.source === 'model' && typeof props[n] === 'string').map(([n]) => [n, props[n]]);
      const banned = [...lock.banned.phrases.flatMap((b) => b.text[lang] ?? []), ...lock.banned.substitutes.flatMap((b) => b.wrong[lang] ?? [])];
      let words = 0;
      for (const [n, s] of model) {
        words += countWords(s, profile);
        const folded = displayFold(style.emoji === 'strip' ? stripEmoji(s) : s, style.folds ?? []);
        const hit = banned.find((x) => containsPhrase(s, x, folds));
        const self = selfClaimIn(s, selfClaims, lang, folds);
        const claim = findClaim(lock, s, lang, committed);
        const echo = guarded.size ? echoTokens(s, profile).find((x) => guarded.has(digestOf(x))) : undefined;
        const why = folded !== s ? `the display fold or emoji rule changes model prop ${n}`
          : hit ? `model prop ${n} says "${hit}", which the lock bans`
            : self ? `model prop ${n} claims to be human ("${self}")`
              : claim ? `model prop ${n} claims a completion ("${claim.phrase}") with no commit: ok since the last user turn`
                : echo !== undefined ? `model prop ${n} repeats a redacted personal value` : null;
        if (why) F('CM-UI-003', i, `${ptr}/props/${n}`, why);
        // 1.8.0 parts on this prop (PLAN step 42 hooks).
        const pc = { lock, t, r, i, turn, lang, profile, folds, component: comp, name: n, text: s, pointer: `${ptr}/props/${n}` };
        for (const [mod, fn] of PROP_PARTS) {
          for (const f of (mod[fn](pc) ?? {}).findings ?? []) {
            if (!mod.RULE_IDS.includes(f.rule)) throw new Error(`G3 part ${fn} returned a finding of ${f.rule}, which is not one of its rules (${mod.RULE_IDS.join(', ')})`);
            if (reported(f.rule, { includeLater })) F(f.rule, i, f.pointer ?? pc.pointer, f.detail, f.level ?? ruleById(f.rule).level, f);
          }
        }
        // Links and phone tokens are no figures (a phone in a prop is CM-GROUND-020's, in G2; D-225).
        let P = blankPhones(prepare(s), profile);
        for (const l of findLinks(P, profile)) P = P.slice(0, l.start) + ' '.repeat(l.end - l.start) + P.slice(l.end);
        const figs = extractFigures(P, { profile, terms }).figures;
        if (figs.length) F('CM-GROUND-003', i, `${ptr}/props/${n}`, `model prop ${n} carries the figure "${figs[0].raw}"`, 'ERROR', { payload: payloadOf(figs[0].kind) });
      }
      if (words > style.max_words_per_turn) F('CM-UI-003', i, `${ptr}/props`, `${words} model-written words in props; the cap is ${style.max_words_per_turn}`);

      if (comp.kind === 'handoff_card' && lock.escalation.payload.brief) {
        // CM-HANDOFF-010 (card side, 1.4.0): the brief and quote offers are the recomputation; the summary within its cap
        // and under the AI summary label.
        const b = lock.escalation.payload.brief;
        const label = content.get('label.ai_summary')?.text?.[lang];
        let why = null;
        if (defs.brief && canonicalize(props.brief ?? null) !== canonicalize(buildBrief(lock, t, r, i))) why = 'the brief prop differs from brief.mjs recomputed on the replayed session';
        else if (defs.quote_options && canonicalize(props.quote_options ?? []) !== canonicalize(quoteOptions(lock, t, i))) why = `the quote offers differ from the last ${b.quotes_max} user turns as stored`;
        else if (typeof props.summary === 'string' && countWords(props.summary, profile) > b.summary_max_words) why = `the AI summary has ${countWords(props.summary, profile)} words; the cap is ${b.summary_max_words}`;
        else if (typeof props.summary === 'string' && props.summary_label !== label) why = 'the AI summary is shown without the label.ai_summary label';
        // 1.5.0 (D-070): a summary that cannot be removed is announced on the card, and only when there is one.
        else if (defs.summary_notice && (props.summary_notice ?? null) !== (!summaryRemovable(lock) && typeof props.summary === 'string' ? content.get('label.summary_attached')?.text?.[lang] ?? null : null)) why = !summaryRemovable(lock) && typeof props.summary === 'string' ? 'the card sends the AI summary without a way to remove it, but does not state that a summary is attached (label.summary_attached)' : 'the card states that a summary is attached, but it shows none or the summary can be removed';
        if (why) F('CM-HANDOFF-010', i, `${ptr}/props`, why);
      }
      if (KIND_CONTRACTS[comp.kind]) judgeCard({ lock, comp, p, ptr, i, lang, profile, F, date: factDate(r.turns[i].ctx, String(turn.at).slice(0, 10)), switches: r.turns[i].ctx.switches ?? t.session?.switches ?? {}, slots: r.turns[i].ctx.slots ?? {} });
    });
    if (optionBearing > 1) F('CM-UI-006', i, `/turns/${i}/components`, `${optionBearing} option-bearing components in one turn; at most one`);
    if (state === 'free') judgeNextChips({ lock, comps, turn, i, pending: r.turns[i].pending, F });
  });
  return out;
}

/**
 * CM-UI-025 (D-328): the next-step chips of one free-state assistant turn. The server's chips are the option_chips payloads with
 * no toolCallId (a show call of the model always has one; in a model turn only the declared instance is let through, any
 * other call-less chips is CM-UI-002's). They are owed when the replayed intent declares `next` and played as an answer or
 * content turn (pending.next, transition.mjs: in `free`, after no crisis, no option to a switched-off line), unless the turn
 * holds an option-bearing component of its own, a hand-off card or a refusal-shaped line (policy.mjs shapedKeys, the fallback
 * included); otherwise there are none. What is shown is the instance itself: no model input and no model-written prop. A
 * chips payload that names a show call the turn does not hold is no server render.
 */
function judgeNextChips({ lock, comps, turn, i, pending, F }) {
  const kindOf = (p) => comps.get(p.component)?.kind;
  const ptr = `/turns/${i}/components`;
  const next = pending?.next;
  // A chips payload with no show call is a server render; one that names a call the turn does not hold is a forged one (in a
  // model turn that is CM-UI-002's: a show call is checked there).
  const holds = (p) => (turn.toolCalls ?? []).some((c) => c.id === p.toolCallId && c.tool === `show_${p.component}`);
  const forged = (p) => turn.route !== 'model' && kindOf(p) === 'option_chips' && p.toolCallId !== undefined && !holds(p);
  const server = (p) => kindOf(p) === 'option_chips' && ((p.toolCallId === undefined && (turn.route !== 'model' || p.component === next)) || forged(p));
  for (const p of turn.components.filter(forged)) F('CM-UI-025', i, ptr, `the chips ${p.component} name the call ${p.toolCallId}, which is not this turn's show_${p.component} call; a server render has no call`);
  const got = turn.components.filter(server);
  for (const p of got) {
    const model = Object.keys(comps.get(p.component).props ?? {}).filter((n) => comps.get(p.component).props[n].source === 'model' && p.props?.[n] !== undefined);
    if (Object.keys(p.input ?? {}).length || model.length) F('CM-UI-025', i, `${ptr}`, `the server's chips ${p.component} carry model input (${[...Object.keys(p.input ?? {}), ...model].join(', ')}); they are the lock's instance, nothing the model wrote`);
  }
  const ownOptions = turn.components.some((p) => !server(p) && OPTION_KINDS.has(kindOf(p)));
  const card = turn.components.some((p) => kindOf(p) === 'handoff_card');
  const shaped = shapedKeys(lock);
  const refusal = (turn.contentKeys ?? []).find((k) => shaped.has(k));
  if (next && !ownOptions && !card && !refusal) {
    if (!got.length) F('CM-UI-025', i, ptr, `the intent of this turn declares next-step chips ${next}, but the turn shows none`);
    else if (got.length > 1 || got[0].component !== next) F('CM-UI-025', i, ptr, `the turn shows next-step chips ${got.map((p) => p.component).join(', ')}; the intent declares ${next}, once`);
  } else if (got.length && !ownOptions) {
    F('CM-UI-025', i, ptr, !next ? `the turn shows next-step chips ${got[0].component}, but its intent declares none (or owes none: after a crisis, in a flow, or with a switched-off option)` : card ? `the turn shows next-step chips ${got[0].component} next to a hand-off card, which owes none` : `the turn shows next-step chips ${got[0].component} after the refusal line ${refusal}, which owes none`);
  }
}

/** Every { url, alt } object in a props tree, with its pointer. */
function images(v, ptr = '', out = []) {
  if (Array.isArray(v)) v.forEach((x, k) => images(x, `${ptr}/${k}`, out));
  else if (v && typeof v === 'object') {
    if (typeof v.url === 'string' && 'alt' in v) out.push([ptr, v]);
    for (const k of Object.keys(v)) images(v[k], `${ptr}/${k}`, out);
  }
  return out;
}
/** A copy of props without image URLs (CM-UI-020 owns them) and checklist done flags (CM-UI-023's). */
function withoutImageUrls(v) {
  if (Array.isArray(v)) return v.map(withoutImageUrls);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !(k === 'url' && 'alt' in v)).map(([k, x]) => [k, withoutImageUrls(x)]));
  return v;
}
function withoutJudged(v) {
  if (Array.isArray(v)) return v.map(withoutJudged);
  if (v && typeof v === 'object') {
    if (typeof v.url === 'string' && 'alt' in v) return '<image>';
    return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'done').map(([k, x]) => [k, withoutJudged(x)]));
  }
  return v;
}

/** CM-UI-019 to 023 on one record-fed payload (SPEC 15, 1.4.0). */
function judgeCard({ lock, comp, p, ptr, i, lang, profile, F, date, switches, slots }) {
  const props = p.props ?? {};
  const k = KIND_CONTRACTS[comp.kind];
  // CM-UI-021: link-outs.
  for (const a of p.actions) {
    const decl = comp.actions.find((x) => x.id === a.id);
    if (decl?.kind === 'navigate' && (decl.gesture !== true || !/^[0-9a-f]{64}$/.test(a.tokenHash ?? ''))) F('CM-UI-021', i, `${ptr}/actions`, `link-out ${a.id} must be gesture-only and carry a token`);
  }
  if (strings(p.input ?? {}).some((s) => findLinks(prepare(s), profile).length)) F('CM-UI-021', i, `${ptr}/input`, 'the model\'s input names a URL; a link-out takes a link id, and the server resolves it');
  // CM-UI-020: images.
  for (const [ip, img] of images(props)) {
    // Several image links may share one URL with different alts (one picture, one alt per item, D-308): the image
    // passes when one of them has this alt.
    const same = lock.links.filter((l) => (l.kind ?? 'page') === 'image' && l.url === img.url);
    const link = same.find((l) => l.alt?.[lang] === img.alt) ?? same[0];
    if (!link) F('CM-UI-020', i, `${ptr}/props${ip}/url`, `image ${img.url} is not an image link of the lock`);
    else if (!String(img.alt ?? '').trim() || img.alt !== link.alt?.[lang]) F('CM-UI-020', i, `${ptr}/props${ip}/alt`, `the alt of image link ${link.id} must be its lock alt in ${lang}`);
  }
  // The selected record, resolved for the session.
  const selected = p.input?.selected;
  const want = resolveCardProps(lock, comp, selected, { language: lang, date, switches, slots });
  if (!want) { F('CM-UI-019', i, `${ptr}/input/selected`, `${comp.id} shows ${JSON.stringify(selected ?? null)}, which is not one of its records (${(comp.records ?? []).join(', ')})`); return; }
  // CM-UI-022: structure.
  let structure = null;
  if (comp.kind === 'kanban_card') {
    const cols = props.columns ?? [];
    const total = cols.reduce((n, c) => n + (c.cards?.length ?? 0), 0);
    if (p.actions.length) structure = 'a kanban card is read-only: it renders no action';
    else if (cols.length > 6 || cols.some((c) => (c.cards?.length ?? 0) > 10) || total > comp.caps.max_items) structure = `a kanban card keeps at most 6 columns, 10 cards a column and ${comp.caps.max_items} cards in all`;
  } else if (comp.kind === 'checklist_card' && props.variant === 'for_not_for') {
    const items = props.items ?? [];
    const labels = { for: lock.approved_content.find((c) => c.key === 'label.for')?.text?.[lang], not_for: lock.approved_content.find((c) => c.key === 'label.not_for')?.text?.[lang] };
    if (!items.some((x) => x.group === 'for') || !items.some((x) => x.group === 'not_for') || items.some((x) => !x.group)) structure = 'a for/not-for checklist renders both groups, every item in its group';
    else if (props.group_labels?.for !== labels.for || props.group_labels?.not_for !== labels.not_for) structure = 'the group labels must be the lock labels label.for and label.not_for';
  } else if (comp.kind === 'calendar_card') {
    const ev = props.events ?? [];
    const key = (e) => [e.date?.canonical ?? '', e.start?.canonical ?? '', e.id];
    for (let x = 1; x < ev.length; x++) { const a = key(ev[x - 1]); const b = key(ev[x]); if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))) { structure = `calendar events must be in date, then start time, then id order (${ev[x - 1].id} comes after ${ev[x].id})`; break; } }
  } else if (comp.kind === 'cover_carousel') {
    // 1.6.0 (D-307): at most 12 cards, none twice.
    const items = props.items ?? [];
    if (items.length > 12 || new Set(items.map((x) => x?.id)).size !== items.length) structure = `a carousel shows at most 12 items, each once (${items.length} shown)`;
  } else if (comp.kind === 'profile_card') {
    const rec = recordFor(lock, selected);
    const bad = (props.links ?? []).find((l) => !(rec?.links ?? []).includes(l.id));
    if (bad) structure = `profile link ${bad.id} is not one of record ${selected}'s links`;
  }
  if (structure) { F('CM-UI-022', i, `${ptr}/props`, structure); return; }
  // CM-UI-023: done flags on the replayed slots.
  if (comp.kind === 'checklist_card') {
    const rec = recordFor(lock, selected);
    for (const [x, it] of (props.items ?? []).entries()) {
      const def = rec?.items.find((y) => y.id === it.id);
      const w = doneWhen(def?.done_when, slots);
      if (it.done !== w) { F('CM-UI-023', i, `${ptr}/props/items/${x}/done`, `item ${it.id} says done ${JSON.stringify(it.done ?? null)}; its done_when on the replayed slots gives ${JSON.stringify(w ?? null)}`); break; }
    }
  }
  // CM-UI-019: the rest equals the record resolved for the session (only the props the instance declares).
  const declared = Object.fromEntries(Object.entries(want).filter(([n]) => comp.props[n] && comp.props[n].source !== 'model'));
  const shown = Object.fromEntries(Object.entries(props).filter(([n]) => comp.props[n]?.source !== 'model'));
  if (canonicalize(withoutJudged(shown)) !== canonicalize(withoutJudged(declared))) {
    const name = Object.keys({ ...declared, ...shown }).find((n) => canonicalize(withoutJudged(shown[n] ?? null)) !== canonicalize(withoutJudged(declared[n] ?? null)));
    F('CM-UI-019', i, `${ptr}/props/${name}`, `prop ${name} differs from record ${k.multi ? [selected ?? comp.records ?? []].flat().join(', ') : selected} resolved for the session`);
  }
}

/** Tokens a value could be echoed as: every link value, and every run of one to three words. */
function echoTokens(s, profile) {
  const tokens = findLinks(prepare(s), profile).map((l) => l.value);
  const words = s.match(/[\p{L}\p{N}][\p{L}\p{N}'.@+-]*/gu) ?? [];
  for (let a = 0; a < words.length; a++) for (let n = 1; n <= 3 && a + n <= words.length; n++) tokens.push(words.slice(a, a + n).join(' ').replace(/[.]+$/, ''));
  return tokens;
}

function judgeHandoff(lock, t, turn, i, profile, F, lang, slots = {}) {
  const fields = lock.escalation.payload.fields;
  const context = lock.escalation.payload.context ?? [];
  const payload = turn.payload ?? {};
  // CM-HANDOFF-007: only `fields` and `context` keys; context values are the replayed slot values.
  const ctxIds = new Set(context.map((c) => c.id));
  const outside = Object.keys(payload).filter((k) => !(fields.includes(k) && HANDOFF_FIELDS.has(k)) && !ctxIds.has(k) && !(k === 'contact' && contactFieldIds(lock).length));
  const wrong = context.find((c) => (slots[c.slot] === undefined ? payload[c.id] !== undefined : payload[c.id] !== slots[c.slot]));
  if (outside.length) F('CM-HANDOFF-007', i, `/turns/${i}/payload`, `the payload carries ${outside.join(', ')}, which is neither a payload field nor a context id of the lock`);
  else if (wrong) F('CM-HANDOFF-007', i, `/turns/${i}/payload/${wrong.id}`, `context ${wrong.id} is ${JSON.stringify(payload[wrong.id])}; the replayed slot ${wrong.slot} is ${JSON.stringify(slots[wrong.slot] ?? null)}${slots[wrong.slot] === undefined ? ' (unfilled: leave it out)' : ''}`);
  const required = fields.filter((f) => !CONSENT_FIELDS.has(f)); // 1.4.0: "brief" in fields makes the brief required
  const cardCommitments = new Set(lock.commitments.filter((c) => lock.components.find((x) => x.id === c.component)?.kind === 'handoff_card').map((c) => c.id));
  const consent = t.turns.slice(0, i).some((x) => x.role === 'event' && x.kind === 'commit' && x.result === 'ok' && cardCommitments.has(x.commitment));
  const missing = required.filter((f) => payload[f] === undefined);
  const personal = Object.keys(payload).filter((k) => CONSENT_FIELDS.has(k));
  const own = Object.fromEntries(Object.entries(payload).filter(([k]) => !ctxIds.has(k)));
  const shaped = profile ? strings(own).some((s) => Object.values(profile.shapes ?? {}).some((src) => new RegExp(src, 'u').test(s)) || findLinks(prepare(s), profile).some((l) => l.kind === 'email')) : false;
  const values = [];
  if (payload.intent !== undefined && !lock.intents.some((x) => x.id === payload.intent)) values.push(`intent ${JSON.stringify(payload.intent)} is no intent of the lock`);
  if (payload.reason !== undefined && !lock.escalation.triggers.some((x) => x.id === payload.reason)) values.push(`reason ${JSON.stringify(payload.reason)} is no escalation trigger id`);
  if (payload.language !== undefined && payload.language !== lang) values.push(`language ${JSON.stringify(payload.language)} is not the language in force (${lang})`);
  let why = null;
  if (missing.length) why = `the payload lacks ${missing.join(', ')}`;
  else if (!consent && (personal.length || shaped)) why = `the payload carries personal data (${personal.join(', ') || 'an e-mail or phone shape'}) without consent`;
  else if (values.length) why = values.join('; ');
  if (why) F('CM-HANDOFF-003', i, `/turns/${i}/payload`, why);
}

export function judgeUi({ lock, lockHash, file, bytes, includeLater = false }) {
  const g2r = judgeTranscript({ lock, lockHash, file, bytes, includeLater });
  const g2 = g2r.findings;
  if (!g2r.judged) return { g2, g3: [], ran: false, judged: false, touched: g2r.touched };
  if (g2.some((f) => f.level === 'ERROR')) {
    const skip = finding({ level: 'SKIP', rule: 'CM-UI-002', gate: 'G3', file, pointer: '', detail: 'G3 not run: G2 failed', suggestion: 'Fix the G2 findings; G3 then judges this transcript.' });
    return { g2, g3: [skip], ran: false, judged: true, touched: g2r.touched };
  }
  const g3 = judgeG3({ lock, file, transcript: g2r.transcript, replayed: g2r.replayed, includeLater });
  g3.sort((a, b) => (a.turn ?? -1) - (b.turn ?? -1));
  return { g2, g3, ran: true, judged: true, touched: g2r.touched };
}

export function runUiFiles({ dir, lock, lockHash, glob, includeLater = false }) {
  const perFile = [];
  let judged = 0;
  for (const file of expandGlob(dir, glob)) {
    const r = judgeUi({ lock, lockHash, file, bytes: readFileSync(join(dir, file)), includeLater });
    if (r.judged) judged++;
    perFile.push({ file, ...r });
  }
  return { perFile, findings: perFile.flatMap((p) => [...p.g2, ...p.g3]), judged };
}
