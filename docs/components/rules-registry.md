# Rule registry (PLAN step 2)

Files: `scripts/lib/rules.mjs`, `scripts/rules.mjs`.

## What it does

One ordered array of the 238 rule rows of SPEC appendix A: 195 v1, 8 alias, 35 later (SPEC 1.8.0, plus CM-LOCK-047 from PLAN step 62, CM-LOCK-048 from PLAN step 63, CM-LOCK-049 from D-320, CM-LOCK-050 from D-324, CM-UI-024 from D-327, CM-LOCK-051 and CM-UI-025 from D-328, and CM-REPLAY-017 from D-333; see below). Each row has id, group, gates, input, level, status, title, suggestion and harm. `cm rules --json` prints one record per rule and no summary.

## Inputs

None.

## Outputs

Registry rows; `cm rules` output.

## Rule ids

all

## Tests

`fixtures/harness/rules.test.mjs` (re-reads the SPEC tables), `fixtures/foundation/foundation.test.mjs` (the 1.8.0 rows
and a harm line on every row), `fixtures/severity/severity.test.mjs`

## 1.3.0

119 v1 rows (SPEC A.1; the PLAN's 118 is E-013): CM-LOCK-023 to 031, CM-DERIVE-008, CM-HANDOFF-007 (G0, G3) and 008,
CM-PERSONA-007, CM-PRIV-007, CM-UI-018. CM-GROUND-014 and CM-UI-016 carry the TLD blind spot (E-014).

## 1.8.0 (PLAN steps 42, 57 and 58)

Step 42 registered the 42 rows of SPEC appendix C as `later` (146 v1, 8 alias, 76 later during M6; E-042), each with a
harm line (SPEC 31.3). Step 57 switched 41 of them to `v1` (187 v1); CM-FACT-009 stays later. Step 58 wrote out the
harm line of every older row, which until then was built from its title. Reading: D-119, D-130, D-256.
