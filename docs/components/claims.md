# Completion claims (M2, M1-EVAL E1-04)

File: `scripts/lib/claims.mjs`.

## What it does

`findClaim(lock, text, lang, committed)` finds a sentence that claims a commitment happened: first the commitment's
own claim phrases, then (only when nothing was committed in the exchange) the profile's baseline completion lexicon,
in any sentence (SPEC 13.1; the D-030 subject rule is withdrawn, D-040). Negations from the lock and the profile's baseline (`completionNegations`) suppress
a match in their own sentence. `claimRecogniser(claim, languages)` gives G0 the same merged negations for the claim
corpora, so G0 and G2 never disagree.

## Inputs

The lock, a text, a language, the commitments with `commit: ok` in the exchange.

## Outputs

`{ commitment | null, phrase, sentence }` or null.

## Rule ids

Used by CM-COMMIT-010 (G2), CM-UI-003 (G3, on rendered model props), CM-LOCK-007 (G0, claim corpora), the profile
corpus check (`baselineHit`) and `policy.json`. Readings: D-030 as amended by D-040.

## Tests

`fixtures/transcript/g2.eval.test.mjs` (negated and informational sentences in en and es, un-negated claims),
`fixtures/transcript/g2.conditions.test.mjs`.

`fixtures/transcript/g2.m2eval.test.mjs` (E2-08: "Booked for Saturday." fires; future and conditional sentences do not).

## Stranger evaluation fixes (2026-12-01)

- The en and es baseline completion lexicons gain the paraphrases of S-06; a claim sharing its sentence with a future marker is still a miss (blind spot 6). Test: `fixtures/transcript/g2.claims-s06.test.mjs`.
