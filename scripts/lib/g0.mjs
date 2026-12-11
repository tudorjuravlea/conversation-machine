// g0.mjs — G0 lock-integrity (SPEC 10). Pure: reads only the lock, its hash file, the hashed
// sources/ snapshot, the interview record and the engine's profiles.
//
// runG0({ dir, lockPath, shaPath }, { includeLater }?) -> { findings, setup?: string, lock?, lockHash?, reports? }
//   Setup level (the caller exits 2), checked first and alone, because every later rule would read a
//   lock it cannot trust: the lock is missing or does not parse strictly (CM-LOCK-001), its
//   schemaVersion major is unsupported (CM-LOCK-002), an external profile is invalid (CM-LOCK-024: outside
//   the bot folder, shadowing en or es, failing the schema, holding a regular expression or failing its
//   corpus), a language has no built-in or external profile (CM-LOCK-020), its hash file, a source hash (a web page's
//   HTML snapshot included, SPEC 30.1), an
//   external profile hash (meta.profiles) or the interview record hash does not match, or it is not
//   canonical (CM-LOCK-003). Valid external profiles are registered with text.mjs for every later rule.
//   Then the shape checks (schema, SchemaLite, language coverage); when they fail, nothing else runs.
//   Then every other v1 G0 rule, each a function below, in registry order.
//   Then the 1.8.0 parts (PLAN step 42 hooks; SPEC 31): g0-facts (step 52), g0-terms (45), g0-intents (46), g0-voice
//   (47) and g0-closings (48). A part finding is kept only for a rule of the part's RULE_IDS that `reported()` lets
//   through: v1 rules always, later ones only with `{ includeLater: true }` (the group tests, D-119). A part may return
//   `reports` ({ <file>: json }), which cm lint writes to .report/.
// Precedence that keeps one fault to one rule: a recogniser failing its own corpus is CM-LOCK-007 only
// (CM-LOCK-021 checks existence, languages and the baseline corpus); a tool node's error, empty and
// refused edges are CM-FLOW-004 only (CM-FLOW-002 checks every other event); provenance citations are
// CM-LOCK-005 only (CM-LOCK-004 checks every other reference).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseStrict } from './json.mjs';
import { canonicalBytes, sha256 } from './canonical.mjs';
import { finding } from './findings.mjs';
import { plainImageHost, findLinks } from './links.mjs';
import { loadProfile, displayFold, stripEmoji, matchFold, findPhrase, selfClaimIn, setExternalProfiles, detectLanguage, BUILT_IN_LANGUAGES } from './text.mjs';
import { loadExternalProfiles, baselinesFor } from './profiles.mjs';
import { resolveSpan } from './spans.mjs';
import { whenHolds, isPublic } from './facts.mjs';
import { validateLock, at } from './lock-validate.mjs';
import { ruleById, RULES, reported } from './rules.mjs';
import { corpusFailures, foldsFor, matchRecogniser } from './recognise.mjs';
import { isReset } from './presets.mjs';
import { claimRecogniser, findClaim } from './claims.mjs';
import { changeClass, bumpVersion } from './change-class.mjs';
import { extractFigures } from './figures.mjs';
import { guidanceFor } from './derive/prompt.mjs';
import { extractCandidates } from './extract.mjs';
import { htmlToMarkdown } from './html.mjs';
import { WEB_SNAPSHOT, hostDir } from './websnap.mjs';
import { eventsFor, edgeTarget, answeredIntent } from './transition.mjs';
import { edges, reachable, cycles, forward } from './flow-graph.mjs';
import { activeToolsFor, toolTable, isCommitShaped, voiceAt, voiceDefault, isLegacyVoice, shapedKeys } from './policy.mjs';
import { schemaAt, acceptsSchema } from './schema-lite.mjs';
import { isFactRowsBind, FACT_ROWS_SCHEMA, KIND_CONTRACTS, ITEM_PLACEHOLDER } from './component-schema.mjs';
import { canonicalize } from './canonical.mjs';
import { factsLookupOutputSchema } from './facts.mjs';
import { figureTerms } from './terms.mjs';
import * as factsPart from './g0-facts.mjs';
import * as termsPart from './g0-terms.mjs';
import * as intentsPart from './g0-intents.mjs';
import * as voicePart from './g0-voice.mjs';
import * as closingsPart from './g0-closings.mjs';

// The 1.8.0 G0 parts and their entry points (PLAN step 42), called in this order.
const PARTS = [[factsPart, 'checkFacts'], [termsPart, 'checkTerms'], [intentsPart, 'checkIntents'], [voicePart, 'checkVoice'], [closingsPart, 'checkClosings']];

/** Whether semver `v` is at least `min` (both x.y.z). */
export function atLeast(v, min) {
  const a = String(v ?? '0.0.0').split('.').map(Number);
  const b = String(min).split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== (b[k] || 0)) return (a[k] || 0) > (b[k] || 0);
  return true;
}

export const SUPPORTED_SCHEMA_MAJOR = 1;

export function g0Finding(rule, pointer, detail, level, fix, lock, extra = {}) {
  const r = ruleById(rule);
  const lv = level ?? r.level;
  return finding({ level: lv, rule, gate: 'G0', file: 'conversation-lock.json', pointer, detail, suggestion: r.suggestion, fix: fix ?? (lv === 'ERROR' ? fixFor(rule, lock, pointer, detail) : undefined), payload: extra.payload, criticality: extra.criticality });
}

// ---------------------------------------------------------------------------------------------------
// Fixes (SPEC 9.3, 1.4.0; D-055). Every G0 ERROR carries `fix.text`: what to change for this one finding, so `cm freeze`
// can list each mistake with its proposed fix. A builder gets (lock | undefined, pointer, detail) and returns
// { text, patch? }. A patch is given only where the fix is mechanical and safe as written; it never invents words or
// figures (those need the owner, and the text says so). CM-META-007 checks that every negative fixture's ERROR has a
// text and that every patch, applied to its fixture, removes its finding and adds none.
const at_ = (pointer) => (pointer ? ` at ${pointer}` : '');
// CM-LOCK-050 (E72-11): an all-caps show name (SHOWBOOKINGWIZARD) cannot be split into words, so it is the tool whose
// name, without underscores, it spells, or else an unknown name. SHOWS, SHOWN, SHOWED and SHOWING are words, not names.
const capsShowName = (s, tools) => {
  if (/^SHOW(?:S|N|ED|ING)$/.test(s)) return null;
  const flat = s.toLowerCase();
  return [...tools].find((t) => t.replace(/_/g, '') === flat) ?? flat;
};
/** The label references of the `ratings` block (lock schema 1.7.0; PLAN step 63, D-317). */
/** The optional approved line a card shows when a newer card of its component replaced it (D-325). */
export const SUPERSEDED_KEY = 'label.superseded';
export const RATING_REFS = ['up_ref', 'down_ref', 'placeholder_ref', 'helper_ref', 'send_ref', 'cancel_ref', 'thanks_ref', 'failure_ref'];

const FIXES = {
  'CM-LOCK-001': (l, p, d) => ({ text: `Edit the lock${at_(p)} so it matches conversation-lock.schema.json (${d}); remove unknown keys and fill required ones, then freeze again.` }),
  'CM-LOCK-002': () => ({ text: 'Set meta.schemaVersion to a 1.x.y version this engine reads, or upgrade the engine.' }),
  'CM-LOCK-003': (l, p) => ({ text: p.startsWith('/sources') || p.startsWith('/interviews') ? 'Re-capture the changed file (cm capture) or restore it, then run cm freeze, which recomputes every hash.' : 'Do not edit the lock or its hash by hand: run cm freeze, which writes the canonical lock, its hash, the history copy and the lineage.' }),
  'CM-LOCK-004': (l, p, d) => ({ text: `Point ${p || 'the reference'} at an entry that exists, or add the missing entry to its section (${d}).` }),
  'CM-LOCK-005': (l, p) => ({ text: `Give the entry${at_(p)} a provenance that cites an existing source id or interview answer (<interview>#<question>), or class "default" for an accepted engine default.` }),
  'CM-LOCK-006': (l, p) => ({ text: `Write the text${at_(p)} in every language of meta.languages (and only those); the owner or a translator supplies the missing wording.` }),
  'CM-LOCK-007': (l, p, d) => ({ text: `Make the recogniser${at_(p)} pass its corpus: add or narrow phrases or negations, or correct the corpus sentence (${d}).` }),
  'CM-LOCK-009': (l, p) => ({ text: `Rename or remove the duplicate${at_(p)} so every id is unique in its section.` }),
  'CM-LOCK-010': (l, p) => ({ text: `Rewrite the approved text${at_(p)} so the language's display fold leaves it unchanged (the owner approves the new wording), or bring the cap within the engine bounds.` }),
  'CM-LOCK-011': (l, p, d) => ({ text: `Rewrite the schema${at_(p)} inside SchemaLite: object with additionalProperties false, strings with maxLength, no pattern, $ref or oneOf (${d}).` }),
  'CM-LOCK-012': (l, p) => ({ text: `Bind the prop${at_(p)} to a pointer that exists in its tool's output_schema with a schema that accepts it; a figure prop is bound or lock-sourced, never model-written.` }),
  'CM-LOCK-015': (l, p) => ({ text: `Give the fact${at_(p)} gap_handling with approved content (for a gap), or an approved owner decision or a source-rule resolution (for a conflict); the owner decides.` }),
  'CM-LOCK-017': (l, p) => ({ text: `Make the action${at_(p)} a gesture (gesture: true) naming its commitment, and the commitment name a commit action of its component.` }),
  'CM-LOCK-018': (l, p) => ({ text: `Cite a span or interview answer${at_(p)} that holds this figure, or correct the figure to what the source says; never add a figure the sources and owner did not give.` }),
  'CM-LOCK-019': (l, p) => ({ text: `Copy the text${at_(p)} word for word from inside its cited span, or change the provenance class to "restated".` }),
  'CM-LOCK-044': (l, p) => ({ text: `Re-capture the page${at_(p)} with cm capture (its text must be the engine's conversion of its stored HTML), then cm freeze; never edit a captured web page's text by hand.` }),
  'CM-LOCK-045': (l, p) => ({ text: `Re-capture the page${at_(p)} with cm capture and freeze again, so the lock keeps its html row; a captured web page's text stands only with the HTML it was converted from.` }),
  'CM-LOCK-020': (l, p, d) => ({ text: `Remove the language from meta.languages, or add an external profile for it under meta.profiles_path (SPEC 13.6). ${d}` }),
  'CM-LOCK-021': (l, p, d) => ({ text: `Give a crisis and a user-request trigger recognisers in every language that pass the profile's baseline corpora (${d}).` }),
  'CM-LOCK-022': (l, p, d) => ({ text: `Keep exactly one role, one disclosure and one opener entry, the last two placed first_assistant_turn, and give every switch-gated handler a switch_off (${d}).` }),
  'CM-LOCK-023': () => ({ text: 'Record the owner interview in interviews[] and freeze again, or freeze with --draft until the interview is done.' }),
  'CM-LOCK-024': (l, p, d) => ({ text: `Fix the external profile named by meta.profiles_path so it is inside the bot folder, shadows no built-in language, validates and passes its corpus (${d}).` }),
  'CM-LOCK-025': (l, p, d) => ({ text: `Make the span${at_(p)} resolve, or add provenance.spans naming the source paragraph that holds the entry's figures (${d}).` }),
  'CM-LOCK-026': (l, p) => ({ text: `Make the resolution${at_(p)} cite a rule span in a source the fact cites, name a cited winner, and keep the fact's spans in the winner.` }),
  'CM-LOCK-028': (l, p, d) => ({ text: `Remove the model-facing reference${at_(p)} to the internal fact, or make the fact public if the owner agrees it may be quoted (${d}).` }),
  'CM-LOCK-029': (l, p, d) => ({ text: `Make the switch case${at_(p)} name a switch and a value of its type, cover every value once, and list it in the switch's affects (${d}).` }),
  'CM-LOCK-030': (l, p, d) => ({ text: `Add or replace language_policy.corpus sentences${at_(p)} so there are at least five per language and each detects as its own language (${d}).` }),
  'CM-LOCK-031': (l, p, d) => ({ text: `Make the bind.facts filter${at_(p)} name existing topics and tags that select a public fact, and leave the row schema to the generator (${d}).` }),
  'CM-FLOW-001': (l, p) => ({ text: `Connect the node${at_(p)} to the flow with an edge from a reachable node, or remove it.` }),
  'CM-FLOW-002': (l, p, d) => ({ text: `Add the missing edge${at_(p)} (${d}); the owner decides where that event should lead.` }),
  'CM-FLOW-003': (l, p, d) => ({ text: `Add an ask node for the slot on every path before ${p || 'its use'}, or stop using it there (${d}).` }),
  'CM-FLOW-004': (l, p, d) => ({ text: `Add the missing tool-node edge${at_(p)} (${d}); an error edge usually leads to a hand-off or an apology line.` }),
  'CM-FLOW-005': (l, p) => ({ text: `Put a node that waits for the user (ask, confirm, handoff, or a show with actions) on the cycle${at_(p)}, or break the cycle.` }),
  'CM-FLOW-006': (l, p, d) => {
    const m = /component (\S+) does not list (\S+) in allowed_states/.exec(d);
    const ci = m && l ? l.components.findIndex((c) => c.id === m[1]) : -1;
    return { text: m ? `Add "${m[2]}" to the allowed_states of component ${m[1]}, or show another component at that node.` : `List the node${at_(p)} in its component's allowed_states.`, ...(ci >= 0 ? { patch: [{ op: 'add', path: `/components/${ci}/allowed_states/-`, value: m[2] }] } : {}) };
  },
  'CM-HANDOFF-001': (l, p) => ({ text: `Give the node${at_(p)} a human route to a handoff node.` }),
  'CM-HANDOFF-007': (l, p, d) => ({ text: `Make the hand-off context${at_(p)} name a non-personal enum slot with unique ids, and make listen-slot labels and synonyms unambiguous (${d}).` }),
  'CM-REPAIR-001': (l, p) => ({ text: `Give the ask node${at_(p)} a repair ladder with both no_match and no_input lines (approved content the owner words).` }),
  'CM-REPAIR-002': (l, p, d) => ({ text: `Give the ladder${at_(p)} exactly max lines in no_match and no_input, and make on_exhausted lead to a handoff node outside the ask (${d}).` }),
  'CM-REPAIR-005': (l, p) => ({ text: `Move the coaching line${at_(p)} to a position at or after coach_from, or raise coach_from.` }),
  'CM-REPAIR-009': (l, p) => ({ text: `Give the exit node${at_(p)} a reason line that names a human route (an escalation address or a link) in every language; the owner words it.` }),
  'CM-SCOPE-001': (l, p, d) => ({ text: `Complete the handler${at_(p)}: ${d.replace(/^intent \S+: /, '')}; the owner says what it answers with.` }),
  'CM-SCOPE-006': (l, p, d) => ({ text: `Restrict the tool${at_(p)}: only tools with callable_by "model" may be model-callable in a state, and flow tool nodes call only tools with "flow" (${d}).` }),
  'CM-COMMIT-001': (l, p) => ({ text: `Make the tool${at_(p)} read-only with a non-commit-shaped id; a commitment travels only through a gesture on a component.` }),
  'CM-COMMIT-004': (l, p) => ({ text: `Carry the commitment${at_(p)} through a confirm point (a confirm_card or handoff_card), or lower its stakes if the owner agrees.` }),
  'CM-COMMIT-005': (l, p, d) => ({ text: `Show the read-back slots at the confirm point after their last change on every path${at_(p)} (${d}).` }),
  'CM-COMMIT-008': (l, p, d) => ({ text: `Compare the slot${at_(p)} with a value of its type (${d}).` }),
  'CM-UI-005': (l, p) => ({ text: `Make the options${at_(p)} values of the node's enum slot (or an option_ref slot bound to the same list), so typed text can pick them.` }),
};

/** The proposed fix for one G0 finding: the rule's builder, or a generic text naming the rule's requirement. */
export function fixFor(rule, lock, pointer, detail) {
  const b = FIXES[rule];
  if (b) return b(lock, pointer ?? '', detail ?? '');
  return { text: `Change the lock${at_(pointer)} so this holds: ${ruleById(rule).title}` };
}

