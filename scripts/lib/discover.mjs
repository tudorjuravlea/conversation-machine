// discover.mjs — offline discovery over the analytics store (SPEC 31.8; D-113, D-114; PLAN step 55). A MEASUREMENT
// module: no gate, no verify status and no dispatcher may import it (CM-META-009). Deterministic: the same store gives
// the same bytes. It proposes; it never edits a lock. The only model call (naming clusters) lives in
// scripts/discover.mjs behind --name-clusters and CM_DISCOVER_MODEL, never in CI or in a test.
//
// Tokens: the match fold of the stored (redacted) text, split into words (letters and digits, an inner apostrophe
// kept) and typed placeholders (<NUM>, one token, written as typed), the language's stop words removed.
//
//   ngrams({ turns, lang, stopWords, folds })
//                           -> { 1: [...], 2: [...], 3: [...] }: the n-grams of the no-match turns of `lang` (turns are
//                              [{ pointer, text, lang }]), each { gram, count, samples }: `count` is the number of turns
//                              holding the gram, `samples` their first 5 store pointers in input order. Sorted by count,
//                              then by code unit; top 50 each; a gram never crosses a sentence boundary (the profile's
//                              splitter). The contract analytics' refinement queue reads (D-212).
//   cluster({ lock, turns }) -> { nearMisses: [{ intent, sibling, turn, jaccard }], clusters: [{ id, lang, turns }] }.
//                              Seeds: the must-match corpora of the routing intents (31.5). A turn whose mean
//                              token-set Jaccard with an intent's must-match sentences is at least 0.5 and higher than
//                              with any other intent is a near miss of it; `sibling` is the routing intent on the same
//                              taxonomy parent (any other routing intent when the lock has no taxonomy path for it)
//                              with the highest mean, ties by lock order. The rest are grouped by average linkage on
//                              Jaccard distance, closest pair first, ties by the lexically smaller member (its folded
//                              text, then its pointer), merging while the distance is at most 0.5; groups under 3
//                              turns are dropped. Ids c1, c2, ... by size, then by smallest member, per language in
//                              code-unit order. Members and near misses are in member order, so input order is moot.
//   proposal({ lock, store, ngrams, clusters, date })
//                           -> the corpus-diff.schema.json document. Per near miss, RFC 6902 operations adding the turn
//                              (stored text, placeholders as typed) to the intent's must-match and the sibling's
//                              must-match sentences to its must-not-match; per cluster, a candidate intent whose id is
//                              its placeholder path oos.candidates.<id>, its turns as must-match, empty phrases, and the
//                              taxonomy nodes it needs. A sentence or node is proposed once, by the first proposal that
//                              needs it, so the operations apply in document order. `date` is the provenance date.
//   mappingOps(lock, { kind: merge | split, from, to, date, decision_id, change_note })
//                           -> RFC 6902 operations recording a merge (from: ids, to: the surviving id; broadMatch rows,
//                              each retired intent deprecated with replaced_by) or a split (from: one id, to: two or
//                              more ids; one narrowMatch row, the old intent deprecated) as intent_taxonomy.mappings
//                              rows (31.5, CM-INTENT-008). Throws on an unknown id or a split into fewer than two.
import { matchFold, loadProfile, sentences } from './text.mjs';
import { foldsFor } from './recognise.mjs';
import { stopWords as stopWordsOf } from './markers.mjs';
import { routingRecognisers } from './collisions.mjs';

const TOP = 50;
const SAMPLES = 5;
const NEAR = 0.5;
const LINK = 0.5;
const MIN_GROUP = 3;
const EPS = 1e-9;
const TOKEN = /<[a-z][a-z0-9_-]{0,30}>|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
const round4 = (x) => Math.round(x * 1e4) / 1e4;
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The tokens of one text: match fold, words and typed placeholders (written as typed), stop words removed. */
function tokensOf(text, stop, folds) {
  return (matchFold(String(text ?? ''), folds).match(TOKEN) ?? [])
    .filter((t) => !stop.has(t))
    .map((t) => (t.startsWith('<') ? t.toUpperCase() : t));
}

const stopSet = (list, folds) => new Set((list ?? []).map((w) => matchFold(w, folds)));

export function ngrams({ turns = [], lang, stopWords = [], folds = [] } = {}) {
  const stop = stopSet(stopWords, folds);
  const out = { 1: [], 2: [], 3: [] };
  const seen = { 1: new Map(), 2: new Map(), 3: new Map() };
  for (const t of turns) {
    if (lang && t.lang && t.lang !== lang) continue;
    const profile = loadProfile(t.lang ?? lang);
    const parts = profile ? sentences(String(t.text ?? ''), profile).map((x) => x.text) : [String(t.text ?? '')];
    const toks = parts.map((x) => tokensOf(x, stop, folds));
    for (const n of [1, 2, 3]) {
      const grams = new Set();
      for (const tok of toks) for (let i = 0; i + n <= tok.length; i++) grams.add(tok.slice(i, i + n).join(' '));
      for (const g of grams) {
        const e = seen[n].get(g) ?? { gram: g, count: 0, samples: [] };
        e.count++;
        if (e.samples.length < SAMPLES) e.samples.push(t.pointer);
        seen[n].set(g, e);
      }
    }
  }
  for (const n of [1, 2, 3]) out[n] = [...seen[n].values()].sort((a, b) => b.count - a.count || byCode(a.gram, b.gram)).slice(0, TOP);
  return out;
}

