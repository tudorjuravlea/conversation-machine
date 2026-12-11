// g0-intents.mjs — G0 part: the intent taxonomy and the collision matrix (reports: { 'collisions.json': matrix }) (SPEC 31.5).
// PLAN step 46. Pure, like g0.mjs.
//
// checkIntents(lock, ctx) -> { findings: [{ rule, pointer, detail, level?, fix? }], reports?: { <file>: json } }
//   Called by runG0 (scripts/lib/g0.mjs) once per lock, after the v1 rules, with the same ctx (text(sid), span(span),
//   candidates(sid), bytes(locator), answerSummary(iid), atLeast(version): meta.schemaVersion is at least version).
//   runG0 keeps a finding only when its rule is one of RULE_IDS and `reported()` lets it through (v1, or later with
//   includeLater); a rule outside RULE_IDS is a programming error and throws. `level` defaults to the registry level;
//   `fix` defaults to fixFor() (every G0 ERROR has one, CM-META-007); every ERROR here gives its own. `reports` are
//   written by cm lint to <bot>/.report/<file> (canonical JSON).
//
// Every rule here is "1.5.0+" (D-092): a lock of an older schema gets one SKIP per rule and no report.
// One fault, one rule:
//   - a 1.5.0 lock without `intent_taxonomy` is CM-INTENT-002 once; the rules that read the taxonomy (001, 005, 007,
//     008) then say nothing, while 003, 004 and 006, which read only intents and recognisers, still run;
//   - an intent whose `taxonomy` is missing, unknown or an inner node is CM-INTENT-002's; CM-INTENT-003 compares a dotted
//     id only with a path that is set, and CM-INTENT-005 reads only intents on a leaf;
//   - a recogniser failing its own corpus is CM-LOCK-007's; a missing language is CM-LOCK-006's.
// Siblings (CM-INTENT-005) are routing intents on different leaves with the same parent; roots have no parent, so a
// leaf at the top level has no siblings. Corpus balance (CM-INTENT-006) leaves out empty corpora (CM-LOCK-007 and 006
// judge those) and needs two routing recognisers in the language.
import { nodesOf, leaves, pathProblems, ROOTS, MAX_DEPTH } from './taxonomy.mjs';
import { routingRecognisers, matrix, precedenceFor } from './collisions.mjs';
import { matchRecogniser, foldsFor } from './recognise.mjs';

export const RULE_IDS = Object.freeze(['CM-INTENT-001', 'CM-INTENT-002', 'CM-INTENT-003', 'CM-INTENT-004', 'CM-INTENT-005', 'CM-INTENT-006', 'CM-INTENT-007', 'CM-INTENT-008']);

export const SCHEMA = '1.5.0';
const OOS_MIN = 10;
const SIBLINGS_MAX = 5;
const BALANCE = 10;
const q = (s) => JSON.stringify(s);

export function checkIntents(lock, ctx) {
  if (!ctx.atLeast(SCHEMA)) {
    const v = lock?.meta?.schemaVersion;
    return { findings: RULE_IDS.map((rule) => ({ rule, level: 'SKIP', pointer: '/meta/schemaVersion', detail: `not judged: the lock is schema ${v}, and ${rule} judges locks of schema ${SCHEMA} and later (D-092)` })) };
  }
  const out = [];
  const push = (rule, pointer, detail, fix, level) => out.push({ rule, pointer, detail, fix, ...(level ? { level } : {}) });
  const tax = lock.intent_taxonomy;
  const routing = routingRecognisers(lock);
  const langs = lock.meta.languages ?? [];
  if (tax) taxonomyWellFormed(lock, push);
  intentsOnLeaves(lock, push);
  dottedIds(lock, push);
  const m = matrix(lock);
  collisions(lock, routing, m, push);
  if (tax) siblings(lock, langs, push);
  balance(routing, langs, push);
  if (tax) oosCorpus(lock, routing, langs, push);
  if (tax) mappings(lock, push);
  const rank = (r) => RULE_IDS.indexOf(r);
  out.sort((a, b) => rank(a.rule) - rank(b.rule));
  return { findings: out, reports: { 'collisions.json': m } };
}

