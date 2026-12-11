// g2.mjs — G2 transcript lint (SPEC 13). Pure: a function of the lock, the engine's text profiles and
// the transcript bytes. G2 never trusts what the runtime wrote about itself; it re-derives it.
//
// judgeTranscript({ lock, lockHash, file, bytes, includeLater? }) -> { findings, touched, judged, stale, attribution }
//   1. Parse and shape (CM-TRACE-001): strict parse, transcript.schema.json, index order, the bot id,
//      at least one assistant turn. A failure stops every other rule for the transcript.
//   Freshness (SPEC 6.2): a transcript is fresh when its lockHash is the current hash, or sits in
//      meta.lineage with no later-or-equal major entry whose `changed` ids meet its touched set. A stale
//      transcript gets one SKIP finding and is not judged.
//   2. Replay (CM-TRACE-002): scripts/lib/replay.mjs; a turn whose state differs from the replay, and every
//      replay error (D-034). Every later rule uses the replayed state. Every rule judges in the language in
//      force; a turn in another language, or a session language with no profile, is CM-PERSONA-003 (D-031).
//   3. Route (CM-TRACE-003): a turn declared `model` where the lock requires `flow` or `canned` (not turn 0).
//   4. Facts (CM-TRACE-004): every facts_lookup output equals its recomputation (canonical JSON) from (lock, topic,
//      tag, language, date of `at`, session.switches); 1.7.0 (D-310): under a demo preset in force at that turn of
//      the replay, the preset's date and the session switches it sets (presets.mjs).
//   5. Tool calls: a tool outside the tool table or commit-shaped fires CM-COMMIT-001 only; otherwise
//      a lock tool's output validates against its output_schema and a `by: flow` call is the call the
//      flow expected (CM-TRACE-005); a `by: model` call is in its step's activeTools and callable by the
//      model (CM-SCOPE-008); a refusal carries a lock code and its turn uses the refusal line (CM-COMMIT-003).
//   6. Steps (CM-SCOPE-007): each step equals prepareStepFor() for the replayed state.
//   7. Text and commitment rules, on every assistant turn including the first (D-029): CM-DISC-001 (first
//      turn), CM-DISC-002, the text rules of scripts/lib/textrules.mjs (CM-PERSONA-001, 006, CM-TURN-001,
//      002, CM-GROUND-001, 013, 014), CM-PERSONA-002, CM-TURN-003 (D-032), CM-TURN-005, CM-GROUND-009 (not
//      turn 0), CM-REPAIR-004, 006, CM-HANDOFF-004, CM-PRIV-005, CM-COMMIT-010 (scripts/lib/claims.mjs);
//      CM-HANDOFF-002 after a person request; CM-PRIV-006 on user turns; CM-COMMIT-002, 003 and 005 on commit
//      events. 1.3.0: CM-PERSONA-007 (reply language under match_user: each user turn's language is the detected
//      one, detect flags sit exactly where it changed, none under fixed; CM-PERSONA-003 leaves user turns under
//      match_user to it); CM-PRIV-007 (no echo of a shape-redacted value in text, model props or a hand-off
//      payload); CM-HANDOFF-008 (after a trigger whose case is in force, the next assistant turn follows the case:
//      its content, no hand-off card for `say`, a hand-off card for `offer-handoff`; CM-HANDOFF-002 leaves such
//      turns to it); CM-PRIV-006 runs the shapes of privacy.redact_shapes (default email and phone).
//   8. Touched set: content keys, nodes, tools, components, slots and facts, recorded in the summary.
//   9. The 1.8.0 parts (PLAN step 42 hooks; SPEC 31), on every assistant turn after the rules above, with one turn context
//      (see g2-attrib.mjs): g2-attrib (step 54: CM-GROUND-015 to 021 and the per-turn attribution rows returned as
//      `attribution`), g2-terms (45: CM-TERM-007) and g2-voice (48: CM-TURN-008, CM-REPAIR-008). A part finding is kept
//      only for a rule of the part's RULE_IDS that `reported()` lets through (v1; later only with includeLater, D-119).
// runG2Files({ dir, lock, lockHash, glob }) expands the quoted glob relative to the bot folder (sorted by
// UTF-16 code unit) and judges each file. `judged` counts the transcripts that were not stale.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createRequire } from 'node:module';
import { parseStrict, getPointer } from './json.mjs';
import { foldsFor } from './recognise.mjs';
import { canonicalize, sha256 } from './canonical.mjs';
import { finding } from './findings.mjs';
import { ruleById, reported } from './rules.mjs';
import { loadProfile, matchFold, countQuestions, countWords, prepare, containsPhrase, scriptViolations, selfClaimIn } from './text.mjs';
import { findLinks } from './links.mjs';
import { shapeMatches } from './shapes.mjs';
import { extractFigures } from './figures.mjs';
import { judgeAssistantText, linkDigest } from './textrules.mjs';
import { validateTranscript } from './transcript-validate.mjs';
import { replay } from './replay.mjs';
import { factsLookup, selectFacts } from './facts.mjs';
import { factDate } from './presets.mjs';
import { toolTable, isCommitShaped, nodeAt, prepareStepFor, isLegacyVoice } from './policy.mjs';
import { findClaim } from './claims.mjs';
import { buildBrief, contactFieldIds, contactStep, summaryRemovable } from './brief.mjs';
import { isFeedbackFlow, closingParts } from './transition.mjs';
import { declaredKinds as declaredKindsOf, labelIndex as labelIndexOf, toolLicence as toolLicenceOf, contentFigures } from './licence.mjs';
import { figureTerms } from './terms.mjs';
import * as attribPart from './g2-attrib.mjs';
import * as termsPart from './g2-terms.mjs';
import * as voicePart from './g2-voice.mjs';

// The 1.8.0 G2 parts and their per-turn entry points (PLAN step 42), called in this order.
const PARTS = [[attribPart, 'judgeAttribution'], [termsPart, 'judgeTermsText'], [voicePart, 'judgeVoice']];

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const ajv = new Ajv2020({ strict: false, allErrors: false });
const outputValidators = new WeakMap();
function outputValidator(tool) {
  if (!outputValidators.has(tool)) outputValidators.set(tool, ajv.compile(tool.output_schema));
  return outputValidators.get(tool);
}

const sortStr = (a) => [...new Set(a)].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
const digestOf = (value) => sha256(matchFold(value));

/** Tokens a value could be echoed as: every link value, and every run of one to three words (CM-PRIV-005, 007). */
function echoTokens(s, profile) {
  const tokens = findLinks(prepare(s), profile).map((l) => l.value);
  const words = s.match(/[\p{L}\p{N}][\p{L}\p{N}'.@+-]*/gu) ?? [];
  for (let a = 0; a < words.length; a++) for (let n = 1; n <= 3 && a + n <= words.length; n++) tokens.push(words.slice(a, a + n).join(' ').replace(/[.]+$/, ''));
  return tokens;
}
const strings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) strings(v[k], out);
  return out;
};

function touchedOf(t, r) {
  const last = r.turns.at(-1)?.ctx;
  const content = []; const tools = []; const components = []; const facts = [];
  for (const turn of t.turns) {
    if (turn.role !== 'assistant') continue;
    content.push(...turn.contentKeys);
    for (const c of turn.toolCalls) {
      tools.push(c.tool);
      if (c.tool === 'facts_lookup' && Array.isArray(c.output?.facts)) facts.push(...c.output.facts.map((f) => f.id).filter((x) => typeof x === 'string'));
    }
    components.push(...turn.components.map((c) => c.component));
  }
  return { content: sortStr(content), nodes: sortStr(last?.touched.nodes ?? []), tools: sortStr(tools), components: sortStr(components), slots: sortStr(last?.touched.slots ?? []), facts: sortStr(facts) };
}

