# `cm` dispatcher (PLAN step 1)

Files: `bin/cm.mjs`.

## What it does

Runs `cm <verb> [flags]` by spawning `scripts/<verb>.mjs` with the same flags, and exits with its code. It never imports a gate. `cm --help` lists every verb of SPEC 20. An unknown verb, a later verb (`blindspots`), a later flag (`--strict`, `verify --check`) and a verb whose script is not built yet all exit 2.

## Inputs

Command-line arguments.

## Outputs

The child script's output and exit code (0, 1, 2 or 6).

## Rule ids

none (every gate behind it)

## Tests

`fixtures/harness/cli.test.mjs`
