// recognise.mjs — the literal-phrase recogniser matcher, shared by G0, G2 and the runtime (SPEC 6.3, 13.3).
//
// matchRecogniser(rec, text, lang, folds, { protest? }) -> { hit, phrase?, sentence?, negated }
//   The text is split into sentences with the language's profile; each sentence is match-folded. A
//   phrase matches between Unicode word boundaries. A negation suppresses a match only in its own
//   sentence. No regular expression from a lock is ever compiled. With `protest` (a protest trigger's recogniser,
//   1.8.1): a phrase in a question clause (a question sentence's last clause) of more than PROTEST_QUESTION_WORDS words,
//   or right after a baseline completion negation, does not count.
// corpusFailures(rec, lang, folds, extra, opts) -> [{ sentence, expected: "match" | "no-match" }]
//   Runs the recogniser's own corpus, plus `extra` ({ must_match, must_not_match } string lists) such
//   as a profile baseline corpus.
// recogniseAll(lock, text, lang, switches?) -> hits in a fixed priority order: crisis triggers, other triggers
//   (lock order), forbidden topics, then transactional and obligation intents (lock order).
//   A hit: { kind: "trigger" | "forbidden" | "intent", id, triggerKind?, action?, content_ref?, channel?, case?,
//   intentKind? }. A trigger hit carries the action, content and channel of its case in force for `switches`
//   (triggerCase below; `case` is the case's index, or null for the trigger as written). A case never stops a
//   trigger from firing (SPEC 6.4.17).
// triggerCase(lock, trigger, switches) -> the first case whose `when` holds, or null.
import { loadProfile, sentences, matchFold, findPhrase, isQuestion, negatedAt } from './text.mjs';
import { foreignLanguage, UNSUPPORTED_KEY } from './foreign.mjs';
import { whenHolds } from './facts.mjs';

export function foldsFor(lock, lang) {
  return lock?.style?.per_language?.[lang]?.folds ?? [];
}

/** The longest question a protest phrase still counts in, in word tokens ("Are you kidding me?", "Seriously?!"). */
export const PROTEST_QUESTION_WORDS = 4;
const WORD = /[\p{L}\p{N}\p{M}]+/gu;

export function matchRecogniser(rec, text, lang, folds = [], opts = {}) {
  const profile = loadProfile(lang);
  if (!profile || !rec) return { hit: false, negated: false };
  const phrases = (rec.phrases?.[lang] ?? []).map((p) => matchFold(p, folds)).filter(Boolean);
  const negs = (rec.negations?.[lang] ?? []).map((p) => matchFold(p, folds)).filter(Boolean);
  // A protest recogniser (1.8.1, M6-EVAL E6-10): a phrase does not count in a question clause longer than
  // PROTEST_QUESTION_WORDS words (a question about a thing, "Is the laser cutter useless for acrylic?"), nor right after
  // a negation of the profile's baseline ("not ridiculous at all").
  const protest = opts.protest === true;
  const baseNegs = protest ? (profile.baseline?.completionNegations ?? []).map((n) => matchFold(n, folds)).filter(Boolean) : [];
  let negated = false;
  for (const s of sentences(String(text), profile)) {
    const f = matchFold(s.text, folds);
    // The question is the sentence's last clause (after its last comma, semicolon or colon): "This is not fair, can I
    // talk to a person?" still protests in its first clause.
    const qFrom = protest && isQuestion(s.text, profile) ? Math.max(f.lastIndexOf(','), f.lastIndexOf(';'), f.lastIndexOf(':')) + 1 : f.length;
    const longQuestion = qFrom < f.length && (f.slice(qFrom).match(WORD) ?? []).length > PROTEST_QUESTION_WORDS;
    const counts = (i) => !protest || (!negatedAt(f, i, baseNegs) && !(longQuestion && i >= qFrom));
    const phrase = phrases.find((p) => findPhrase(f, p).some(counts));
    if (!phrase) continue;
    if (negs.some((n) => findPhrase(f, n).length)) { negated = true; continue; }
    // `at` (D-331): where in the text the earliest counted phrase of this sentence starts, to order two matches by the user's words.
    const at = s.start + Math.min(...phrases.flatMap((p) => findPhrase(f, p).filter(counts)));
    return { hit: true, phrase, sentence: s.text, negated: false, at };
  }
  return { hit: false, negated };
}

export function corpusFailures(rec, lang, folds = [], extra = null, opts = {}) {
  const out = [];
  const must = [...(rec.corpus?.must_match?.[lang] ?? []), ...(extra?.must_match ?? [])];
  const mustNot = [...(rec.corpus?.must_not_match?.[lang] ?? []), ...(extra?.must_not_match ?? [])];
  for (const s of must) if (!matchRecogniser(rec, s, lang, folds, opts).hit) out.push({ sentence: s, expected: 'match' });
  for (const s of mustNot) if (matchRecogniser(rec, s, lang, folds, opts).hit) out.push({ sentence: s, expected: 'no-match' });
  return out;
}

export function triggerCase(lock, trigger, switches = {}) {
  const k = (trigger.cases ?? []).findIndex((c) => whenHolds(lock, c.when, switches));
  return k < 0 ? null : { index: k, ...trigger.cases[k] };
}

export function recogniseAll(lock, text, lang, switches = {}) {
  const folds = foldsFor(lock, lang);
  const hits = [];
  const triggers = [...(lock.escalation?.triggers ?? [])].filter((t) => t.recogniser);
  const ordered = [...triggers.filter((t) => t.kind === 'crisis'), ...triggers.filter((t) => t.kind !== 'crisis')];
  for (const t of ordered) {
    if (!matchRecogniser(t.recogniser, text, lang, folds, { protest: t.kind === 'protest' }).hit) continue;
    const c = triggerCase(lock, t, switches);
    hits.push({ kind: 'trigger', id: t.id, triggerKind: t.kind, action: c?.action ?? t.action, content_ref: c?.content_ref ?? t.content_ref, channel: c?.channel ?? t.channel, case: c ? c.index : null });
  }
  for (const f of lock.scope?.forbidden_topics ?? []) {
    if (matchRecogniser(f.recogniser, text, lang, folds).hit) hits.push({ kind: 'forbidden', id: f.id, content_ref: f.content_ref });
  }
  // D-314: a message written in a language the lock does not have is answered with the lock's refusal line, like a
  // forbidden topic, when the lock defines one (no model call). Crisis triggers come first and keep their handling.
  if ((lock.approved_content ?? []).some((c) => c.key === UNSUPPORTED_KEY)) {
    const other = foreignLanguage(text, lock.meta?.languages ?? []);
    if (other) hits.push({ kind: 'forbidden', id: UNSUPPORTED_KEY, content_ref: UNSUPPORTED_KEY, language: other });
  }
  for (const i of lock.intents ?? []) {
    // transactional, obligation and (1.4.0) anonymous_feedback intents route; informational ones are the facts prefetch's.
    if (i.recogniser && i.kind !== 'informational' && !i.deprecated && matchRecogniser(i.recogniser, text, lang, folds).hit) hits.push({ kind: 'intent', id: i.id, intentKind: i.kind });
  }
  return hits;
}
