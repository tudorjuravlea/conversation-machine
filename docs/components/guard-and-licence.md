# Wire guard and figure licence (PLAN step 14)

Files: `scripts/lib/guard.mjs`, `scripts/lib/licence.mjs`, `scripts/lib/fold.mjs`.

## What it does

`licence.mjs` holds the figure licence of an assistant turn, moved out of `g2.mjs` so the runtime's guard and G2 run the
same code: `toolLicence`, `labelIndex`, `contentFigures`, `declaredKinds`, and `licenceContext` (the textrules context of
a turn being written). `guard.mjs` cuts text into sentence segments and replaces, per segment, a completion claim (the
whole sentence), an unlicensed or mislabelled figure and an unlisted link (the token) with the approved pointer phrases;
`stableCut` gives the hold-back point. `fold.mjs` holds the display fold and the emoji rule with no imports, so the client
bundle runs the same fold at render.

## Inputs

Text and a textrules context.

## Outputs

`{ text, guard }`; a cut offset.

## Rule ids

CM-GROUND-001, 013, 014, CM-COMMIT-010.

## Tests

`runtime/template/tests/rules/guard-split.test.ts`; the G2 suite (unchanged results after the move).

## M3 fixes

Figures in number words of another bot language with a unit (`foreignWordFigures`, `ctx.otherProfiles`) are judged in
the guard (whole sentence) and in G2 (CM-GROUND-001) (E3-09). Branch tests: `fixtures/lib/licence-guard.test.mjs`.

## 1.8.1 (PLAN step 59; D-283, D-286, D-295)

The licence reads magnitude suffixes (figures card). The runtime's wire guard (`agent/transforms.ts wireGuard`) runs a
term layer first (`terms.mjs guardTerms`: forbidden and hidden labels become the preferred label, `kind: term`), then
phones, figures, links and claims, then certainty and omission, whose replacement is the fact the sentence is about
with its companion fact (certainty card).
