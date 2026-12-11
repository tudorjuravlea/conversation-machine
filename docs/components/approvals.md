# Approvals, coverage and status (PLAN step 19)

File: `scripts/lib/approvals.mjs` (pure; imports only findings, canonical and json).

## What it does

- `checkApprovals` judges `transcripts/approvals.json` (CM-APPROVE-001): ERROR when the transcript's own origin is not
  `recorded-live` or the path is outside `transcripts/`; WARN (revoked) when the file is missing or edited, its lock
  hash is unknown, a major lineage entry since it changed an id in its touched set, or it failed G2/G3 in this run.
- `approvalFreshness` is the SPEC 6.2 freshness reading applied to an approval.
- `coverageOf` maps a transcript to the flows and intents it exercises (information for the report).
- `computeStatus` gives blocked, concept-ready (with clearances) or production-ready (SPEC 18).

## Inputs

The lock, its hash, the approval records, and per approved file its bytes, parsed transcript and this run's G2 result.

## Outputs

`{ findings, valid }`; `{ flows, intents }`; `{ status, reasons, clearances }`.

## Rule ids

CM-APPROVE-001. Readings: D-044.

## Tests

`fixtures/verify/approvals.test.mjs`: hand-written and replay approvals, a record that lies about origin, a valid
golden, an edited golden, a failing or missing golden, a major change to `book.done` revoking only the golden that shows
it, an understated touched set, freshness, coverage, and every status rule.