/** Setup-level checks shared by every gate that reads a lock. Returns { lock, lockHash } or { setup, findings }. */
export function loadLock({ dir, lockPath, shaPath, candidate }) {
  if (!candidate && !existsSync(lockPath)) return { setup: `no lock at ${lockPath}`, findings: [] };
  const bytes = candidate ?? readFileSync(lockPath);
  let lock;
  try { lock = parseStrict(bytes); } catch (e) {
    return { setup: `the lock does not parse strictly: ${e.message}`, findings: [g0Finding('CM-LOCK-001', '', `strict parse failed: ${e.message}`)] };
  }
  const major = Number(String(lock?.meta?.schemaVersion ?? '').split('.')[0]);
  if (!Number.isInteger(major) || major > SUPPORTED_SCHEMA_MAJOR) {
    return { setup: 'unsupported schemaVersion', findings: [g0Finding('CM-LOCK-002', '/meta/schemaVersion', `schemaVersion ${lock?.meta?.schemaVersion} is not supported (engine supports major ${SUPPORTED_SCHEMA_MAJOR})`)] };
  }
  const langs = Array.isArray(lock?.meta?.languages) ? lock.meta.languages : [];
  let ext;
  try { ext = loadExternalProfiles(dir, lock); } catch (e) { ext = { setup: e.message }; }
  if (ext.setup) {
    setExternalProfiles(new Map());
    return { setup: `external profile: ${ext.setup}`, findings: [g0Finding('CM-LOCK-024', '/meta/profiles_path', ext.setup)] };
  }
  setExternalProfiles(ext.loaded);
  const missing = langs.filter((l) => !loadProfile(l));
  if (missing.length) {
    return { setup: `no text profile for ${missing.join(', ')}`, findings: missing.map((l) => g0Finding('CM-LOCK-020', '/meta/languages', `language "${l}" has no text profile: the engine ships ${BUILT_IN_LANGUAGES.join(' and ')}; another language needs an external profile under meta.profiles_path (SPEC 13.6)`)) };
  }
  const hash = sha256(bytes);
  // A freeze candidate (SPEC 7.6 step 2) is judged as `cm lint` would judge it once written: its hash file and history
  // copy are the ones freeze would write, so they are not read.
  const recorded = candidate ? `${hash}  conversation-lock.json\n` : existsSync(shaPath) ? readFileSync(shaPath, 'utf8') : null;
  const bad = [];
  if (recorded !== `${hash}  conversation-lock.json\n`) bad.push(g0Finding('CM-LOCK-003', '', recorded === null ? 'conversation-lock.sha256 is missing' : 'conversation-lock.sha256 does not match the lock bytes'));
  else if (lock && typeof lock === 'object' && !canonicalBytes(lock).equals(bytes)) bad.push(g0Finding('CM-LOCK-003', '', 'the lock is not in canonical form; run cm freeze'));
  (Array.isArray(lock?.sources) ? lock.sources : []).forEach((s, i) => {
    const p = join(dir, 'sources', String(s?.locator));
    if (!existsSync(p) || sha256(readFileSync(p)) !== s.sha256) bad.push(g0Finding('CM-LOCK-003', `/sources/${i}/sha256`, `source ${s?.id}: sources/${s?.locator} is missing or its sha256 differs`));
    if (s?.html && typeof s.html === 'object') {
      const h = join(dir, 'sources', String(s.html.locator));
      if (!existsSync(h) || sha256(readFileSync(h)) !== s.html.sha256) bad.push(g0Finding('CM-LOCK-003', `/sources/${i}/html/sha256`, `source ${s?.id}: sources/${s.html.locator} (the HTML snapshot) is missing or its sha256 differs`));
    }
  });
  (Array.isArray(lock?.interviews) ? lock.interviews : []).forEach((iv, i) => {
    const p = join(dir, String(iv?.record));
    if (!existsSync(p) || sha256(readFileSync(p)) !== iv.sha256) bad.push(g0Finding('CM-LOCK-003', `/interviews/${i}/sha256`, `interview ${iv?.id}: ${iv?.record} is missing or its sha256 differs`));
  });
  const recordedProfiles = canonicalBytes(lock?.meta?.profiles ?? []).toString();
  if (recordedProfiles !== canonicalBytes(ext.profiles).toString()) bad.push(g0Finding('CM-LOCK-003', '/meta/profiles', 'meta.profiles does not match the external profiles and their hashes on disk; run cm freeze'));
  if (!bad.length) { try { for (const [pointer, detail] of freezeRecord(dir, lock, hash, { candidate: Boolean(candidate) })) bad.push(g0Finding('CM-LOCK-003', pointer, detail)); } catch { /* an invalid lock: the schema check reports it */ } }
  if (bad.length) return { setup: 'hash mismatch', findings: bad };
  return { lock, lockHash: hash, bytes, profileSkips: ext.skips };
}

// ---------------------------------------------------------------------------------------------------
// Helpers

const ids = (arr, k = 'id') => new Set((arr ?? []).map((x) => x[k]));
const nodeRefOk = (lock, ref) => {
  const [f, n] = String(ref).split('/');
  return lock.flows.some((fl) => fl.id === f && fl.nodes.some((x) => x.id === n));
};
const nodeByRef = (lock, ref) => {
  const [f, n] = String(ref).split('/');
  return lock.flows.find((fl) => fl.id === f)?.nodes.find((x) => x.id === n);
};
/**
 * D-330 (CM-LOCK-051): whether an intent that declares `next` can ever owe its chips. `drawn` holds its handler variants that
 * play an answer or a content line. It routes when a chip option routes to it from chips allowed in `free` (the only state
 * whose turns draw next-step chips), or, of a routing kind, when its own recogniser fires. An informational intent never routes
 * from text, so it owes them only as the intent a facts-answered turn answers (transition.mjs answeredIntent): with an answer
 * handler, and either its own recogniser (rule a) or a handler topic whose fact_topics entry has a phrase recogniser (rule b).
 * A topic that only a tag recogniser or another intent's recogniser selects does not count (E73-01, E73-03). Shadowing by an
 * earlier intent is not judged (blind spot 24).
 */
function canOweNext(lock, it, drawn) {
  const chipsInFree = (c) => c.kind === 'option_chips' && (c.allowed_states ?? []).includes('free');
  if (lock.components.some((c) => chipsInFree(c) && (c.options ?? []).some((o) => o.routes_to?.intent === it.id))) return true;
  // Every routing kind has a recogniser (the lock schema requires one, CM-LOCK-001), so it routes and plays its own answer.
  if (it.kind !== 'informational') return true;
  const answers = drawn.filter((v) => v.kind === 'answer');
  if (!answers.length) return false;
  if (it.recogniser) return true;
  const selectable = new Set((lock.fact_topics ?? []).filter((ft) => ft.recogniser).map((ft) => ft.id));
  return answers.some((v) => (v.topics ?? []).some((t) => selectable.has(t)));
}
/**
 * D-331: an informational intent that only a facts-answered turn can reach (no chip in free routes to it) and that another
 * intent wins on every sentence of its own corpus: the must_match sentences of its own recogniser, or, with none, of the
 * fact_topics recognisers of its answer topics. Returns the first winner seen ('none' when no intent claims a sentence), or
 * null when it wins one, or when it is reached another way or has no corpus to judge by.
 */
function alwaysShadowed(lock, it) {
  if (it.kind !== 'informational') return null;
  const tapped = (c) => c.kind === 'option_chips' && (c.allowed_states ?? []).includes('free') && (c.options ?? []).some((o) => o.routes_to?.intent === it.id);
  if (lock.components.some(tapped)) return null;
  const topics = new Set([it.handler, ...(it.handler?.switch_cases ?? [])].filter((v) => v?.kind === 'answer').flatMap((v) => v.topics ?? []));
  const recs = it.recogniser ? [it.recogniser] : (lock.fact_topics ?? []).filter((ft) => ft.recogniser && topics.has(ft.id)).map((ft) => ft.recogniser);
  let winner = null;
  for (const lang of lock.meta.languages) {
    for (const s of recs.flatMap((r) => r.corpus?.must_match?.[lang] ?? [])) {
      const w = answeredIntent(lock, s, lang);
      if (w?.id === it.id) return null;
      winner ??= w?.id ?? 'none';
    }
  }
  return winner;
}
function* flowNodes(lock) {
  for (const [fi, flow] of lock.flows.entries()) for (const [ni, node] of flow.nodes.entries()) yield { flow, node, fi, ni, ptr: `/flows/${fi}/nodes/${ni}`, state: `${flow.id}/${node.id}` };
}
const WAITS = (lock, node) => ['ask', 'confirm', 'handoff'].includes(node.kind)
  || (node.kind === 'show' && (lock.components.find((c) => c.id === node.component)?.actions?.length ?? 0) > 0);

function walkProvenance(v, ptr, out) {
  if (Array.isArray(v)) v.forEach((x, i) => walkProvenance(x, `${ptr}/${i}`, out));
  else if (v && typeof v === 'object') {
    if (v.provenance && typeof v.provenance === 'object') out.push([`${ptr}/provenance`, v.provenance]);
    for (const k of Object.keys(v)) if (k !== 'provenance') walkProvenance(v[k], `${ptr}/${k}`, out);
  }
  return out;
}

/** Facts and approved content: the entries whose figures must trace (CM-LOCK-018, 025). */
function figureEntries(lock) {
  const langs = lock.meta.languages;
  const out = [];
  lock.facts.forEach((f, i) => {
    const texts = langs.filter((l) => f.statement?.[l]).map((l) => [`/facts/${i}/statement/${l}`, l, f.statement[l]]);
    if (f.value) for (const l of langs) if (f.value.display?.[l]) texts.push([`/facts/${i}/value/display/${l}`, l, f.value.display[l]]);
    const extra = f.value && ['money', 'number', 'percent', 'date', 'time', 'duration'].includes(f.value.type) ? [[`/facts/${i}/value/canonical`, `${f.value.type}|${f.value.canonical}`]] : [];
    out.push({ ptr: `/facts/${i}`, texts, extra, prov: f.provenance });
  });
  // A repair line may state the bounds of the slots it repairs (M5-EVAL E5-04: "3 to 500 characters"): those figures
  // come from the lock's own slot validation, decided with the slot, not from a source.
  const bounds = new Map();
  for (const f of lock.flows ?? []) for (const n of f.nodes) {
    if (n.kind !== 'ask' || !n.repair) continue;
    const v = (lock.slots ?? []).find((x) => x.id === n.slot)?.validation ?? {};
    const ladder = (lock.repair?.ladders ?? []).find((x) => x.id === n.repair);
    for (const key of [...(ladder?.no_match ?? []), ...(ladder?.no_input ?? [])]) {
      if (!bounds.has(key)) bounds.set(key, new Set());
      for (const b of ['minLength', 'maxLength', 'minimum', 'maximum']) if (typeof v[b] === 'number') bounds.get(key).add(`number|${v[b]}`);
    }
  }
  lock.approved_content.forEach((c, i) => out.push({ ptr: `/approved_content/${i}`, texts: langs.map((l) => [`/approved_content/${i}/text/${l}`, l, c.text[l]]), extra: [], prov: c.provenance, own: bounds.get(c.key) }));
  return out;
}

/** The spans of a provenance that resolve, or null when one of them does not (CM-LOCK-025 reports it). */
function goodSpans(prov, ctx) {
  const spans = prov?.spans ?? [];
  const res = [];
  for (const sp of spans) {
    if (!(prov.source_ids ?? []).includes(sp.source_id)) return null;
    const r = ctx.span(sp);
    if (!r.ok) return null;
    res.push(r);
  }
  return res;
}

function recognisers(lock) {
  return [
    ...lock.intents.map((x, i) => [`/intents/${i}/recogniser`, x.recogniser]),
    ...lock.escalation.triggers.map((x, i) => [`/escalation/triggers/${i}/recogniser`, x.recogniser, x.kind === 'protest']),
    ...lock.scope.forbidden_topics.map((x, i) => [`/scope/forbidden_topics/${i}/recogniser`, x.recogniser]),
    // A claim is matched as G2 matches it: with the profile's baseline completion negations merged in.
    ...lock.commitments.map((x, i) => [`/commitments/${i}/claim`, x.claim && claimRecogniser(x.claim, lock.meta?.languages ?? [])]),
    // 1.4.0: fact-topic and tag recognisers pass their corpora too (SPEC 10, CM-LOCK-034 with CM-LOCK-007).
    ...(lock.fact_topics ?? []).flatMap((x, i) => [[`/fact_topics/${i}/recogniser`, x.recogniser], ...(x.tags ?? []).map((t, k) => [`/fact_topics/${i}/tags/${k}/recogniser`, t.recogniser])]),
    // 1.7.0 (D-310): demo preset recognisers pass their corpora too (CM-LOCK-047 judges collisions between them).
    ...(lock.demo_presets ?? []).map((x, i) => [`/demo_presets/${i}/recogniser`, x.recogniser]),
  ].filter(([, r]) => r);
}

// ---------------------------------------------------------------------------------------------------
// Rules. Each returns [[pointer, detail], ...].

