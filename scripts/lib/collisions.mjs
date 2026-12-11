// collisions.mjs — the routing collision matrix (SPEC 31.5 CM-INTENT-004, 007; D-094). PLAN step 46. Pure; shared by G0
// (g0-intents.mjs, which returns the matrix for .report/collisions.json), `cm report intents`, analytics (the collision
// rate, 31.7) and discovery (31.8 seeds).
//
//   routingRecognisers(lock)   -> [{ id, kind: 'intent' | 'forbidden', recogniser, order, pointer }]: the recognisers that
//                                 route, in the order recogniseAll (recognise.mjs) tries them: forbidden topics, then
//                                 intents in lock order that are not deprecated and not informational (an informational
//                                 intent's recogniser selects facts, it does not route). `order` is the index in that list.
//   matrix(lock)               -> { languages: { <lang>: { pairs: [{ a, b, sentences, phrases: [[pa, pb]], fold_only,
//                                 precedence: decision id | null }] } } }, the .report/collisions.json shape. One entry per
//                                 ordered pair (a, b) that collides in a language: `sentences` are a's must-match sentences
//                                 that fire b (row a is "captured by b" once a is gone, D-094), `phrases` the pairs where a
//                                 phrase of a contains a phrase of b at word boundaries after the match fold. `fold_only`:
//                                 every collision of the entry needs the diacritic fold. `precedence`: the approved decision
//                                 of a precedence record that excuses the pair, else null.
//   phraseContains(a, b, lang, folds) -> { hit: boolean, foldOnly: boolean }: phrase `a` contains phrase `b` at word
//                                 boundaries after the match fold, and whether only the diacritic fold made it so.
//   precedenceFor(lock, routing, a, b) -> { decision: id | null, problem: string | null }: whether a precedence record
//                                 excuses the pair {a, b}: its winner and loser are the pair, the winner is the one the
//                                 runtime takes (it comes first in `routing`), and its decision is approved. `problem`
//                                 says why a record naming the pair does not excuse it.
import { matchFold, findPhrase, exactFold } from './text.mjs';
import { matchRecogniser, foldsFor } from './recognise.mjs';

// exactFold (text.mjs) is the match fold without its diacritic step: used only to tell whether a collision needs it.
const has = (hay, needle) => Boolean(needle) && findPhrase(hay, needle).length > 0;

export function routingRecognisers(lock) {
  const out = [];
  (lock?.scope?.forbidden_topics ?? []).forEach((f, k) => {
    if (f.recogniser) out.push({ id: f.id, kind: 'forbidden', recogniser: f.recogniser, pointer: `/scope/forbidden_topics/${k}/recogniser` });
  });
  (lock?.intents ?? []).forEach((i, k) => {
    if (i.recogniser && !i.deprecated && i.kind !== 'informational') out.push({ id: i.id, kind: 'intent', recogniser: i.recogniser, pointer: `/intents/${k}/recogniser` });
  });
  return out.map((r, order) => ({ ...r, order }));
}

export function phraseContains(a, b, lang, folds = []) {
  const hit = has(matchFold(a, folds), matchFold(b, folds));
  return { hit, foldOnly: hit && !has(exactFold(a, folds), exactFold(b, folds)) };
}

export function precedenceFor(lock, routing, a, b) {
  const order = new Map(routing.map((r) => [r.id, r.order]));
  const decisions = new Map((lock?.decisions ?? []).map((d) => [d.id, d]));
  const problems = [];
  for (const p of lock?.intent_taxonomy?.precedence ?? []) {
    if (!((p.winner === a && p.loser === b) || (p.winner === b && p.loser === a))) continue;
    const first = order.get(a) < order.get(b) ? a : b;
    const d = decisions.get(p.decision_id);
    if (p.winner !== first) problems.push(`${p.decision_id} names ${p.winner} as winner, but the runtime takes ${first} first`);
    else if (!d) problems.push(`${p.decision_id} does not exist`);
    else if (d.status !== 'approved') problems.push(`${p.decision_id} is not approved (${d.status})`);
    else return { decision: p.decision_id, problem: null };
  }
  return { decision: null, problem: problems.length ? problems.join('; ') : null };
}

/** The collisions of the ordered pair (A, B) in one language, or null. */
function pairOf(lock, routing, A, B, lang, folds) {
  const sentences = [];
  const flags = [];
  const bExact = (B.recogniser.phrases?.[lang] ?? []).map((p) => exactFold(p, folds)).filter(Boolean);
  for (const s of A.recogniser.corpus?.must_match?.[lang] ?? []) {
    const r = matchRecogniser(B.recogniser, s, lang, folds);
    if (!r.hit) continue;
    sentences.push(s);
    flags.push(!bExact.some((p) => has(exactFold(r.sentence, folds), p)));
  }
  const phrases = [];
  for (const pa of A.recogniser.phrases?.[lang] ?? []) {
    for (const pb of B.recogniser.phrases?.[lang] ?? []) {
      const c = phraseContains(pa, pb, lang, folds);
      if (!c.hit) continue;
      phrases.push([pa, pb]);
      flags.push(c.foldOnly);
    }
  }
  if (!flags.length) return null;
  return { a: A.id, b: B.id, sentences, phrases, fold_only: flags.every(Boolean), precedence: precedenceFor(lock, routing, A.id, B.id).decision };
}

export function matrix(lock) {
  const routing = routingRecognisers(lock);
  const languages = {};
  for (const lang of lock?.meta?.languages ?? []) {
    const folds = foldsFor(lock, lang);
    const pairs = [];
    for (const A of routing) for (const B of routing) {
      if (A === B) continue;
      const p = pairOf(lock, routing, A, B, lang, folds);
      if (p) pairs.push(p);
    }
    languages[lang] = { pairs };
  }
  return { languages };
}
