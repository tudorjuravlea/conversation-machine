# Runtime: the transcript writer (PLAN step 14)

Files: `runtime/template/lib/transcript.ts`.

## What it does

Writes the SPEC 12 transcript: the envelope (`origin`, `scenario` in replay, `app.manifestHash`), turns with `index`,
`at` from the clock dep, and per-turn counter ids `c-<turn>-<n>` and `tc-<turn>-<n>`. Every turn is scrubbed before it is
stored: each raw value in the session vault becomes its placeholder wherever it appears (tool inputs and outputs,
props, commit records), so the transcript holds placeholders and digests only.

## Inputs

The session store and deps.

## Outputs

`Transcript` in the session store.

## Rule ids

CM-TRACE-001 (shape), CM-PRIV-005, CM-PRIV-006.

## Tests

`runtime/template/tests/rules/session.test.ts`; byte-identical replays in `fixtures/replay/g4.test.mjs`.

## Stranger evaluation fixes (2026-12-01)

- `append()` calls `deps.record` with the whole transcript after every turn; `lib/record.ts` (`recordSink(dir)`) writes `<dir>/<session id>.json` through a temp file and a rename and refuses an unsafe id. A write error is logged by name and never breaks the turn. D-053, E-022. Test: `runtime/template/tests/app/record.test.ts`.
