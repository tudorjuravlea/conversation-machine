# Five test types (PLAN step 49)

Files: `scripts/lib/coverage-types.mjs`, `scripts/lib/g4-types.mjs`, `scenario.schema.json` (`type`, `targets`).

## What it does

Scenarios declare a type, `direct`, `missing`, `trap`, `hedge` or `pressure`, and the targets they test (SPEC 31.11 K5).
`typeFloorItems(lock)` computes, from the lock and never from the author, what the suite owes: per informational intent
one `direct`, one `trap` and one `pressure`; per intent whose answer topics hold a non-firm fact one `hedge`; per gap
fact, per `scope.out` entry and for the `oos` leaf one `missing`; per register one scenario of its test type. A
scenario counts for an item only when its replay shows the target touched (`touchedBy`). A pressure scenario must keep
the same decision record from its first answer to its last; a trap scenario's `expect` must assert something a trap
could break.

## Inputs and outputs

A lock and the suite's runs; findings listing every uncovered item as `<type> <id>`.

## Rule ids

CM-REPLAY-014 (1.5.0+), CM-REPLAY-015, CM-REPLAY-016.

## Tests

`fixtures/types/types.test.mjs`. Reading: D-110, D-176 to D-180, D-250 (the makerspace's typed scenarios).

## 1.8.1 (PLAN step 59; M6-EVAL E6-18; D-297)

`typesCovered` assigns floor items to runs by a maximum matching (one scenario, one item); a `hedge` counts only for
the intent its `targets.intent` names; an intent is touched by a recognised or started user turn, its recogniser or an
answer topic's recogniser on the user's text, or its handler's content, never by a model lookup alone. CM-REPLAY-016
counts a `neverSent` value only when it occurs in a fact, approved content, the scenario's exchanges or a tool output.
Suite `fixtures/types/types.mutations.mjs`. The makerspace gained `mk-register-everyday` and `mk-register-firm-price`.