function jaccard(a, b) {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

const parentPath = (p) => (typeof p === 'string' && p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : null);

/** The member key: the folded text, then the pointer. */
const keyCmp = (a, b) => byCode(a.fold, b.fold) || byCode(a.pointer, b.pointer);

export function cluster({ lock, turns = [] } = {}) {
  const nearMisses = [];
  const clusters = [];
  const routing = routingRecognisers(lock).filter((r) => r.kind === 'intent');
  const intentOf = new Map((lock?.intents ?? []).map((i) => [i.id, i]));
  const langs = [...new Set(turns.map((t) => t.lang))].sort(byCode);
  for (const lang of langs) {
    const folds = foldsFor(lock, lang);
    const stop = stopSet(stopWordsOf(lang), folds);
    const seeds = routing
      .map((r) => ({ id: r.id, order: r.order, sets: (r.recogniser.corpus?.must_match?.[lang] ?? []).map((s) => new Set(tokensOf(s, stop, folds))) }))
      .filter((s) => s.sets.length);
    const members = turns.filter((t) => t.lang === lang)
      .map((t) => ({ turn: t, pointer: t.pointer, fold: matchFold(String(t.text ?? ''), folds), set: new Set(tokensOf(t.text, stop, folds)) }))
      .sort(keyCmp);
    const rest = [];
    for (const m of members) {
      const means = seeds.map((s) => ({ s, mean: s.sets.reduce((a, x) => a + jaccard(m.set, x), 0) / s.sets.length }));
      const best = means.reduce((a, x) => (a === null || x.mean > a.mean ? x : a), null);
      const unique = best && means.every((x) => x === best || x.mean < best.mean);
      if (best && unique && best.mean >= NEAR - EPS) {
        const path = intentOf.get(best.s.id)?.taxonomy;
        const parent = parentPath(path);
        const pool = means.filter((x) => x !== best && (typeof path === 'string'
          ? parent !== null && parentPath(intentOf.get(x.s.id)?.taxonomy) === parent && intentOf.get(x.s.id)?.taxonomy !== path
          : true));
        const sib = pool.reduce((a, x) => (a === null || x.mean > a.mean || (x.mean === a.mean && x.s.order < a.s.order) ? x : a), null);
        nearMisses.push({ intent: best.s.id, sibling: sib ? sib.s.id : null, turn: m.turn, jaccard: round4(best.mean) });
      } else rest.push(m);
    }
    // Average linkage on Jaccard distance (Lance-Williams update), closest pair first, ties by the smaller member.
    let groups = rest.map((m) => ({ members: [m], key: m }));
    const d = new Map();
    const dk = (a, b) => (a.key.pointer < b.key.pointer ? `${a.key.pointer}\u0000${b.key.pointer}` : `${b.key.pointer}\u0000${a.key.pointer}`);
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) d.set(dk(groups[i], groups[j]), 1 - jaccard(groups[i].key.set, groups[j].key.set));
    for (;;) {
      let pick = null;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        const x = d.get(dk(groups[i], groups[j]));
        const lo = keyCmp(groups[i].key, groups[j].key) < 0 ? [groups[i], groups[j]] : [groups[j], groups[i]];
        if (pick === null || x < pick.x - EPS || (Math.abs(x - pick.x) <= EPS && (keyCmp(lo[0].key, pick.lo[0].key) || keyCmp(lo[1].key, pick.lo[1].key)) < 0)) pick = { x, lo };
      }
      if (pick === null || pick.x > LINK + EPS) break;
      const [a, b] = pick.lo;
      const merged = { members: [...a.members, ...b.members].sort(keyCmp), key: a.key };
      for (const g of groups) {
        if (g === a || g === b) continue;
        const x = (a.members.length * d.get(dk(g, a)) + b.members.length * d.get(dk(g, b))) / (a.members.length + b.members.length);
        d.set(dk(g, merged), x);
      }
      groups = groups.filter((g) => g !== a && g !== b).concat(merged);
    }
    const kept = groups.filter((g) => g.members.length >= MIN_GROUP).sort((a, b) => b.members.length - a.members.length || keyCmp(a.key, b.key));
    for (const g of kept) clusters.push({ id: `c${clusters.length + 1}`, lang, turns: g.members.map((m) => m.turn) });
  }
  return { nearMisses, clusters };
}

