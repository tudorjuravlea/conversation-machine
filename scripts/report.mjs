#!/usr/bin/env node
// report.mjs — `cm report intents` and `cm report terms` (SPEC 31.6; D-118). Built by PLAN step 56.
//
// One row per intent, and one row per term, joining the frozen lock with the reports other verbs already wrote:
// <bot>/.report/verify.json (`cm verify`: findings with their severity, scenario and golden coverage), .report/
// collisions.json (`cm lint` on a 1.5.0 lock: the routing collision matrix) and an analytics file (`cm analyse`:
// .report/analytics.json, or the file --analytics names). They are read as plain JSON files: this script imports no
// measurement module (CM-META-009). A report judges nothing and changes nothing: no verdict, no RESULT line, and the
// lock and the other reports are left as they are. Rows come in taxonomy order (the order of the intents' leaves in
// intent_taxonomy.nodes, then intents without a known leaf in lock order); terms in lock order.
//
// needs_refinement reasons (a fixed list, computed by rule, in this order):
//   intents: inferred, no-golden (verify.json read and no golden covers it), rigid-voice (approved voice at a state it
//            reaches), thin-corpus (< 5 must-match sentences in a language), collision (a pair without precedence),
//            unbalanced-corpus (a routing intent whose must-match corpus is 10 or more times smaller than the largest
//            in a language), missing-test-type:<type> (schema 1.5.0+: a test-type floor item of the intent with no
//            scenario of that type naming it), open-finding (an ERROR or WARN on the intent), legacy-id (a taxonomy
//            path set and an id without a dot), no-taxonomy, high-no-match-after, high-rephrase, high-escalation (a
//            rate strictly above the analytics file's threshold);
//   terms:   legacy-term (a 1.0 name, not a concept), no-definition, not-expanded (a recogniser lists it and lacks one
//            of its labels), unused (a concept no recogniser lists and no approved line or record says; a 1.0 name
//            exempts figures in facts too, so it is never called unused), open-finding.
//
// Usage:
//   cm report intents --bot <dir> [--json] [--analytics <file>]
//   cm report terms --bot <dir> [--json]
// --analytics resolves relative to the bot folder; without it .report/analytics.json is read when present.
// Writes .report/intents.json (intent-report.schema.json) and .report/INTENTS.md, or .report/terms.json
// (term-report.schema.json) and .report/TERMS.md. Output: one line per row and a REPORT line, or NDJSON with --json
// (one { type: "intent" | "term", ...row } per row, then { type: "summary", report, rows, files, exit }).
// A verify.json written for another lock is ignored and said so.
//
// Exit codes: 0 the report was written; 2 setup or usage error (no sub-command, no --bot, no lock, a lock that does not
// parse or no longer matches conversation-lock.sha256, an input report that does not parse, an analytics file that is
// missing, fails analytics.schema.json or measures another bot, a .report folder that cannot be written).
import './lib/crash.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseArgs, helpText, botPaths } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { sha256 } from './lib/canonical.mjs';
import { matchFold, findPhrase } from './lib/text.mjs';
import { foldsFor } from './lib/recognise.mjs';
import { voiceAt } from './lib/policy.mjs';
import { nodesOf, levels } from './lib/taxonomy.mjs';
import { routingRecognisers } from './lib/collisions.mjs';
import { typeFloorItems, nonFirmFacts } from './lib/coverage-types.mjs';
import { isConcept, labelsOf, narrowerOf, recognisersWithTerms, missingLabels } from './lib/terms.mjs';

export const TYPES = Object.freeze(['direct', 'missing', 'trap', 'hedge', 'pressure']);
export const INTENT_REASONS = Object.freeze(['inferred', 'no-golden', 'rigid-voice', 'thin-corpus', 'collision', 'unbalanced-corpus',
  ...TYPES.map((t) => `missing-test-type:${t}`), 'open-finding', 'legacy-id', 'no-taxonomy', 'high-no-match-after', 'high-rephrase', 'high-escalation']);
export const TERM_REASONS = Object.freeze(['legacy-term', 'no-definition', 'not-expanded', 'unused', 'open-finding']);
const THIN = 5;
const UNBALANCED = 10;

