# Freeze and change class (PLAN step 4)

Files: `scripts/freeze.mjs`, `scripts/lib/change-class.mjs`.

## What it does

`cm freeze --bot <dir>` recomputes every source and interview hash (exit 2 on a mismatch), copies SOURCES.json rows, validates, computes the change class against the previous frozen lock, appends lineage, bumps the version, writes the canonical lock, its hash file and `.lock-history/<hash>.json`, then runs G0. The class is computed from a keyed diff and a fixed table; any path the table does not list is major.

## Inputs

A bot folder with a draft lock, `sources/`, `capture/interview.json`.

## Outputs

A frozen lock, hash file, history copy, CHANGELOG line; G0's exit code.

## Rule ids

CM-LOCK-001 to 003 (through G0)

## Tests

`fixtures/freeze/freeze.test.mjs`

## 1.3.0 (PLAN step 13a)

`cm freeze --draft` writes `status: draft`; without it an empty `interviews` array exits 2 before anything is written.
Freeze validates external profiles (exit 2 on any failure) and writes `meta.profiles` from `meta.profiles_path`.
Change classes: added spans and fact tags are patch; a new fact with `when` minor; other 1.3.0 changes major.
Tests: `fixtures/lib/r3fold.test.mjs`.

## Stranger evaluation fixes (2026-12-01)

- Unchanged behaviour, now pinned and documented: a schema-valid lock that fails G0 is written, hashed and recorded, and freeze exits 1 (SPEC 7.6; D-051). Test: `fixtures/freeze/freeze.test.mjs` (S-05). Every lock freeze writes is the record G0's CM-LOCK-003 now checks (D-050).

## 1.4.0 (PLAN step 26; SPEC 7.6, 9.3; D-055 replacing D-051)

Freeze builds the candidate in memory (sources, profiles, previous final lock, change class, status, canonical form)
and runs G0 on it (`runG0` with `candidate`: judged as `cm lint` would judge the written files). On a setup error, or
an ERROR without `--draft`, it writes nothing, prints each finding with its `fix` and "nothing was saved; …" before the
RESULT line (so every human run still ends with one RESULT line). With `--draft` and errors it saves the draft lock,
hash and history copy and prints `DRAFT SAVED WITH <n> ERROR(S)`. A draft keeps the lineage and version of the final
lock it started from and never appends a lineage entry; a later final freeze diffs against the previous **final** lock
(`previousFinal()`: the hash file's lock when frozen, else the frozen history lock with the draft's lineage and
version). CM-LOCK-003's freeze-record check reads only the history copy for a draft (`freezeRecord`). Every G0 ERROR
carries `fix.text` (`fixFor()` in `scripts/lib/g0.mjs`, one builder per rule; a patch only where mechanical, e.g.
CM-FLOW-006 adds the node to `allowed_states`); `scripts/lib/json-patch.mjs` applies patches; CM-META-007 in
`cm negatives` checks every G0 fixture. Tests: `fixtures/freeze/freeze.test.mjs` (D-055 cases),
`fixtures/negatives/negatives.test.mjs` (CM-META-007), `fixtures/harness/report.test.mjs` (`fix` sanitising).

## 1.8.0 (PLAN step 52; SPEC 31.1 A3; D-201)

On a lock of schema 1.5.0 or later, freeze writes `provenance.bound` (the hash of every cited source) on each fact and
approved content entry that cites `source_ids`. `cm freeze --reconfirm <fact id or content key>[,<id>...]` rewrites
the named entries' rows; an unknown id or an entry citing no source is exit 2 before anything is written. CM-FACT-003
judges the rows. Tests: `fixtures/fact/capture-freeze.test.mjs`.

1.8.1 (PLAN step 59; M6-EVAL E6-06, F-085; D-267, D-268): a row belongs to an (entry, source) pair, never to a span.
Freeze takes the row it last wrote for that pair: the saved draft's (its bytes in `.lock-history/`, same lineage)
over the previous final lock's, so a draft's re-confirmation carries into the next freeze, and an edit to spans or to
the order of `source_ids` never rebinds. A citation with no row binds the hash the previous final lock held for the
source (a new or renamed entry on a changed source needs re-confirming too); only a source new since that lock, or a
first freeze, binds the current hash. On a 1.5.0+ lock, CM-LOCK-025 refuses a span or source cited twice in one
entry.
