# Terms (M6, PLAN step 45)

Files: `scripts/lib/terms.mjs`, `scripts/lib/g0-terms.mjs`, `scripts/lib/g2-terms.mjs`, `scripts/terms.mjs`.

## What it does

A `terms` entry with `pref_label` is a **concept** (SPEC 31.4): a preferred label per language, alternative labels
(matched and allowed in output), hidden labels (misspellings and folded forms: matched, never shown), forbidden labels
(words the organisation never says, a lock extension), a definition, a scope note, `broader` and `related` links,
homograph records and change notes. `narrower` is never stored; `narrowerOf` derives it (D-095). An entry without
`pref_label` is the 1.0 digit-bearing name and has no labels.

Every comparison uses the match fold (`matchFold` with the language's style folds), the fold every phrase list uses,
and finds labels between word boundaries.

- `terms.mjs` holds the vocabulary helpers: `isConcept`, `labelsOf`, `labelHits`, `narrowerOf`, `expandProposal`,
  `recognisersWithTerms`, `missingLabels` and `figureTerms` (the figure-exempt names, which the gates that read
  `t.text[lang]` need once a concept leaves `text` out).
- `g0-terms.mjs` (`checkTerms`) judges CM-TERM-001 to 006 on the lock; each finding carries its own fix text.
- `g2-terms.mjs` judges CM-TERM-007 on each assistant text (`judgeTermsText`, from G2) and each model-written prop
  (`judgeTermsProp`, from G3 in CM-UI-003's code path).
- `cm terms expand --bot <dir> [--json]` writes the missing phrases of every recogniser that lists `terms` as an RFC
  6902 patch to `capture/terms-expand.json` (`[]` when nothing is missing) and never edits the lock (D-096). The owner
  copies the phrases into the draft and freezes.

## Inputs

The lock (G0, `cm terms expand`); a turn context or a prop context (G2, G3).

## Outputs

Findings of CM-TERM-001 to 007; the patch file and its proposal lines (`--json`: one `proposal` record per operation
and a `summary`). `cm terms` exits 0 when the patch is written, 2 on a usage or setup error.

## Rule ids

| Rule | Where | What fires |
|---|---|---|
| CM-TERM-001 | G0 | two labels of one concept equal on the match fold, in one language (any classes) |
| CM-TERM-002 | G0 | a preferred, alternative or hidden label shared by two concepts, without a homograph record on both naming an approved decision; the detail says when the two labels differ only before folding |
| CM-TERM-003 | G0 | `broader` or `related` naming an unknown term or the term itself; a broader cycle (once per cycle); a term related to one on its broader path, either way round |
| CM-TERM-004 | G0 | a concept without a definition |
| CM-TERM-005 | G0 | a hidden or forbidden label in approved content (closing lines included), record text or a register example of its language |
| CM-TERM-006 | G0 | a recogniser's `terms` entry naming no concept, or a label of its listed classes missing from its phrases |
| CM-TERM-007 | G2, G3 | a hidden or forbidden label in assistant text or a model-written prop |

A word that is both a forbidden label and a banned substitute's `wrong` entry is left to CM-PERSONA-002 (one fault, one
rule). The rules were `later` until PLAN step 57 switched them to `v1`.

## Tests

`fixtures/term/term.test.mjs` judges every row of `fixtures/term/manifest.json` with `judgeFixture(row, {
includeLater: true })` (and checks that each is silent without it), runs the finer cases in process (the
"resume"/"résumé" collision and the homograph record, cycles, record and register text, substitutes, word boundaries,
two-language expansion) and drives `cm terms expand` on temp copies (patch written, lock byte-identical, the patch
clears CM-TERM-006). `fixtures/term/build.mjs` writes `fixtures/term/base/` and the fixtures;
`fixtures/term/term.mutations.mjs` holds nine one-line breaks the suite must catch.

## 1.8.1 (PLAN step 59; M6-EVAL E6-16; D-295)

`labelHits` matches a forbidden or hidden label loosely: a space or dash of the label matches any run of spaces and
dashes (U+2010 to U+2015, U+2212, "-") or none, so "3D-printer", "3Dprinter" and "co‐op" are found; the match fold has
removed soft hyphens. `guardTerms(text, lock, lang)` is the wire's term layer. CM-TERM-002 also refuses a forbidden
label of one concept that equals a matched label of another (fixture `CM-TERM-002-forbidden`). Plurals are not
matched. Mutations `term002-forbidden-off`, `labels-strict-dashes`, `wire-terms-off`.