const ordered = (reasons, list) => list.filter((r) => reasons.has(r));
const round4 = (x) => Math.round(x * 1e4) / 1e4;
const uniq = (xs) => [...new Set(xs.filter((x) => x !== undefined && x !== null))];
const semverLess = (v, w) => {
  const a = String(v ?? '0.0.0').split('.').map(Number);
  const b = w.split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== b[k]) return (a[k] || 0) < b[k];
  return false;
};

/** The findings of verify.json on the lock entry `/<section>/<k>`, keyed by k. */
function findingsBy(verify, section) {
  const out = new Map();
  const re = new RegExp(`^/${section}/(\\d+)(/|$)`);
  for (const f of verify?.findings ?? []) {
    if (f.file !== undefined && f.file !== 'conversation-lock.json') continue;
    const m = re.exec(String(f.pointer ?? ''));
    if (!m) continue;
    const k = Number(m[1]);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push({ rule: f.rule, level: f.level, severity: f.severity ?? (f.level === 'ERROR' ? 'medium' : 'low') });
  }
  return out;
}

const open = (findings) => findings.some((f) => f.level === 'ERROR' || f.level === 'WARN');

// ---------------------------------------------------------------------------------------------------------------------
// Intents

/** The base handler and its switch cases: every handler the intent can run. */
const handlerParts = (i) => [i.handler ?? {}, ...(i.handler?.switch_cases ?? [])];
const flowsOf = (lock, i) => uniq(handlerParts(i).filter((h) => h.kind === 'flow').map((h) => h.flow)).map((id) => lock.flows?.find((f) => f.id === id)).filter(Boolean);
const closingOf = (lock, id) => (lock.closings ?? []).find((c) => c.id === id);

function usesOf(lock, i) {
  const flows = flowsOf(lock, i);
  const topics = new Set();
  const approved = [];
  const components = [];
  const closing = (id) => {
    const c = closingOf(lock, id);
    if (!c) return;
    approved.push(c.next_step_ref, c.line_ref);
    components.push(c.component);
  };
  for (const h of handlerParts(i)) {
    if (h.kind === 'answer') for (const t of h.topics ?? []) topics.add(t);
    approved.push(h.content_ref);
    if (h.kind === 'close') closing(h.closing);
  }
  approved.push(i.handler?.switch_off?.content_ref);
  for (const f of flows) {
    for (const n of f.nodes ?? []) {
      for (const t of n.facts?.topics ?? []) topics.add(t);
      approved.push(n.content_ref);
      components.push(n.component);
      if (n.closing) closing(n.closing);
    }
  }
  return { facts: (lock.facts ?? []).filter((f) => topics.has(f.topic)).map((f) => f.id), approved: uniq(approved), components: uniq(components) };
}

function handlerOf(i) {
  const h = i.handler ?? {};
  const out = { kind: String(h.kind ?? 'unknown') };
  for (const k of ['flow', 'topics', 'content_ref', 'closing']) if (h[k] !== undefined) out[k] = h[k];
  return out;
}

/** Whether approved voice is in force at a state the intent reaches: its flows' nodes, else state `free`. */
function rigid(lock, i) {
  const flows = flowsOf(lock, i);
  const states = flows.length ? flows.flatMap((f) => (f.nodes ?? []).map((n) => `${f.id}/${n.id}`)) : ['free'];
  return states.some((s) => voiceAt(lock, s) === 'approved');
}

function scenarioCounts(lock, i, scenarios, verify) {
  const out = Object.fromEntries([...TYPES, 'untyped'].map((t) => [t, 0]));
  const hedgeFacts = nonFirmFacts(lock, i);
  for (const s of scenarios) {
    if (!TYPES.includes(s.type)) continue;
    const tg = s.targets ?? {};
    if (tg.intent === i.id) out[s.type]++;
    else if (s.type === 'hedge' && tg.intent === undefined && hedgeFacts.includes(tg.fact)) out.hedge++;
  }
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  for (const id of verify?.coverage?.intents?.[i.id]?.scenarios ?? []) if (byId.has(id) && !TYPES.includes(byId.get(id).type)) out.untyped++;
  return out;
}

