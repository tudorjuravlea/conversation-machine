# Figure parser and licence (PLAN step 3)

Files: `scripts/lib/figures.mjs`.

## What it does

Finds money, percent, time, date, duration and number figures in a language, with canonical forms (`40.00 EUR`, `10:00`, `--03-14`, `90 min`), including number words, fullwidth and other-script digits and digits split by zero-width spaces. Terms, allow-listed links and line-start list markers are not figures. `judgeFigures` applies the licence of SPEC 13.4: same kind and value, bare numbers by label, user figures only for kinds the bot holds no data for, and the label check for transpositions.

## Inputs

Text and { profile, terms, allow, licensed, labelIndex, userFigures, declaredKinds }.

## Outputs

Figures with offsets; unlicensed and mislabelled figures.

## Rule ids

CM-GROUND-001, CM-GROUND-013, CM-LOCK-018

## Tests

`fixtures/lib/figures.test.mjs`, R2 corpus `fixtures/lib/corpus.test.mjs`

## F-014

An empty profile list (no hour suffix, no meridiem) now matches nothing; before, every short number became a time.
Test: `fixtures/lib/figures.test.mjs`.

## Step 37 (M5 evaluation E5-05; D-067)

Number words compose by value: atoms (units, which may be hundreds words such as es "doscientos", tens joined to a unit,
scales, and words that split wholly into lexicon pieces with a hundreds or thousands piece, nl "honderdveertig") joined
by a space, a hyphen or, after a hundreds or thousands word, a profile's `scaleJoiners` (en " and "). Hundreds and
thousands multiply what stands before them, smaller values add; two small values side by side stay two numbers; a
sequence that cannot be one number is a `number` figure with canonical `unparsed:<words>` and value null, which no
licence matches. A scale word alone is a figure in every language. Spanish hundreds words joined the es units; the
corpora of all four profiles carry the new cases. Tests: `fixtures/lib/m5eval.test.mjs`, the profile corpora.

## 1.8.1 (PLAN step 59; M6-EVAL E6-01; D-283)

A profile may declare `magnitudes` (`attached`: `k`, `m`, `bn` in `en`; `spaced`: `k`, `bn`, `thousand`, `million`,
`billion`). `parseScaled` scales a money or bare number figure by its suffix, so "EUR 20k" is `20000.00 EUR` and is
never licensed by a 20 EUR fact; "20 m" (spaced) stays 20. A duration unit written straight after the digits is the
unit ("90min"). Tests: `fixtures/ground18/m6eval.test.mjs`; mutation `magnitude-ignored`.
