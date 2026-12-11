# Offline conversation analytics (PLAN step 53)

Files: `scripts/analyse.mjs` (`cm analyse`), `scripts/lib/analytics.mjs` (redaction, metrics, queue, release diff).
Schema: `analytics.schema.json`. SPEC 31.7; D-111, D-112.

## What it does

`cm analyse --bot <dir> --logs <dir> [--json] [--prune] [--turns-days <n>] [--aggregates-days <n>]
[--no-match-after <x>] [--rephrase <x>] [--escalation <x>]` reads the transcripts the runtime already writes (origin
`recorded-live`) from a folder the owner names, and measures how the bot's recognisers, flows and answers fare. It adds
no runtime telemetry. It is a measurement channel: no gate, no `cm verify` status and no dispatcher reads its files or
imports it (CM-META-009), and it never exits 1. Exit codes: 0 a report (or a prune), 2 a setup or usage error, 6 no
transcript was ingested.

## Redaction at ingestion (D-112)

Every transcript is redacted before anything is written, into one batch `<bot>/.analytics/store/<day>-<hash>.json`
(gitignored). Discovery (31.8) and any model call read only this store.

Safe facts first (D-217, decreed by the owner): at the moment of reading, in memory, each transcript is replayed on its
raw text and only structural facts are noted per turn (the state, whether the turn was understood, the intents and
triggers that fired, the intent entered, whether an ask node's slot was filled, phrase hits and vetoes per intent, a
correction marker, whether it repeats the previous user turn; the route and flags of an assistant turn). The batch
stores those facts (`observed`: ids, states and booleans, no text) beside the redacted copy. The raw text is never
written; a number, date or time typed as a slot answer is `<NUM>`, `<DATE>` or `<TIME>` in the store but counts as
filled.

- Scanned: user and assistant text, guard records, component input, props, labels and action labels, tool inputs,
  outputs and errors, and every event payload (gesture, commit record, hand-off, state reason).
- Replaced, in this order, never overlapping: runtime placeholders (`[email#1]` becomes `<EMAIL>`; a privacy field
  gives the type of its kind, `<NAME>`, `<TEXT>`, else `<VALUE>`); every e-mail, masked ones too; every match of every
  shape of every profile of the lock's languages (`<PHONE>`, `<EMAIL>`, another shape `<SHAPE-NAME>`); every URL or
  bare domain not in `links` (`<URL>`); every figure of the figure parser (`<MONEY>`, `<DATE>`, `<TIME>`, and `<NUM>`
  for numbers, percentages and durations).