function collisionsOf(id, collisions, langs) {
  const out = new Map();
  const captured = [];
  const all = collisions?.languages ?? {};
  const order = [...langs.filter((l) => all[l]), ...Object.keys(all).filter((l) => !langs.includes(l)).sort()];
  for (const lang of order) {
    for (const p of all[lang]?.pairs ?? []) {
      if (p.a !== id && p.b !== id) continue;
      const other = p.a === id ? p.b : p.a;
      const key = `${lang}\u0000${other}`;
      const prev = out.get(key);
      out.set(key, { with: other, lang, fold_only: (prev ? prev.fold_only : true) && p.fold_only === true, precedence: prev?.precedence ?? p.precedence ?? null });
      if (p.a === id && (p.sentences ?? []).length) captured.push({ intent: p.b, lang, n: p.sentences.length });
    }
  }
  return { collisions: [...out.values()], captured_by: captured };
}

/** Routing intents whose must-match corpus is UNBALANCED or more times smaller than the largest, per language. */
function unbalancedIds(lock) {
  const routing = routingRecognisers(lock);
  const out = new Set();
  for (const lang of lock.meta?.languages ?? []) {
    const sizes = routing.map((r) => [r, (r.recogniser.corpus?.must_match?.[lang] ?? []).length]).filter(([, n]) => n > 0);
    if (sizes.length < 2) continue;
    const max = Math.max(...sizes.map(([, n]) => n));
    for (const [r, n] of sizes) if (r.kind === 'intent' && max >= UNBALANCED * n) out.add(r.id);
  }
  return out;
}

function observedOf(lock, i, analytics) {
  const row = (analytics?.per_intent ?? []).find((r) => r.intent === i.id);
  if (!row) return null;
  let num = 0;
  let den = 0;
  for (const f of flowsOf(lock, i)) {
    for (const [state, m] of Object.entries(analytics.metrics?.no_match ?? {})) {
      if (!state.startsWith(`${f.id}/`)) continue;
      num += m.numerator;
      den += m.denominator;
    }
  }
  const { success, failed, switched, dropped } = row.outcomes;
  return {
    observed: {
      turns: row.rephrase_after_match.denominator,
      no_match_after: den ? round4(num / den) : 0,
      rephrase_rate: row.rephrase_after_match.value ?? 0,
      escalation_rate: row.escalation.value ?? 0,
      outcomes: { success, failed, switched, dropped },
    },
    rates: { no_match_after: den ? num / den : null, rephrase: row.rephrase_after_match.value, escalation: row.escalation.value },
  };
}

