# Transcript and scenario contracts (PLAN step 7)

Files: `transcript.schema.json`, `scenario.schema.json`, `scripts/lib/transcript-validate.mjs`.

## What it does

The runtime-gate contract of SPEC 12 and the G4 scenario file of SPEC 17.3. `validateTranscript` adds what a schema cannot state: turn indexes equal positions, and every model tool call's step exists.

## Inputs

A parsed transcript or scenario.

## Outputs

[{ pointer, message }].

## Rule ids

CM-TRACE-001

## Tests

`fixtures/transcript/schema.test.mjs`

## Schema 1.1.0 (SPEC 1.3.0) and E2-03

`redacted[].shape` (exactly one of `field` and `shape`), `flag.by: client | detect`, context keys in hand-off payloads.
An engine refusal code (`tool_not_active`, `tool_not_allowed`, `tool_recently_shown`) carries no `content_ref`; a lock code needs one.
Tests: `fixtures/transcript/schema.v11.test.mjs`, `g2.m2eval.test.mjs`.