// CM-INTENT-001: grammar, depth, parents, descriptions, unique paths, the two roots, a leaf under oos.
function taxonomyWellFormed(lock, push) {
  const R = 'CM-INTENT-001';
  const nodes = nodesOf(lock);
  const paths = new Set(nodes.map((n) => n.path));
  const seen = new Set();
  nodes.forEach((n, k) => {
    const ptr = `/intent_taxonomy/nodes/${k}`;
    for (const p of pathProblems(n.path)) push(R, `${ptr}/path`, `node ${q(n.path)} ${p}`, { text: `Write the path as one to ${MAX_DEPTH} segments of lower-case letters, digits and hyphens joined by dots, each starting with a letter.` });
    if (n.depth > MAX_DEPTH) push(R, `${ptr}/path`, `node ${q(n.path)} is ${n.depth} levels deep, more than ${MAX_DEPTH}`, { text: `Move ${n.path} to at most ${MAX_DEPTH} levels; the taxonomy is never deeper.` });
    if (n.parent !== null && !paths.has(n.parent)) push(R, `${ptr}/path`, `node ${q(n.path)} has no parent node ${q(n.parent)}`, { text: `Add the node ${n.parent} with a description, or move ${n.path} under a node that exists.` });
    if (typeof n.description !== 'string' || !n.description.trim()) push(R, `${ptr}/description`, `node ${q(n.path)} has an empty description`, { text: `Describe ${n.path} in one line (what the user wants under it).` });
    if (seen.has(n.path)) push(R, `${ptr}/path`, `node ${q(n.path)} is listed twice`, { text: `Keep one node ${n.path}; paths are unique.` });
    seen.add(n.path);
  });
  for (const root of ROOTS) if (!paths.has(root)) push(R, '/intent_taxonomy/nodes', `the taxonomy has no ${q(root)} root`, { text: `Add the reserved root ${root} (${root === 'oos' ? 'out of scope, with at least one leaf' : 'dialogue acts'}).` });
  if (paths.has('oos') && !leaves(lock).some((p) => p.startsWith('oos.'))) push(R, '/intent_taxonomy/nodes', 'the "oos" root has no leaf', { text: 'Add a leaf under oos (for example oos.other, reserved: true).' });
}

// CM-INTENT-002: a 1.5.0 lock has a taxonomy; every intent names one leaf; every leaf has an intent or is reserved.
// The roots dialog and oos are reserved by definition: a root left without children is CM-INTENT-001's.
function intentsOnLeaves(lock, push) {
  const R = 'CM-INTENT-002';
  if (!lock.intent_taxonomy) {
    push(R, '', `a lock of schema ${lock.meta.schemaVersion} has no intent_taxonomy`, { text: 'Add intent_taxonomy with the roots dialog and oos, a leaf per intent, the out-of-scope corpus and provenance, and give every intent its leaf in `taxonomy`.' });
    return;
  }
  const nodes = nodesOf(lock);
  const paths = new Set(nodes.map((n) => n.path));
  const leafSet = new Set(leaves(lock));
  const used = new Set();
  lock.intents.forEach((i, k) => {
    const ptr = `/intents/${k}/taxonomy`;
    const t = i.taxonomy;
    if (typeof t !== 'string') return push(R, `/intents/${k}`, `intent ${i.id} names no taxonomy leaf`, { text: `Set taxonomy on ${i.id} to the leaf it belongs to.` });
    used.add(t);
    if (!paths.has(t)) push(R, ptr, `intent ${i.id} names ${q(t)}, which is not a taxonomy node`, { text: `Point ${i.id} at an existing leaf, or add the node ${t}.` });
    else if (!leafSet.has(t)) push(R, ptr, `intent ${i.id} names the inner node ${q(t)}; an intent stores a leaf, and parents are derived`, { text: `Point ${i.id} at a leaf under ${t}, or add one for it.` });
  });
  nodes.forEach((n, k) => {
    if (leafSet.has(n.path) && !n.reserved && !ROOTS.includes(n.path) && !used.has(n.path)) push(R, `/intent_taxonomy/nodes/${k}`, `leaf ${q(n.path)} has no intent and is not reserved`, { text: `Give ${n.path} an intent, mark it reserved: true, or remove it.` });
  });
}