/** The intent report document (intent-report.schema.json). Pure: every input is already read. */
export function intentReport({ lock, lockHash, verify = null, collisions = null, analytics = null, analyticsPath = null, scenarios = [] }) {
  const langs = lock.meta?.languages ?? [];
  const nodeIndex = new Map(nodesOf(lock).map((n, k) => [n.path, k]));
  const byIntent = findingsBy(verify, 'intents');
  const unbalanced = unbalancedIds(lock);
  const floor = semverLess(lock.meta?.schemaVersion, '1.5.0') ? [] : typeFloorItems(lock);
  const thresholds = analytics?.thresholds ?? {};
  const rows = (lock.intents ?? []).map((i, k) => {
    const path = typeof i.taxonomy === 'string' ? i.taxonomy : null;
    const { l0, l1 } = levels(path);
    const rec = i.recogniser;
    const count = (o) => Object.fromEntries(langs.map((l) => [l, (o?.[l] ?? []).length]));
    const scen = scenarioCounts(lock, i, scenarios, verify);
    const goldens = verify?.coverage?.intents?.[i.id]?.goldens?.length ?? 0;
    const findings = byIntent.get(k) ?? [];
    const { collisions: cols, captured_by } = collisionsOf(i.id, collisions, langs);
    const obs = analytics ? observedOf(lock, i, analytics) : null;
    const reasons = new Set();
    if (i.provenance?.class === 'inferred') reasons.add('inferred');
    if (verify && goldens === 0) reasons.add('no-golden');
    if (rigid(lock, i)) reasons.add('rigid-voice');
    if (rec && langs.some((l) => (rec.corpus?.must_match?.[l] ?? []).length < THIN)) reasons.add('thin-corpus');
    if (cols.some((c) => c.precedence === null)) reasons.add('collision');
    if (unbalanced.has(i.id)) reasons.add('unbalanced-corpus');
    for (const item of floor) if (item.target.intent === i.id && scen[item.type] === 0) reasons.add(`missing-test-type:${item.type}`);
    if (open(findings)) reasons.add('open-finding');
    if (path && !i.id.includes('.')) reasons.add('legacy-id');
    if (!path) reasons.add('no-taxonomy');
    if (obs) {
      const above = (x, t) => typeof x === 'number' && typeof t === 'number' && x > t;
      if (above(obs.rates.no_match_after, thresholds.no_match_after)) reasons.add('high-no-match-after');
      if (above(obs.rates.rephrase, thresholds.rephrase)) reasons.add('high-rephrase');
      if (above(obs.rates.escalation, thresholds.escalation)) reasons.add('high-escalation');
    }
    const row = {
      id: i.id, path, l0, l1, kind: String(i.kind ?? ''), description: String(i.description ?? ''),
      recogniser: { phrases: rec ? count(rec.phrases) : {} },
      corpus: { must_match: rec ? count(rec.corpus?.must_match) : {}, must_not_match: rec ? count(rec.corpus?.must_not_match) : {} },
      handler: handlerOf(i), uses: usesOf(lock, i), provenance_class: String(i.provenance?.class ?? ''),
      scenarios: scen, goldens, findings, collisions: cols, captured_by,
      ...(obs ? { observed: obs.observed } : {}),
      needs_refinement: ordered(reasons, INTENT_REASONS),
    };
    return { row, at: path !== null && nodeIndex.has(path) ? nodeIndex.get(path) : Infinity, k };
  });
  rows.sort((a, b) => a.at - b.at || a.k - b.k);
  const intents = rows.map((r) => r.row);

  const rollups = [];
  const seen = new Map();
  for (const r of intents) {
    for (const [level, path] of [['l0', r.l0], ['l1', r.l1]]) {
      if (!path) continue;
      if (!seen.has(path)) { seen.set(path, { path, level, intents: [], reasons: new Set() }); rollups.push(seen.get(path)); }
      const u = seen.get(path);
      u.intents.push(r.id);
      for (const x of r.needs_refinement) u.reasons.add(x);
    }
  }
  return {
    reportVersion: '1.0.0', bot: lock.meta?.id, lockHash,
    inputs: { verify: Boolean(verify), collisions: Boolean(collisions), analytics: analytics ? analyticsPath : null },
    intents,
    rollups: rollups.map((u) => ({ path: u.path, level: u.level, intents: u.intents, needs_refinement: ordered(u.reasons, INTENT_REASONS) })),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Terms

/** Every LangText string and LangList item of `lang` inside `v` (an object whose keys are all languages of the lock). */
function langStrings(v, lang, langs, out = []) {
  if (Array.isArray(v)) { for (const x of v) langStrings(x, lang, langs, out); return out; }
  if (!v || typeof v !== 'object') return out;
  const keys = Object.keys(v);
  if (keys.length && keys.every((k) => langs.includes(k))) {
    const x = v[lang];
    if (typeof x === 'string') out.push(x);
    else if (Array.isArray(x)) out.push(...x.filter((s) => typeof s === 'string'));
    return out;
  }
  for (const k of keys) langStrings(v[k], lang, langs, out);
  return out;
}

/** Whether any label of the term (every class; a 1.0 name's `text`) occurs in `texts` of `lang` (match fold, word bounds). */
function says(lock, term, lang, texts) {
  const folds = foldsFor(lock, lang);
  const labels = isConcept(term) ? labelsOf(term, lang).map((x) => x.label) : term.text?.[lang] ?? [];
  const needles = labels.map((l) => matchFold(l, folds)).filter(Boolean);
  return texts.some((s) => { const hay = matchFold(s, folds); return needles.some((n) => findPhrase(hay, n).length > 0); });
}

/** The term report document (term-report.schema.json). Pure. */
export function termReport({ lock, lockHash, verify = null }) {
  const langs = lock.meta?.languages ?? [];
  const byTerm = findingsBy(verify, 'terms');
  const recs = recognisersWithTerms(lock);
  const terms = (lock.terms ?? []).map((t, k) => {
    const concept = isConcept(t);
    const lists = recs.filter(([, r]) => r.terms.some((e) => e.term === t.id));
    const approved = (lock.approved_content ?? []).filter((c) => langs.some((l) => typeof c.text?.[l] === 'string' && says(lock, t, l, [c.text[l]]))).length;
    const records = (lock.records ?? []).filter((r) => langs.some((l) => says(lock, t, l, langStrings(r, l, langs)))).length;
    const findings = byTerm.get(k) ?? [];
    const reasons = new Set();
    if (!concept) reasons.add('legacy-term');
    const definition = Boolean(t.definition && Object.keys(t.definition).length);
    if (concept && !definition) reasons.add('no-definition');
    if (lists.some(([, r]) => r.terms.some((e) => e.term === t.id && langs.some((l) => missingLabels(lock, r, e, l).length)))) reasons.add('not-expanded');
    if (concept && !lists.length && !approved && !records) reasons.add('unused');
    if (open(findings)) reasons.add('open-finding');
    const labels = (field) => (concept && t[field] ? t[field] : {});
    return {
      id: t.id, pref_label: concept ? t.pref_label : null, alt: labels('alt_labels'), hidden: labels('hidden_labels'), forbidden: labels('forbidden_labels'),
      broader: t.broader ?? [], narrower: narrowerOf(lock, t.id), related: t.related ?? [], definition: { present: definition },
      used_by: lists.map(([p]) => p), appears_in: { approved, records }, findings, needs_refinement: ordered(reasons, TERM_REASONS),
    };
  });
  return { reportVersion: '1.0.0', bot: lock.meta?.id, lockHash, terms };
}

// ---------------------------------------------------------------------------------------------------------------------
// Markdown

const cell = (v) => (v === '' || v === null || v === undefined ? '—' : String(v).replace(/\|/g, '\\|').replace(/\s+/g, ' '));
const tableOf = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)];
const perLang = (o) => Object.entries(o).map(([l, n]) => `${l} ${n}`).join(', ');
const list = (xs) => xs.join(', ');
const fnd = (fs) => fs.map((f) => `${f.rule} ${f.level} ${f.severity}`).join('; ');
const langLists = (o) => Object.entries(o).map(([l, xs]) => `${l}: ${xs.join(', ')}`).join('; ');