- The echo pass: a value taken out of a user turn or an event payload, and the local part of such an e-mail, is
  replaced wherever it recurs, so an assistant that spells an address back in a form no shape takes ("sam.lee at
  example.net") does not leak it.
- Kept: the structural fields of a turn (index, role, time, state, route, content keys, ids, tool and component
  names) and strings of the Id shape inside payloads (option ids, intents, languages), so the store still replays. A
  user turn's redaction entries keep their field or shape and point their span at the typed placeholder.
- Dropped: every digest and token hash.
- Each batch records `redaction: { engine_version, profiles_sha256 }`, `retention: { turns_days, aggregates_days }`
  (defaults 30 and 365), its `created` day and its `unknown_lock` count. The same input on the same day gives the same
  bytes and the same batch name, so a second run over the same logs adds nothing; a transcript id already in the store
  is measured once (the first batch in name order wins).
- `--prune` deletes the batches whose `created` day is more than their `turns_days` before today; without `--logs` it
  only prunes.

## Re-derivation

Each transcript is replayed at ingestion with G2's own `replay()` and the shared recognisers under the lock it names,
read from `.lock-history/<lockHash>.json` (a file whose name is not the sha256 of its bytes is ignored) or the current
lock; the metrics read the facts noted then (`observed`), and the redacted text only for the no-match n-grams. A
transcript whose lock is in neither is counted as `unknown_lock` and not stored or analysed.

## The metrics (`.report/analytics.json`)

Every metric is `{ numerator, denominator, value, unit }`, `value` rounded to four decimals and `null` when nothing was
counted.

| Metric | Unit | Counted as |
|---|---|---|
| `no_match`, per state | user turns ÷ user turns | in `free`: no routing recogniser and no trigger fired and the facts selection had no topic before carry-over; at an `ask` node: the repair ladder answered (a slot parse failure); at another node: an unscripted turn with nothing recognised |
| `fallback` | assistant turns ÷ assistant turns | the turn shows `repair.fallback`, a gap line or the off-topic line (by content key, `fallback: approved`, or the line's text in the turn) |
| `collision` | matched user turns ÷ matched user turns | two or more routing recognisers fired |
| `veto`, per intent | user turns ÷ user turns where a phrase of the intent matched | the phrase matched but a same-sentence negation suppressed it |
| `outcomes`, per intent | sessions | the outcome of the session's last entry of the intent (below) |
| `escalation`, per intent | sessions ÷ sessions that entered the intent | a hand-off card shown, a hand-off node reached or a hand-off event, at or after the first entry |
| `rephrase_after_match`, per intent | matched user turns ÷ matched user turns | the next user turn has a token-set Jaccard of at least 0.6 with the turn (after the match fold) or holds a correction marker (31.2) |
| `containment` | sessions ÷ sessions | no hand-off event; always printed next to abandonment |
| `abandonment` | sessions ÷ sessions | the last turn is an assistant turn that asked a question or showed actions, with no closing and not at an `end` node |
| `first_intent`, `dominant_intent` | sessions | the first entered intent, and the most entered one (ties: first seen) |

An intent is entered by a user turn (or a gesture) whose replayed reason is `intent:<id>`, or, in `free` with nothing
routed, by the first informational intent whose recogniser hits. Outcomes: a flow is a `success` at a `goal` end,
`failed` at an `exit` end or a commit error, `switched` when another intent is recognised inside it, `dropped` when the
session ends inside it; leaving it another way (a hand-off end, a crisis) counts in none, so the four may sum to less
than `sessions`. An answer or content handler is `failed` when the next user turn is a rephrase or a request for a
person, `dropped` when no user turn follows, else a `success`; a closing is a `success`.

`rollups` give, per taxonomy L0 and L1 node (31.5), for `veto`, `escalation`, `rephrase_after_match` and `success`,
the micro value (pooled turns or sessions, with its unit) and the macro value (the mean of its intents' values).

## The refinement queue (`.report/refinement-queue.json`)

`{ queueVersion, thresholds, high, rows }`. Rows are ranked by the fixed key of 31.7, misfires before coverage gaps:

1. colliding pairs observed at runtime, by count (unit matched user turns, `add-must-not-match`);
2. intents by (1 − success) × sessions, that is the sessions not counted a success (unit sessions;
   `add-must-not-match` when the rephrase rate is above its threshold, else `split` for a flow, else `rewrite-answer`);
3. the no-match n-gram groups of `discover.mjs ngrams` (31.8), longest gram first on equal counts (`add-phrase`).

Each row holds at most five store pointers `<batch>/<transcript id>#<turn index>`. `high` lists every rate strictly
above its threshold: `high-no-match` per state (`no_match_after`, 0.2), `high-rephrase` (`rephrase`, 0.15) and
`high-escalation` (`escalation`, 0.3) per intent. The thresholds are flags and are recorded in every output.

## The release diff (`.report/release-diff.json`)

`{ diffVersion, versions, diffs }`: the store grouped by lock version (semver order), each version's metrics and
per-intent rows, and each version against the previous one: `{ from, to, delta }` for the session and turn rates, per
state for no-match, and per intent. An intent is matched by id, else through the newer lock's `intent_taxonomy.mappings`
(`previous`, `relation`); several previous intents are pooled.

## Tests

`fixtures/analytics/`: `metrics.test.mjs` (four hand-counted sessions: every metric's numerator, denominator and value,
outcomes including switched, roll-ups, null on nothing counted, a figure typed as a slot answer counted as filled from the facts noted at ingestion), `redact.test.mjs` (a planted e-mail echoed by the
assistant, a phone in a payload and a card, URLs and figures never reach the store; typed placeholders; digests dropped;
determinism; unknown lock; a privacy-field turn of the practice bot still replays), `queue-diff.test.mjs` (queue order,
high-* reasons, a renamed intent across versions), `cli.test.mjs` (files written and valid, containment printed with
abandonment, exit 6 and 2, `--prune`, the batch's `observed` without text). Run: `node --test 'fixtures/analytics/**/*.test.mjs'`.
`analytics.mutations.mjs` plants four breaks (facts noted after redaction, stored facts ignored, echo pass off, figures
left unredacted); `cm mutate` must see each one fail the suite.

## Limits

- A batch written before the facts were noted (none was released) has no `observed`; its transcripts are observed from
  the redacted text, where a figure typed as a slot answer reads as its placeholder.
- `unknown_lock` is summed over the store's batches; the same transcript folder ingested on two different days counts
  its unknown transcripts twice (its known ones are measured once).
- Out of scope (31.7): dashboards, any network sink, role-based access to the store.

## 1.8.1 (PLAN step 59; M6-EVAL E6-17; D-296)

`redactString` extends an e-mail found with a spoken "at" over the words joined to its local part by a spoken dot, and
a figure inside a word takes the whole word ("hunter2" is `<NUM>`). Names, health details and other free text are not
found: they stay in the store and in discovery's proposed corpus (`docs/BLIND-SPOTS.md`). Mutations
`spelled-local-part-kept`, `figure-word-kept`.
