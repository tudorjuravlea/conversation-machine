// claims.mjs — completion-claim recognition for CM-COMMIT-010, CM-UI-003 and the wire guard (SPEC 6.4.20,
// 13.1). Shared by G0 (claim corpora) and G2, so the two can never disagree.
//
// claimRecogniser(claim, languages) -> the commitment's `claim` recogniser with the profile's baseline
//   completion negations merged into its own negations, per language ("not booked yet", "no he reservado").
// findClaim(lock, text, lang, committed) -> { commitment, phrase, sentence } | null
//   1. a commitment's own claim phrases (negations honoured per sentence) for a commitment that has no
//      `commit: ok` in `committed`;
//   2. otherwise, when nothing at all was committed, the profile's baseline completion lexicon ("booked",
//      "confirmed", "sent"), with the same negations (SPEC 13.1: the lock phrases merged with the baseline lexicon;
//      the D-030 subject rule is withdrawn, D-040, M2-EVAL E2-08). Future and conditional markers ("once", "when",
//      "will", "cuando", "se confirme") are baseline negations, so "You'll get it once it's confirmed." is no claim.
//   The baseline hit names no commitment (`commitment: null`): the lexicon is not tied to one.
import { loadProfile, sentences, matchFold, findPhrase } from './text.mjs';
import { matchRecogniser, foldsFor } from './recognise.mjs';

export function claimRecogniser(claim, languages) {
  const negations = {};
  for (const lang of languages) {
    negations[lang] = [...(claim?.negations?.[lang] ?? []), ...(loadProfile(lang)?.baseline?.completionNegations ?? [])];
  }
  return { ...claim, negations };
}

/** The baseline completion lexicon of a profile, with its negations (also run by the profile corpus check). */
export function baselineHit(text, lang, folds = [], profile = loadProfile(lang)) {
  const b = profile?.baseline ?? {};
  const words = (b.completionClaims ?? []).map((p) => matchFold(p, folds));
  const negs = (b.completionNegations ?? []).map((p) => matchFold(p, folds));
  for (const s of sentences(String(text), profile)) {
    const f = matchFold(s.text, folds);
    const phrase = words.find((w) => findPhrase(f, w).length);
    if (!phrase) continue;
    if (negs.some((n) => findPhrase(f, n).length)) continue;
    return { phrase, sentence: s.text };
  }
  return null;
}

export function findClaim(lock, text, lang, committed = new Set()) {
  if (!loadProfile(lang)) return null;
  const folds = foldsFor(lock, lang);
  for (const c of lock.commitments) {
    if (committed.has(c.id)) continue;
    const m = matchRecogniser(claimRecogniser(c.claim, [lang]), text, lang, folds);
    if (m.hit) return { commitment: c.id, phrase: m.phrase, sentence: m.sentence };
  }
  if (committed.size) return null;
  const b = baselineHit(text, lang, folds);
  return b ? { commitment: null, ...b } : null;
}