function header(kind, doc, lock) {
  const m = lock.meta ?? {};
  return [`# ${kind} report: ${m.name ?? doc.bot} (${doc.bot})`, '',
    `Judges nothing and changes nothing (SPEC 31.6, D-118). Lock \`${doc.lockHash}\`, version ${m.version ?? '—'}, schema ${m.schemaVersion ?? '—'}.`, ''];
}

/** INTENTS.md. `notes.verify` overrides the verify input line (a stale file); `thresholds` are the analytics file's. */
export function intentsMarkdown(doc, lock, { notes = {}, thresholds = null } = {}) {
  const inp = doc.inputs;
  const out = [...header('Intent', doc, lock), '## Inputs', '',
    `- .report/verify.json: ${notes.verify ?? (inp.verify ? 'used' : 'not found')}`,
    `- .report/collisions.json: ${inp.collisions ? 'used' : 'not found'}`,
    `- analytics: ${inp.analytics ? `${inp.analytics}${thresholds ? ` (thresholds: no match after ${thresholds.no_match_after}, rephrase ${thresholds.rephrase}, escalation ${thresholds.escalation})` : ''}` : 'none'}`,
    '', '## Intents', '',
    ...tableOf(['Intent', 'Path', 'Kind', 'Handler', 'Provenance', 'Phrases', 'Must match', 'Must not match', 'Scenarios d/m/t/h/p/u', 'Goldens', 'Findings', 'Collisions', 'Captured by', 'Needs refinement'],
      doc.intents.map((r) => {
        const h = r.handler;
        const s = r.scenarios;
        return [r.id, r.path, r.kind, [h.kind, h.flow, ...(h.topics ?? []), h.content_ref, h.closing].filter(Boolean).join(' '), r.provenance_class,
          perLang(r.recogniser.phrases), perLang(r.corpus.must_match), perLang(r.corpus.must_not_match),
          [s.direct, s.missing, s.trap, s.hedge, s.pressure, s.untyped].join('/'), r.goldens, fnd(r.findings),
          r.collisions.map((c) => `${c.with} (${c.lang}${c.fold_only ? ', fold only' : ''}${c.precedence ? `, precedence ${c.precedence}` : ''})`).join('; '),
          r.captured_by.map((c) => `${c.intent} (${c.lang}, ${c.n})`).join('; '), list(r.needs_refinement)];
      }))];
  const observed = doc.intents.filter((r) => r.observed);
  if (observed.length) {
    out.push('', '## Observed (analytics)', '', ...tableOf(['Intent', 'Turns', 'No match after', 'Rephrase', 'Escalation', 'Outcomes s/f/sw/d'],
      observed.map((r) => { const o = r.observed; return [r.id, o.turns, o.no_match_after, o.rephrase_rate, o.escalation_rate, [o.outcomes.success, o.outcomes.failed, o.outcomes.switched, o.outcomes.dropped].join('/')]; })));
  }
  out.push('', '## Uses', '', ...tableOf(['Intent', 'Facts', 'Approved lines', 'Components'], doc.intents.map((r) => [r.id, list(r.uses.facts), list(r.uses.approved), list(r.uses.components)])));
  if (doc.rollups.length) out.push('', '## Roll-ups', '', ...tableOf(['Path', 'Level', 'Intents', 'Needs refinement'], doc.rollups.map((u) => [u.path, u.level, list(u.intents), list(u.needs_refinement)])));
  return `${out.join('\n')}\n`;
}

