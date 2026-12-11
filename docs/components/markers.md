# Marker lists (PLAN step 43)

Files: `scripts/lib/markers.mjs`; the `markers`, `quotes` and `stopWords` keys of `scripts/lib/profiles/en.json` and
`en.corpus.json`; `text-profile.schema.json`; `references/markers.md`.

## What it does

The closed, claim-scoped marker lists of a text profile (SPEC 31.2): `hedges`, `approximators`, `evidentials`,
`boosters`, `corrections` and `predicates`, each a list of literal phrases matched on the match fold at word
boundaries, plus quotation-mark pairs and stop words. `markersIn(text, lang, cls, window?)` finds the markers of one
class, `claimWindow(text, figure, cls, lang)` gives the window of SPEC 31.1 A4 around a figure, `quotedSpans(text,
lang)` finds quoted text, and `stopWords(lang)` serves discovery. The lists are never a general hedge detector: they
are read only inside a claim window or between two figures. Only `en` ships lists; an external profile may carry its
own and passes the same corpus check.

## Inputs and outputs

A text, a language and a class; marker hits with offsets in the text as written.

## Rule ids

None of its own: the lists are profile data pinned by `cm profile-check` and CM-LOCK-024. They feed CM-FACT-004 to
007, CM-GROUND-015 to 017 and 019 and the wire guard.

## Tests

`fixtures/markers/markers.test.mjs` (the corpus minimums, the regression corpus `fixtures/markers/regression.json`
through the repair detector); `fixtures/ground18/ground18.test.mjs` runs the regression corpus through G2. Reading:
D-106, D-134 to D-140, D-253 (profile-check judges repair cases with `findRepairs`).

## 1.8.1 (PLAN step 59; D-294)

The `en` profile pairs `"…"`, `“…”`, `‘…’`, `«…»` and `„…“`; `quotedSpans` skips an empty pair (a doubled mark).
