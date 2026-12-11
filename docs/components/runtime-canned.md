# Runtime: canned turns (PLAN step 14)

Files: `runtime/template/lib/canned.ts`.

## What it does

Streams an approved-line turn in the agent chunk shape (start, a step, one text part, the components as `data-ui`
parts, finish) with no model call (SPEC 16.3 step 4).

## Inputs

Message id, text, rendered parts.

## Outputs

UI message chunks.

## Rule ids

CM-TRACE-003, CM-REPLAY-007.

## Tests

`runtime/template/tests/app/route.test.ts` (a canned turn never builds the agent).
