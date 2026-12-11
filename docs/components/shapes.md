# Shapes (M3 fixes)

File: `scripts/lib/shapes.mjs` (copied into generated apps as `generated/engine/shapes.mjs`).

## What it does

`shapeMatches(raw, profile, shapes)` returns the personal-data shape matches of a user text as spans of the raw text:
the profile's shape patterns on a copy folded with NFKC per character where that keeps the length (a full-width at
sign or digit becomes ASCII), plus, for `email`, every unmasked address the link finder reads (`(at)`, `[at]`, "at" and
"dot" spelled out). The runtime's redaction and G2's CM-PRIV-006 both call it, so they see the same matches
(M3-EVAL E3-10). Every pattern is linear on long runs (E3-04).

## Rule ids

CM-PRIV-006 (G2), CM-REPLAY-009 (G4 computes its never-sent list with it).

## Tests

`fixtures/lib/m3eval.test.mjs`, `runtime/template/tests/rules/m3-eval.test.ts` (1 MB timing).
