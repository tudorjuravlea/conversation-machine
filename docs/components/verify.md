# Verify: the orchestrator (PLAN step 19)

File: `scripts/verify.mjs`.

## What it does

`cm verify --bot <dir> [--json]` spawns every gate through `bin/cm.mjs` in the SPEC 9.1 order and never imports one:
`lint` (G0), `derive --check` (G1), `ui-check` once per recorded transcript (G2 then G3), `replay` (G4, then G2 and
G3 on its transcripts), then the approvals check. A G0 failure stops everything; a G1 failure stops G4; a G2 failure
on one transcript shows `G3=--` for it only. A transcript built by another app manifest is a SKIP (CM-TRACE-001). No
scenarios is exit 6; scenarios without `app/` is a SKIP (CM-REPLAY-010) that keeps the status blocked.

## Inputs

The bot folder: lock and hash file, `derived/`, `app/` (optional), `transcripts/*.json`, `transcripts/approvals.json`
(optional), `scenarios/*.json`.

## Outputs

One line per artefact (`PASS  lock         G0=ok`), the findings, a STATUS block (reasons, clearances owed, gates not
run, external profiles, the self-attestation notice) and one RESULT line; or NDJSON with a summary record carrying
`status`, `artefacts`, `coverage`, `manualReview`, `blindSpots`, `sim`. Always writes `.report/verify.json` and
`.report/verify.txt`. Exit 0, 1, 2 or 6 with precedence 2 > 1 > 6.

## Rule ids

CM-APPROVE-001 (through `approvals.mjs`); SKIPs under CM-TRACE-001 and CM-REPLAY-010. Readings: D-044.

## Tests

`fixtures/verify/verify.test.mjs`: makerspace concept-ready, the twin's lines and exactly its 18 planted faults, no
transcripts and no scenarios is exit 6 and blocked, a hand-written approval fires CM-APPROVE-001, a stale manifest is a
SKIP that keeps exit 0, a G0 failure stops every later gate, usage errors, and the import allow-list.
