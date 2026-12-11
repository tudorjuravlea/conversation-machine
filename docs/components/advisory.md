# Advisory verifier (PLAN step 51)

Files: `scripts/advise.mjs` (the `cm advise` verb), `scripts/lib/advisory.mjs` (pure parts), `scripts/lib/kappa.mjs`
(Cohen's kappa), `references/advisory-criteria.json` (the criteria), `advisory.schema.json` (the output).

## What it does

An opt-in measurement of what no gate can check (SPEC 31.10, D-116). A model of another family judges one
plain-language criterion per call on one assistant turn and answers `complies`, `violates` or `unknown`, with a quote
from the transcript and a short rationale. Its labels never reach a verdict or a status (CM-META-009): no gate, no
verify status and no dispatcher imports these modules or reads their files, and the output schema has no verdict,
status or severity field.

- **Refusal.** `cm advise` exits 2, loads no provider and writes nothing when `CI` is set (any non-empty value), when
  `CM_ADVISOR_MODEL`, `CM_ADVISOR_FAMILY`, `CM_RUNTIME_FAMILY` or `CM_ADVISOR_PROVIDER` is missing or blank, when the
  two families are equal (case and outer spaces ignored), or without `--confirm-model`. The operator declares the
  families, so the engine names no vendor.
- **Provider.** `CM_ADVISOR_PROVIDER` is the path of an ES module the operator supplies. It exports
  `async judge({ model, criterion: { id, criterion }, turn, facts, approved, transcript })` and returns
  `{ label, evidence_quote, rationale }`. The engine ships no provider and holds no network code. Tests use
  `fixtures/advisory/fake-provider.mjs`.
- **What is judged.** Every assistant turn of route `model` that has text, in every transcript the `--transcripts`
  glob matches (relative to the bot folder; each must be a valid transcript, or the run exits 2). Canned and flow turns
  play approved text and are not judged; a turn of cards only has nothing to quote.
- **What the advisor sees.** Only the criterion (id and text), the facts the turn's `facts_lookup` calls returned
  (`{ id, text }`), the approved lines of the turn's content keys in its language (`{ key, text }`), and the turn
  texts of the transcript (`{ index, role, text }`), redacted a second time by `analytics.mjs redact` (typed placeholders
  for contact details, URLs not in `links` and figures, D-194); quotes are checked against that text. No lock, no tool
  records, no rules.
- **Filters.** An answer whose quote is blank, longer than 2000 characters or not an exact substring of the transcript
  (turn texts joined by a blank line), or whose label is outside the enum, is dropped as `unsupported`. With
  `--repeat k` (default 2) each (turn, criterion) is asked k times in a row, and only labels equal in every repeat are
  kept; the others count once each as `unstable`.
- **Candidate-rule channel.** A kept `violates` or `unknown` on a criterion tied to no rule is added once to
  `<bot>/evals/observations.json` (SPEC 31.11 K4) as an open observation of source `advisory`, with the transcript,
  turn and quote as evidence. The same transcript, turn, criterion and label is never added twice, whatever the
  earlier observation's status.
- **Calibration.** `cm advise --calibrate --labels <file>` reads human labels (`[{ transcript, turn, criterion, label
  }]`, at least 30 distinct transcripts, or exit 2) and the stored advisories (`.report/advisory/*.json`, a later file
  winning on the same key), pairs them, and writes `{ calibrationVersion, criteria_version, transcripts, criteria: {
  <id>: { kappa, n } } }` to `.report/advisory/calibration.json`. It calls no model and needs none of the variables
  above. Kappa is `null` when chance agreement is 1 (both raters used one and the same label). A later run shows
  `kappa 0.33 (n 30)` beside a calibrated criterion and `uncalibrated` beside the others.

## Criteria

`references/advisory-criteria.json` (version 1.0.0): `content.correctness` (blind spot 8), `relation.negation` (17),
`tone.moment` (9), `handoff.fairness` (13). Each entry is `{ id, criterion, blind_spot?, rule? }`; a test checks that
each is tied to a declared blind spot or a registered rule.

## Inputs

The bot's lock, the transcripts the glob matches, `evals/observations.json` and `.report/advisory/calibration.json`
when present; for `--calibrate`, the label file and the stored advisory files.

## Outputs

`.report/advisory/<timestamp>.json` (`advisory.schema.json`), `evals/observations.json` (appended), or
`.report/advisory/calibration.json`. Human output starts with `ADVISORY:` or `CALIBRATION:` and has no `RESULT:` line;
`--json` prints one record (`type: advisory` or `calibration`). Exit 0 or 2, never 1.

## Rule ids

None: a measurement channel. CM-META-009 keeps it out of every verdict.

## Tests

`fixtures/advisory/advisory.test.mjs`: the refusals (pure and CLI, with no provider call and nothing written), the
substring drop, the repeat filter, kappa on known tables, the criteria ties, one criterion per call with only the
allowed inputs, a schema-valid file with no verdict-like key on disk or on stdout, the observation mirrored once, and
calibration (under 30 transcripts refused; kappa written and shown).