// CM-INTENT-003: an intent id that contains a dot equals its taxonomy path (D-093).
function dottedIds(lock, push) {
  lock.intents.forEach((i, k) => {
    if (i.id.includes('.') && typeof i.taxonomy === 'string' && i.id !== i.taxonomy) {
      push('CM-INTENT-003', `/intents/${k}/id`, `intent id ${q(i.id)} contains a dot but its taxonomy path is ${q(i.taxonomy)}`, { text: `A dotted id must equal its path: rename through a new intent ${i.taxonomy} (deprecate ${i.id} with replaced_by and an exactMatch mapping), or point taxonomy at ${i.id} if that is the leaf.` });
    }
  });
}

// CM-INTENT-004: the matrix is diagonal, except pairs a valid precedence record excuses.
function collisions(lock, routing, m, push) {
  const byId = new Map(routing.map((r) => [r.id, r]));
  for (const [lang, { pairs }] of Object.entries(m.languages)) {
    for (const p of pairs) {
      if (p.precedence) continue;
      const parts = [...p.sentences.map((s) => `${q(s)} fires ${p.b}`), ...p.phrases.map(([pa, pb]) => `phrase ${q(pa)} contains ${q(pb)}`)];
      const { problem } = precedenceFor(lock, routing, p.a, p.b);
      const first = byId.get(p.a).order < byId.get(p.b).order ? p.a : p.b;
      const detail = `${p.a} collides with ${p.b} in ${lang}: ${parts.join('; ')}${p.fold_only ? ' (they collide only after diacritic folding)' : ''}${problem ? `; precedence ${problem}` : ''}`;
      push('CM-INTENT-004', byId.get(p.a).pointer, detail, { text: `Narrow the phrases or move the sentence so ${p.a} and ${p.b} do not overlap, or add a precedence record with winner ${first} (the runtime takes it first) and an approved decision.` });
    }
  }
}

// CM-INTENT-005: an intent's must-not-match holds a must-match sentence of each sibling (the first five, lock order).
function siblings(lock, langs, push) {
  const leafSet = new Set(leaves(lock));
  const parentOf = (p) => (p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : null);
  const routed = lock.intents.map((i, k) => ({ i, k })).filter(({ i }) => i.recogniser && !i.deprecated && i.kind !== 'informational' && leafSet.has(i.taxonomy));
  const folds = (lang) => foldsFor(lock, lang);
  for (const A of routed) {
    const parent = parentOf(A.i.taxonomy);
    if (parent === null) continue;
    const sibs = routed.filter((B) => B !== A && B.i.taxonomy !== A.i.taxonomy && parentOf(B.i.taxonomy) === parent).slice(0, SIBLINGS_MAX);
    for (const lang of langs) {
      const held = A.i.recogniser.corpus?.must_not_match?.[lang];
      for (const B of sibs) {
        const want = B.i.recogniser.corpus?.must_match?.[lang] ?? [];
        if (!want.length || want.some((s) => (held ?? []).includes(s))) continue;
        const ptr = `/intents/${A.k}/recogniser/corpus/must_not_match/${lang}`;
        const safe = Array.isArray(held) ? want.find((s) => !matchRecogniser(A.i.recogniser, s, lang, folds(lang)).hit) : undefined;
        push('CM-INTENT-005', ptr, `${A.i.id} holds no must-match sentence of its sibling ${B.i.id} (under ${parent}) in its ${lang} must-not-match`,
          { text: `Copy one of ${B.i.id}'s ${lang} must-match sentences, exactly, into ${A.i.id}'s must-not-match.`, ...(safe !== undefined ? { patch: [{ op: 'add', path: `${ptr}/-`, value: safe }] } : {}) });
      }
    }
  }
}