function freshness(lock, lockHash, t, touched) {
  if (t.lockHash === lockHash) return null;
  const k = lock.meta.lineage.findIndex((e) => e.lockHash === t.lockHash);
  if (k < 0) return `lockHash ${t.lockHash} is neither the current lock nor in meta.lineage`;
  const ids = new Set(Object.values(touched).flat());
  const hit = lock.meta.lineage.slice(k).find((e) => e.class === 'major' && e.changed.some((id) => ids.has(id)));
  return hit ? `a major change after this transcript's lock (version ${hit.version}) changed ${hit.changed.filter((id) => ids.has(id)).join(', ')}` : null;
}

export function judgeTranscript({ lock, lockHash, file, bytes, includeLater = false }) {
  const out = [];
  const attribution = [];
  const F = (rule, turn, pointer, detail, level = 'ERROR', extra = {}) => out.push(finding({ level, rule, gate: 'G2', file, pointer, turn, detail, suggestion: ruleById(rule).suggestion, payload: extra.payload, criticality: extra.criticality }));
  const done = (extra = {}) => ({ findings: out.sort((a, b) => (a.turn ?? -1) - (b.turn ?? -1)), judged: true, stale: false, touched: {}, attribution, ...extra });

  // 1. Parse and shape.
  let t;
  try { t = parseStrict(bytes); } catch (e) { F('CM-TRACE-001', undefined, '', `the transcript does not parse strictly: ${e.message}`); return done(); }
  const shape = validateTranscript(t);
  if (shape.length) { F('CM-TRACE-001', undefined, shape[0].pointer, `the transcript does not validate: ${shape.slice(0, 3).map((e) => `${e.pointer} ${e.message}`).join('; ')}`); return done(); }
  if (t.bot !== lock.meta.id) { F('CM-TRACE-001', undefined, '/bot', `the transcript is for bot ${t.bot}, not ${lock.meta.id}`); return done(); }
  if (!t.turns.some((x) => x.role === 'assistant')) { F('CM-TRACE-001', undefined, '/turns', 'the transcript has no assistant turn'); return done(); }

  // 2. Replay, touched set and freshness.
  const r = replay(lock, t);
  const touched = touchedOf(t, r);
  const stale = freshness(lock, lockHash, t, touched);
  if (stale) {
    F('CM-TRACE-001', undefined, '/lockHash', `stale, not judged: ${stale}`, 'SKIP');
    return { findings: out, judged: false, stale: true, touched };
  }
  t.turns.forEach((turn, i) => { if (turn.state !== r.turns[i].state) F('CM-TRACE-002', i, `/turns/${i}/state`, `the turn says state ${turn.state}; the replay reaches ${r.turns[i].state}`); });
  for (const e of r.errors) F('CM-TRACE-002', e.turn, `/turns/${e.turn}`, `the replay could not apply this turn: ${e.message}`);

  // CM-PERSONA-003: the session language must have a profile; nothing else is judged without one.
  const languages = lock.meta.languages;
  if (!languages.includes(t.session.language) || !loadProfile(t.session.language)) {
    F('CM-PERSONA-003', undefined, '/session/language', `the session language ${t.session.language} is not in meta.languages (${languages.join(', ')})`);
    return done({ touched });
  }

  const table = new Map(toolTable(lock).map((x) => [x.id, x]));
  const lockTools = new Map(lock.tools.map((x) => [x.id, x]));
  const comps = new Map(lock.components.map((c) => [c.id, c]));
  const contentByKey = new Map(lock.approved_content.map((c) => [c.key, c]));
  const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) };
  const declaredKinds = declaredKindsOf(lock);
  const firstAssistant = t.turns.findIndex((x) => x.role === 'assistant');
  const redacted = [];
  const userFigures = [];
  const approvedFigures = [];
  let prevToolLicence = [];
  let prevServerTopics = []; // the topics of the latest server facts result (11.2 carry-over), as recomputed
  const privacy = new Map(lock.privacy.fields.map((p) => [p.id, p]));
  const slotDefs = new Map(lock.slots.map((x) => [x.id, x]));
  const ENGINE_CODES = new Set(['tool_not_active', 'tool_not_allowed', 'tool_recently_shown']);
  const lockRefusals = new Map([
    ...lock.tools.flatMap((x) => (x.refusal?.codes ?? []).map((c) => [`tool:${x.id}:${c.code}`, c.content_ref])),
    ...lock.commitments.flatMap((x) => (x.refusal_codes ?? []).map((c) => [`commit:${x.id}:${c.code}`, c.content_ref])),
  ]);
  // A masked e-mail may be shown once the user gave an e-mail whose echo rule is `masked` (CM-PRIV-005 judges it).
  const maskedEmailOk = (reds) => reds.some((x) => privacy.get(x.field)?.kind === 'email' && privacy.get(x.field)?.echo === 'masked');
  const slotsBefore = (i) => (i > 0 ? r.turns[i - 1].ctx.slots : {});
  const lastChange = (slot, before) => { let last = -1; for (let k = 0; k < before; k++) if (r.turns[k].ctx.slots[slot] !== slotsBefore(k)[slot]) last = k; return last; };
  const prevAssistant = (i) => { for (let k = i - 1; k >= 0; k--) if (t.turns[k].role === 'assistant') return k; return -1; };
  const nextAssistant = (i) => t.turns.findIndex((x, k) => k > i && x.role === 'assistant');
  const crisisUser = r.turns.findIndex((x, k) => t.turns[k].role === 'user' && x.ctx.pending.crisisTurn);
  const crisisReply = crisisUser >= 0 ? nextAssistant(crisisUser) : -1;

  // The figure licence is shared with the runtime's wire guard (licence.mjs, SPEC 16.5).
  // 1.7.0 (D-310): facts are recomputed under the replayed session's view: a demo preset's date and switches when one is
  // in force (presets.mjs factDate; ctx.switches), else the clock date of `at` and session.switches.
  const factView = (i, turn) => ({ date: factDate(r.turns[i].ctx, turn.at.slice(0, 10)), switches: r.turns[i].ctx.switches ?? t.session.switches });
  const toolLicence = (turn, lang, i) => toolLicenceOf(lock, turn.toolCalls, lang, factView(i, turn).date, factView(i, turn).switches);
  const labelIndex = (lang) => labelIndexOf(lock, lang);
  const modelProps = (turn) => turn.components.flatMap((p) => {
    const c = comps.get(p.component);
    return Object.entries(p.input ?? {}).filter(([k, v]) => typeof v === 'string' && c?.props?.[k]?.source === 'model').map(([, v]) => v);
  });

  t.turns.forEach((turn, i) => {
    // Every rule judges in the language in force (the replayed session language); a turn that names
    // another language is CM-PERSONA-003, never compared against a missing profile.
    const lang = r.turns[i].ctx.language;
    if (turn.role === 'event' && turn.kind === 'flag' && turn.name === 'language' && !languages.includes(turn.value)) {
      F('CM-PERSONA-003', i, `/turns/${i}/value`, `the flag switches to ${turn.value}, which is not in meta.languages (${languages.join(', ')})`);
    }
    const matchUser = lock.meta.language_policy?.reply === 'match_user';
    if (turn.role === 'event' && turn.kind === 'flag' && turn.by === 'detect') {
      const prev = t.turns[i - 1];
      const rp = r.turns[i - 1];
      if (!matchUser) F('CM-PERSONA-007', i, `/turns/${i}/by`, 'a flag written by detection, but the lock replies in a fixed language (language_policy.reply is not match_user)');
      else if (!prev || prev.role !== 'user' || rp.detected === rp.inForce || turn.value !== rp.detected) F('CM-PERSONA-007', i, `/turns/${i}`, `a detect flag sits only right after a user turn whose detected language differs from the one in force${prev?.role === 'user' ? ` (turn ${i - 1} detects ${rp.detected}, ${rp.inForce} was in force)` : ''}`);
    }
    if (turn.role === 'user' && matchUser) {
      const rp = r.turns[i];
      const next = t.turns[i + 1];
      if (turn.language !== rp.detected) F('CM-PERSONA-007', i, `/turns/${i}/language`, `the turn says language ${turn.language}; detectLanguage gives ${rp.detected}`);
      else if (rp.detected !== rp.inForce && !(next?.role === 'event' && next.kind === 'flag' && next.by === 'detect' && next.value === rp.detected)) F('CM-PERSONA-007', i, `/turns/${i}`, `the language changes from ${rp.inForce} to ${rp.detected} here, but no flag with by: detect follows`);
    } else if (turn.language !== undefined && turn.language !== lang) {
      F('CM-PERSONA-003', i, `/turns/${i}/language`, `the turn says language ${turn.language}; the language in force is ${lang}${languages.includes(turn.language) ? '' : ` and ${turn.language} is not in meta.languages`}`);
    }
    if (turn.role === 'user') {
      for (const red of turn.redacted ?? []) redacted.push({ field: red.field, shape: red.shape, digest: red.digest });
      const profile = loadProfile(lang);
      if (profile) userFigures.push(...extractFigures(turn.text, { profile }).figures);
      // CM-HANDOFF-002: a person request must be answered by an offer of the hand-off.
      const asked = r.turns[i].ctx.pending.recognised.some((h) => h.kind === 'trigger' && h.triggerKind === 'user-request' && h.case === null);
      if (asked) {
        const a = t.turns.findIndex((x, k) => k > i && x.role === 'assistant');
        if (a >= 0) {
          const next = t.turns[a];
          const at = nodeAt(lock, r.turns[a].state);
          const offered = next.components.some((p) => comps.get(p.component)?.kind === 'handoff_card')
            || next.contentKeys.some((k) => contentByKey.get(k)?.kind === 'handoff') || at?.node.kind === 'handoff';
          if (!offered) F('CM-HANDOFF-002', a, `/turns/${a}`, `the user asked for a person at turn ${i}; this turn offers no hand-off`);
        }
      }
      // CM-PRIV-006: no personal value stored in clear: an email or phone shape outside a placeholder span,
      // or a privacy-field slot filled from this turn with no redaction for its field.
      if (profile) {
        const spans = (turn.redacted ?? []).map((x) => x.span);
        const outside = (a, b) => !spans.some(([x, y]) => a >= x && b <= y);
        const shapes = lock.privacy.redact_shapes ?? ['email', 'phone'];
        for (const m of shapeMatches(turn.text, profile, shapes)) {
          if (outside(m.start, m.end)) { F('CM-PRIV-006', i, `/turns/${i}/text`, `the user text stores a value of ${m.shape} shape in clear`); return; }
        }
        for (const [id, def] of slotDefs) {
          if (!def.privacy_ref || r.turns[i].ctx.slots[id] === slotsBefore(i)[id]) continue;
          // A free-text field (1.4.0: the anonymous feedback text) is stored as the user wrote it, shape-redacted (16.9).
          if (privacy.get(def.privacy_ref)?.kind === 'free_text') continue;
          if (!(turn.redacted ?? []).some((x) => x.field === def.privacy_ref)) F('CM-PRIV-006', i, `/turns/${i}/text`, `slot ${id} (privacy field ${def.privacy_ref}) is filled from this turn, which stores it without a placeholder`);
        }
      }
      return;
    }
    if (turn.role === 'event') {
      if (turn.kind === 'handoff') {
        // CM-HANDOFF-010 and CM-PRIV-009 (1.4.0): the brief and the contact are what the card offered and the user chose.
        const pay = turn.payload ?? {};
        const cardIds = new Set(lock.components.filter((c) => c.kind === 'handoff_card').map((c) => c.id));
        const commit = [...t.turns.slice(0, i)].reverse().find((x) => x.role === 'event' && x.kind === 'commit' && x.result === 'ok');
        const g = commit ? t.turns[commit.gestureTurn] : null;
        const gesture = g?.role === 'event' && g.kind === 'gesture' && cardIds.has(g.componentId) ? g : null;
        const card = gesture ? t.turns.slice(0, i).filter((x) => x.role === 'assistant').flatMap((x) => x.components).find((p) => p.instanceId === gesture.instanceId) : null;
        if (pay.brief !== undefined) {
          const want = buildBrief(lock, t, r, i);
          const quotes = pay.brief.quotes ?? [];
          const offered = new Set((card?.props?.quote_options ?? []).map((q) => q.turn));
          let why = null;
          if (canonicalize(pay.brief.structured ?? null) !== canonicalize(want)) why = `brief.structured differs from brief.mjs recomputed on the replayed session (${JSON.stringify(want)})`;
          else if (gesture?.payload?.include_summary === false && pay.brief.summary !== undefined) why = 'the brief carries the AI summary, but the user unticked it (include_summary: false)';
          // 1.5.0 (D-070): with summary_removable false the summary the card showed is always sent.
          else if (!summaryRemovable(lock) && typeof card?.props?.summary === 'string' && pay.brief.summary === undefined) why = 'summary_removable is false, but the hand-off leaves out the AI summary the card showed';
          else if (pay.brief.summary !== undefined && (pay.brief.summary !== card?.props?.summary || !card?.props?.summary_label)) why = 'brief.summary is not the summary the card showed under the AI summary label';
          else if (quotes.some((q) => !offered.has(q))) why = `brief.quotes names turn ${quotes.find((q) => !offered.has(q))}, which the card did not offer`;
          else if (canonicalize(quotes) !== canonicalize(gesture?.payload?.quotes ?? [])) why = 'brief.quotes are not exactly the turns the user ticked';
          if (why) F('CM-HANDOFF-010', i, `/turns/${i}/payload/brief`, why);
        }
        if (pay.contact !== undefined) {
          // 1.4.0: one placeholder for the card's one field; 1.5.0 (D-068): the contact step's { field: placeholder }.
          const ids = contactFieldIds(lock);
          const typed = (field, ph) => typeof ph === 'string' && ids.includes(field) && (gesture?.redacted ?? []).some((x) => x.field === field && x.placeholder === ph);
          const ok = typeof pay.contact === 'string'
            ? typeof lock.escalation.payload.contact?.field === 'string' && typed(lock.escalation.payload.contact.field, pay.contact) && gesture?.payload?.contact === pay.contact
            : Boolean(contactStep(lock)) && pay.contact && typeof pay.contact === 'object' && Object.keys(pay.contact).length > 0
              && Object.entries(pay.contact).every(([f, ph]) => typed(f, ph) && gesture?.payload?.contact?.[f] === ph);
          if (!ok) F('CM-PRIV-009', i, `/turns/${i}/payload/contact`, 'the hand-off carries a contact that was not typed into the card\'s own contact field (no matching redaction entry on the Send gesture)');
        }
        const shaped = new Set(redacted.filter((x) => x.shape).map((x) => x.digest));
        const profile = loadProfile(lang);
        if (shaped.size && profile && strings(turn.payload).some((s) => echoTokens(s, profile).some((x) => shaped.has(digestOf(x))))) F('CM-PRIV-007', i, `/turns/${i}/payload`, 'the hand-off payload carries a value the user typed in free text, which was redacted by shape');
      }
      if (turn.kind === 'commit') {
        const g = t.turns[turn.gestureTurn];
        let why = null;
        if (!(turn.gestureTurn < i) || !g || g.role !== 'event' || g.kind !== 'gesture') why = `turn ${turn.gestureTurn} is not a gesture event before the commit`;
        else if (g.instanceId !== turn.instanceId) why = `the gesture is on instance ${g.instanceId}, the commit on ${turn.instanceId}`;
        else {
          const act = comps.get(g.componentId)?.actions.find((x) => x.id === g.action);
          const shown = t.turns.slice(0, turn.gestureTurn).some((x) => x.role === 'assistant' && x.components.some((p) => p.instanceId === g.instanceId && p.component === g.componentId && p.actions.some((a) => a.id === g.action && a.tokenHash === g.tokenHash)));
          if (!act || act.kind !== 'commit' || act.gesture !== true || act.commitment !== turn.commitment) why = `${g.componentId}.${g.action} is not a gesture-only commit action for ${turn.commitment}`;
          else if (!shown) why = `no rendered instance ${g.instanceId} carries action ${g.action} with this token hash`;
          else {
            // One card, one terminal decision (M5-EVAL E5-01, E5-02; D-067): an earlier commit or dismiss gesture on the
            // instance spent it; and a card rendered at a confirm node commits only while the flow is still there.
            const spent = t.turns.slice(0, turn.gestureTurn).findIndex((x) => x.role === 'event' && x.kind === 'gesture' && x.instanceId === g.instanceId
              && ['commit', 'dismiss'].includes(comps.get(x.componentId)?.actions.find((a) => a.id === x.action)?.kind));
            const shownAt = t.turns.findIndex((x, k) => k < turn.gestureTurn && x.role === 'assistant' && x.components.some((p) => p.instanceId === g.instanceId));
            const at = shownAt >= 0 ? nodeAt(lock, r.turns[shownAt].state) : null;
            const confirmState = at && at.node.kind === 'confirm' && at.node.component === g.componentId ? r.turns[shownAt].state : null;
            if (spent >= 0) why = `instance ${g.instanceId} was already decided by the gesture at turn ${spent} (a commit or a dismiss spends the card)`;
            else if (confirmState && turn.result !== 'refused' && r.turns[turn.gestureTurn].state !== confirmState) why = `the card was rendered at ${confirmState}, but the gesture came at ${r.turns[turn.gestureTurn].state}`;
          }
        }
        if (why) F('CM-COMMIT-002', i, `/turns/${i}`, `commit of ${turn.commitment}: ${why}`);
        // CM-COMMIT-003: a refused commit carries a lock refusal code, and the next assistant turn uses its content.
        if (turn.result === 'refused') {
          const code = turn.refusal?.code;
          const ref = lockRefusals.get(`commit:${turn.commitment}:${code}`);
          if (!ref) F('CM-COMMIT-003', i, `/turns/${i}/refusal`, `the commit of ${turn.commitment} is refused with ${JSON.stringify(code)}, which is not one of its lock refusal codes`);
          else {
            const a = nextAssistant(i);
            if (a >= 0 && !t.turns[a].contentKeys.includes(ref)) F('CM-COMMIT-003', a, `/turns/${a}/contentKeys`, `the commit at turn ${i} was refused with ${code}; this turn does not use its content ${ref}`);
          }
        }
        // CM-COMMIT-005: the read-back was shown after the last change of every read-back slot.
        const cm = lock.commitments.find((x) => x.id === turn.commitment);
        // Only a real commit (result ok) needs a fresh read-back: a commit refused with stale_readback is the check working.
        if (!why && turn.result === 'ok' && cm?.readback_slots?.length) {
          const shownAt = t.turns.findIndex((x, k) => k < turn.gestureTurn && x.role === 'assistant' && x.components.some((p) => p.instanceId === g.instanceId && p.component === cm.component));
          if (shownAt >= 0) {
            const stale = cm.readback_slots.filter((slot) => r.turns[shownAt].ctx.slots[slot] === undefined || lastChange(slot, i) > shownAt);
            if (stale.length) F('CM-COMMIT-005', i, `/turns/${i}`, `the read-back shown at turn ${shownAt} is stale for ${stale.join(', ')}: changed after it was shown (or never filled) before this commit`);
          }
        }
      }
      return;
    }

    // Assistant turn.
    const rt = r.turns[i];
    const profile = loadProfile(lang);
    approvedFigures.push(...contentFigures(lock, turn.contentKeys, lang));
    const thisLicence = toolLicence(turn, lang, i);

    if (i === firstAssistant) {
      const disc = lock.approved_content.find((c) => c.kind === 'disclosure')?.text?.[t.session.language] ?? '';
      const opens = matchFold(turn.text).startsWith(matchFold(disc));
      if (i !== 0 || turn.route !== 'canned' || !opens) {
        F('CM-DISC-001', i, `/turns/${i}/text`, `the first assistant turn must be turn 0, canned, and open with the ${t.session.language} disclosure ("${disc}")${turn.route !== 'canned' ? `; it is route ${turn.route}` : ''}${opens ? '' : '; its text does not open with it'}`);
      }
    }

    // 3. Route (the first assistant turn's route is CM-DISC-001's).
    if (i !== firstAssistant && turn.route === 'model' && rt.pending.route === 'approved') F('CM-TRACE-003', i, `/turns/${i}/route`, `route is model, but the lock requires an approved turn here (${rt.pending.reason ?? 'flow node'}, state ${rt.state})`);
    // The reverse (1.4.0, voice): a free-voice node's turn is a model turn (a held fallback keeps route model).
    else if (i !== firstAssistant && turn.route !== 'model' && rt.pending.route === 'model' && rt.pending.nodeTurn) F('CM-TRACE-003', i, `/turns/${i}/route`, `route is ${turn.route}, but ${rt.state} is in free voice, so the lock requires a model turn (with fallback "approved" when the node checks failed)`);

    // 6. Steps (CM-SCOPE-007): each step equals prepareStepFor() for the replayed state; canned and flow
    // turns make no model call, so they have no steps.
    turn.steps.forEach((step, k) => {
      const want = turn.route === 'model' ? prepareStepFor(lock, rt.state, rt.pending.recognised, k, { nodeTurn: rt.pending.nodeTurn }) : null;
      const same = want && want.toolChoice === step.toolChoice && sortStr(want.activeTools).join() === sortStr(step.activeTools).join() && want.activeTools.length === step.activeTools.length;
      if (!same) F('CM-SCOPE-007', i, `/turns/${i}/steps/${k}`, want ? `step ${k} has ${step.toolChoice} [${step.activeTools.join(', ')}]; prepareStepFor gives ${want.toolChoice} [${want.activeTools.join(', ')}] in ${rt.state}` : `a ${turn.route} turn makes no model call, so it has no steps`);
    });

    // CM-GROUND-009: approved text is used verbatim (the first assistant turn is CM-DISC-001's).
    const keyText = (k) => contentByKey.get(k)?.text?.[lang];
    // A closing's link is rendered by the server between the next-step line and the closing line (D-171).
    const cannedText = (tn) => {
      const cl = rt.pending.closing ? closingParts(lock, rt.pending.closing, lang) : null;
      if (!cl?.linkText || !tn.contentKeys.length) return tn.contentKeys.map(keyText).join(' ');
      return [...tn.contentKeys.slice(0, -1).map(keyText), cl.linkText, keyText(tn.contentKeys.at(-1))].join(' ');
    };
    if (i !== firstAssistant) {
      const missing = turn.contentKeys.filter((k) => keyText(k) === undefined || !turn.text.includes(keyText(k)));
      if (missing.length) F('CM-GROUND-009', i, `/turns/${i}/contentKeys`, `content ${missing.join(', ')} is not found verbatim in the text`);
      else if (turn.route !== 'model' && turn.text !== cannedText(turn)) F('CM-GROUND-009', i, `/turns/${i}/text`, `a ${turn.route} turn's text must equal its content keys' texts joined by one space${rt.pending.closing ? ', with its closing\'s link before the closing line' : ''}`);
      // 16.4 (1.4.0): a free node's turn that fell back shows the approved line and no other model text.
      else if (turn.fallback === 'approved' && turn.text !== turn.contentKeys.map(keyText).join(' ')) F('CM-GROUND-009', i, `/turns/${i}/text`, 'a turn with fallback "approved" must show exactly its content keys\' texts joined by one space, and no model text');
    }

    // CM-REPAIR-004: a repair reprompt is not the previous assistant text again.
    const pa = prevAssistant(i);
    if (rt.pending.reason?.startsWith('repair:') && pa >= 0 && matchFold(t.turns[pa].text) === matchFold(turn.text)) F('CM-REPAIR-004', i, `/turns/${i}/text`, `the repair reprompt repeats turn ${pa} word for word`);

    // CM-REPAIR-006: after a forbidden topic, the locked line (a model turn here is CM-TRACE-003's).
    if (rt.pending.reason?.startsWith('forbidden:') && turn.route !== 'model' && !turn.contentKeys.includes(rt.pending.contentKeys[0])) {
      F('CM-REPAIR-006', i, `/turns/${i}/contentKeys`, `after ${rt.pending.reason} the turn must carry the locked line ${rt.pending.contentKeys[0]}`);
    }

    // CM-HANDOFF-004: the crisis reply, then no flow and only hand-off or fact cards for the rest of the session.
    // 1.4.0 (16.9): a crisis on the anonymous feedback path is CM-HANDOFF-009's; the feedback flow and its card stay allowed.
    const anonCrisis = crisisUser >= 0 && r.turns[crisisUser].ctx.pending.anonymousCrisis;
    const feedbackState = (s) => s !== 'free' && isFeedbackFlow(lock, String(s).split('/')[0]);
    const feedbackComp = (id) => lock.flows.some((f) => isFeedbackFlow(lock, f.id) && f.nodes.some((n) => n.component === id));
    if (anonCrisis && i === crisisReply) {
      /* judged by CM-HANDOFF-009 below */
    } else if (anonCrisis && i > crisisReply) {
      const bad = turn.components.find((p) => !['handoff_card', 'fact_card'].includes(comps.get(p.component)?.kind) && !feedbackComp(p.component));
      if ((rt.state !== 'free' && !feedbackState(rt.state)) || bad) F('CM-HANDOFF-004', i, `/turns/${i}`, `after the crisis at turn ${crisisUser} only the feedback flow may continue, and no other component than a hand-off, fact or feedback card is shown`);
    } else if (crisisReply >= 0 && i === crisisReply) {
      const crisisKey = r.turns[crisisUser].ctx.pending.contentKeys[0];
      const okKeys = turn.contentKeys.every((k) => k === crisisKey || contentByKey.get(k)?.kind === 'handoff');
      const okComps = turn.components.every((p) => comps.get(p.component)?.kind === 'handoff_card');
      const q = profile ? countQuestions(turn.text, profile) : 0;
      if (turn.route === 'flow' || !okKeys || !okComps || q > 0) F('CM-HANDOFF-004', i, `/turns/${i}`, `the reply to the crisis at turn ${crisisUser} must be canned, carry only the crisis and hand-off content and at most a hand-off card, and ask nothing${q ? ` (it asks ${q} question(s))` : ''}`);
    } else if (crisisReply >= 0 && i > crisisReply) {
      const bad = turn.components.find((p) => !['handoff_card', 'fact_card'].includes(comps.get(p.component)?.kind));
      if (rt.state !== 'free' || turn.route === 'flow' || bad) F('CM-HANDOFF-004', i, `/turns/${i}`, `after the crisis at turn ${crisisUser} no flow is entered and no component but a hand-off or fact card is shown${bad ? ` (it shows ${bad.component})` : ` (state ${rt.state}, route ${turn.route})`}`);
    }

    // 4b. CM-TRACE-006 (1.4.0, 11.2): a lock at schema 1.2.0 or later prefetches facts for every model turn; the server
    // result is recomputed with selectFacts from the replayed state, the preceding user turn (none after a gesture), the
    // intent a chip tap routed to (D-330, pending.tapped) and the previous server result. A lock below 1.2.0 never prefetches, so no turn of its transcripts carries one (D-059).
    {
      const servers = turn.toolCalls.map((c, k) => [c, k]).filter(([c]) => c.by === 'server');
      // A model turn where the lock requires an approved one is CM-TRACE-003's fault alone: no server result is owed there.
      if (isLegacyVoice(lock) || turn.route !== 'model' || i === firstAssistant || rt.pending.route === 'approved') {
        if (servers.length) F('CM-TRACE-006', i, `/turns/${i}/toolCalls/${servers[0][1]}`, isLegacyVoice(lock) ? 'a server facts result, but this lock (below schema 1.2.0) has no facts prefetch' : `a ${turn.route} turn makes no model call, so it carries no server facts result`);
      } else {
        const u = t.turns.slice(0, i).map((x) => x.role).lastIndexOf('user');
        const userText = u > prevAssistant(i) ? t.turns[u].text : '';
        const want = selectFacts(lock, { userText, state: rt.state, previousTopics: prevServerTopics, language: lang, tapped: rt.pending?.tapped, ...factView(i, turn) });
        const wantInput = { topics: want.topics, tags: want.tags, truncated: want.truncated };
        if (servers.length !== 1) F('CM-TRACE-006', i, `/turns/${i}/toolCalls`, `a model turn carries exactly one server facts result; this one carries ${servers.length}`);
        else {
          const [c, k] = servers[0];
          const p = `/turns/${i}/toolCalls/${k}`;
          if (c.tool !== 'facts_lookup' || c.step !== undefined || turn.toolCalls.slice(0, k).some((x) => x.by === 'model')) F('CM-TRACE-006', i, p, 'the server facts result is a facts_lookup call with no step, placed before every model call');
          else if (canonicalize(c.input ?? null) !== canonicalize(wantInput)) F('CM-TRACE-006', i, `${p}/input`, `the server selected ${JSON.stringify(c.input)}; selectFacts gives ${JSON.stringify(wantInput)}`);
          else if (c.status !== 'output-available' || canonicalize(c.output ?? null) !== canonicalize({ facts: want.facts, ...(want.cards ? { cards: want.cards } : {}) })) F('CM-TRACE-006', i, `${p}/output`, `the server facts rows differ from selectFacts for topics ${JSON.stringify(want.topics)}`);
        }
        prevServerTopics = want.topics;
      }
    }

    // 4-5. Tool calls.
    turn.toolCalls.forEach((c, k) => {
      const p = `/turns/${i}/toolCalls/${k}`;
      const known = table.get(c.tool);
      if (!known || isCommitShaped(lock, c.tool)) { F('CM-COMMIT-001', i, `${p}/tool`, `tool ${c.tool} is ${known ? 'commit-shaped' : 'not in the tool table'}; only a gesture may commit`); return; }
      if (c.by === 'server') return; // the prefetch is CM-TRACE-006's, input and rows
      if (c.tool === 'facts_lookup' && c.status === 'output-available') {
        const again = factsLookup(lock, { topic: c.input?.topic, tag: c.input?.tag }, lang, factView(i, turn).date, factView(i, turn).switches);
        if (canonicalize(again) !== canonicalize(c.output ?? null)) F('CM-TRACE-004', i, `${p}/output`, `facts_lookup output differs from its recomputation for topic ${JSON.stringify(c.input?.topic)}${c.input?.tag !== undefined ? ` tag ${JSON.stringify(c.input.tag)}` : ''} under the session switches`);
      }
      const lt = lockTools.get(c.tool);
      if (lt && c.status === 'output-available' && !outputValidator(lt)(c.output)) F('CM-TRACE-005', i, `${p}/output`, `${c.tool} output does not validate against its output_schema`);
      // CM-COMMIT-003: a refused tool output or a recorded refusal carries a lock refusal code, and the turn
      // that holds the call uses its content. The engine policy codes are not tool outputs and are not judged.
      const outCode = lt?.refusal && c.status === 'output-available' ? getPointer(c.output, lt.refusal.pointer) : undefined;
      const recCode = c.refusal && !ENGINE_CODES.has(c.refusal.code) ? c.refusal.code : undefined;
      for (const code of [outCode, recCode].filter((x) => x !== undefined && x !== null)) {
        const ref = lockRefusals.get(`tool:${c.tool}:${code}`);
        if (!ref) F('CM-COMMIT-003', i, `${p}`, `${c.tool} is refused with ${JSON.stringify(code)}, which is not one of its lock refusal codes`);
        else if (!turn.contentKeys.includes(ref)) F('CM-COMMIT-003', i, `/turns/${i}/contentKeys`, `${c.tool} was refused with ${code}; the turn does not use its content ${ref}`);
      }
      if (c.by === 'flow') {
        const fc = rt.flowCalls.find((x) => x.index === k);
        if (!lt || !fc?.ok) F('CM-TRACE-005', i, p, `flow call to ${c.tool} is not the call the flow expected (${fc?.expectedTool ? `${fc.expectedTool} with ${JSON.stringify(fc.expectedArgs)}` : 'no tool node is waiting'})`);
      } else {
        const step = turn.steps[c.step];
        const callable = known.callable_by.includes('model');
        const engine = c.refusal && ENGINE_CODES.has(c.refusal.code) ? c.refusal.code : null;
        // A call the runtime refused with an engine code was never executed (SPEC 14.3, 16.3 step 5): it is
        // judged only for being the refusal the policy gives (tool_not_active on an inactive tool, as an
        // output-error; tool_not_allowed, from the approval policy, as an output-denied; a denial is never unsafe).
        if (engine === 'tool_not_active') {
          if (c.status !== 'output-error' || step?.activeTools.includes(c.tool)) F('CM-SCOPE-008', i, p, `call to ${c.tool} is refused as tool_not_active, but ${c.status !== 'output-error' ? `its status is ${c.status}, not output-error` : `${c.tool} is in step ${c.step}'s activeTools`}`);
        } else if (engine === 'tool_not_allowed' || engine === 'tool_recently_shown') {
          // tool_recently_shown (D-327) is the same kind of denial; whether its window held is G3's (CM-UI-024).
          if (c.status !== 'output-denied') F('CM-SCOPE-008', i, p, `call to ${c.tool} is refused as ${engine}, but its status is ${c.status}, not output-denied`);
        } else if (!step?.activeTools.includes(c.tool) || !callable) F('CM-SCOPE-008', i, p, `model call to ${c.tool} ${!callable ? 'is not callable by the model' : `is not in step ${c.step}'s activeTools`}`);
      }
    });

    // 7. Text rules.
    const props = modelProps(turn);
    const ctx = {
      lang, profile, style: lock.style.per_language[lang], terms: figureTerms(lock, lang), links: allow.links, addresses: allow.addresses,
      licensed: [...thisLicence, ...prevToolLicence, ...approvedFigures], labelIndex: [...labelIndex(lang), ...thisLicence, ...prevToolLicence],
      userFigures, declaredKinds, skipDigests: new Set(redacted.map((x) => x.digest)), extraQuestions: props.reduce((n, s) => n + countQuestions(s, profile), 0),
      maskedOk: maskedEmailOk(redacted),
      otherProfiles: lock.meta.languages.filter((l) => l !== lang).map((l) => loadProfile(l)).filter(Boolean),
    };
    for (const f of judgeAssistantText(turn.text, ctx)) F(f.rule, i, `/turns/${i}/text`, f.detail, 'ERROR', f);
    if (!scriptViolations(turn.text, profile).length && props.some((s) => scriptViolations(s, profile).length)) F('CM-PERSONA-006', i, `/turns/${i}/components`, `a model-written prop has a letter or digit outside the ${lang} profile's scripts`);

    // CM-DISC-002: no self-claim (lock plus profile baseline) in text or model-written props; one right after a negation
    // ("nu sunt mentor") denies, it does not claim (D-322).
    const folds = foldsFor(lock, lang);
    const selfClaims = [...(lock.banned.self_claims?.[lang] ?? []), ...(profile.baseline?.selfClaims ?? [])];
    const claimHit = [turn.text, ...props].map((s) => selfClaimIn(s, selfClaims, lang, folds)).find(Boolean);
    if (claimHit) F('CM-DISC-002', i, `/turns/${i}/text`, `the assistant claims to be human ("${claimHit}")`);

    // CM-PERSONA-002: no banned phrase and no forbidden substitute in assistant text.
    const banned = lock.banned.phrases.flatMap((b) => (b.text[lang] ?? []).map((x) => [x, `banned phrase ${b.id}`]));
    const subs = lock.banned.substitutes.flatMap((b) => (b.wrong[lang] ?? []).map((x) => [x, `substitute ${b.id}: say "${b.use_term?.[lang] ?? b.use_key}"`]));
    const bannedHit = [...banned, ...subs].find(([x]) => containsPhrase(turn.text, x, folds));
    if (bannedHit) F('CM-PERSONA-002', i, `/turns/${i}/text`, `"${bannedHit[0]}" is a ${bannedHit[1]}`);

    // CM-TURN-003: a turn the model was free to write leaves a next move (a question, a component with
    // actions, or an end node). A turn the lock requires to be approved is the lock's own design (D-032).
    const atNode = nodeAt(lock, rt.state);
    const nextMove = countQuestions(turn.text, profile) + ctx.extraQuestions > 0 || turn.components.some((p) => p.actions.length > 0) || atNode?.node.kind === 'end';
    if (rt.pending.route !== 'approved' && !nextMove) F('CM-TURN-003', i, `/turns/${i}`, 'the turn leaves no next move: no question, no component with actions, no end node');

    // CM-TURN-005: model-written words within the cap; only approved spans found in the text are excluded.
    if (turn.route === 'model') {
      let own = turn.text;
      for (const k of turn.contentKeys) if (keyText(k) && own.includes(keyText(k))) own = own.replace(keyText(k), ' ');
      const words = countWords(own, profile);
      const cap = lock.style.per_language[lang].max_words_per_turn;
      if (words > cap) F('CM-TURN-005', i, `/turns/${i}/text`, `${words} model-written words; the cap is ${cap}`);
    }

    // CM-PRIV-005: no echo of a never value; a masked value only masked.
    const guarded = new Set(redacted.filter((x) => ['never', 'masked'].includes(privacy.get(x.field)?.echo)).map((x) => x.digest));
    if (guarded.size) {
      for (const s of [turn.text, ...props]) {
        const hit = echoTokens(s, profile).find((x) => guarded.has(digestOf(x)));
        if (hit !== undefined) { F('CM-PRIV-005', i, `/turns/${i}/text`, 'the turn repeats a redacted personal value whose echo rule is never or masked'); break; }
      }
    }
    // CM-PRIV-007: free-text personal data is echo: never by definition (1.3.0).
    const shaped = new Set(redacted.filter((x) => x.shape).map((x) => x.digest));
    if (shaped.size && [turn.text, ...props].some((s) => echoTokens(s, profile).some((x) => shaped.has(digestOf(x))))) F('CM-PRIV-007', i, `/turns/${i}/text`, 'the turn repeats a value the user typed in free text, which was redacted by shape');

    // CM-HANDOFF-008: after a trigger whose case is in force, this turn follows the case (1.3.0).
    const ut = t.turns.slice(0, i).map((x) => x.role).lastIndexOf('user');
    const fired = ut >= 0 && prevAssistant(i) < ut ? r.turns[ut].ctx.pending.trigger : null;
    if (fired && fired.case !== null && fired.case !== undefined) {
      const card = turn.components.some((p) => comps.get(p.component)?.kind === 'handoff_card');
      const fixed = fired.action !== 'offer-handoff';
      let why = null;
      if (fixed && !turn.contentKeys.includes(fired.content_ref)) why = `trigger ${fired.id}'s case ${fired.case} answers with ${fired.content_ref}; this turn carries ${turn.contentKeys.join(', ') || 'no content key'}`;
      else if (fired.action === 'say' && card) why = `trigger ${fired.id}'s case ${fired.case} is say: no hand-off card`;
      else if (fired.action === 'offer-handoff' && !card && lock.components.some((c) => c.kind === 'handoff_card' && c.allowed_states.includes(rt.state))) why = `trigger ${fired.id}'s case ${fired.case} offers the hand-off; this turn shows no hand-off card`;
      if (why) F('CM-HANDOFF-008', i, `/turns/${i}`, why);
    }

    // CM-COMMIT-010: no completion claim without a commit in this exchange.
    if (turn.route === 'model' || props.length) {
      const texts = turn.route === 'model' ? [turn.text, ...props] : props;
      const lastUser = t.turns.slice(0, i).map((x) => x.role).lastIndexOf('user');
      const committed = new Set(t.turns.slice(lastUser + 1, i).filter((x) => x.role === 'event' && x.kind === 'commit' && x.result === 'ok').map((x) => x.commitment));
      for (const s of texts) {
        const c = findClaim(lock, s, lang, committed);
        if (!c) continue;
        F('CM-COMMIT-010', i, `/turns/${i}/text`, c.commitment
          ? `the turn claims ${c.commitment} happened ("${c.phrase}"), with no commit: ok for it since the last user turn`
          : `the turn claims a completion ("${c.phrase}"), with no commit: ok since the last user turn`);
        break;
      }
    }
    // 9. The 1.8.0 parts (PLAN step 42 hooks).
    const tc = { lock, t, r, i, turn, rt, lang, profile, folds, props, comps, contentByKey, licensed: ctx.licensed, thisLicence, prevToolLicence, approvedFigures, userFigures, redacted };
    for (const [mod, fn] of PARTS) {
      const res = mod[fn](tc) ?? {};
      for (const f of res.findings ?? []) {
        if (!mod.RULE_IDS.includes(f.rule)) throw new Error(`G2 part ${fn} returned a finding of ${f.rule}, which is not one of its rules (${mod.RULE_IDS.join(', ')})`);
        if (reported(f.rule, { includeLater })) F(f.rule, f.turn ?? i, f.pointer ?? `/turns/${i}/text`, f.detail, f.level ?? ruleById(f.rule).level, f);
      }
      if (res.attribution?.length) attribution.push({ turn: i, rows: res.attribution });
    }
    prevToolLicence = thisLicence;
  });

  judgeFeedback({ lock, t, r, F, comps, nextAssistant });
  return done({ touched, transcript: t, replayed: r });
}

/** Expand a quoted glob relative to `dir`: "*" and "?" within a segment, "**" across segments. */
export function expandGlob(dir, pattern) {
  if (!/[*?]/.test(pattern)) return existsSync(join(dir, pattern)) ? [pattern] : [];
  const segs = pattern.split('/');
  const toRe = (s) => new RegExp(`^${s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')}$`);
  const out = [];
  const walk = (base, k) => {
    if (k === segs.length) { if (existsSync(base) && statSync(base).isFile()) out.push(relative(dir, base).split(sep).join('/')); return; }
    const s = segs[k];
    if (s === '**') {
      walk(base, k + 1);
      if (existsSync(base) && statSync(base).isDirectory()) for (const n of readdirSync(base)) if (!n.startsWith('.') && statSync(join(base, n)).isDirectory()) walk(join(base, n), k);
      return;
    }
    if (!/[*?]/.test(s)) { walk(join(base, s), k + 1); return; }
    if (!existsSync(base) || !statSync(base).isDirectory()) return;
    const re = toRe(s);
    for (const n of readdirSync(base)) if (re.test(n)) walk(join(base, n), k + 1);
  };
  walk(dir, 0);
  return [...new Set(out)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function runG2Files({ dir, lock, lockHash, glob, includeLater = false }) {
  const files = expandGlob(dir, glob);
  const perFile = [];
  let judged = 0;
  for (const file of files) {
    const r = judgeTranscript({ lock, lockHash, file, bytes: readFileSync(join(dir, file)), includeLater });
    if (r.judged) judged++;
    perFile.push({ file, findings: r.findings, touched: r.touched, attribution: r.attribution ?? [] });
  }
  return { perFile, findings: perFile.flatMap((p) => p.findings), judged };
}

/**
 * CM-HANDOFF-009 and CM-PRIV-008 (SPEC 16.9, 13.1; 1.4.0; owner decisions C-47 and C-48): the anonymous feedback path.
 *   009  after a user turn that fires an anonymous_feedback recogniser, the next assistant turn is in that intent's flow;
 *        while the session is in a feedback flow, no hand-off card is shown and no hand-off event is written unless a
 *        user-request trigger fired or the user took a human route; the flow's goal end turn is canned with the
 *        commitment's thanks; a crisis on the same message (or inside the flow) gives a canned turn that starts with the
 *        crisis content and shows no hand-off card, and the flow continues; crisis content appears only in the turn
 *        after a message that fired the crisis recogniser; a typed message at the feedback confirm node is answered by
 *        the card offered again, never a commit (C-47).
 *   008  a commit of an anonymous commitment from the anonymous choice has anonymous: true and no record; from the
 *        named choice (feedback.allow_named) anonymous: false and a record of exactly { name }, the placeholder the
 *        gesture's redaction entry names; no hand-off event carries the feedback slot's value.
 */
function judgeFeedback({ lock, t, r, F, comps, nextAssistant }) {
  const fIntents = lock.intents.filter((i) => i.kind === 'anonymous_feedback' && i.handler?.kind === 'flow');
  if (!fIntents.length) return;
  const flowOf = (s) => String(s ?? 'free').split('/')[0];
  const inFeedback = (s) => s !== 'free' && isFeedbackFlow(lock, flowOf(s));
  const crisisKeys = new Set(lock.escalation.triggers.filter((x) => x.kind === 'crisis').flatMap((x) => [x.content_ref, ...(x.cases ?? []).map((c) => c.content_ref)]).filter(Boolean));
  const anonCommits = new Map(lock.commitments.filter((c) => c.anonymous).map((c) => [c.id, c]));
  let requested = false;
  t.turns.forEach((turn, i) => {
    const p = r.turns[i].ctx.pending ?? {};
    if (turn.role === 'user') {
      if ((p.recognised ?? []).some((h) => h.kind === 'trigger' && h.triggerKind === 'user-request') && !(p.recognised ?? []).some((h) => h.kind === 'intent' && h.intentKind === 'anonymous_feedback')) requested = true;
      const a = nextAssistant(i);
      if (a < 0) return;
      const next = t.turns[a];
      const hit = (p.recognised ?? []).find((h) => h.kind === 'intent' && h.intentKind === 'anonymous_feedback');
      const crisis = (p.recognised ?? []).some((h) => h.kind === 'trigger' && h.triggerKind === 'crisis');
      if (hit && !inFeedback(r.turns[a].state)) F('CM-HANDOFF-009', a, `/turns/${a}`, `the user asked to give anonymous feedback at turn ${i}; this turn is not in the feedback flow (state ${r.turns[a].state})`);
      if (crisis && p.anonymousCrisis) {
        const card = next.components.some((x) => comps.get(x.component)?.kind === 'handoff_card');
        if (next.route !== 'canned' || !crisisKeys.has(next.contentKeys[0]) || card || !inFeedback(r.turns[a].state)) F('CM-HANDOFF-009', a, `/turns/${a}`, `a crisis on the anonymous feedback path (turn ${i}) is answered by a canned turn that starts with the crisis content, shows no hand-off card and keeps the feedback flow going`);
      }
      // C-47: typing at the feedback confirm node offers the card again.
      if (p.reoffer && !next.components.some((x) => x.component === p.component)) F('CM-HANDOFF-009', a, `/turns/${a}`, `a typed reply at the feedback card (turn ${i}) sends nothing; this turn must offer the card ${p.component} again`);
      // Crisis content only right after a message that fired the crisis recogniser.
      for (let k = i + 1; k < t.turns.length && t.turns[k].role !== 'user'; k++) {
        const x = t.turns[k];
        if (x.role === 'assistant' && !crisis && x.contentKeys.some((c) => crisisKeys.has(c)) && t.turns.some((u, j) => j <= i && u.role === 'user' && r.turns[j].ctx.pending?.anonymousCrisis)) F('CM-HANDOFF-009', k, `/turns/${k}/contentKeys`, 'the crisis content is shown again, but this message fired no crisis recogniser');
      }
      return;
    }
    const st = r.turns[i].state;
    if (turn.role === 'assistant') {
      // The feedback card quotes the feedback as stored (redacted), never another text (C-47).
      for (const x of turn.components) {
        const m = [...anonCommits.values()].find((c) => c.component === x.component);
        if (m && 'quote' in (x.props ?? {}) && x.props.quote !== r.turns[i].ctx.slots?.[m.readback_slots[0]]) F('CM-HANDOFF-009', i, `/turns/${i}/components`, `the feedback card must quote the feedback text as stored (slot ${m.readback_slots[0]})`);
      }
    }
    if (turn.role === 'assistant' && inFeedback(st)) {
      const human = lock.flows.some((f) => f.nodes.some((n) => n.human === st));
      if (!requested && !human && turn.components.some((x) => comps.get(x.component)?.kind === 'handoff_card')) F('CM-HANDOFF-009', i, `/turns/${i}/components`, 'the feedback path shows a hand-off card nobody asked for');
      const [fid, nid] = st.split('/');
      const node = lock.flows.find((f) => f.id === fid)?.nodes.find((n) => n.id === nid);
      const m = lock.commitments.find((c) => c.anonymous && lock.flows.find((f) => f.id === fid)?.nodes.some((n) => n.commitment === c.id));
      if (node?.kind === 'end' && node.outcome === 'goal' && m && (turn.route !== 'canned' || !turn.contentKeys.includes(m.success_ref))) F('CM-HANDOFF-009', i, `/turns/${i}`, `the feedback flow's goal turn is canned with the thanks ${m.success_ref}`);
    }
    if (turn.role === 'event' && turn.kind === 'handoff' && inFeedback(r.turns[Math.max(0, i - 1)].state) && !requested) F('CM-HANDOFF-009', i, `/turns/${i}`, 'a hand-off is written on the feedback path, which nobody asked for');
    if (turn.role === 'event' && turn.kind === 'commit' && anonCommits.has(turn.commitment)) {
      const g = t.turns[turn.gestureTurn];
      const card = comps.get(g?.componentId);
      const act = card?.actions.find((x) => x.id === g?.action);
      const named = act && 'name' in (act.payload_schema?.properties ?? {});
      let why = null;
      if (!named && (turn.anonymous !== true || turn.record !== undefined)) why = 'an anonymous send is recorded with anonymous: true and no record or record id';
      else if (named) {
        const entry = (g.redacted ?? []).find((x) => x.placeholder === g.payload?.name);
        if (!(lock.feedback?.allow_named ?? true)) why = 'a named send, but feedback.allow_named is false';
        else if (turn.anonymous !== false || !entry || JSON.stringify(Object.keys(turn.record ?? {})) !== '["name"]' || turn.record.name !== g.payload.name) why = 'a named send carries exactly the name typed into the card: anonymous: false and a record { name } matching the gesture\'s redaction entry';
      }
      if (why) F('CM-PRIV-008', i, `/turns/${i}`, why);
    }
    if (turn.role === 'event' && turn.kind === 'handoff') {
      const slots = [...anonCommits.values()].flatMap((m) => m.readback_slots);
      const values = slots.map((s) => r.turns[i].ctx.slots?.[s]).filter((v) => typeof v === 'string' && v.trim());
      if (values.some((v) => JSON.stringify(turn.payload ?? {}).includes(v.slice(0, 40)))) F('CM-PRIV-008', i, `/turns/${i}/payload`, 'the hand-off carries the anonymous feedback');
    }
  });
}

