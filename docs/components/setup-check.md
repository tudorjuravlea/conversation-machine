# Readiness check (PLAN step 1)

Files: `scripts/setup-check.mjs`, `scripts/lib/pins.mjs`, `scripts/lib/exit.mjs`.

## What it does

Checks the Node major (24) and the Unicode version (17.0) against the pins, then that the engine's dev dependencies resolve. Prints the exact fix and exits 2 on the first red line. Never installs. `exit.mjs` holds the one exit-code table and its precedence (2 > 1 > 6 > 0).

## Inputs

`--json`; test seams `--fake-node`, `--fake-unicode`.

## Outputs

A status block and one RESULT line, or one JSON record. Exit 0 or 2.

## Rule ids

none

## Tests

`fixtures/harness/cli.test.mjs`
