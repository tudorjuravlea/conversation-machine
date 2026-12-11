# Text-rule judge (PLAN step 3)

Files: `scripts/lib/textrules.mjs`.

## What it does

Runs the text-only rules on one piece of assistant text: folds and emoji, scripts, question cap, question last, links, figure licence and label check. G2 calls it for every assistant turn and the R2 corpus test calls it on the corpus, so the two never disagree.

## Inputs

Text and a context (language, profile, style, licensed figures, allow-list, redacted digests).

## Outputs

[{ rule, detail, offset }].

## Rule ids

CM-PERSONA-001, CM-PERSONA-006, CM-TURN-001, CM-TURN-002, CM-GROUND-001, CM-GROUND-013, CM-GROUND-014

## Tests

`fixtures/lib/corpus.test.mjs` (60 turns, 30 en and 30 es)
