# Findings and reports (PLAN step 2)

Files: `scripts/lib/findings.mjs`, `scripts/lib/report.mjs`.

## What it does

`finding()` is the one constructor for a rule violation. It sanitises every string: line breaks collapse, U+2028 and U+2029 become escape text, Cc and Cf characters go, so a transcript can never forge a `RESULT:` line. `report.mjs` prints human lines plus one RESULT line, or NDJSON plus one summary record, and aggregates exit codes (SKIP and WARN never change the code; nothing judged is 6).

## Inputs

Finding fields: level, rule, gate, file, pointer, turn, detail, suggestion.

## Outputs

Frozen finding records; human or NDJSON text; an exit code.

## Rule ids

every rule (format only)

## Tests

`fixtures/harness/report.test.mjs`
