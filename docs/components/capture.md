# Capture (PLAN step 22)

Files: `scripts/capture.mjs`, `references/capture.md` (procedure), `fixtures/capture/sources/site/`.

## What it does

`cm capture --bot <dir> --from <kind>:<path> ...` runs a preflight that stops at the first red check and writes
nothing, then snapshots local `.md`, `.markdown` and `.txt` files byte for byte into `sources/<kind>/`, writes
`sources/SOURCES.json` (sha256, bytes, `captured_at` kept for unchanged files, `missing_since` for vanished ones),
`capture/candidates.json` (the G0 extractor's units with figures from the shared figure parser and `suspect` flags),
`capture/gaps.json`, `capture/INTERVIEW.md` and `capture/lock-skeleton.json`. It never writes the lock. Web pages
(`website:<URL>`, `url:<URL>`), their conversion and the re-capture report are the
[web-capture](web-capture.md) card. A local `.html` file, PDF, `funnel` and `app` exit 2.

## Inputs

The bot's lock draft (languages, terms, links, channels), `capture/interview.json`, the input paths.

## Outputs

The files above; a PREFLIGHT block and a summary line (or one NDJSON summary with `--json`). Exit 0 or 2.

## Rule ids

None of its own. G0 re-runs the extractor for CM-LOCK-018 and 019 and never trusts `candidates.json`. Readings: D-044.

## Tests

`fixtures/capture/capture.test.mjs`: byte-for-byte snapshot and hashes, the lock untouched, identical re-capture,
figures equal to G0's extractor, one suspect line, the skeleton's sources and spans accepted by `freeze --draft`, the
later inputs and nothing written on exit 2, `missing_since`.

## 1.8.0 (PLAN step 52; SPEC 31.1 A2; D-195, D-196)

`scripts/lib/repairs.mjs` finds self-repairs ("20.00 EUR, no, 25.00 EUR"). Capture writes every repair found to
`capture/repairs.json` (unambiguous and ambiguous), marks a figure `repaired: true` in `candidates.json` only when every
occurrence of it is corrected by an unambiguous repair, and gives a candidate a `certainty_hint` (approximate, hedged
or attributed) when a marker stands in a figure's claim window: a proposal the owner confirms (q08). G0 (CM-FACT-004, 005) re-runs the detector and never trusts either file. Tests: `fixtures/fact/repairs.test.mjs`,
`fixtures/fact/capture-freeze.test.mjs`.