// CM-INTENT-006 (WARN): the largest must-match corpus of a routing recogniser is 10 or more times the smallest.
function balance(routing, langs, push) {
  for (const lang of langs) {
    const sized = routing.map((r) => ({ r, n: r.recogniser.corpus?.must_match?.[lang]?.length ?? 0 })).filter((x) => x.n > 0);
    if (sized.length < 2) continue;
    const max = sized.reduce((a, b) => (b.n > a.n ? b : a));
    const min = sized.reduce((a, b) => (b.n < a.n ? b : a));
    if (max.n >= BALANCE * min.n) push('CM-INTENT-006', `${min.r.pointer}/corpus/must_match/${lang}`, `in ${lang}, ${max.r.id} has ${max.n} must-match sentences and ${min.r.id} has ${min.n} (${BALANCE} times or more)`, undefined, 'WARN');
  }
}

// CM-INTENT-007: the out-of-scope corpus has at least 10 sentences per language and fires no routing recogniser.
function oosCorpus(lock, routing, langs, push) {
  const R = 'CM-INTENT-007';
  for (const lang of langs) {
    const list = lock.intent_taxonomy.oos_corpus?.[lang] ?? [];
    if (list.length < OOS_MIN) push(R, `/intent_taxonomy/oos_corpus/${lang}`, `the ${lang} out-of-scope corpus holds ${list.length} sentence(s), fewer than ${OOS_MIN}`, { text: `Add near-domain sentences the bot must not route until the ${lang} out-of-scope corpus holds ${OOS_MIN}.` });
    const folds = foldsFor(lock, lang);
    list.forEach((s, k) => {
      const hits = routing.filter((r) => matchRecogniser(r.recogniser, s, lang, folds).hit).map((r) => r.id);
      if (hits.length) push(R, `/intent_taxonomy/oos_corpus/${lang}/${k}`, `the out-of-scope sentence ${q(s)} fires ${hits.join(', ')}`, { text: `Narrow the phrases of ${hits.join(', ')} so the sentence routes nowhere, or, if the bot should handle it, move it to that recogniser's must-match.` });
    });
  }
}

// CM-INTENT-008: mapping records are consistent and approved.
function mappings(lock, push) {
  const R = 'CM-INTENT-008';
  const current = new Set(lock.intents.filter((i) => !i.deprecated).map((i) => i.id));
  const decisions = new Map(lock.decisions.map((d) => [d.id, d]));
  (lock.intent_taxonomy.mappings ?? []).forEach((m, k) => {
    const ptr = `/intent_taxonomy/mappings/${k}`;
    m.to.forEach((t, j) => { if (!current.has(t)) push(R, `${ptr}/to/${j}`, `mapping from ${m.from} names ${q(t)}, which is not a current intent`, { text: `Point the mapping at a current (not deprecated) intent.` }); });
    if (current.has(m.from)) push(R, `${ptr}/from`, `mapping from ${q(m.from)}, which is still a current intent`, { text: `Mark ${m.from} deprecated with replaced_by, or remove the mapping.` });
    const one = m.relation === 'exactMatch' || m.relation === 'broadMatch';
    if (one && m.to.length !== 1) push(R, `${ptr}/to`, `a ${m.relation} mapping has ${m.to.length} targets; it needs exactly one`, { text: `Give the ${m.relation} mapping one target, or make it a narrowMatch (a split).` });
    if (m.relation === 'narrowMatch' && m.to.length < 2) push(R, `${ptr}/to`, `a narrowMatch mapping has ${m.to.length} target(s); a split needs at least two`, { text: 'Name every intent the old one split into, or make it an exactMatch (a rename).' });
    const d = decisions.get(m.decision_id);
    if (!d || d.status !== 'approved') push(R, `${ptr}/decision_id`, `mapping from ${m.from} cites ${m.decision_id}, which ${d ? `is ${d.status}` : 'does not exist'}`, { text: 'Cite an approved decision recording the merge or split.' });
  });
}
