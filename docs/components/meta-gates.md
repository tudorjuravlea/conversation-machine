# Meta-gates: negatives, mutations, blind spots, contract guard (PLAN step 20)

Files: `scripts/negatives.mjs`, `scripts/mutate.mjs`, `scripts/contract-guard.mjs`, `scripts/rules.mjs`
(`--blind-spots`), `references/blind-spots.json`, `fixtures/{lock,transcript,ui}/g*.mutations.mjs`,
`fixtures/{negatives,verify}/manifest.json`.

## What it does

- `cm negatives` reads every `fixtures/<area>/manifest.json` (`fixtures` and `pinned` arrays). It judges G0, G2 and G3
  rows in process and G1 rows through `cm derive --check` on a temp folder built by `fixtures/derive/build.mjs` and
  removed at once. A row with `test` is pinned by that test (it must exist and name the rule, or the row's `names`):
  G4 runtime faults, the coverage floor, the adversarial pack, CM-APPROVE-001 and the meta-gates. CM-META-001: every v1
  rule has a row; alias and later rules are exempt; an unknown id fails.
- `cm mutate` loads every `fixtures/**/*.mutations.mjs` (`MUTATIONS`, optional `TESTS` and `GATE`), checks every
  `from` occurs exactly once before any copy (else exit 2), checks the minima (G0 3, G2 5, G3 5), runs the suite on an
  untouched copy, then once per mutation. One copy at a time, without `node_modules`, `.next`, `.git`, `.report` and the
  private folders (`node_modules` linked), removed in `finally`, at exit and on SIGINT or SIGTERM; under 10 GiB free in
  the temp folder it stops with exit 2.
- `references/blind-spots.json` holds the SPEC 19.2 faults (21; 10 expected missed) and the SPEC 19.4 declared blind
  spots; each missed fault names the declared one it falls under.
- `cm rules --blind-spots --bot <dir>` writes `<dir>/GATE-BLIND-SPOTS.md` from the catalogue, the registry's
  rule-level `blindSpots` and the lock's `banned.behaviours` with `gateable: false`. Byte-identical on every run.
- `cm contract-guard` checks CONTRACT.md against the code: pins (Node, Unicode, digits.json hash, engines), the exit
  table and every exit literal in `bin/` and `scripts/`, registry counts, verbs both ways with their documented flags
  and the later verbs, schema files and versions, and that `bin/cm.mjs` and `scripts/verify.mjs` (with
  `approvals.mjs` and everything else they import) reach no gate module through static, dynamic or re-exported
  imports. `--root` checks another tree (a test seam).

## Inputs

The engine tree; `--fixtures`, `--suite`, `--root` and `--bot` as above.

## Outputs

Human lines and one RESULT line, or NDJSON with `--json`. Exit 0, 1 or 2. Only `--blind-spots` writes a file (in the bot
folder it is given).

## Rule ids

CM-META-001, 002 (`negatives`), 003 (`mutate`), 004 (`fixtures/blindspots/`), 006 (`contract-guard`). Readings: the
step 20 DECISIONS entry.

## Tests

`fixtures/negatives/negatives.test.mjs`, `fixtures/mutation/mutate.test.mjs`,
`fixtures/blindspots/blindspots.test.mjs`, `fixtures/contract/contract-guard.test.mjs`,
`fixtures/ui/g3.mutations.test.mjs`.