const esc = (s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1');
const getAt = (doc, tokens) => tokens.reduce((cur, t) => (cur !== null && typeof cur === 'object' && t in cur ? cur[t] : undefined), doc);

/** Operations appending `values` to the array at `tokens` (one add of the whole array when it does not exist yet). */
function appendOps(lock, tokens, values, proposed) {
  const path = '/' + tokens.map(esc).join('/');
  const have = getAt(lock, tokens);
  const fresh = values.filter((v) => !(Array.isArray(have) && have.includes(v)) && !proposed.has(`${path}\u0000${v}`));
  const uniq = [...new Set(fresh)];
  for (const v of uniq) proposed.add(`${path}\u0000${v}`);
  if (!uniq.length) return [];
  if (Array.isArray(have) || proposed.has(`${path}\u0000[]`)) return uniq.map((value) => ({ op: 'add', path: `${path}/-`, value }));
  proposed.add(`${path}\u0000[]`);
  return [{ op: 'add', path, value: uniq }];
}

const NODE_TEXT = {
  oos: 'Out of scope.',
  'oos.candidates': 'Candidates proposed by discovery: rename, describe and move each one, or delete it.',
};

export function proposal({ lock, store = [], ngrams: grams = {}, clusters: found = {}, date } = {}) {
  const proposed = new Set();
  const index = new Map((lock?.intents ?? []).map((i, k) => [i.id, k]));
  const near_misses = (found.nearMisses ?? []).map((n) => {
    const k = index.get(n.intent);
    const lang = n.turn.lang;
    const base = ['intents', String(k), 'recogniser', 'corpus'];
    const ops = appendOps(lock, [...base, 'must_match', lang], [n.turn.text], proposed);
    const sib = n.sibling ? lock.intents[index.get(n.sibling)] : null;
    if (sib) ops.push(...appendOps(lock, [...base, 'must_not_match', lang], sib.recogniser?.corpus?.must_match?.[lang] ?? [], proposed));
    return { intent: n.intent, turn: n.turn.pointer, jaccard: n.jaccard, ops };
  });
  const nodes = new Set((lock?.intent_taxonomy?.nodes ?? []).map((x) => x.path));
  const clusters = (found.clusters ?? []).map((c) => {
    const path = `oos.candidates.${c.id}`;
    const ops = [];
    if (lock?.intent_taxonomy) {
      for (const p of ['oos', 'oos.candidates', path]) {
        if (nodes.has(p)) continue;
        nodes.add(p);
        ops.push({ op: 'add', path: Array.isArray(lock.intent_taxonomy.nodes) ? '/intent_taxonomy/nodes/-' : '/intent_taxonomy/nodes', value: { path: p, description: NODE_TEXT[p] ?? `Candidate from ${c.turns.length} no-match turns: rename, describe and move it, or delete it.` } });
      }
    }
    const texts = [...new Set(c.turns.map((t) => t.text))];
    ops.push({ op: 'add', path: '/intents/-', value: {
      id: path, kind: 'transactional',
      description: `Candidate intent proposed by discovery from ${c.turns.length} no-match turns; describe it, choose its kind and handler.`,
      taxonomy: path,
      recogniser: { phrases: { [c.lang]: [] }, corpus: { must_match: { [c.lang]: texts }, must_not_match: { [c.lang]: [] } } },
      handler: { kind: 'handoff' },
      provenance: { class: 'inferred', decided: date },
    } });
    return { id: c.id, path, turns: c.turns.map((t) => t.pointer), ...(c.name ? { name: c.name, description: c.description, named_by: 'model' } : {}), ops };
  });
  return { proposalVersion: '1.0.0', bot: lock.meta.id, store: [...store].sort(byCode), ngrams: grams, near_misses, clusters };
}

export function mappingOps(lock, { kind, from, to, date, decision_id, change_note } = {}) {
  const index = new Map((lock?.intents ?? []).map((i, k) => [i.id, k]));
  const known = (id) => { if (!index.has(id)) throw new Error(`discover: ${JSON.stringify(id)} is not an intent of the lock`); return id; };
  let rows;
  const ops = [];
  if (kind === 'merge') {
    const olds = (Array.isArray(from) ? from : [from]).map(known);
    known(to);
    if (olds.includes(to)) throw new Error('discover: a merge cannot retire the intent it merges into');
    rows = olds.map((o) => ({ from: o, to: [to], relation: 'broadMatch', date, change_note, decision_id }));
    for (const o of olds) ops.push({ op: 'add', path: `/intents/${index.get(o)}/deprecated`, value: true }, { op: 'add', path: `/intents/${index.get(o)}/replaced_by`, value: to });
  } else if (kind === 'split') {
    known(from);
    const news = (Array.isArray(to) ? to : [to]).map(known);
    if (news.length < 2) throw new Error('discover: a split names at least two intents it splits into');
    if (news.includes(from)) throw new Error('discover: a split cannot keep the intent it retires');
    rows = [{ from, to: news, relation: 'narrowMatch', date, change_note, decision_id }];
    ops.push({ op: 'add', path: `/intents/${index.get(from)}/deprecated`, value: true });
  } else throw new Error(`discover: a mapping is a merge or a split, not ${JSON.stringify(kind)}`);
  if (!lock.intent_taxonomy) throw new Error('discover: a mappings row needs an intent_taxonomy section');
  if (Array.isArray(lock.intent_taxonomy.mappings)) for (const r of rows) ops.push({ op: 'add', path: '/intent_taxonomy/mappings/-', value: r });
  else ops.push({ op: 'add', path: '/intent_taxonomy/mappings', value: rows });
  return ops;
}
