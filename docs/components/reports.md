# Intent and term reports (PLAN step 56)

Files: `scripts/report.mjs` (`cm report intents`, `cm report terms`). Schemas: `intent-report.schema.json`, `term-report.schema.json`. SPEC 31.6; D-118.

## What it does

`cm report intents --bot <dir> [--json] [--analytics <file>]` and `cm report terms --bot <dir> [--json]` write one row per intent, or one per term, joining the frozen lock with reports other verbs already wrote. A report judges nothing and changes nothing: no verdict, no `RESULT:` line, never exit 1. Nothing reads its files back.

It reads, each only when present:

- `.report/verify.json`: findings with their severity on `/intents/<k>` and `/terms/<k>`, and the scenario and golden coverage. Ignored, and said so, when its `lock` is not the current hash.
- `.report/collisions.json` (`cm lint`, which `cm verify` also runs; schema 1.5.0+): the routing collision matrix.
- An analytics file: `--analytics` (relative to the bot folder), else `.report/analytics.json`. It must pass `analytics.schema.json` and name the lock's bot.
- `scenarios/*.json`: `type` and `targets`.

All of these are read as plain JSON; `report.mjs` imports no measurement module (CM-META-009).

## Rows

Intents come in taxonomy order (the order of their leaves in `intent_taxonomy.nodes`, then the rest in lock order).

- `uses`: facts on the answer topics and flow node topics; content keys of the handler, switch-off line, flow nodes and closings; components of flow nodes and closings.
- `scenarios`: typed scenarios by `targets.intent` (a hedge through its non-firm fact); `untyped` from verify coverage.
- `collisions`: per other recogniser and language, both directions merged.
- `captured_by`: pairs where the intent's own must-match sentences fire another recogniser.
- `observed`: turns, rephrase and escalation from analytics; `no_match_after` pooled over the intent's flow states.
- Roll-ups per L0 and L1 path.

Terms come in lock order. `narrower` is derived. `used_by` gives recogniser pointers. `appears_in` counts approved entries and records that say a label.

## Refinement reasons (fixed order)

- Intents:
  - inferred
  - no-golden (only when verify.json was read)
  - rigid-voice
  - thin-corpus (< 5 must-match sentences)
  - collision (no precedence record)
  - unbalanced-corpus (10x or more smaller than the largest)
  - missing-test-type:<type> (1.5.0+)
  - open-finding (ERROR or WARN)
  - legacy-id (a path is set and the id has no dot)
  - no-taxonomy
  - high-no-match-after, high-rephrase, high-escalation (strictly above the threshold)
- Terms: legacy-term, no-definition, not-expanded, unused (concepts only), open-finding.

## Outputs

`.report/intents.json` and `INTENTS.md`, or `.report/terms.json` and `TERMS.md`; the same input gives the same bytes. Human output: rows and a `REPORT:` line. `--json`: row records, then `{ type: "summary", report, rows, files, exit }`. Exit 0 when written; 2 on a setup or usage error.

## Tests

`fixtures/report/report.test.mjs` compares the reports of `fixtures/report/bot` (plus the `cm lint` collisions and `fixtures/report/inputs/`) byte for byte with `fixtures/report/golden/`, validates both schemas, and covers absent and stale inputs, setup errors, `--json`, and in-process reason cases. `node fixtures/report/build.mjs [--golden]` rebuilds. `report.mutations.mjs` holds 7 mutations.
