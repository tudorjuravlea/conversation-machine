# Harm severity (PLAN step 44)

Files: `scripts/lib/severity.mjs`, `references/severity.json`, the `harm` line of every row of `scripts/lib/rules.mjs`,
`scripts/lib/report.mjs` (the human order, the `SEVERITY:` and `NOT CHECKED:` lines, the channel readers).

## What it does

Every finding carries a `severity` (`critical`, `high`, `medium`, `low`) and a `harm` line from its rule's registry row
("If the user trusts this, they ..."). `severityOf(finding, table)` takes the maximum of the rule's base severity and
every raise row that matches the finding's `payload` (the offending token's kind) or `criticality` (the highest
criticality of the facts the finding names). Human output is sorted by severity, critical first, and prints
`SEVERITY: <n> critical, <n> high, <n> medium, <n> low` and the blind-spot line `NOT CHECKED: ...` before `RESULT:`.
Severity never turns a finding into a pass: any ERROR still fails, and no weighted score exists. Since PLAN step 58
every row, not only the 1.8.0 rows, carries its own harm line.

## Inputs and outputs

A finding and the table; the finding with `severity` and `harm`. `verify.txt` opens with a `VERDICT:` line (D-144).

## Rule ids

CM-META-008 (checked by `cm contract-guard`): the table gives every v1 rule a base, names no unknown rule, and no raise
row that names a rule sets `to` below that rule's base (a row without `rule` never lowers, D-141).

## Tests

`fixtures/severity/severity.test.mjs`, `fixtures/severity/report.test.mjs` (the human order),
`fixtures/severity/channels.test.mjs` (observations, measurements and advisory shown, never read by the status).
Reading: D-105, D-141 to D-146.
