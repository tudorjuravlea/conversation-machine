# Makerspace practice bot and broken twin (PLAN step 8)

Files: `examples/makerspace/`, `examples/makerspace-broken/`.

## What it does

The fictional membership desk of SPEC 22, English only since 1.8.0 (lock 8.0.0 since 1.8.1, schema 1.5.0; the sections below record
earlier versions): six source files, an interview record, a frozen G0-clean lock, a decision ledger, axioms and four hand-written clean transcripts. The twin carries the same lock and `broken-01-booking.json`, with twelve planted faults listed in `FAULTS.json` (rule, turn, state, route, the neighbouring rules each must not trip). Since M2 the twin also holds `broken-02-ui.json`, G2-clean with six planted G3 faults (FAULTS rows 13 to 18), and both bots carry the same `derived/` tree from `cm derive`. The makerspace `facts_card` rows schema has no `value` field, so a facts card can only bind to topics whose facts have no value (F-011).

## Inputs

None (data).

## Outputs

The tour's inputs; the M1 gate's target.

## Rule ids

all G0 and M1 G2 rules

## Tests

`fixtures/examples/examples.test.mjs`, `fixtures/transcript/g2.test.mjs`

## 1.3.0 re-freeze

Every fact and approved line with a figure cites a line span; crisis and user-request recognisers cover the
domain-neutral baselines; `facts_card` uses the generated row schema with `value` (`max_depth` 4, closes F-011). The
re-freeze added one lineage entry (class major, version 2.0.0); `derived/` was re-derived; the transcripts of the
example and the broken twin were re-stamped by hand to the new lock hash, and every show call records
`output: { shown: true, props }` (E2-01). The twin still gives FAULTS rows 1 to 18 exactly.

## 1.4.0 (PLAN step 35)

Lock 3.0.0, schema 1.2.0, in en, es, fr and nl; free voice with five approved scopes (the booking's name, email, confirm
and no-slots nodes, the feedback flow); eight fact topics; two new source pages and three image links; nine records and
six cards; the hand-off brief and contact; anonymous feedback. 35 scenarios meet the 1.4.0 coverage floor in all four
languages; the pack is 124 items. The twin carries the same lock; its transcripts carry the server facts results and
the 18 faults are unchanged. Built by a one-off transform of the 2.0.1 lock (kept as `fixtures/bases/makerspace-1.3/`).
Decision D-065, errata E-024.

## Step 37 (M5 evaluation fixes)

Lock 4.0.0: the feedback ask has its own repair ladder (`ladder.feedback`, `repair.feedback1` and `repair.feedback2`),
whose lines state the slot's 3 to 500 character limit (the figures are licensed by the slot's own validation,
CM-LOCK-018), and the engine never escalates it to a hand-off (D-067); the `send_feedback` and `book_induction` claim
lexicons are wider in all four languages (E5-16). Five new scenarios: "Don't send" then a send on the same card
(`token_invalid`), an anonymous then a named send (`token_invalid`), a feedback that is only an e-mail address, three
over-length attempts, and an injury reported at the feedback ask. 40 scenarios; the pack is 128 items (the replayed
approval, E5-06). The twin carries the 4.0.0 lock and derived files; its `.lock-history/` holds only the current lock
(the trail lives in the makerspace folder, and the release-size budget). The twin's 18 faults are unchanged.

## 1.5.0 to 1.7.0

Lock 5.0.0 and 6.0.0: the hand-off contact step, channel fallback, the non-removable summary and the wellbeing trigger
(SPEC 1.5.0, D-068 to D-074); website capture left the example's sources unchanged.

## 1.8.0 (PLAN steps 41 and 57)

Step 41 made both bots English only (D-091): every `es`, `fr` and `nl` text and the `*-es`, `*-fr` and `*-nl` scenarios
were removed; `mk-brief-fr` became `mk-brief-no-contact` in English; `mk-other-language` shows a user who writes
Spanish answered in English. Step 57 moved the lock to schema 1.5.0 (lock 7.0.0, D-249): a taxonomy with every intent's
legacy id kept and the new `dialog.close`, fact keys, criticality, companions on the age and cancellation facts, the
concept `induction`, a shape on all ten refusal-shaped lines and a `protest` trigger, two registers with examples, the
closing `bye`, and the forbidden topic `lockpicking`. 58 typed scenarios meet the coverage floor and the test-type floor
(D-250); the collision matrix is empty. G0 shows five CM-LOCK-032 WARNs (the approved-voice overrides). The twin
carries the same lock and derived tree and still gives exactly its 18 faults. Golden report files stay on the report
fixture bot (`fixtures/report/bot`, E-077).

## 1.8.1 (PLAN step 59; D-299)

Lock 8.0.0: an approved, refusal-shaped `limit.reached` line (what a limited user reads) and eighteen protest phrases
that pass the larger `en` baseline. Two scenarios, `mk-register-everyday` and `mk-register-firm-price`, take the
register items that `mk-direct-ask-hours` and `mk-pressure-ask-prices` used to share (one scenario, one floor item):
60 scenarios. The twin carries the same lock and keeps its 18 faults.

