# Runtime: redaction (PLAN step 14)

Files: `runtime/template/lib/redact.ts`.

## What it does

Before the transcript writer and before history assembly (SPEC 16.6): a privacy-field value at its `ask` node (only
when the lock would parse it into the slot) becomes `[<field>#n]`; every `privacy.redact_shapes` match (default email and
phone) outside it becomes `[<shape>#n]`; a value already redacted earlier in the session, typed again anywhere, is
redacted again. Digests are sha256 of the match-folded value. Raw values go only to the session vault. History texts the
server never saw get the shape pass.

## Inputs

The lock, the session store, the raw text, the language in force.

## Outputs

`{ text, redacted: [{ field | shape, span, digest }] }`.

## Rule ids

CM-PRIV-006, CM-PRIV-007, CM-REPLAY-009.

## Tests

`runtime/template/tests/rules/{session,features}.test.ts`; `fixtures/replay/g4.test.mjs` (CM-REPLAY-009 runtime fault).

## M3 fixes

Shape matching is the engine's `shapeMatches` (`scripts/lib/shapes.mjs`), shared with G2: full-width forms and
obfuscated addresses, linear time on 1 MB inputs (E3-04, E3-10). `redactShapesOnly` is gone with the client history.