export function termsMarkdown(doc, lock) {
  const out = [...header('Term', doc, lock), '## Terms', '',
    ...tableOf(['Term', 'Preferred', 'Alternative', 'Hidden', 'Forbidden', 'Broader', 'Narrower', 'Related', 'Definition', 'Used by', 'In approved', 'In records', 'Findings', 'Needs refinement'],
      doc.terms.map((t) => [t.id, t.pref_label ? Object.entries(t.pref_label).map(([l, x]) => `${l}: ${x}`).join('; ') : '', langLists(t.alt), langLists(t.hidden), langLists(t.forbidden),
        list(t.broader), list(t.narrower), list(t.related), t.definition.present ? 'yes' : 'no', list(t.used_by), t.appears_in.approved, t.appears_in.records, fnd(t.findings), list(t.needs_refinement)]))];
  return `${out.join('\n')}\n`;
}

// ---------------------------------------------------------------------------------------------------------------------
// The command

const fail = (m) => { process.stderr.write(`cm report: ${m}\n`); process.exit(2); };
const rel = (dir, p) => relative(dir, p).split('\\').join('/');

function readJson(path, what) {
  try { return parseStrict(readFileSync(path)); } catch (e) { return fail(`${what} does not parse strictly: ${e.message}`); }
}

function validateAnalytics(doc, name) {
  const require = createRequire(import.meta.url);
  const Ajv2020 = require('ajv/dist/2020.js');
  const ajv = new Ajv2020({ strict: true, allErrors: true, strictTypes: false, strictRequired: false });
  const validate = ajv.compile(JSON.parse(readFileSync(new URL('../analytics.schema.json', import.meta.url), 'utf8')));
  if (!validate(doc)) {
    const e = validate.errors[0];
    fail(`${name} fails analytics.schema.json at ${e.instancePath || '/'}: ${e.message}`);
  }
}