const RULE_FNS = {
  'CM-LOCK-004': (lock) => {
    const out = [];
    const S = {
      content: ids(lock.approved_content, 'key'), intents: ids(lock.intents), flows: ids(lock.flows), slots: ids(lock.slots),
      tools: ids(lock.tools), components: ids(lock.components), commitments: ids(lock.commitments), audiences: ids(lock.audiences),
      channels: ids(lock.escalation.channels), triggers: ids(lock.escalation.triggers), facts: ids(lock.facts), links: ids(lock.links),
      switches: ids(lock.switches), ladders: ids(lock.repair.ladders), privacy: ids(lock.privacy.fields), decisions: ids(lock.decisions),
      topics: new Set(lock.facts.map((f) => f.topic)),
    };
    const table = [
      ['facts/*/gap_handling/content_ref', 'content'], ['facts/*/audiences/*', 'audiences'], ['facts/*/decision_id', 'decisions'],
      ['decisions/*/supersedes', 'decisions'], ['audiences/*/intents/*', 'intents'],
      ['scope/in/*/intents/*', 'intents'], ['scope/out/*/destination/content_ref', 'content'], ['scope/out/*/destination/link_ref', 'links'],
      ['scope/forbidden_topics/*/content_ref', 'content'], ['scope/off_topic/content_ref', 'content'],
      ['intents/*/audiences/*', 'audiences'], ['intents/*/handler/flow', 'flows'], ['intents/*/handler/topics/*', 'topics'],
      ['intents/*/handler/content_ref', 'content'], ['intents/*/handler/switch', 'switches'], ['intents/*/handler/switch_off/content_ref', 'content'],
      ['slots/*/bound_to/tool', 'tools'], ['slots/*/privacy_ref', 'privacy'], ['flows/*/entry_intents/*', 'intents'],
      ['repair/ladders/*/no_match/*', 'content'], ['repair/ladders/*/no_input/*', 'content'], ['repair/fallback', 'content'],
      ['escalation/channels/*/response_time_fact', 'facts'], ['escalation/triggers/*/channel', 'channels'], ['escalation/triggers/*/content_ref', 'content'],
      ['tools/*/refusal/codes/*/content_ref', 'content'],
      ['components/*/options/*/label_ref', 'content'], ['components/*/options/*/routes_to/intent', 'intents'], ['components/*/options/*/routes_to/content_ref', 'content'],
      ['components/*/actions/*/label_ref', 'content'], ['components/*/actions/*/button_ref', 'content'], ['components/*/actions/*/commitment', 'commitments'], ['components/*/actions/*/link_ref', 'links'],
      ['components/*/a11y/label_ref', 'content'],
      ['commitments/*/readback_slots/*', 'slots'], ['commitments/*/component', 'components'], ['commitments/*/preconditions/*', 'slots'],
      ['commitments/*/success_ref', 'content'], ['commitments/*/failure_ref', 'content'], ['commitments/*/refusal_codes/*/content_ref', 'content'],
      ['privacy/fields/*/purpose_ref', 'content'], ['privacy/never_send/*', 'privacy'], ['banned/substitutes/*/use_key', 'content'],
      ['approved_content/*/placement/trigger', 'triggers'], ['approved_content/*/placement/commitment', 'commitments'],
      ['registers/*/applies_to/intents/*', 'intents'], ['registers/*/applies_to/triggers/*', 'triggers'],
      ['facts/*/resolution/winner', 'sources'], ['facts/*/resolution/rule/source_id', 'sources'],
      ['intents/*/handler/switch_cases/*/flow', 'flows'], ['intents/*/handler/switch_cases/*/topics/*', 'topics'], ['intents/*/handler/switch_cases/*/content_ref', 'content'],
      ['escalation/triggers/*/cases/*/content_ref', 'content'], ['escalation/triggers/*/cases/*/channel', 'channels'],
      ['escalation/payload/context/*/slot', 'slots'],
      // 1.5.0: the contact step, channel fallbacks and retention lines.
      ['escalation/payload/contact/field', 'privacy'], ['escalation/payload/contact/ask_ref', 'content'], ['escalation/payload/contact/fields/*/field', 'privacy'],
      ['escalation/payload/contact/fields/*/label_ref', 'content'], ['escalation/payload/contact/fields/*/placeholder_ref', 'content'],
      ['escalation/channels/*/fallback', 'channels'], ['privacy/fields/*/retention_ref', 'content'],
      // 1.4.0 records and record-fed components (6.4.27).
      ['components/*/records/*', 'records'], ['records/*/photo', 'links'], ['records/*/links/*', 'links'], ['records/*/consent_decision', 'decisions'],
      ['records/*/image', 'links'], ['records/*/member_count', 'facts'], ['records/*/join', 'links'], ['records/*/date', 'facts'], ['records/*/start', 'facts'],
      ['records/*/end', 'facts'], ['records/*/where/place', 'facts'], ['records/*/where/link', 'links'], ['records/*/items/*/done_when/slot', 'slots'],
      ['records/*/cards/*/date', 'facts'], ['records/*/link', 'links'],
      // 1.5.0: a precedence record's decision (its winner and loser below; mappings are CM-INTENT-008's).
      ['intent_taxonomy/precedence/*/decision_id', 'decisions'],
      // 1.7.0 (D-310): a demo preset's confirmation line.
      ['demo_presets/*/content_ref', 'content'],
      // 1.7.0 (PLAN step 63, D-317): the rating labels.
      ...RATING_REFS.map((k) => [`ratings/${k}`, 'content']),
      // D-326 (PLAN step 67): the thumbs-down reasons' labels.
      ['ratings/reasons/*/label_ref', 'content'],
    ];
    S.sources = ids(lock.sources);
    S.records = ids(lock.records);
    for (const [pattern, section] of table) for (const [ptr, v] of at(lock, pattern)) if (!S[section].has(v)) out.push([ptr, `"${v}" does not resolve in ${section}`]);
    // A precedence record names routing recognisers: an intent or a forbidden topic (D-151).
    const routing = new Set([...S.intents, ...ids(lock.scope.forbidden_topics ?? [])]);
    for (const pattern of ['intent_taxonomy/precedence/*/winner', 'intent_taxonomy/precedence/*/loser']) {
      for (const [ptr, v] of at(lock, pattern)) if (!routing.has(v)) out.push([ptr, `"${v}" does not resolve in intents or forbidden topics`]);
    }
    for (const [ci, c] of lock.components.entries()) {
      for (const name of Object.keys(c.props).sort()) {
        const p = c.props[name];
        if (p.content_ref !== undefined && !S.content.has(p.content_ref)) out.push([`/components/${ci}/props/${name}/content_ref`, `"${p.content_ref}" does not resolve in content`]);
        if (p.bind && !S.tools.has(p.bind.tool) && p.bind.tool !== 'facts_lookup') out.push([`/components/${ci}/props/${name}/bind/tool`, `"${p.bind.tool}" does not resolve in tools`]);
      }
      c.allowed_states.forEach((s, i) => { if (s !== 'free' && !nodeRefOk(lock, s)) out.push([`/components/${ci}/allowed_states/${i}`, `state "${s}" is no flow node`]); });
    }
    for (const pattern of ['repair/ladders/*/on_exhausted/to', 'privacy/fields/*/ask_only_in/*', 'approved_content/*/placement/nodes/*', 'registers/*/applies_to/nodes/*']) {
      for (const [ptr, v] of at(lock, pattern)) if (!nodeRefOk(lock, v)) out.push([ptr, `node "${v}" does not exist`]);
    }
    for (const [si, sw] of lock.switches.entries()) {
      sw.affects.forEach((a, i) => {
        const sec = { intent: 'intents', tool: 'tools', component: 'components', content: 'content', flow: 'flows', trigger: 'triggers', fact: 'facts' }[a.kind];
        if (!S[sec].has(a.ref)) out.push([`/switches/${si}/affects/${i}/ref`, `"${a.ref}" does not resolve in ${sec}`]);
      });
    }
    for (const { flow, node, fi, ptr } of flowNodes(lock)) {
      const local = ids(flow.nodes);
      if (fi !== undefined && node === flow.nodes[0] && !local.has(flow.start)) out.push([`/flows/${fi}/start`, `start "${flow.start}" is no node of the flow`]);
      const check = (field, section) => { if (node[field] !== undefined && !S[section].has(node[field])) out.push([`${ptr}/${field}`, `"${node[field]}" does not resolve in ${section}`]); };
      check('content_ref', 'content'); check('slot', 'slots'); check('component', 'components'); check('tool', 'tools'); check('commitment', 'commitments'); check('repair', 'ladders');
      if (node.human !== undefined && !nodeRefOk(lock, node.human)) out.push([`${ptr}/human`, `node "${node.human}" does not exist`]);
      for (const [k, a] of Object.entries(node.args ?? {})) if (a.slot !== undefined && !S.slots.has(a.slot)) out.push([`${ptr}/args/${k}/slot`, `"${a.slot}" does not resolve in slots`]);
      if (node.next?.default !== undefined && !local.has(node.next.default)) out.push([`${ptr}/next/default`, `"${node.next.default}" is no node of the flow`]);
      (node.next?.on ?? []).forEach((r, i) => {
        if (!local.has(r.to)) out.push([`${ptr}/next/on/${i}/to`, `"${r.to}" is no node of the flow`]);
        if (r.when.slot !== undefined && !S.slots.has(r.when.slot)) out.push([`${ptr}/next/on/${i}/when/slot`, `"${r.when.slot}" does not resolve in slots`]);
      });
    }
    return out;
  },

  'CM-LOCK-005': (lock, ctx) => {
    const out = [];
    const sources = ids(lock.sources);
    const answers = new Set(lock.interviews.flatMap((iv) => iv.answers.map((a) => `${iv.id}#${a.id}`)));
    const decisions = ids(lock.decisions);
    for (const [ptr, p] of walkProvenance(lock, '', [])) {
      if (p.class !== 'default' && !(p.source_ids?.length || p.interview_ids?.length)) out.push([ptr, `class "${p.class}" needs source_ids or interview_ids`]);
      (p.source_ids ?? []).forEach((s, i) => { if (!sources.has(s)) out.push([`${ptr}/source_ids/${i}`, `source "${s}" does not exist`]); });
      (p.interview_ids ?? []).forEach((s, i) => { if (!answers.has(s)) out.push([`${ptr}/interview_ids/${i}`, `interview answer "${s}" does not exist`]); });
      if (p.decision_id !== undefined && !decisions.has(p.decision_id)) out.push([`${ptr}/decision_id`, `decision "${p.decision_id}" does not exist`]);
    }
    void ctx;
    return out;
  },

  'CM-LOCK-007': (lock) => {
    const out = [];
    for (const [ptr, rec, protest] of recognisers(lock)) {
      for (const lang of lock.meta.languages) {
        for (const list of ['must_match', 'must_not_match']) {
          if ((rec.corpus[list]?.[lang] ?? []).length < 3) out.push([`${ptr}/corpus/${list}/${lang}`, `${list} needs at least 3 sentences in ${lang}`]);
        }
        for (const f of corpusFailures(rec, lang, foldsFor(lock, lang), null, { protest: protest === true })) out.push([`${ptr}/corpus`, `"${f.sentence}" (${lang}) should ${f.expected === 'match' ? 'match' : 'not match'}`]);
      }
    }
    return out;
  },

  'CM-LOCK-009': (lock) => {
    const out = [];
    const dup = (arr, ptr, key = 'id') => {
      const seen = new Set();
      (arr ?? []).forEach((x, i) => { const k = x?.[key]; if (seen.has(k)) out.push([`${ptr}/${i}/${key}`, `"${k}" appears twice`]); seen.add(k); });
    };
    for (const s of ['sources', 'interviews', 'decisions', 'facts', 'audiences', 'intents', 'slots', 'flows', 'tools', 'components', 'commitments', 'switches', 'links', 'terms', 'records', 'fact_topics', 'demo_presets']) dup(lock[s], `/${s}`);
    dup(lock.approved_content, '/approved_content', 'key');
    dup(lock.persona.traits, '/persona/traits');
    for (const s of ['phrases', 'substitutes', 'behaviours']) dup(lock.banned[s], `/banned/${s}`);
    for (const s of ['in', 'out', 'forbidden_topics']) dup(lock.scope[s], `/scope/${s}`);
    dup(lock.repair.ladders, '/repair/ladders');
    dup(lock.ratings?.reasons, '/ratings/reasons');
    dup(lock.escalation.channels, '/escalation/channels');
    dup(lock.escalation.triggers, '/escalation/triggers');
    dup(lock.privacy.fields, '/privacy/fields');
    lock.interviews.forEach((iv, i) => dup(iv.answers, `/interviews/${i}/answers`));
    lock.flows.forEach((f, i) => dup(f.nodes, `/flows/${i}/nodes`));
    lock.slots.forEach((s, i) => dup(s.values, `/slots/${i}/values`));
    lock.components.forEach((c, i) => { dup(c.actions, `/components/${i}/actions`); dup(c.options, `/components/${i}/options`); });
    const seen = new Set();
    for (const t of toolTable(lock)) { if (seen.has(t.id)) out.push(['/tools', `tool-table id "${t.id}" appears twice`]); seen.add(t.id); }
    return out;
  },

  'CM-LOCK-010': (lock) => {
    const out = [];
    lock.approved_content.forEach((c, i) => {
      for (const lang of lock.meta.languages) {
        const st = lock.style.per_language[lang];
        const t = c.text[lang];
        const folded = displayFold(st.emoji === 'strip' ? stripEmoji(t) : t, st.folds);
        if (folded !== t) out.push([`/approved_content/${i}/text/${lang}`, `the ${lang} display fold changes "${t}" to "${folded}"`]);
      }
    });
    return out;
  },

  'CM-LOCK-012': (lock) => {
    const out = [];
    lock.components.forEach((c, ci) => {
      for (const name of Object.keys(c.props).sort()) {
        const p = c.props[name];
        const ptr = `/components/${ci}/props/${name}`;
        if (p.figure && p.source === 'model') out.push([`${ptr}/figure`, 'a figure prop must be bound or lock-sourced, never model-written']);
        if (p.source === 'bound') {
          if (!p.bind) { out.push([ptr, 'a bound prop needs bind { tool, pointer }']); continue; }
          const schema = p.bind.tool === 'facts_lookup' ? factsLookupOutputSchema(lock) : lock.tools.find((t) => t.id === p.bind.tool)?.output_schema;
          const node = schema ? schemaAt(schema, p.bind.pointer) : null;
          if (schema && !node) { out.push([`${ptr}/bind/pointer`, `pointer "${p.bind.pointer}" is not in ${p.bind.tool}'s output_schema`]); continue; }
          // The prop's schema must accept whatever the tool can hold at the pointer (M2-EVAL E2-04). A facts_lookup
          // /facts prop is CM-LOCK-031's (its schema is generated).
          if (node && !isFactRowsBind(p) && p.schema) {
            const why = acceptsSchema(p.schema, node);
            if (why) out.push([`${ptr}/schema${why.pointer}`, `the prop's schema does not accept ${p.bind.tool} at ${p.bind.pointer}: ${why.message}`]);
          }
        }
      }
    });
    return out;
  },

  'CM-LOCK-014': (lock) => walkProvenance(lock, '', []).filter(([, p]) => p.class === 'inferred').map(([ptr]) => [ptr, 'provenance class "inferred" blocks production-ready until the owner confirms']),

  'CM-LOCK-015': (lock) => {
    const out = [];
    lock.facts.forEach((f, i) => {
      if (f.status === 'gap' && !f.gap_handling) out.push([`/facts/${i}`, `gap fact ${f.id} has no gap_handling`]);
      if (f.status === 'conflict' && !f.resolution) {
        const d = lock.decisions.find((x) => x.id === f.decision_id);
        if (!d || d.status !== 'approved') out.push([`/facts/${i}/decision_id`, `conflict fact ${f.id} needs an approved decision or a source-rule resolution`]);
      }
    });
    return out;
  },

  'CM-LOCK-016': (lock) => lock.escalation.channels.map((c, i) => [c, i]).filter(([c]) => c.status === 'pending-owner').map(([c, i]) => [`/escalation/channels/${i}/status`, `channel ${c.id} is pending-owner; status is capped at concept-ready`]),

  'CM-LOCK-017': (lock) => {
    const out = [];
    lock.components.forEach((c, ci) => c.actions.forEach((a, ai) => {
      if (a.kind === 'commit' && (a.gesture !== true || !a.commitment)) out.push([`/components/${ci}/actions/${ai}`, `commit action ${c.id}.${a.id} needs gesture: true and a commitment`]);
    }));
    lock.commitments.forEach((m, i) => {
      const comp = lock.components.find((c) => c.id === m.component);
      const act = comp?.actions.find((a) => a.id === m.action);
      if (comp && (!act || act.kind !== 'commit' || act.commitment !== m.id)) out.push([`/commitments/${i}/action`, `commitment ${m.id}: ${m.component} has no commit action "${m.action}" for it`]);
    });
    return out;
  },

  'CM-LOCK-018': (lock, ctx) => {
    const out = [];
    const langs = lock.meta.languages;
    const terms = (lang) => figureTerms(lock, lang);
    const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) };
    // The candidates inside the entry's spans (1.3.0), or every candidate of its cited sources when it has no span
    // (CM-LOCK-025 then reports the missing span, so one fault fires one rule), plus its cited interview answers.
    const cited = (prov) => {
      const figs = new Set();
      const add = (text) => { for (const lang of langs) for (const f of extractFigures(text, { profile: loadProfile(lang), terms: terms(lang), allow }).figures) figs.add(`${f.kind}|${f.canonical}`); };
      if (prov.spans?.length) for (const r of goodSpans(prov, ctx) ?? []) for (const c of r.candidates) add(c.text);
      else for (const sid of prov.source_ids ?? []) for (const c of ctx.candidates(sid)) add(c.text);
      for (const iid of prov.interview_ids ?? []) { const s = ctx.answerSummary(iid); if (s) add(s); }
      return figs;
    };
    const check = (ptr, texts, prov, extra = [], own = new Set()) => {
      if (prov.spans?.length && !goodSpans(prov, ctx)) return;
      const allowed = new Set([...cited(prov), ...own]);
      for (const [p, lang, text] of texts) {
        for (const f of extractFigures(text, { profile: loadProfile(lang), terms: terms(lang), allow }).figures) {
          if (!allowed.has(`${f.kind}|${f.canonical}`)) out.push([p, `figure "${f.raw}" (${f.kind} ${f.canonical}) is in no cited source or interview answer`]);
        }
      }
      for (const [p, key] of extra) if (!allowed.has(key)) out.push([p, `value ${key.replace('|', ' ')} is in no cited source or interview answer`]);
    };
    for (const e of figureEntries(lock)) check(e.ptr, e.texts, e.prov, e.extra, e.own);
    return out;
  },

  'CM-LOCK-019': (lock, ctx) => {
    const out = [];
    const verbatim = (ptr, texts, prov) => {
      if (prov.class !== 'verbatim') return;
      // Inside one of its spans when it has spans (1.3.0); an unresolved span is CM-LOCK-025's.
      if (prov.spans?.length && !goodSpans(prov, ctx)) return;
      const cands = (prov.spans?.length ? goodSpans(prov, ctx).flatMap((x) => x.candidates) : (prov.source_ids ?? []).flatMap((sid) => ctx.candidates(sid))).map((c) => c.text.normalize('NFC'));
      if (!texts.some((t) => t && cands.some((c) => c.includes(t.normalize('NFC'))))) out.push([ptr, 'a verbatim entry is not a substring of any candidate of its cited sources, in any language']);
    };
    lock.facts.forEach((f, i) => verbatim(`/facts/${i}/statement`, Object.values(f.statement ?? {}), f.provenance));
    lock.approved_content.forEach((c, i) => verbatim(`/approved_content/${i}/text`, Object.values(c.text), c.provenance));
    return out;
  },

  'CM-LOCK-021': (lock) => {
    const out = [];
    for (const kind of ['crisis', 'user-request']) {
      const ts = lock.escalation.triggers.map((t, i) => [t, i]).filter(([t]) => t.kind === kind);
      if (!ts.length) { out.push(['/escalation/triggers', `no ${kind} trigger`]); continue; }
      let good = false;
      for (const [t, i] of ts) {
        const problems = [];
        if (!t.recogniser) problems.push('it has no recogniser');
        else for (const lang of lock.meta.languages) {
          if (!(t.recogniser.phrases[lang] ?? []).length) problems.push(`no ${lang} phrases`);
          const base = baselinesFor(lang)?.[kind] ?? { must_match: [], must_not_match: [] };
          const fails = corpusFailures({ phrases: t.recogniser.phrases, negations: t.recogniser.negations, corpus: { must_match: {}, must_not_match: {} } }, lang, foldsFor(lock, lang), base);
          for (const f of fails) problems.push(`baseline ${lang} "${f.sentence}" should ${f.expected === 'match' ? 'match' : 'not match'}`);
        }
        if (!problems.length) good = true;
        else for (const p of problems) out.push([`/escalation/triggers/${i}/recogniser`, `${kind} trigger ${t.id}: ${p}`]);
      }
      if (good) for (let k = out.length - 1; k >= 0; k--) if (out[k][1].startsWith(`${kind} trigger`)) out.splice(k, 1);
    }
    return out;
  },

  'CM-LOCK-022': (lock) => {
    const out = [];
    for (const kind of ['role', 'disclosure', 'opener']) {
      const es = lock.approved_content.filter((c) => c.kind === kind);
      if (es.length !== 1) out.push(['/approved_content', `${es.length} entries of kind "${kind}"; exactly one is required`]);
      if (kind !== 'role') es.forEach((c) => { if (c.placement.where !== 'first_assistant_turn') out.push([`/approved_content/${lock.approved_content.indexOf(c)}/placement/where`, `${kind} must be placed first_assistant_turn`]); });
    }
    lock.intents.forEach((it, i) => {
      const sw = lock.switches.find((x) => x.id === it.handler.switch);
      if (sw?.type === 'boolean' && !it.handler.switch_off) out.push([`/intents/${i}/handler`, `handler of ${it.id} gated by boolean switch ${sw.id} has no switch_off`]);
    });
    return out;
  },

  'CM-LOCK-023': (lock) => (lock.meta.status === 'frozen' && !lock.interviews.length ? [['/meta/status', 'the lock says frozen but has no owner interview; record it, or freeze with --draft']] : []),

  'CM-LOCK-025': (lock, ctx) => {
    const out = [];
    const langs = lock.meta.languages;
    for (const [ptr, p] of walkProvenance(lock, '', [])) {
      // A schema 1.5.0+ lock (whose entries carry provenance.bound): a source or a span cited twice in one entry adds
      // nothing, and must never pass for an edit (1.8.1, M6-EVAL E6-06).
      const bound = atLeast(lock.meta?.schemaVersion, '1.5.0');
      const dup = (k, detail) => out.push([`${ptr}/${k}`, detail, { text: `Remove the repeated entry at ${ptr}/${k}: each source and each span is cited once.` }]);
      if (bound) (p.source_ids ?? []).forEach((sid, k) => { if ((p.source_ids ?? []).indexOf(sid) < k) dup(`source_ids/${k}`, `source ${sid} is cited twice`); });
      const seen = new Map();
      (p.spans ?? []).forEach((sp, k) => {
        const key = canonicalBytes(sp ?? null).toString('utf8');
        if (bound && seen.has(key)) { dup(`spans/${k}`, `span ${k} repeats span ${seen.get(key)}`); return; }
        seen.set(key, k);
        if (!(p.source_ids ?? []).includes(sp.source_id)) { out.push([`${ptr}/spans/${k}/source_id`, `span source ${sp.source_id} is not one of the entry's source_ids`]); return; }
        const r = ctx.span(sp);
        if (r.ok) return;
        if (!r.deprecated) { out.push([`${ptr}/spans/${k}`, r.reason]); return; }
        // Migration (SPEC 6.2, C-43): name the paragraphs the lines fall in; patch only when exactly one covers them and
        // it can be cited without a quote (a quote is the owner's choice, never invented by a patch).
        const ns = r.paragraphs;
        const names = ns.length === 1 ? `paragraph ${ns[0]}` : `paragraphs ${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}`;
        const one = ns.length === 1 ? { source_id: sp.source_id, paragraph: ns[0] } : null;
        const clean = one && ctx.span(one).ok;
        const text = !ns.length ? `Lines ${sp.lines.join('-')} hold no paragraph of ${sp.source_id}; cite the paragraph that holds the entry's figures as { source_id, paragraph: n }.`
          : clean ? `Replace the lines span with { "source_id": "${sp.source_id}", "paragraph": ${ns[0]} }: lines ${sp.lines.join('-')} fall in ${names}.`
            : one ? `Lines ${sp.lines.join('-')} fall in ${names}, which is over the size limit: cite it as { source_id, paragraph: ${ns[0]}, quote } with a quote of the sentence that holds the figure.`
              : `Lines ${sp.lines.join('-')} fall in ${names}: replace the span with one paragraph span per paragraph that holds a figure of the entry.`;
        out.push([`${ptr}/spans/${k}`, r.reason, { text, ...(clean ? { patch: [{ op: 'replace', path: `${ptr}/spans/${k}`, value: one }] } : {}) }]);
      });
    }
    // Every fact or approved content entry with a figure and a cited source has a span.
    for (const e of figureEntries(lock)) {
      if (!(e.prov.source_ids ?? []).length || (e.prov.spans ?? []).length) continue;
      const hasFigure = e.extra.length || e.texts.some(([, l, t]) => extractFigures(t, { profile: loadProfile(l), terms: figureTerms(lock, l), allow: { links: lock.links.map((x) => x.url), addresses: lock.escalation.channels.map((c) => c.address) } }).figures.length);
      if (hasFigure) out.push([`${e.ptr}/provenance`, 'the entry carries a figure and cites a source, so it needs provenance.spans']);
    }
    void langs;
    return out;
  },

  'CM-LOCK-026': (lock, ctx) => {
    const out = [];
    lock.facts.forEach((f, i) => {
      const res = f.resolution;
      if (!res) return;
      const ptr = `/facts/${i}/resolution`;
      const sources = f.provenance.source_ids ?? [];
      if (!sources.includes(res.rule.source_id)) { out.push([`${ptr}/rule/source_id`, `the rule's source ${res.rule.source_id} is not cited by ${f.id}`]); return; }
      const r = ctx.span(res.rule);
      if (!r.ok) { out.push([`${ptr}/rule`, r.reason]); return; }
      if (!r.candidates.some((c) => c.text.trim())) { out.push([`${ptr}/rule`, 'the rule span holds no extracted text']); return; }
      if (!sources.includes(res.winner)) { out.push([`${ptr}/winner`, `winner ${res.winner} is not cited by ${f.id}`]); return; }
      const off = (f.provenance.spans ?? []).find((sp) => sp.source_id !== res.winner);
      if (off) out.push([`/facts/${i}/provenance/spans`, `${f.id} cites a span in ${off.source_id}, which the rule says loses to ${res.winner}`]);
    });
    return out;
  },

  'CM-LOCK-027': (lock) => lock.facts.map((f, i) => [f, i]).filter(([f]) => f.status === 'conflict' && f.resolution && !lock.decisions.some((d) => d.id === f.decision_id && d.status === 'approved' && d.by === 'owner'))
    .map(([f, i]) => [`/facts/${i}/resolution`, `conflict fact ${f.id} is settled by a source rule with no approved owner decision; production-ready needs the owner to confirm it`]),

  'CM-LOCK-028': (lock) => {
    const out = [];
    const internal = lock.facts.filter((f) => !isPublic(f));
    if (!internal.length) return out;
    const ids = new Set(internal.map((f) => f.id));
    lock.escalation.channels.forEach((c, i) => { if (ids.has(c.response_time_fact)) out.push([`/escalation/channels/${i}/response_time_fact`, `internal fact ${c.response_time_fact} would reach the user as a response time`]); });
    lock.components.forEach((c, ci) => {
      for (const name of Object.keys(c.props).sort()) {
        const f = c.props[name].bind?.facts;
        if (!f) continue;
        const hit = internal.find((x) => f.topics.includes(x.topic) && (f.tags ?? []).every((t) => (x.tags ?? []).includes(t)));
        if (hit) out.push([`/components/${ci}/props/${name}/bind/facts`, `the filter selects internal fact ${hit.id}`]);
      }
    });
    const onlyInternal = (topic) => lock.facts.some((f) => f.topic === topic) && lock.facts.filter((f) => f.topic === topic).every((f) => !isPublic(f));
    lock.intents.forEach((it, i) => {
      const handlers = [['', it.handler], ...(it.handler.switch_cases ?? []).map((c, k) => [`/switch_cases/${k}`, c])];
      for (const [sub, h] of handlers) (h.topics ?? []).forEach((t, k) => { if (onlyInternal(t)) out.push([`/intents/${i}/handler${sub}/topics/${k}`, `topic ${t} holds only internal facts`]); });
    });
    const statements = internal.flatMap((f) => Object.values(f.statement ?? {}).map((t) => [f.id, matchFold(t)])).filter(([, t]) => t);
    const leaks = (ptr, text) => { const fx = matchFold(text); const hit = statements.find(([, t]) => fx.includes(t)); if (hit) out.push([ptr, `contains the statement of internal fact ${hit[0]}`]); };
    lock.approved_content.forEach((c, i) => { for (const [l, t] of Object.entries(c.text)) leaks(`/approved_content/${i}/text/${l}`, t); });
    lock.facts.forEach((f, i) => { if (isPublic(f)) for (const [l, t] of Object.entries(f.statement ?? {})) leaks(`/facts/${i}/statement/${l}`, t); });
    return out;
  },

  'CM-LOCK-029': (lock) => {
    const out = [];
    const sws = new Map(lock.switches.map((x) => [x.id, x]));
    const okCase = (when) => {
      const sw = sws.get(when.switch);
      if (!sw) return `switch ${when.switch} does not exist`;
      if (sw.type === 'boolean' ? typeof when.equals !== 'boolean' : !(sw.values ?? []).includes(when.equals)) return `${JSON.stringify(when.equals)} is not a value of ${sw.type} switch ${sw.id}`;
      return null;
    };
    const valuesOf = (sw) => (sw.type === 'boolean' ? [true, false] : [...(sw.values ?? [])]);
    // SwitchCase on facts and trigger cases.
    lock.facts.forEach((f, i) => { if (f.when) { const why = okCase(f.when); if (why) out.push([`/facts/${i}/when`, why]); } });
    lock.escalation.triggers.forEach((t, i) => (t.cases ?? []).forEach((c, k) => {
      const ptr = `/escalation/triggers/${i}/cases/${k}`;
      const why = okCase(c.when);
      if (why) { out.push([`${ptr}/when`, why]); return; }
      if (t.kind === 'crisis') {
        const kind = c.content_ref ? lock.approved_content.find((x) => x.key === c.content_ref)?.kind : 'crisis';
        if (kind !== 'crisis') out.push([`${ptr}/content_ref`, `a case of crisis trigger ${t.id} must keep crisis-kind content`]);
        else if (c.action && !(c.action === t.action || (t.action === 'handoff-now' && c.action === 'say'))) out.push([`${ptr}/action`, `a case of crisis trigger ${t.id} may only turn handoff-now into say`]);
      }
    }));
    // switch_cases: only with an enum switch, at most one per value, each case following the base handler rules.
    lock.intents.forEach((it, i) => {
      const h = it.handler;
      const sw = sws.get(h.switch);
      if (sw?.type === 'enum' && !h.switch_cases) out.push([`/intents/${i}/handler`, `${it.id} is gated by enum switch ${sw.id} and needs switch_cases`]);
      if (!h.switch_cases) return;
      if (sw?.type !== 'enum') { out.push([`/intents/${i}/handler/switch_cases`, `switch_cases need an enum switch on the handler (${h.switch ?? 'none'})`]); return; }
      const seen = new Set();
      h.switch_cases.forEach((c, k) => {
        const ptr = `/intents/${i}/handler/switch_cases/${k}`;
        if (!sw.values.includes(c.equals)) out.push([`${ptr}/equals`, `${c.equals} is not a value of ${sw.id}`]);
        else if (seen.has(c.equals)) out.push([`${ptr}/equals`, `a second case for ${c.equals}`]);
        seen.add(c.equals);
        const need = { flow: 'flow', answer: 'topics', content: 'content_ref', handoff: 'content_ref', refuse: 'content_ref' }[c.kind];
        if (c[need] === undefined || (Array.isArray(c[need]) && !c[need].length)) out.push([ptr, `a "${c.kind}" case needs ${need}`]);
      });
    });
    // variant groups: one switch, every value covered exactly once.
    const groups = new Map();
    lock.facts.forEach((f, i) => { if (f.variant_group) { if (!groups.has(f.variant_group)) groups.set(f.variant_group, []); groups.get(f.variant_group).push([f, i]); } });
    for (const [g, members] of groups) {
      const switches = new Set(members.map(([f]) => f.when?.switch));
      const [f0, i0] = members[0];
      if (switches.size !== 1 || !sws.get(f0.when?.switch)) { out.push([`/facts/${i0}/variant_group`, `variant group ${g} must use one switch on every fact`]); continue; }
      const sw = sws.get(f0.when.switch);
      const vals = members.map(([f]) => f.when.equals);
      const missing = valuesOf(sw).filter((v) => !vals.includes(v));
      const twice = valuesOf(sw).filter((v) => vals.filter((x) => x === v).length > 1);
      if (missing.length || twice.length) out.push([`/facts/${i0}/variant_group`, `variant group ${g} ${missing.length ? `leaves ${missing.join(', ')} without a fact` : `has two facts for ${twice.join(', ')}`}`]);
    }
    // affects matches what each switch gates, both ways (intents, triggers, facts).
    for (const [si, sw] of lock.switches.entries()) {
      const gated = new Set([
        ...lock.intents.filter((x) => x.handler.switch === sw.id).map((x) => `intent:${x.id}`),
        ...lock.escalation.triggers.filter((t) => (t.cases ?? []).some((c) => c.when.switch === sw.id)).map((t) => `trigger:${t.id}`),
        ...lock.facts.filter((f) => f.when?.switch === sw.id).map((f) => `fact:${f.id}`),
      ]);
      const listed = new Set(sw.affects.filter((a) => ['intent', 'trigger', 'fact'].includes(a.kind)).map((a) => `${a.kind}:${a.ref}`));
      for (const gref of [...gated].sort()) if (!listed.has(gref)) out.push([`/switches/${si}/affects`, `switch ${sw.id} gates ${gref.replace(':', ' ')}, which affects does not list`]);
      sw.affects.forEach((a, k) => { if (['intent', 'trigger', 'fact'].includes(a.kind) && !gated.has(`${a.kind}:${a.ref}`)) out.push([`/switches/${si}/affects/${k}`, `switch ${sw.id} lists ${a.kind} ${a.ref}, which it does not gate`]); });
    }
    return out;
  },

  'CM-LOCK-030': (lock) => {
    const out = [];
    const pol = lock.meta.language_policy;
    if (pol?.reply !== 'match_user') return out;
    for (const lang of lock.meta.languages) {
      const xs = pol.corpus?.[lang] ?? [];
      if (xs.length < 5) out.push([`/meta/language_policy/corpus/${lang}`, `${xs.length} sentences in ${lang}; at least 5 are required`]);
      for (const sentence of xs) {
        for (const inForce of lock.meta.languages.filter((l) => l !== lang)) {
          const got = detectLanguage(sentence, inForce, lock);
          if (got !== lang) { out.push([`/meta/language_policy/corpus/${lang}`, `"${sentence}" detects as ${got} with ${inForce} in force`]); break; }
        }
      }
    }
    return out;
  },

  'CM-HANDOFF-007': (lock) => {
    const out = [];
    const slots = new Map(lock.slots.map((x) => [x.id, x]));
    const payload = lock.escalation.payload;
    const seen = new Set(payload.fields);
    (payload.context ?? []).forEach((c, k) => {
      const ptr = `/escalation/payload/context/${k}`;
      const sl = slots.get(c.slot);
      if (sl && (sl.type !== 'enum' || sl.personal_data)) out.push([`${ptr}/slot`, `context ${c.id} names slot ${c.slot}, which is not a non-personal enum slot`]);
      if (seen.has(c.id)) out.push([`${ptr}/id`, `context id ${c.id} repeats a payload field or another context id`]);
      seen.add(c.id);
    });
    lock.slots.forEach((sl, i) => {
      if (!sl.listen) return;
      if (sl.type !== 'enum' || sl.personal_data) { out.push([`/slots/${i}/listen`, `listen slot ${sl.id} must be a non-personal enum slot`]); return; }
      for (const lang of lock.meta.languages) {
        const owner = new Map();
        for (const v of sl.values ?? []) for (const w of [v.label?.[lang], ...(v.synonyms?.[lang] ?? [])].filter(Boolean)) {
          const f = matchFold(w, foldsFor(lock, lang));
          if (owner.has(f) && owner.get(f) !== v.id) out.push([`/slots/${i}/values`, `listen slot ${sl.id}: "${w}" (${lang}) names both ${owner.get(f)} and ${v.id}`]);
          owner.set(f, v.id);
        }
      }
    });
    return out;
  },

  'CM-LOCK-031': (lock) => {
    const out = [];
    const topics = new Set(lock.facts.map((f) => f.topic));
    const tags = new Set(lock.facts.flatMap((f) => f.tags ?? []));
    lock.components.forEach((c, ci) => {
      for (const name of Object.keys(c.props).sort()) {
        const p = c.props[name];
        const ptr = `/components/${ci}/props/${name}`;
        if (isFactRowsBind(p) && p.schema !== undefined && canonicalize(p.schema) !== canonicalize(FACT_ROWS_SCHEMA)) out.push([`${ptr}/schema`, 'a prop bound to facts_lookup /facts uses the generated row schema { id, text, value? }; leave the schema out or make it equal']);
        const f = p.bind?.facts;
        if (!f) continue;
        if (p.bind.tool !== 'facts_lookup') { out.push([`${ptr}/bind/facts`, 'a facts subset binds only to facts_lookup']); continue; }
        const badTopic = f.topics.find((x) => !topics.has(x));
        const badTag = (f.tags ?? []).find((x) => !tags.has(x));
        if (badTopic || badTag) { out.push([`${ptr}/bind/facts`, badTopic ? `topic "${badTopic}" holds no fact` : `tag "${badTag}" is on no fact`]); continue; }
        const hit = lock.facts.some((x) => (x.visibility ?? 'public') === 'public' && f.topics.includes(x.topic) && (f.tags ?? []).every((t) => (x.tags ?? []).includes(t)));
        if (!hit) out.push([`${ptr}/bind/facts`, 'the filter selects no public fact']);
      }
    });
    return out;
  },

  // Voice (SPEC 6.4.26, 1.4.0). 032: one WARN per scope where approved voice is chosen (the default, each flow, each
  // node override); a lock below schema 1.2.0 with no voice section is read as approved without having chosen it, so
  // its implied default is not warned (D-058). 033: one ERROR per node in approved scope that would show nothing
  // approved, and per answer handler when the default is approved (not in a legacy lock, whose answers stay model
  // turns).
  'CM-LOCK-032': (lock) => {
    const out = [];
    const why = 'approved voice: only exact approved text reaches the user, so the bot sounds rigid, every line must be written and approved up front, and any question nobody foresaw gets the fallback line';
    if (lock.voice?.default === 'approved') out.push(['/voice/default', `the default is ${why}`]);
    lock.flows.forEach((f, fi) => {
      if (f.voice === 'approved') out.push([`/flows/${fi}/voice`, `flow ${f.id} is in ${why}`]);
      f.nodes.forEach((n, ni) => { if (n.voice === 'approved') out.push([`/flows/${fi}/nodes/${ni}/voice`, `node ${f.id}/${n.id} is in ${why}`]); });
    });
    return out;
  },

  'CM-LOCK-033': (lock) => {
    const out = [];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (!['say', 'ask', 'show', 'confirm', 'handoff', 'end'].includes(node.kind) || node.content_ref || (node.kind === 'end' && node.closing) || voiceAt(lock, state) !== 'approved') continue;
      out.push([ptr, `${node.kind} node ${state} is in approved voice and has no approved content`, { text: `Add a content_ref with the approved line for ${state}, or set this node (or its flow) to free voice so the model writes it.` }]);
    }
    if (!isLegacyVoice(lock) && voiceDefault(lock) === 'approved') {
      lock.intents.forEach((it, i) => {
        if (it.handler.kind === 'answer') out.push([`/intents/${i}/handler`, `answer handler of ${it.id} is in approved voice, so no model may write its answer`, { text: `Make the handler of ${it.id} a "content" handler with an approved answer the owner words, or set voice.default to free.` }]);
      });
    }
    return out;
  },

  // Facts prefetch (SPEC 6.4.5, 11.2, 1.4.0). 034: topics and tags exist among public facts; 035 (WARN, a lock that
  // prefetches, schema 1.2.0 on): an answer intent nothing can reach.
  'CM-LOCK-034': (lock) => {
    const out = [];
    const pub = lock.facts.filter(isPublic);
    const topicOk = (t) => pub.some((f) => f.topic === t);
    const tagOk = (t, topics) => pub.some((f) => topics.includes(f.topic) && (f.tags ?? []).includes(t));
    (lock.fact_topics ?? []).forEach((ft, i) => {
      if (!topicOk(ft.id)) { out.push([`/fact_topics/${i}/id`, `fact topic ${ft.id} holds no public fact`, { text: `Use a topic that holds a public fact, or remove fact_topics entry ${ft.id}.` }]); return; }
      (ft.tags ?? []).forEach((t, k) => { if (!tagOk(t.id, [ft.id])) out.push([`/fact_topics/${i}/tags/${k}/id`, `tag ${t.id} is carried by no public fact of topic ${ft.id}`, { text: `Tag a public fact of ${ft.id} with ${t.id}, or remove the tag recogniser.` }]); });
    });
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (!node.facts) continue;
      node.facts.topics.forEach((t, k) => { if (!topicOk(t)) out.push([`${ptr}/facts/topics/${k}`, `${state} prefetches topic ${t}, which holds no public fact`, { text: `Name a topic that holds a public fact in the facts of ${state}.` }]); });
      (node.facts.tags ?? []).forEach((t, k) => { if (!tagOk(t, node.facts.topics)) out.push([`${ptr}/facts/tags/${k}`, `${state} prefetches tag ${t}, which no public fact of its topics carries`, { text: `Name a tag carried by a public fact of ${node.facts.topics.join(', ')}, or drop it.` }]); });
    }
    const p = lock.facts_policy;
    if (p && !(Number.isInteger(p.max_facts) && p.max_facts >= 1 && p.max_facts <= 20)) out.push(['/facts_policy/max_facts', `max_facts ${p.max_facts} is outside 1 to 20`, { text: 'Set facts_policy.max_facts between 1 and 20 (the default is 8).' }]);
    return out;
  },

  'CM-LOCK-035': (lock) => {
    if (isLegacyVoice(lock)) return [];
    const out = [];
    const fts = new Map((lock.fact_topics ?? []).map((f) => [f.id, f]));
    lock.intents.forEach((it, i) => {
      const hs = [it.handler, ...(it.handler.switch_cases ?? [])].filter((h) => h.kind === 'answer');
      if (!hs.length || it.recogniser) return;
      const topics = hs.flatMap((h) => h.topics ?? []);
      if (topics.some((t) => fts.get(t)?.recogniser || (fts.get(t)?.tags ?? []).length)) return;
      out.push([`/intents/${i}`, `answer intent ${it.id} has no recogniser, and none of its topics (${topics.join(', ')}) has a topic or tag recogniser, so the prefetch never selects it: only carry-over or a follow-up facts_lookup reaches it`]);
    });
    return out;
  },

  // Cards (SPEC 6.4.23, 6.4.27, 14.1; 1.4.0). 036 image links; 037 the kind contracts; 038 record content.
  'CM-LOCK-036': (lock) => {
    const out = [];
    const langs = lock.meta.languages;
    lock.links.forEach((l, i) => {
      if ((l.kind ?? 'page') !== 'image') return;
      let u = null;
      try { u = new URL(l.url); } catch { /* reported below */ }
      if (!u || u.protocol !== 'https:' || u.search || u.hash || l.url.includes('?') || l.url.includes('#')) out.push([`/links/${i}/url`, `image link ${l.id} must be https with no query string or fragment`, { text: `Give image link ${l.id} a plain https URL with no ? or # part (the owner supplies it).` }]);
      // The host goes into the app's content security policy (img-src) verbatim (M5-EVAL E5-07): a plain DNS name only.
      else if (!plainImageHost(l.url)) out.push([`/links/${i}/url`, `image link ${l.id} must name a plain DNS host (letters, digits and hyphens in dot-separated labels, a letter TLD): no wildcard, credentials, IP address, port, "localhost" or separator characters`, { text: `Give image link ${l.id} a URL of the form https://<host.example>/<path>, on the host that serves the image (the owner supplies it).` }]);
      const missing = langs.filter((g) => !String(l.alt?.[g] ?? '').trim());
      if (missing.length) {
        // Mechanical fix (SPEC 9.3): the link's own label, approved with the link, becomes the missing alt text.
        const patch = l.alt ? missing.map((g) => ({ op: 'add', path: `/links/${i}/alt/${g}`, value: l.label[g] })) : [{ op: 'add', path: `/links/${i}/alt`, value: Object.fromEntries(langs.map((g) => [g, l.label[g]])) }];
        out.push([`/links/${i}/alt`, `image link ${l.id} has no alt text in ${missing.join(', ')}`, { text: `Add alt text in ${missing.join(', ')} to image link ${l.id}; its label can serve, or the owner words a better description.`, ...(missing.every((g) => l.label?.[g]) ? { patch } : {}) }]);
      }
    });
    const kindOf = (id) => { const l = lock.links.find((x) => x.id === id); return l ? (l.kind ?? 'page') : null; };
    (lock.records ?? []).forEach((r, i) => {
      for (const f of ['photo', 'image']) if (r[f] !== undefined && kindOf(r[f]) && kindOf(r[f]) !== 'image') out.push([`/records/${i}/${f}`, `record ${r.id}'s ${f} names ${r[f]}, which is not an image link`, { text: `Point ${f} of record ${r.id} at a links entry with kind image.` }]);
      const pages = [...(r.links ?? []).map((x, k) => [`/records/${i}/links/${k}`, x]), ...(r.join ? [[`/records/${i}/join`, r.join]] : []), ...(r.link ? [[`/records/${i}/link`, r.link]] : []), ...(r.where?.link ? [[`/records/${i}/where/link`, r.where.link]] : [])];
      for (const [ptr, id] of pages) if (kindOf(id) === 'image') out.push([ptr, `record ${r.id} names image link ${id} where a page link is needed`, { text: `Name a page link (kind page) at ${ptr}.` }]);
    });
    return out;
  },

  'CM-LOCK-037': (lock) => {
    const out = [];
    const content = new Set(lock.approved_content.map((c) => c.key));
    lock.components.forEach((c, ci) => {
      const ptr = `/components/${ci}`;
      c.actions.forEach((a, ai) => {
        // A higher-stakes commitment on a component that is no confirm point is CM-COMMIT-004's (one fault, one rule).
        const stakes = lock.commitments.find((m) => m.id === a.commitment)?.stakes;
        if (a.kind === 'commit' && !['confirm_card', 'handoff_card'].includes(c.kind) && (!stakes || stakes === 'low')) out.push([`${ptr}/actions/${ai}`, `${c.kind} ${c.id} carries commit action ${a.id}; only a confirm_card or handoff_card commits`, { text: `Remove commit action ${a.id}, or carry the commitment on a confirm_card.` }]);
        if (a.kind === 'navigate' && (a.gesture !== true || !(a.link_ref || KIND_CONTRACTS[c.kind]))) out.push([`${ptr}/actions/${ai}`, `link-out ${c.id}.${a.id} must be gesture-only with a link (a link_ref, or the selected record's links)`, { text: `Set gesture: true on ${c.id}.${a.id}${a.link_ref || KIND_CONTRACTS[c.kind] ? '' : ' and give it a link_ref'}; the server resolves the URL.` }]);
      });
      const k = KIND_CONTRACTS[c.kind];
      if (!k) return;
      const bad = c.actions.find((a) => !k.actions.includes(a.kind));
      if (bad) out.push([`${ptr}/actions`, `${c.kind} allows ${k.actions.length ? `only ${k.actions.join(', ')} actions` : 'no action (read-only in v1)'}; ${c.id} has ${bad.kind} action ${bad.id}`, { text: `Remove action ${bad.id} from ${c.id}.` }]);
      if (!(c.records ?? []).length) out.push([`${ptr}/records`, `${c.kind} ${c.id} names no records`, { text: `List the ${k.record} records ${c.id} may show in its records.` }]);
      if (k.maxRecords && (c.records ?? []).length > k.maxRecords) out.push([`${ptr}/records`, `${c.kind} ${c.id} lists ${c.records.length} records; it shows at most ${k.maxRecords}`, { text: `Keep at most ${k.maxRecords} records in ${c.id}.records.` }]);
      // 1.6.0 (D-307): an item ask is the visitor's own message, never a gesture; its label holds {item} exactly once in
      // every language, and the item's title fills it. A carousel's link-out opens each item's own record link.
      c.actions.forEach((a, ai) => {
        if (a.kind === 'ask' && k.itemAsk) {
          const text = lock.approved_content.find((x) => x.key === a.label_ref)?.text ?? {};
          const bad = lock.meta.languages.filter((g) => text[g] !== undefined && String(text[g]).split(ITEM_PLACEHOLDER).length !== 2); // a missing language is judged elsewhere
          if (a.gesture !== false) out.push([`${ptr}/actions/${ai}/gesture`, `item ask ${c.id}.${a.id} is sent as the visitor's message, not a gesture`, { text: `Set gesture: false on ${c.id}.${a.id}.`, patch: [{ op: 'replace', path: `${ptr}/actions/${ai}/gesture`, value: false }] }]);
          else if (bad.length) out.push([`${ptr}/actions/${ai}/label_ref`, `item ask ${c.id}.${a.id}: label ${a.label_ref} must hold ${ITEM_PLACEHOLDER} exactly once in ${bad.join(', ')}`, { text: `Word ${a.label_ref} with ${ITEM_PLACEHOLDER} once where the item's title goes, e.g. "Tell me more about ${ITEM_PLACEHOLDER}".` }]);
          // D-313: an optional short button label; it shows no item, so it holds no placeholder.
          if (a.button_ref && Object.values(lock.approved_content.find((x) => x.key === a.button_ref)?.text ?? {}).some((t) => String(t).includes(ITEM_PLACEHOLDER))) out.push([`${ptr}/actions/${ai}/button_ref`, `item ask ${c.id}.${a.id}: button label ${a.button_ref} must not hold ${ITEM_PLACEHOLDER}`, { text: `Word ${a.button_ref} as a short label with no item, e.g. "Tell me more".` }]);
        }
        if (a.kind === 'navigate' && c.kind === 'cover_carousel') {
          const linked = (c.records ?? []).some((id) => (lock.records ?? []).find((x) => x.id === id)?.link);
          if (a.link_ref || !linked) out.push([`${ptr}/actions/${ai}`, `link-out ${c.id}.${a.id} opens each item's own link: ${a.link_ref ? 'it takes no link_ref' : 'none of its records has a link'}`, { text: a.link_ref ? `Remove link_ref from ${c.id}.${a.id}, and give each cover record its page link (records[].link).` : `Give the cover records of ${c.id} a page link (records[].link), or remove ${a.id}.` }]);
        }
      });
      (c.records ?? []).forEach((id, ri) => { const r = (lock.records ?? []).find((x) => x.id === id); if (r && r.kind !== k.record) out.push([`${ptr}/records/${ri}`, `${c.kind} shows ${k.record} records; ${id} is a ${r.kind} record`, { text: `Name ${k.record} records only in ${c.id}.records.` }]); });
      for (const [name, def] of Object.entries(c.props)) {
        const pc = k.props[name];
        if (!pc) out.push([`${ptr}/props/${name}`, `${c.kind} has no prop ${name} (its props: ${Object.keys(k.props).join(', ')})`, { text: `Remove prop ${name} from ${c.id}.` }]);
        else if (!pc.sources.includes(def.source)) out.push([`${ptr}/props/${name}/source`, `${c.kind} prop ${name} takes source ${pc.sources.join(' or ')}, not ${def.source}`, { text: `Set ${c.id}.props.${name}.source to ${pc.sources[0]}.` }]);
      }
      for (const [name, pc] of Object.entries(k.props)) if (pc.required && !c.props[name]) out.push([`${ptr}/props`, `${c.kind} ${c.id} lacks its required prop ${name}`, { text: `Add prop ${name} (source ${pc.sources[0]}) to ${c.id}.`, patch: [{ op: 'add', path: `${ptr}/props/${name}`, value: { source: pc.sources[0], figure: Boolean(pc.figure) } }] }]);
      if (c.caps.max_bytes > k.maxBytes) out.push([`${ptr}/caps/max_bytes`, `${c.kind} caps max_bytes at ${k.maxBytes}`, { text: `Lower ${c.id}.caps.max_bytes to ${k.maxBytes} or less.`, patch: [{ op: 'replace', path: `${ptr}/caps/max_bytes`, value: k.maxBytes }] }]);
      if (c.kind === 'checklist_card') {
        const recs = (c.records ?? []).map((id) => (lock.records ?? []).find((x) => x.id === id)).filter(Boolean);
        const need = [...(recs.some((r) => r.variant === 'for_not_for') ? ['label.for', 'label.not_for'] : []), ...(recs.some((r) => r.items.some((it) => it.done_when)) ? ['label.done', 'label.todo'] : [])];
        for (const key of need) if (!content.has(key)) out.push([`${ptr}/records`, `checklist ${c.id} needs approved content ${key} for its labels`, { text: `Add approved content ${key} (kind label) in every language.` }]);
      }
      if (c.kind === 'cover_carousel') for (const key of ['label.previous', 'label.next']) if (!content.has(key)) out.push([`${ptr}/props/nav_labels`, `carousel ${c.id} needs approved content ${key} for its previous and next buttons`, { text: `Add approved content ${key} (kind label) in every language.` }]);
    });
    return out;
  },

  'CM-LOCK-038': (lock) => {
    const out = [];
    const langs = lock.meta.languages;
    const terms = (lang) => figureTerms(lock, lang);
    const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) };
    const figs = (text, lang) => extractFigures(String(text ?? ''), { profile: loadProfile(lang), terms: terms(lang), allow }).figures;
    const NEED = { member_count: ['number'], date: ['date'], start: ['time'], end: ['time'] };
    (lock.records ?? []).forEach((r, i) => {
      const ptr = `/records/${i}`;
      const texts = [];
      const lt = (p, v) => { if (v === undefined) return; if (typeof v === 'string') for (const g of langs) texts.push([p, g, v]); else for (const g of langs) for (const x of [v[g]].flat()) if (x !== undefined) texts.push([`${p}/${g}`, g, x]); };
      for (const f of ['name', 'role', 'bio', 'title', 'description', 'tags']) lt(`${ptr}/${f}`, r[f]);
      (r.items ?? []).forEach((it, k) => lt(`${ptr}/items/${k}/text`, it.text));
      (r.columns ?? []).forEach((c, k) => lt(`${ptr}/columns/${k}/title`, c.title));
      (r.cards ?? []).forEach((c, k) => { lt(`${ptr}/cards/${k}/title`, c.title); lt(`${ptr}/cards/${k}/owner_role`, c.owner_role); });
      const seen = new Set();
      for (const [p, g, t] of texts) {
        const f = figs(t, g)[0];
        if (f && !seen.has(p)) { seen.add(p); out.push([p, `record ${r.id} carries the figure "${f.raw}" in its text; a card's figures come from facts`, { text: `Remove "${f.raw}" from ${p}, and name a public fact for it (member_count, date, start, end) where the kind allows one.` }]); }
      }
      const facts = [...Object.keys(NEED).filter((k) => r[k]).map((k) => [`${ptr}/${k}`, r[k], NEED[k]]), ...(r.where?.place ? [[`${ptr}/where/place`, r.where.place, null]] : []),
        ...(r.cards ?? []).filter((c) => c.date).map((c) => [`${ptr}/cards/${r.cards.indexOf(c)}/date`, c.date, ['date']])];
      for (const [p, id, types] of facts) {
        const f = lock.facts.find((x) => x.id === id);
        if (!f) continue; // CM-LOCK-004's
        if (!isPublic(f)) out.push([p, `record ${r.id} names internal fact ${id}`, { text: `Name a public fact at ${p}.` }]);
        else if (types && !types.includes(f.value?.type)) out.push([p, `record ${r.id} needs a fact of value type ${types.join(' or ')} at ${p}; ${id} is ${f.value?.type ?? 'without a value'}`, { text: `Name a public fact whose value type is ${types.join(' or ')} at ${p}.` }]);
      }
      if (r.kind === 'person') {
        const d = lock.decisions.find((x) => x.id === r.consent_decision);
        // A consent decision is a records decision (M5-EVAL E5-12): a pricing or scope decision records no consent.
        if (d && !(d.status === 'approved' && d.by === 'owner' && d.scope === 'records')) out.push([`${ptr}/consent_decision`, `person record ${r.id} cites ${d.id}, which is not an approved owner decision with scope "records" recording consent`, { text: `Record the person's consent as an approved owner decision with scope "records" and cite it, or remove the person record.` }]);
      }
      // A board card names a role, never a person (SPEC 6.4.27; E5-12): an owner_role that holds a person record's name.
      (r.cards ?? []).forEach((c, k) => {
        if (!c.owner_role) return;
        const names = (lock.records ?? []).filter((x) => x.kind === 'person').flatMap((x) => (typeof x.name === 'string' ? [x.name] : Object.values(x.name ?? {}))).map((n) => matchFold(String(n))).filter(Boolean);
        const roles = typeof c.owner_role === 'string' ? [c.owner_role] : Object.values(c.owner_role);
        if (roles.some((v) => names.some((n) => findPhrase(matchFold(String(v)), n).length))) out.push([`${ptr}/cards/${k}/owner_role`, `board card ${c.id ?? k} of ${r.id} names a person (${roles[0]}) as its owner role; a board names roles, never people`, { text: `Give the card a role ("Workshop lead"), not a person's name.` }]);
      });
    });
    return out;
  },

  // Anonymous feedback (SPEC 16.9, 1.4.0; owner decision C-47, D-062): the intent, its flow, its one anonymous
  // commitment and the card's three choices.
  'CM-LOCK-039': (lock) => {
    const out = [];
    const anon = lock.commitments.filter((c) => c.anonymous);
    const flowCommitments = (flow) => [...new Set(flow.nodes.filter((n) => n.kind === 'confirm' && n.commitment).map((n) => n.commitment))];
    const feedbackFlows = new Set();
    lock.intents.forEach((it, i) => {
      if (it.kind !== 'anonymous_feedback') return;
      const ptr = `/intents/${i}`;
      const missing = lock.meta.languages.filter((g) => !(it.recogniser?.phrases?.[g] ?? []).length);
      if (missing.length) out.push([`${ptr}/recogniser`, `anonymous feedback intent ${it.id} has no recogniser phrases in ${missing.join(', ')}`, { text: `Add recogniser phrases (and corpora) in ${missing.join(', ')} to ${it.id}.` }]);
      if (it.handler.kind !== 'flow') { out.push([`${ptr}/handler`, `anonymous feedback intent ${it.id} needs a flow handler`, { text: `Give ${it.id} a flow handler: ask the feedback, confirm it on a card, thank the user.` }]); return; }
      const fi = lock.flows.findIndex((f) => f.id === it.handler.flow);
      const flow = lock.flows[fi];
      if (!flow) return; // CM-LOCK-004's
      feedbackFlows.add(flow.id);
      const ms = flowCommitments(flow);
      const m = lock.commitments.find((c) => c.id === ms[0]);
      if (ms.length !== 1 || !m?.anonymous) { out.push([`/flows/${fi}`, `feedback flow ${flow.id} must reach exactly one commitment, with anonymous: true (it reaches ${ms.join(', ') || 'none'})`, { text: `Make ${flow.id} confirm one commitment marked anonymous: true.` }]); return; }
      const mi = lock.commitments.indexOf(m);
      const slots = new Map(lock.slots.map((s) => [s.id, s]));
      const privacy = new Map(lock.privacy.fields.map((f) => [f.id, f]));
      const badSlot = m.readback_slots.find((s) => { const sl = slots.get(s); const pf = privacy.get(sl?.privacy_ref); return sl?.personal_data && !(pf?.kind === 'free_text' && pf.send_to_model === false); });
      if (badSlot) out.push([`/commitments/${mi}/readback_slots`, `anonymous commitment ${m.id} reads back ${badSlot}, a personal slot that is not free text kept from the model`, { text: `Read back only the feedback text (a free_text field with send_to_model: false) in ${m.id}.` }]);
      const goal = flow.nodes.find((n) => n.kind === 'end' && n.outcome === 'goal');
      if (!goal || goal.content_ref !== m.success_ref) out.push([`/flows/${fi}`, `the goal end node of ${flow.id} must say ${m.success_ref}, the commitment's thanks`, { text: `Put content_ref ${m.success_ref} on the goal end node of ${flow.id}.` }]);
      for (const n of flow.nodes) {
        for (const e of [n.next?.default, ...(n.next?.on ?? []).filter((r) => r.when.event === 'commit:ok').map((r) => r.to)].filter(Boolean)) {
          if (flow.nodes.find((x) => x.id === e)?.kind === 'handoff') out.push([`/flows/${fi}/nodes/${flow.nodes.indexOf(n)}/next`, `feedback flow ${flow.id} forces a hand-off (${n.id} leads to handoff node ${e}); the user may choose a person, never be sent to one`, { text: `Lead ${flow.id}/${n.id} to a non-hand-off node; keep the human route only.` }]);
        }
      }
      // C-47: the card offers "Yes, anonymously", "Yes, with my name" (only when feedback.allow_named) and "Don't send".
      const card = lock.components.find((c) => c.id === m.component);
      if (card) {
        const ci = lock.components.indexOf(card);
        const commits = card.actions.filter((a) => a.kind === 'commit' && a.commitment === m.id);
        const named = commits.filter((a) => 'name' in (a.payload_schema?.properties ?? {}));
        const allowNamed = lock.feedback?.allow_named ?? true;
        const dismiss = card.actions.filter((a) => a.kind === 'dismiss');
        if (commits.length - named.length !== 1 || named.length !== (allowNamed ? 1 : 0) || dismiss.length !== 1 || card.actions.some((a) => a.gesture !== true)) {
          out.push([`/components/${ci}/actions`, `feedback card ${card.id} must offer, as gestures, one anonymous send, ${allowNamed ? 'one send with a typed name' : 'no named send (feedback.allow_named is false)'} and one "don't send"`, { text: `Give ${card.id} gesture actions: a commit of ${m.id} with an empty payload, ${allowNamed ? `a commit of ${m.id} whose payload is { name }, ` : ''}and a dismiss.` }]);
        }
        // The payloads (D-063; M5-EVAL E5-08): the anonymous send and the dismiss take nothing; the named send exactly a
        // bounded name, so no client text reaches the transcript unredacted.
        const keys = (a) => Object.keys(a.payload_schema?.properties ?? {});
        card.actions.forEach((a, k) => {
          const named1 = a.kind === 'commit' && keys(a).includes('name');
          const nm = a.payload_schema?.properties?.name;
          const bad = named1
            ? keys(a).length !== 1 || nm?.type !== 'string' || !(nm.maxLength <= 80) || JSON.stringify(a.payload_schema.required ?? []) !== '["name"]'
            : (a.kind === 'commit' || a.kind === 'dismiss') && keys(a).length > 0;
          if (bad) out.push([`/components/${ci}/actions/${k}/payload_schema`, named1 ? `the named send ${a.id} of ${card.id} must take exactly { name: string, required, maxLength at most 80 }` : `${a.id} of ${card.id} must take an empty payload`,
            { text: named1 ? `Give ${a.id} the payload schema { name: { type: string, maxLength: 80 } }, required [name], and nothing else.` : `Give ${a.id} an empty payload schema.` }]);
        });
      }
    });
    // An anonymous commitment is reachable from no other intent.
    for (const m of anon) {
      const mi = lock.commitments.indexOf(m);
      const others = lock.flows.filter((f) => !feedbackFlows.has(f.id) && f.nodes.some((n) => n.commitment === m.id));
      const viaIntent = lock.intents.filter((it) => it.kind !== 'anonymous_feedback' && (others.some((f) => f.id === it.handler.flow) || (it.handler.switch_cases ?? []).some((c) => others.some((f) => f.id === c.flow))));
      if (others.length || viaIntent.length || lock.components.find((c) => c.id === m.component)?.allowed_states.includes('free')) out.push([`/commitments/${mi}`, `anonymous commitment ${m.id} is reachable outside its feedback flow (${[...others.map((f) => `flow ${f.id}`), ...viaIntent.map((x) => `intent ${x.id}`)].join(', ') || 'its card is allowed in free'})`, { text: `Reach ${m.id} only from the anonymous feedback flow.` }]);
    }
    return out;
  },

  // The contact step (1.5.0; D-068): the fields a person may type into the hand-off card, each a declared privacy field
  // kept only for the reply, with its purpose and retention lines; the send payload takes exactly those fields.
  'CM-LOCK-040': (lock) => {
    const out = [];
    const c = lock.escalation?.payload?.contact;
    if (!c || !Array.isArray(c.fields) || c.enabled !== true) return out;
    const privacy = new Map(lock.privacy.fields.map((f) => [f.id, f]));
    const ptr = '/escalation/payload/contact';
    const kinds = [];
    c.fields.forEach((x, k) => {
      const f = privacy.get(x.field);
      if (!f) return; // CM-LOCK-004's
      const fi = lock.privacy.fields.indexOf(f);
      kinds.push(f.kind);
      const wrong = [
        !['name', 'email', 'phone'].includes(f.kind) && `kind ${f.kind} (name, email or phone)`,
        f.may_ask !== true && 'may_ask true', f.keep !== 'commit-record' && 'keep commit-record', f.echo !== 'never' && 'echo never',
        f.send_to_model !== false && 'send_to_model false', !f.retention_ref && 'a retention_ref (how long it is kept, approved text)',
      ].filter(Boolean);
      if (wrong.length) out.push([`/privacy/fields/${fi}`, `contact field ${f.id} (${ptr}/fields/${k}) needs ${wrong.join(', ')}`, { text: `Declare privacy field ${f.id} as a name, email or phone field with may_ask true, keep commit-record, echo never, send_to_model false, a purpose_ref and a retention_ref the owner approves.` }]);
    });
    if (new Set(kinds).size !== kinds.length) out.push([`${ptr}/fields`, `the contact step asks for the same kind of detail twice (${kinds.join(', ')})`, { text: 'Ask for each kind of contact detail (name, email, phone) at most once.' }]);
    else if (kinds.length && !kinds.some((k) => k === 'email' || k === 'phone')) out.push([`${ptr}/fields`, 'the contact step asks for no email or phone, so a person cannot reply', { text: 'Add an email or phone field to the contact step, or turn the step off.' }]);
    const want = new Set(c.fields.map((x) => x.field));
    lock.components.forEach((comp, ci) => {
      if (comp.kind !== 'handoff_card') return;
      comp.actions.forEach((a, ai) => {
        if (a.kind !== 'commit') return;
        const sch = a.payload_schema?.properties?.contact;
        const props = sch?.properties ?? {};
        const ok = sch?.type === 'object' && sch.additionalProperties === false && !(sch.required ?? []).length
          && Object.keys(props).length === want.size && [...want].every((id) => props[id]?.type === 'string' && props[id].maxLength >= 1 && props[id].maxLength <= 254);
        if (!ok) out.push([`/components/${ci}/actions/${ai}/payload_schema`, `the send action ${a.id} of ${comp.id} must take contact: { ${[...want].join(', ')} }, each an optional string of at most 254 characters, and nothing else in contact`, { text: `Give ${a.id} the payload property contact: an object with additionalProperties false, no required keys, and one string property (maxLength 254) per contact field: ${[...want].join(', ')}.` }]);
      });
    });
    return out;
  },

  // Hand-off channels with fallback (1.5.0; D-069): an ordered chain, secrets only in the environment.
  'CM-LOCK-041': (lock) => {
    const out = [];
    const channels = lock.escalation?.channels ?? [];
    const byId = new Map(channels.map((x) => [x.id, x]));
    const secretUrl = /:\/\/[^\s/]*@|hooks\.slack\.com|\/hooks\/|\/services\/|[?&](key|token|secret|sig|signature|api_key|apikey)=/i;
    channels.forEach((ch, i) => {
      const ptr = `/escalation/channels/${i}`;
      if (ch.kind === 'slack_webhook' && !ch.env) out.push([ptr, `slack_webhook channel ${ch.id} names no env (the server variable that holds its webhook URL)`, { text: `Give ${ch.id} env: the name of the server environment variable that holds the webhook URL (for example CM_SLACK_WEBHOOK_URL); never put the URL in the lock.` }]);
      if (secretUrl.test(ch.address) || (ch.kind === 'slack_webhook' && /:\/\//.test(ch.address))) out.push([`${ptr}/address`, `channel ${ch.id} holds a webhook URL or a credential in its address; secrets live only in the environment`, { text: `Replace the address of ${ch.id} with what a person may read (a channel name or a mailbox) and move the secret into the environment variable named by env.` }]);
      if (ch.fallback === undefined) return;
      if (ch.fallback === ch.id) { out.push([`${ptr}/fallback`, `channel ${ch.id} falls back to itself`, { text: `Point the fallback of ${ch.id} at another channel, or remove it.` }]); return; }
      const seen = new Set([ch.id]);
      for (let c = byId.get(ch.fallback); c; c = c.fallback ? byId.get(c.fallback) : undefined) {
        if (seen.has(c.id)) { out.push([`${ptr}/fallback`, `the fallback chain from ${ch.id} returns to ${c.id}`, { text: 'Make the fallback chain end: each channel names the next one to try, and the last names none.' }]); break; }
        seen.add(c.id);
      }
    });
    return out;
  },

  // The AI summary always included (1.5.0; D-070).
  'CM-LOCK-042': (lock) => {
    const out = [];
    const pay = lock.escalation?.payload;
    if (pay?.brief?.summary_removable !== false) return out;
    const ptr = '/escalation/payload/brief';
    if (pay.brief.summary !== true || !pay.fields.includes('brief')) out.push([ptr, 'summary_removable is false, but the brief or its AI summary is off', { text: 'Put "brief" in escalation.payload.fields and set brief.summary to true, or drop summary_removable.' }]);
    const label = lock.approved_content.find((x) => x.key === 'label.summary_attached');
    if (!label || label.kind !== 'label') out.push([ptr, 'summary_removable is false, but no approved label "label.summary_attached" states on the card that a summary is attached', { text: 'Add approved content label.summary_attached (kind label) in every language, worded by the owner, for example "A short AI summary of this conversation is attached."' }]);
    lock.components.forEach((comp, ci) => {
      if (comp.kind !== 'handoff_card') return;
      if (comp.props?.summary_notice?.source !== 'session') out.push([`/components/${ci}/props`, `hand-off card ${comp.id} declares no session prop summary_notice, so the card cannot state that the summary is attached`, { text: `Add the prop summary_notice: { source: "session", figure: false } to ${comp.id}.` }]);
      comp.actions.forEach((a, ai) => {
        if (a.kind === 'commit' && 'include_summary' in (a.payload_schema?.properties ?? {})) out.push([`/components/${ci}/actions/${ai}/payload_schema`, `the send action ${a.id} of ${comp.id} still takes include_summary, so the summary could be removed`, { text: `Remove include_summary from the payload schema of ${a.id}.` }]);
      });
    });
    return out;
  },

  // Non-urgent wellbeing (1.5.0; D-071): a kind approved line and an offer of a person, distinct from crisis.
  'CM-LOCK-043': (lock) => {
    const out = [];
    const content = new Map(lock.approved_content.map((c) => [c.key, c]));
    const freeCard = lock.components.some((c) => c.kind === 'handoff_card' && c.allowed_states.includes('free'));
    (lock.escalation?.triggers ?? []).forEach((t, i) => {
      if (t.kind !== 'wellbeing') return;
      const ptr = `/escalation/triggers/${i}`;
      const missing = lock.meta.languages.filter((g) => !(t.recogniser?.phrases?.[g] ?? []).length);
      if (missing.length) out.push([`${ptr}/recogniser`, `wellbeing trigger ${t.id} has no recogniser phrases in ${missing.join(', ')}`, { text: `Add recogniser phrases and corpora in ${missing.join(', ')} to ${t.id}; the owner approves them.` }]);
      if (t.action !== 'offer-handoff') out.push([`${ptr}/action`, `wellbeing trigger ${t.id} must offer the hand-off (action offer-handoff), never force or end it`, { text: `Set the action of ${t.id} to offer-handoff.` }]);
      if (content.get(t.content_ref) && content.get(t.content_ref).kind !== 'wellbeing') out.push([`${ptr}/content_ref`, `wellbeing trigger ${t.id} answers with ${t.content_ref}, which is not wellbeing-kind content`, { text: `Answer ${t.id} with approved content of kind wellbeing: it acknowledges, says the assistant is not a counsellor, and offers a person.` }]);
      (t.cases ?? []).forEach((c, k) => {
        const kind = c.content_ref ? content.get(c.content_ref)?.kind : 'wellbeing';
        if ((c.action && !['offer-handoff', 'say'].includes(c.action)) || (kind && kind !== 'wellbeing')) out.push([`${ptr}/cases/${k}`, `a case of wellbeing trigger ${t.id} may only keep wellbeing content and offer the hand-off or say the line`, { text: `Give case ${k} of ${t.id} wellbeing-kind content and the action offer-handoff or say.` }]);
      });
      if (!freeCard) out.push([ptr, `wellbeing trigger ${t.id} offers a person, but no hand-off card is allowed in state free`, { text: 'Allow a handoff_card in state free (allowed_states), or give the trigger a case that says the line only.' }]);
    });
    return out;
  },

  // 1.7.0 (PLAN step 62, D-310; SPEC 6.4.28): demo time presets. Ids (CM-LOCK-009), the content reference (CM-LOCK-004),
  // languages (CM-LOCK-006), corpora (CM-LOCK-007) and dates (CM-LOCK-001, schema format date) are judged where every
  // other entry's are; this rule judges what only a preset has.
  'CM-LOCK-047': (lock) => {
    const out = [];
    const presets = lock.demo_presets ?? [];
    const content = new Map(lock.approved_content.map((c) => [c.key, c]));
    const switches = new Map(lock.switches.map((w) => [w.id, w]));
    const crises = (lock.escalation?.triggers ?? []).filter((t) => t.kind === 'crisis' && t.recogniser);
    let reset = null;
    presets.forEach((p, i) => {
      const ptr = `/demo_presets/${i}`;
      if (isReset(p)) {
        if (reset) out.push([ptr, `preset ${p.id} is a second reset (date null, no switches); preset ${reset} is the reset already`, { text: `Keep one reset preset: remove ${p.id}, or merge its phrases into ${reset}.` }]);
        else reset = p.id;
      }
      for (const id of Object.keys(p.switches).sort()) {
        const sw = switches.get(id);
        const v = p.switches[id];
        if (!sw) out.push([`${ptr}/switches/${id}`, `preset ${p.id} sets switch ${id}, which the lock does not declare`, { text: `Remove ${id} from preset ${p.id}, or declare the switch in switches[] first.` }]);
        else if (sw.type === 'boolean' ? typeof v !== 'boolean' : !(sw.values ?? []).includes(v)) out.push([`${ptr}/switches/${id}`, `preset ${p.id} sets switch ${id} to ${JSON.stringify(v)}, which is not a value it declares (${sw.type === 'boolean' ? 'true or false' : (sw.values ?? []).join(', ')})`, { text: `Set ${id} in preset ${p.id} to one of the values switch ${id} declares.` }]);
      }
      const c = content.get(p.content_ref);
      if (c && c.kind !== 'confirm') out.push([`${ptr}/content_ref`, `preset ${p.id} answers with ${p.content_ref}, which is ${c.kind} content; a preset's line is kind confirm`, { text: `Make ${p.content_ref} approved content of kind confirm that says what the bot now answers as (the owner words it).` }]);
      for (const lang of lock.meta.languages) {
        const folds = foldsFor(lock, lang);
        (p.recogniser.corpus.must_match[lang] ?? []).forEach((sentence, k) => {
          const at = `${ptr}/recogniser/corpus/must_match/${lang}/${k}`;
          const other = presets.find((q) => q !== p && matchRecogniser(q.recogniser, sentence, lang, folds).hit);
          if (other) out.push([at, `"${sentence}" (${lang}) fires preset ${p.id} and preset ${other.id}; the first in lock order would take it`, { text: `Narrow the phrases of ${p.id} or ${other.id} so each must-match sentence fires one preset.` }]);
          const crisis = crises.find((t) => matchRecogniser(t.recogniser, sentence, lang, folds).hit);
          if (crisis) out.push([at, `"${sentence}" (${lang}) also fires crisis trigger ${crisis.id}, which wins, so preset ${p.id} never answers it`, { text: `Replace the sentence, or narrow the phrases of ${p.id}: a crisis message is never a demo preset.` }]);
        });
      }
    });
    return out;
  },

  // 1.7.0 (PLAN step 63, D-317): per-answer ratings. The references resolve (CM-LOCK-004), every language has its text
  // (CM-LOCK-006) and each text is unchanged by its display fold (CM-LOCK-010), as for all approved content; this rule
  // judges what only a rating label must be: a label, and free of figures (a figure on a feedback button has no source).
  // D-325: the optional line `label.superseded` (the note on a card a newer one replaced, GI-50) is judged here too: when the
  // lock has it, it is kind label and holds no figure in any language, the same two conditions as a rating label.
  'CM-LOCK-048': (lock) => {
    const out = [];
    const sup = lock.approved_content.find((c) => c.key === SUPERSEDED_KEY);
    if (sup) {
      const ptr = `/approved_content/${lock.approved_content.indexOf(sup)}`;
      const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) };
      if (sup.kind !== 'label') out.push([`${ptr}/kind`, `${sup.key} is ${sup.kind} content; the superseded note is kind label`, { text: `Make ${sup.key} approved content of kind label (placement on_demand), worded by the owner.` }]);
      else for (const lang of lock.meta.languages) {
        const f = extractFigures(String(sup.text?.[lang] ?? ''), { profile: loadProfile(lang), terms: figureTerms(lock, lang), allow }).figures[0];
        if (f) { out.push([`${ptr}/text`, `${sup.key} carries the figure "${f.raw}" (${lang}); the superseded note holds no figure`, { text: `Reword ${sup.key} without "${f.raw}" (the owner approves the wording).` }]); break; }
      }
    }
    if (!lock.ratings) return out;
    const content = new Map(lock.approved_content.map((c) => [c.key, c]));
    const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) };
    // D-326: the thumbs-down reasons' labels are rating labels too (same kind and figure checks), at /ratings/reasons/<i>/label_ref.
    const refs = [...RATING_REFS.map((k) => [lock.ratings[k], `/ratings/${k}`]), ...(lock.ratings.reasons ?? []).map((r, i) => [r?.label_ref, `/ratings/reasons/${i}/label_ref`])];
    // D-326: a reason's label is its own line: not one of the eight rating labels, and not shared with another reason (two
    // chips, or a chip and a thumb, would read the same to the visitor and to the owner).
    const used = new Set(RATING_REFS.map((k) => lock.ratings[k]));
    (lock.ratings.reasons ?? []).forEach((r, i) => {
      if (used.has(r?.label_ref)) out.push([`/ratings/reasons/${i}/label_ref`, `reason label ${r.label_ref} is already the label of another rating line; each reason has its own label`, { text: `Give reason ${r.id} its own approved label content (kind label), worded by the owner.` }]);
      used.add(r?.label_ref);
    });
    sameTextReasons(lock, content, out);
    for (const [ref, ptr] of refs) {
      const c = content.get(ref);
      if (!c) continue;
      if (c.kind !== 'label') { out.push([ptr, `rating label ${c.key} is ${c.kind} content; a rating label is kind label`, { text: `Make ${c.key} approved content of kind label (placement on_demand), worded by the owner.` }]); continue; }
      for (const lang of lock.meta.languages) {
        const f = extractFigures(String(c.text?.[lang] ?? ''), { profile: loadProfile(lang), terms: figureTerms(lock, lang), allow }).figures[0];
        if (f) { out.push([ptr, `rating label ${c.key} carries the figure "${f.raw}" (${lang}); a rating label holds no figure`, { text: `Reword ${c.key} without "${f.raw}" (the owner approves the wording).` }]); break; }
      }
    }
    return out;
  },

  // D-320: fact cards. A fact may name the records it is about (`cards: [{ component, record }]`); facts_lookup then
  // gives the model the exact show call. Each pair must be a call the model can make: the component exists and is
  // record-fed with one record per card (not a carousel, whose `selected` is a list), and lists the record.
  'CM-LOCK-049': (lock) => {
    const out = [];
    const comps = new Map(lock.components.map((c) => [c.id, c]));
    lock.facts.forEach((f, fi) => (f.cards ?? []).forEach((c, ci) => {
      const ptr = `/facts/${fi}/cards/${ci}`;
      const comp = comps.get(c.component);
      if (!comp) { out.push([`${ptr}/component`, `fact ${f.id} names card component ${c.component}, which the lock does not declare`]); return; }
      if (!Array.isArray(comp.records) || KIND_CONTRACTS[comp.kind]?.pick === 'many') { out.push([`${ptr}/component`, `fact ${f.id} names component ${c.component} (${comp.kind}), which is not a one-record card`, { text: `Name a record-fed card that shows one record (profile_card, cover_card and the like).` }]); return; }
      if (!comp.records.includes(c.record)) out.push([`${ptr}/record`, `fact ${f.id} names record ${c.record}, which component ${c.component} does not list`, { text: `Add ${c.record} to the records of ${c.component}, or name a record it lists.` }]);
    }));
    return out;
  },

  // D-324: component guidance. A component may carry `use_when` and `avoid_when` lines per language that the derived prompt
  // prints beside it. Counts, lengths and the presence of each language are the schema's and CM-LOCK-006's; this rule
  // judges what an advice line must be, with every finding under this one rule (one place to read and to fix):
  //   - no figure, no URL, e-mail or domain;
  //   - the text checks a register example gets (CM-PERSONA-008: display fold, banned phrases, substitutes, forbidden
  //     term labels; `exampleProblems`), plus a self-claim and a completion claim, because the prompt would otherwise
  //     carry a line that tells the model to say what the same prompt forbids;
  //   - every tool it names is a tool of this lock: `show_<id>` (any case, `_`, `-`, NFKC, invisible characters
  //     dropped) and any other `snake_case` identifier must be in the tool table;
  //   - a language with no line where another language has some, and a language whose external profile lacks the two
  //     headings the prompt prints (`prompt.useWhen`, `prompt.avoidWhen`).
  // Advice the model may ignore is a known miss (docs/BLIND-SPOTS.md, 21); the hard limits stay elsewhere.
  'CM-LOCK-050': (lock) => {
    const out = [];
    const tools = new Set(toolTable(lock).map((t) => t.id.toLowerCase()));
    const allow = { links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) };
    const headingsChecked = new Set();
    lock.components.forEach((comp, ci) => {
      for (const list of ['use_when', 'avoid_when']) {
        const lists = comp.guidance?.[list];
        if (!lists) continue;
        const present = lock.meta.languages.filter((l) => Array.isArray(lists[l]));
        // A missing language is CM-LOCK-006's; an empty one beside a language with lines is this rule's.
        if (present.some((l) => lists[l].length)) {
          for (const lang of present.filter((l) => !lists[l].length)) out.push([`/components/${ci}/guidance/${list}/${lang}`, `guidance ${list} of ${comp.id} has no ${lang} line, though another language has some`, { text: `Write the ${lang} ${list} lines of ${comp.id} (the owner or a translator supplies them), or empty every language.` }]);
        }
        for (const lang of present) {
          if (lists[lang].length && !headingsChecked.has(lang)) {
            headingsChecked.add(lang);
            const g = guidanceFor(lang);
            if (g && !(g.useWhen && g.avoidWhen)) out.push([`/components/${ci}/guidance/${list}/${lang}`, `${comp.id} has guidance in ${lang}, but the ${lang} profile's prompt block lacks useWhen or avoidWhen (the headings the prompt prints over the lines); the derivation would stop`, { text: `Add prompt.useWhen and prompt.avoidWhen to profiles/${lang}.json (references/profiles.md), then freeze again.` }]);
          }
          const profile = loadProfile(lang);
          const folds = foldsFor(lock, lang);
          const selfClaims = [...(lock.banned.self_claims?.[lang] ?? []), ...(profile?.baseline?.selfClaims ?? [])];
          lists[lang].forEach((line, k) => {
            if (typeof line !== 'string') return;
            const ptr = `/components/${ci}/guidance/${list}/${lang}/${k}`;
            const what = `guidance line of ${comp.id} (${list}, ${lang})`;
            const f = extractFigures(line, { profile, terms: figureTerms(lock, lang), allow }).figures[0];
            if (f) out.push([ptr, `${what} carries the figure "${f.raw}"; a guidance line holds no figure`, { text: `Reword the line without "${f.raw}"; guidance says which card fits, never a value.` }]);
            const link = findLinks(line, profile)[0];
            if (link) out.push([ptr, `${what} carries the ${link.kind} "${link.raw}"; a guidance line holds no link or address`, { text: `Remove "${link.raw}"; a link or address comes from the lock, not from guidance.` }]);
            for (const p of voicePart.exampleProblems(lock, line, lang, { figures: false, cap: false })) out.push([ptr, `${what} ${p}`, { text: `Reword the line (the owner approves it) so it holds nothing the lock bans or folds.` }]);
            const self = selfClaimIn(line, selfClaims, lang, folds);
            if (self) out.push([ptr, `${what} makes the self-claim "${self}"; the prompt would tell the model to say what it forbids`, { text: `Remove "${self}"; guidance never speaks for a person.` }]);
            const claim = findClaim(lock, line, lang);
            if (claim) out.push([ptr, `${what} makes the completion claim "${claim.phrase}"; only a button and the app's own line may say something is done`, { text: `Reword the line without "${claim.phrase}"; say when to show the card, not that something happened.` }]);
            const raw = line.normalize('NFKC').replace(/\p{Cf}/gu, '');
            const n = raw.toLowerCase();
            const named = new Set([...n.matchAll(/\bshow[_-][a-z0-9]+(?:[_-][a-z0-9]+)*/g), ...n.matchAll(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g)].map((m) => m[0].replace(/-/g, '_')));
            // E72-06, E72-11: a camelCase or PascalCase show name is a tool name too, split on case boundaries and acronym
            // runs (ShowBookingWizard is show_booking_wizard, showSTARTOptions is show_start_options). An all-caps name has no
            // boundary to split on: it counts as a tool only when it spells one with the underscores dropped (blind spot 21).
            const camel = raw.matchAll(/\b[Ss][Hh][Oo][Ww][A-Z][A-Za-z0-9]*/g);
            for (const m of camel) named.add(m[0] === m[0].toUpperCase() ? capsShowName(m[0], tools) : m[0].replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase());
            named.delete(null);
            for (const t of named) if (!tools.has(t)) out.push([ptr, `${what} names ${t}, which is not a tool of this lock${tools.has(`show_${t}`) ? ` (did you mean show_${t}?)` : ''}`, { text: `Name a tool or show_<id> of this lock, or describe the card in words.` }]);
          });
        }
      }
    });
    return out;
  },

  // D-328: next-step chips. An intent may name an option_chips instance (`next`) that the server appends after its answer or
  // content turn. The instance must be one the server can draw there: declared, option_chips, allowed in `free`, with lock
  // options (the approved labels), and none of its options leads back to the intent that declares it.
  'CM-LOCK-051': (lock) => {
    const out = [];
    const comps = new Map(lock.components.map((c) => [c.id, c]));
    lock.intents.forEach((it, ii) => {
      if (it.next === undefined) return;
      const ptr = `/intents/${ii}/next`;
      const comp = comps.get(it.next);
      if (!comp) { out.push([ptr, `intent ${it.id} names next component ${it.next}, which the lock does not declare`, { text: `Name an option_chips component of this lock in next, or remove next from ${it.id}.` }]); return; }
      if (comp.kind !== 'option_chips') { out.push([ptr, `intent ${it.id} names next component ${it.next} (${comp.kind}), which is not option_chips`, { text: `Name an option_chips component in next: only chips with approved labels can follow an answer.` }]); return; }
      if (!comp.allowed_states.includes('free')) { out.push([ptr, `intent ${it.id} names next component ${it.next}, which is not allowed in state free (allowed: ${comp.allowed_states.join(', ')})`, { text: `Add "free" to the allowed_states of ${it.next}, or name chips that are allowed in free.` }]); return; }
      if (!Array.isArray(comp.options) || !comp.options.length) { out.push([ptr, `intent ${it.id} names next component ${it.next}, which has no lock options`, { text: `Give ${it.next} options (approved labels that route to intents or content), or name other chips.` }]); return; }
      const bound = Object.entries(comp.props ?? {}).find(([, d]) => d.source === 'bound');
      if (bound) { out.push([ptr, `intent ${it.id} names next component ${it.next}, whose prop ${bound[0]} is bound to a tool output; the server renders the chips with no model input and no tool call`, { text: `Give ${bound[0]} a lock source, or name chips with no bound prop.` }]); return; }
      // E72-03: the server draws next chips on every declaring turn; a repeat window on them would deny the model's own show while
      // the server draws the same card in the same turn, so the owner's window would silently not hold.
      if (comp.repeat) { out.push([ptr, `intent ${it.id} names next component ${it.next}, which declares a repeat window; the server draws next-step chips on every declaring turn and the window does not govern them`, { text: `Remove repeat from ${it.next}, or name other chips in next.` }]); return; }
      // The chips follow an answer or a content line that is not a refusal (E69-03, E69-08): any other handler never draws them.
      const variants = [it.handler, ...(it.handler?.switch_cases ?? [])].filter(Boolean);
      const drawn = variants.filter((v) => v.kind === 'answer' || v.kind === 'content');
      if (!drawn.length) { out.push([ptr, `intent ${it.id} names next component ${it.next}, but its handler (${variants.map((v) => v.kind).join(', ')}) never plays an answer or a content line, so the chips are never shown`, { text: `Remove next from ${it.id}: next-step chips follow an answer or content turn only.` }]); return; }
      const shaped = shapedKeys(lock);
      const kindOfLine = (k) => (lock.approved_content ?? []).find((c) => c.key === k)?.kind;
      const refusal = drawn.find((v) => v.kind === 'content' && (shaped.has(v.content_ref) || ['crisis', 'wellbeing', 'handoff'].includes(kindOfLine(v.content_ref))));
      if (refusal) { out.push([ptr, `intent ${it.id} names next component ${it.next}, but its line ${refusal.content_ref} is ${shaped.has(refusal.content_ref) ? 'a refusal' : `a ${kindOfLine(refusal.content_ref)} line`}; no chips follow it`, { text: `Remove next from ${it.id}, or give it a content line that is an ordinary answer.` }]); return; }
      // D-330 (F-132): the intent must be able to owe the chips at all. It routes (a recogniser of a routing kind fires, or a
      // chip option routes to it), or, informational with an answer, it is answered from the facts (transition.mjs
      // answeredIntent): by its own recogniser, or, with none, by a handler topic whose fact_topics entry has a phrase
      // recogniser. A deprecated intent never owes them (E73-02). Otherwise the chips never show.
      if (it.deprecated) { out.push([ptr, `intent ${it.id} names next component ${it.next}, but it is deprecated: nothing routes to it or answers it, so the chips are never shown`, { text: `Remove next from ${it.id}, or stop deprecating it.` }]); return; }
      if (!canOweNext(lock, it, drawn)) { out.push([ptr, `intent ${it.id} names next component ${it.next}, but nothing ever plays its answer: it is informational, so it never routes, no chips allowed in free route to it, ${it.recogniser ? 'and its handler plays no answer' : `and no fact_topics phrase recogniser selects its topics (${drawn.flatMap((v) => v.topics ?? []).join(', ') || 'none'})`}, so the chips are never shown`, { text: `Give a fact_topics entry for one of ${it.id}'s topics a recogniser, give ${it.id} its own recogniser, or remove next from ${it.id}.` }]); return; }
      // D-331: another intent always wins the turns that would show these chips (blind spot 24 before D-331).
      const shadow = alwaysShadowed(lock, it);
      if (shadow) { out.push([ptr, `intent ${it.id} names next component ${it.next}, but on every sentence of its corpus another intent claims the turn (${shadow === 'none' ? 'none claims it' : `first ${shadow}`}), so the chips are never shown`, { text: `Give ${it.id} a recogniser or topic phrases that it wins (the user's words name it first, or an exact tie falls to it by lock order), or remove next from ${it.id}.` }]); return; }
      const back = comp.options.find((o) => o.routes_to?.intent === it.id);
      if (back) out.push([ptr, `intent ${it.id} names next component ${it.next}, whose option ${back.id} routes back to ${it.id}`, { text: `Remove option ${back.id} from ${it.next}, or name chips that do not lead back to ${it.id}.` }]);
    });
    return out;
  },

  'CM-FLOW-001': (lock) => {
    const out = [];
    lock.flows.forEach((flow, fi) => {
      if (!flow.nodes.some((n) => n.id === flow.start)) return;
      const r = reachable(lock, flow);
      flow.nodes.forEach((n, ni) => { if (!r.has(n.id)) out.push([`/flows/${fi}/nodes/${ni}`, `node ${flow.id}/${n.id} is not reachable from start`]); });
    });
    return out;
  },

  'CM-FLOW-002': (lock) => {
    const out = [];
    for (const { flow, node, ptr, state } of flowNodes(lock)) {
      if (node.kind === 'end') continue;
      for (const ev of eventsFor(lock, flow.id, node.id)) {
        if (node.kind === 'tool' && ev !== 'ok') continue;
        if (!edgeTarget(node, ev, { slots: {} })) out.push([`${ptr}/next`, `${state} has no edge for event ${ev}`]);
      }
    }
    return out;
  },

  'CM-FLOW-003': (lock) => {
    const out = [];
    lock.flows.forEach((flow) => {
      const IN = forward(lock, flow, new Set(), (node, e, s) => (node.kind === 'ask' && e.kind === 'default' ? new Set([...s, node.slot]) : s));
      flow.nodes.forEach((node, ni) => {
        if (!IN.has(node.id)) return;
        const have = IN.get(node.id);
        const ptr = `/flows/${lock.flows.indexOf(flow)}/nodes/${ni}`;
        const uses = [];
        for (const [k, a] of Object.entries(node.args ?? {})) if (a.slot) uses.push([`${ptr}/args/${k}`, a.slot]);
        (node.next?.on ?? []).forEach((r, i) => { if (r.when.slot && !(node.kind === 'ask' && node.slot === r.when.slot)) uses.push([`${ptr}/next/on/${i}`, r.when.slot]); });
        if (node.kind === 'confirm') for (const s of lock.commitments.find((c) => c.id === node.commitment)?.preconditions ?? []) uses.push([`${ptr}/commitment`, s]);
        for (const [p, s] of uses) if (!have.has(s)) out.push([p, `slot ${s} is used at ${flow.id}/${node.id} but is not filled on every path to it`]);
      });
    });
    return out;
  },

  'CM-FLOW-004': (lock) => {
    const out = [];
    for (const { flow, node, ptr, state } of flowNodes(lock)) {
      if (node.kind !== 'tool') continue;
      for (const ev of eventsFor(lock, flow.id, node.id)) {
        if (ev === 'ok') continue;
        if (!edgeTarget(node, ev, { slots: {} })) out.push([`${ptr}/next`, `tool node ${state} has no ${ev} edge`]);
      }
    }
    return out;
  },

  'CM-FLOW-005': (lock) => {
    const out = [];
    lock.flows.forEach((flow, fi) => {
      for (const comp of cycles(lock, flow)) {
        if (!comp.some((id) => WAITS(lock, flow.nodes.find((n) => n.id === id)))) out.push([`/flows/${fi}`, `cycle ${comp.map((x) => `${flow.id}/${x}`).join(' -> ')} has no node that waits for the user`]);
      }
    });
    return out;
  },

  'CM-FLOW-006': (lock) => {
    const out = [];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (!node.component) continue;
      const c = lock.components.find((x) => x.id === node.component);
      if (c && !c.allowed_states.includes(state)) out.push([`${ptr}/component`, `component ${c.id} does not list ${state} in allowed_states`]);
    }
    return out;
  },

  'CM-HANDOFF-001': (lock) => {
    const out = [];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (!['ask', 'confirm', 'show'].includes(node.kind)) continue;
      if (!node.human) out.push([ptr, `${state} has no human route`]);
      else if (nodeByRef(lock, node.human) && nodeByRef(lock, node.human).kind !== 'handoff') out.push([`${ptr}/human`, `${state}'s human route ${node.human} is not a handoff node`]);
    }
    return out;
  },

  'CM-REPAIR-001': (lock) => {
    const out = [];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (node.kind !== 'ask') continue;
      const ladder = lock.repair.ladders.find((l) => l.id === node.repair);
      if (!node.repair) out.push([ptr, `ask node ${state} has no repair ladder`]);
      else if (ladder && (!ladder.no_match.length || !ladder.no_input.length)) out.push([`${ptr}/repair`, `ladder ${ladder.id} needs both no_match and no_input lines`]);
    }
    return out;
  },

  'CM-REPAIR-002': (lock) => {
    const out = [];
    lock.repair.ladders.forEach((l, i) => {
      if (l.no_match.length !== l.max || l.no_input.length !== l.max) out.push([`/repair/ladders/${i}`, `ladder ${l.id}: no_match and no_input need exactly max (${l.max}) lines`]);
      const target = nodeByRef(lock, l.on_exhausted.to);
      if (target && target.kind !== 'handoff') out.push([`/repair/ladders/${i}/on_exhausted/to`, `ladder ${l.id} exhausts to ${l.on_exhausted.to}, which is not a handoff node`]);
    });
    for (const { node, ptr, state } of flowNodes(lock)) {
      const l = lock.repair.ladders.find((x) => x.id === node.repair);
      if (node.kind === 'ask' && l && l.on_exhausted.to === state) out.push([`${ptr}/repair`, `ladder ${l.id} exhausts back into ${state}`]);
    }
    return out;
  },

  'CM-REPAIR-005': (lock) => {
    const out = [];
    lock.repair.ladders.forEach((l, i) => {
      for (const list of ['no_match', 'no_input']) {
        l[list].forEach((key, k) => {
          if (k >= l.coach_from - 1) return;
          const c = lock.approved_content.find((x) => x.key === key);
          if (!c) return;
          for (const lang of lock.meta.languages) {
            const f = matchFold(c.text[lang] ?? '');
            if (loadProfile(lang).coachingPhrases.some((p) => findPhrase(f, matchFold(p)).length)) out.push([`/repair/ladders/${i}/${list}/${k}`, `coaching line ${key} comes before coach_from ${l.coach_from}`]);
          }
        });
      }
    });
    return out;
  },

  'CM-REPAIR-009': (lock) => {
    const out = [];
    const routes = [...lock.escalation.channels.map((c) => c.address.toLowerCase()), ...lock.links.map((l) => l.url.toLowerCase())];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (node.kind !== 'end' || node.outcome !== 'exit') continue;
      const c = lock.approved_content.find((x) => x.key === node.content_ref);
      if (!c) { out.push([ptr, `exit node ${state} has no reason line`]); continue; }
      for (const lang of lock.meta.languages) {
        if (!routes.some((r) => (c.text[lang] ?? '').toLowerCase().includes(r))) out.push([`${ptr}/content_ref`, `exit node ${state}: its ${lang} line names no human route (an escalation address or link)`]);
      }
    }
    return out;
  },

  'CM-SCOPE-001': (lock) => {
    const out = [];
    lock.intents.forEach((it, i) => {
      const h = it.handler;
      const need = { flow: 'flow', answer: 'topics', content: 'content_ref', handoff: 'content_ref', refuse: 'content_ref', close: 'closing' }[h.kind];
      const v = h[need];
      if (v === undefined || (Array.isArray(v) && !v.length)) out.push([`/intents/${i}/handler`, `intent ${it.id}: a "${h.kind}" handler needs ${need}`]);
    });
    return out;
  },

  'CM-SCOPE-006': (lock) => {
    const out = [];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (node.kind !== 'tool') continue;
      const t = lock.tools.find((x) => x.id === node.tool);
      if (t && !t.callable_by.includes('flow')) out.push([`${ptr}/tool`, `tool node ${state} calls ${t.id}, which flows may not call`]);
    }
    const states = ['free', ...[...flowNodes(lock)].map((x) => x.state)];
    for (const st of states) {
      for (const id of activeToolsFor(lock, st)) {
        const t = lock.tools.find((x) => x.id === id);
        if (t && !t.callable_by.includes('model')) out.push(['/tools', `state ${st} lets the model call flow-only tool ${id}`]);
      }
    }
    return out;
  },

  'CM-COMMIT-001': (lock) => lock.tools.map((t, i) => [t, i]).filter(([t]) => t.effect !== 'read' || isCommitShaped(lock, t.id)).map(([t, i]) => [`/tools/${i}/id`, `tool ${t.id} is commit-shaped; commitments travel only through a gesture`]),

  'CM-COMMIT-004': (lock) => {
    const out = [];
    const confirmPoint = (id) => ['confirm_card', 'handoff_card'].includes(lock.components.find((c) => c.id === id)?.kind);
    lock.commitments.forEach((m, i) => {
      if (m.stakes === 'low') return;
      if (!confirmPoint(m.component)) out.push([`/commitments/${i}/component`, `${m.stakes}-stakes commitment ${m.id} is carried by ${m.component}, which is not a confirm point`]);
      for (const { node, ptr } of flowNodes(lock)) {
        if (node.kind === 'confirm' && node.commitment === m.id && !confirmPoint(node.component)) out.push([`${ptr}/component`, `confirm node for ${m.id} shows ${node.component}, which is not a confirm point`]);
      }
    });
    return out;
  },

  'CM-COMMIT-005': (lock) => {
    const out = [];
    for (const [mi, m] of lock.commitments.entries()) {
      const R = new Set(m.readback_slots);
      if (!R.size) continue;
      const comp = lock.components.find((c) => c.id === m.component);
      // 1.4.0: a confirm point with a `session` prop reads the read-back slots from the replayed session itself (the
      // anonymous feedback card quotes the feedback slot), so it always shows their latest values.
      if (Object.values(comp?.props ?? {}).some((p) => p.source === 'session')) continue;
      const bound = new Set(Object.values(comp?.props ?? {}).filter((p) => p.source === 'bound' && p.bind).map((p) => p.bind.tool));
      if (comp?.allowed_states.includes('free')) out.push([`/commitments/${mi}/readback_slots`, `${m.id} is reachable from free, and ${m.component} has no flow path that shows its read-back slots`]);
      lock.flows.forEach((flow, fi) => {
        const points = flow.nodes.map((n, ni) => [n, ni]).filter(([n]) => (n.kind === 'confirm' && n.commitment === m.id) || (n.kind === 'handoff' && n.component === m.component));
        if (!points.length) return;
        const IN = forward(lock, flow, new Set(), (node, e, s) => {
          const o = new Set(s);
          if (node.kind === 'ask' && R.has(node.slot)) o.delete(node.slot);
          if (node.kind === 'tool' && bound.has(node.tool) && e.kind === 'default') for (const a of Object.values(node.args ?? {})) if (a.slot && R.has(a.slot)) o.add(a.slot);
          return o;
        });
        for (const [n, ni] of points) {
          if (!IN.has(n.id)) continue;
          const missing = [...R].filter((s) => !IN.get(n.id).has(s));
          if (missing.length) out.push([`/flows/${fi}/nodes/${ni}`, `confirm point ${flow.id}/${n.id} for ${m.id} does not show read-back slot(s) ${missing.join(', ')} after their last change on every path`]);
        }
      });
    }
    return out;
  },

  'CM-COMMIT-008': (lock) => {
    const out = [];
    const ok = (slot, v) => {
      switch (slot.type) {
        case 'enum': return (slot.values ?? []).some((x) => x.id === v);
        case 'boolean': return typeof v === 'boolean';
        case 'integer': return Number.isInteger(v);
        default: return typeof v === 'string';
      }
    };
    for (const { node, ptr } of flowNodes(lock)) {
      (node.next?.on ?? []).forEach((r, i) => {
        if (r.when.slot === undefined) return;
        const slot = lock.slots.find((s) => s.id === r.when.slot);
        if (slot && !ok(slot, r.when.equals)) out.push([`${ptr}/next/on/${i}/when`, `condition compares ${slot.type} slot ${slot.id} with ${JSON.stringify(r.when.equals)}`]);
      });
    }
    return out;
  },

  // SPEC 30.1 (1.6.0): a web page's text is the engine's conversion of its stored HTML, so the snapshot G0 reads for
  // CM-LOCK-018, 019 and 025 is reproducible from the bytes that were fetched. The hashes are CM-LOCK-003's.
  'CM-LOCK-044': (lock, ctx) => {
    const out = [];
    lock.sources.forEach((s, i) => {
      if (!s.html) return;
      if (typeof s.origin !== 'string' || !/^https?:\/\//.test(s.origin)) { out.push([`/sources/${i}/origin`, `source ${s.id} has an HTML snapshot but no http(s) origin to convert it against`]); return; }
      const want = htmlToMarkdown(ctx.bytes(s.html.locator), { base: s.origin });
      if (want !== ctx.bytes(s.locator).toString('utf8')) out.push([`/sources/${i}/html`, `source ${s.id}: sources/${s.locator} is not the conversion of sources/${s.html.locator} (edited by hand, or captured by another converter version)`]);
    });
    return out;
  },

  // SPEC 30.1 (1.7.0, D-082): CM-LOCK-044 cannot be switched off by deleting `html`. A source stored where capture
  // stores web pages (the hashed snapshot name, or under website/<host of its http(s) origin>/) keeps its html row. A
  // local copy elsewhere, with or without an origin, is a hand-made source and claims nothing more.
  'CM-LOCK-045': (lock) => {
    const out = [];
    lock.sources.forEach((s, i) => {
      if (s.html) return;
      const locator = String(s.locator);
      let web = WEB_SNAPSHOT.test(locator);
      if (!web && typeof s.origin === 'string' && /^https?:\/\//.test(s.origin)) { try { web = locator.startsWith(`website/${hostDir(new URL(s.origin))}/`); } catch { /* not a URL */ } }
      if (web) out.push([`/sources/${i}`, `source ${s.id}: sources/${locator} is a captured web page, but the lock has no html snapshot for it, so its text could have been edited by hand`]);
    });
    return out;
  },

  'CM-UI-005': (lock) => {
    const out = [];
    for (const { node, ptr, state } of flowNodes(lock)) {
      if (node.kind !== 'ask' || !node.component) continue;
      const comp = lock.components.find((c) => c.id === node.component);
      const slot = lock.slots.find((s) => s.id === node.slot);
      if (!comp || !slot || !comp.actions.some((a) => a.kind === 'select')) continue;
      if (comp.kind === 'option_chips') {
        const values = new Set((slot.values ?? []).map((v) => v.id));
        if (slot.type !== 'enum' || !(comp.options ?? []).every((o) => values.has(o.id))) out.push([`${ptr}/component`, `${state} shows options that typed text cannot pick (each option must be a value of enum slot ${slot.id})`]);
      } else if (comp.kind === 'choice_list') {
        const items = Object.values(comp.props).find((p) => p.source === 'bound' && p.bind);
        if (slot.type !== 'option_ref' || !items || slot.bound_to.tool !== items.bind.tool || slot.bound_to.pointer !== items.bind.pointer) out.push([`${ptr}/component`, `${state} lists items that typed text cannot pick (slot ${slot.id} must be an option_ref bound to the same list)`]);
      }
    }
    return out;
  },
};

/**
 * paths: { dir, lockPath, shaPath, candidate? }; `candidate` is a Buffer judged in place of the lock file (cm freeze).
 * opts: { includeLater } lets the later rules of the 1.8.0 parts through (group tests only; D-119).
 */
export function runG0(paths, { includeLater = false } = {}) {
  const loaded = loadLock(paths);
  if (loaded.setup) return { setup: loaded.setup, findings: loaded.findings };
  const { lock, lockHash } = loaded;
  const findings = [];
  const shape = validateLock(lock);
  for (const e of shape) findings.push(g0Finding(e.rule, e.pointer, e.message, undefined, undefined, lock));
  if (shape.length) return { findings, lock, lockHash };
  const candCache = new Map();
  let record = null;
  const textCache = new Map();
  const ctx = {
    text(sid) {
      if (!textCache.has(sid)) {
        const s = lock.sources.find((x) => x.id === sid);
        textCache.set(sid, s ? readFileSync(join(paths.dir, 'sources', s.locator), 'utf8') : null);
      }
      return textCache.get(sid);
    },
    span(span) {
      const t = this.text(span.source_id);
      return t === null ? { ok: false, reason: `source ${span.source_id} does not exist` } : resolveSpan(span, t);
    },
    candidates(sid) {
      if (!candCache.has(sid)) {
        const s = lock.sources.find((x) => x.id === sid);
        candCache.set(sid, s ? extractCandidates(readFileSync(join(paths.dir, 'sources', s.locator), 'utf8')) : []);
      }
      return candCache.get(sid);
    },
    bytes(locator) {
      return readFileSync(join(paths.dir, 'sources', String(locator)));
    },
    atLeast(version) {
      return atLeast(lock.meta.schemaVersion, version);
    },
    answerSummary(iid) {
      const [ivId, qId] = iid.split('#');
      const iv = lock.interviews.find((x) => x.id === ivId);
      if (!iv) return null;
      record ??= new Map();
      if (!record.has(ivId)) record.set(ivId, parseStrict(readFileSync(join(paths.dir, iv.record))));
      return record.get(ivId)?.answers?.find((a) => a.id === qId)?.summary ?? null;
    },
  };
  for (const r of RULES) {
    const fn = RULE_FNS[r.id];
    if (!fn || r.status !== 'v1' || !r.gates.includes('G0')) continue;
    for (const [pointer, detail, fix] of fn(lock, ctx)) findings.push(g0Finding(r.id, pointer, detail, undefined, fix, lock));
  }
  const reports = {};
  for (const [mod, fn] of PARTS) {
    const out = mod[fn](lock, ctx) ?? {};
    for (const f of out.findings ?? []) {
      if (!mod.RULE_IDS.includes(f.rule)) throw new Error(`G0 part ${fn} returned a finding of ${f.rule}, which is not one of its rules (${mod.RULE_IDS.join(', ')})`);
      if (reported(f.rule, { includeLater })) findings.push(g0Finding(f.rule, f.pointer ?? '', f.detail, f.level, f.fix, lock, { payload: f.payload, criticality: f.criticality }));
    }
    Object.assign(reports, out.reports ?? {});
  }
  return { findings, lock, lockHash, ...(Object.keys(reports).length ? { reports } : {}) };
}

/**
 * CM-LOCK-003, freeze record (S-04; SPEC-ERRATA E-019; D-050): the lock was written by `cm freeze`, as far as the bot
 * folder can show it. Once a bot folder has a freeze history (a `.lock-history/` folder, which freeze writes and SPEC 6.2
 * says is committed):
 *   1. `.lock-history/<lock hash>.json` exists and holds the lock's bytes (freeze writes it with every lock it writes);
 *   2. when the last lineage entry's previous lock is in `.lock-history/`, the change from it to this lock is exactly
 *      the class and ids that entry records, and `meta.version` is that entry's version bumped by that class.
 * A hand edit with a hand-written hash fails 1; a hand edit copied into the history fails 2 (the lineage does not
 * account for it). 1.4.0 (D-055): a draft (`meta.status: draft`) gets check 1 only, because a draft never appends a
 * lineage entry; a freeze candidate (`candidate: true`) skips check 1, because freeze writes that copy with the lock. Not caught (docs/BLIND-SPOTS.md): a folder with no `.lock-history/` (never frozen there, copied
 * without it, or with it deleted: a deletion git shows), or a forger who writes what freeze writes (the history file and
 * a matching lineage entry), which is running freeze by another name.
 */
export function freezeRecord(dir, lock, lockHash, { candidate = false } = {}) {
  const out = [];
  if (!dir) return out;
  const histDir = join(dir, '.lock-history');
  const lineage = Array.isArray(lock?.meta?.lineage) ? lock.meta.lineage : [];
  if (!existsSync(histDir)) return out;
  const own = join(histDir, `${lockHash}.json`);
  if (!candidate && (!existsSync(own) || sha256(readFileSync(own)) !== lockHash)) {
    out.push(['', `.lock-history/${lockHash.slice(0, 12)}….json is missing or differs: this lock was not written by \`cm freeze\` (a hand edit with a hand-written hash); run cm freeze, which records the change class and lineage`]);
    return out;
  }
  if (lock?.meta?.status === 'draft') return out;
  const last = lineage.at(-1);
  if (!last) return out;
  const prevPath = join(histDir, `${last.lockHash}.json`);
  if (!existsSync(prevPath)) return out;
  let prev;
  try { prev = parseStrict(readFileSync(prevPath)); } catch { return out; }
  const c = changeClass(prev, lock);
  const k = lineage.length - 1;
  if (c.class !== last.class || JSON.stringify(c.changed) !== JSON.stringify(last.changed)) {
    out.push([`/meta/lineage/${k}`, `the lineage does not account for this lock: from ${last.lockHash.slice(0, 12)}… the change is ${c.class} (${c.changed.join(', ') || 'nothing'}), the entry records ${last.class} (${(last.changed ?? []).join(', ') || 'nothing'}); the lock was edited after \`cm freeze\`; run cm freeze`]);
  } else if (lock.meta.version !== bumpVersion(last.version, last.class)) {
    out.push(['/meta/version', `meta.version ${lock.meta.version} is not ${bumpVersion(last.version, last.class)}, the ${last.class} bump of ${last.version} the lineage records; run cm freeze`]);
  }
  return out;
}

/**
 * CM-LOCK-048 (D-332, E67 "same text"): a thumbs-down reason whose label, under its own key, reads the same as another
 * rating line's label (a thumb, a button, another reason) in some language of the lock, after the match fold with the
 * lock's display folds (case, accents, spacing, folds). Two chips, or a chip and a thumb, that read the same are one
 * choice to the visitor and two to the owner. A shared key is the key check's finding above, so only distinct keys count.
 */
function sameTextReasons(lock, content, out) {
  const lines = [...RATING_REFS.map((k) => [lock.ratings[k], -1]), ...(lock.ratings.reasons ?? []).map((r, i) => [r?.label_ref, i])];
  const flagged = new Set();
  for (const lang of lock.meta.languages) {
    const seen = new Map();
    for (const [ref, i] of lines) {
      const text = content.get(ref)?.text?.[lang];
      const f = typeof text === 'string' ? matchFold(text, foldsFor(lock, lang)) : '';
      if (!f) continue;
      const first = seen.get(f);
      if (first === undefined) { seen.set(f, ref); continue; }
      if (i < 0 || first === ref || flagged.has(i)) continue;
      flagged.add(i);
      out.push([`/ratings/reasons/${i}/label_ref`, `reason label ${ref} reads the same as ${first} ("${text}", ${lang}); each reason reads apart from every other rating line`, { text: `Reword ${ref} so it reads apart from ${first} (the owner approves the wording).` }]);
    }
  }
}