function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot', '--lock', '--analytics'] }); } catch (e) { fail(e.message); }
  if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
  const [sub, ...extra] = args.rest;
  if (!sub) fail('a sub-command is required: cm report intents|terms --bot <dir>');
  if (!['intents', 'terms'].includes(sub) || extra.length) fail(`unknown sub-command '${args.rest.join(' ')}' (only: intents, terms)`);
  if (sub === 'terms' && args.values['--analytics']) fail('--analytics is for cm report intents only');
  const paths = botPaths(args.values);
  if (!paths) fail('--bot <dir> is required');
  const { dir } = paths;
  if (!existsSync(paths.lockPath)) fail(`no lock at ${paths.lockPath}`);
  const bytes = readFileSync(paths.lockPath);
  const lock = readJson(paths.lockPath, 'the lock');
  if (!existsSync(paths.shaPath)) fail('no conversation-lock.sha256: the lock is not frozen (cm freeze)');
  const lockHash = sha256(bytes);
  if (readFileSync(paths.shaPath, 'utf8').trim().split(/\s+/)[0] !== lockHash) fail('the lock does not match conversation-lock.sha256 (it changed since cm freeze)');

  const notes = [];
  const mdNotes = {};
  let verify = null;
  const vPath = join(dir, '.report', 'verify.json');
  if (existsSync(vPath)) {
    verify = readJson(vPath, '.report/verify.json');
    if (verify?.lock !== lockHash) {
      verify = null;
      mdNotes.verify = 'ignored: written for another lock';
      notes.push('note: .report/verify.json is for another lock (run cm verify again); ignored');
    }
  }

  const files = [`.report/${sub}.json`, `.report/${sub.toUpperCase()}.md`];
  let doc;
  let md;
  if (sub === 'intents') {
    const cPath = join(dir, '.report', 'collisions.json');
    const collisions = existsSync(cPath) ? readJson(cPath, '.report/collisions.json') : null;
    if (collisions && (typeof collisions.languages !== 'object' || collisions.languages === null)) fail('.report/collisions.json has no languages object');
    let analytics = null;
    let analyticsPath = null;
    const given = args.values['--analytics'];
    const aPath = given ? (isAbsolute(given) ? given : resolve(dir, given)) : join(dir, '.report', 'analytics.json');
    if (given && !existsSync(aPath)) fail(`no analytics file at ${aPath}`);
    if (existsSync(aPath)) {
      analyticsPath = rel(dir, aPath);
      analytics = readJson(aPath, analyticsPath);
      validateAnalytics(analytics, analyticsPath);
      if (analytics.bot !== lock.meta?.id) fail(`${analyticsPath} measures bot ${analytics.bot}, not ${lock.meta?.id}`);
    }
    const scenarios = [];
    const sDir = join(dir, 'scenarios');
    if (existsSync(sDir)) {
      for (const f of readdirSync(sDir).filter((x) => x.endsWith('.json')).sort()) {
        // A scenario that does not parse is G4's to report; the report counts the ones it can read.
        try { const s = parseStrict(readFileSync(join(sDir, f))); scenarios.push({ id: f.slice(0, -5), type: s?.type, targets: s?.targets }); } catch { /* G4 reports it */ }
      }
    }
    doc = intentReport({ lock, lockHash, verify, collisions, analytics, analyticsPath, scenarios });
    md = intentsMarkdown(doc, lock, { notes: mdNotes, thresholds: analytics?.thresholds ?? null });
  } else {
    doc = termReport({ lock, lockHash, verify });
    md = termsMarkdown(doc, lock);
  }

  try {
    mkdirSync(join(dir, '.report'), { recursive: true });
    writeFileSync(join(dir, files[0]), `${JSON.stringify(doc, null, 2)}\n`);
    writeFileSync(join(dir, files[1]), md);
  } catch (e) { fail(`cannot write the report: ${e.message}`); }

  const rows = sub === 'intents' ? doc.intents : doc.terms;
  const type = sub === 'intents' ? 'intent' : 'term';
  if (args.flags.has('--json')) {
    for (const r of rows) process.stdout.write(`${JSON.stringify({ type, ...r })}\n`);
    process.stdout.write(`${JSON.stringify({ type: 'summary', report: sub, rows: rows.length, files, exit: 0 })}\n`);
  } else {
    for (const n of notes) process.stdout.write(`${n}\n`);
    for (const r of rows) process.stdout.write(`${r.id}${sub === 'intents' ? `  ${r.path ?? '-'}` : ''}  needs refinement: ${r.needs_refinement.length ? r.needs_refinement.join(', ') : 'none'}\n`);
    process.stdout.write(`REPORT: ${rows.length} ${type}(s) written to ${files.join(' and ')}; a report judges nothing (exit 0)\n`);
  }
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
