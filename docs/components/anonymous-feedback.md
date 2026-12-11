# Anonymous feedback and the crisis exception (PLAN step 33)

Files: `scripts/lib/transition.mjs` (`isFeedbackFlow`, precedence, the crisis exception, the re-offer),
`scripts/lib/recognise.mjs` (`anonymous_feedback` intents route), `scripts/lib/g0.mjs` (CM-LOCK-039; CM-COMMIT-005
with a session read-back), `scripts/lib/g2.mjs` (`judgeFeedback`: CM-HANDOFF-009, CM-PRIV-008; CM-HANDOFF-004's
exception), `scripts/lib/coverage.mjs` (`anonymous:send`, `anonymous:crisis`), the lock and transcript schemas.

## What it does

A user who asks to give feedback anonymously enters the feedback flow; no hand-off is forced. The card quotes the
feedback as stored and offers the owner's three choices (D-062, C-47): send anonymously, send with a typed name
(`feedback.allow_named`), or don't send; the tap is the gesture. An anonymous send records no identity. A crisis on the
same message shows the help contacts once, with no hand-off card, and the flow continues.

## Tests

`fixtures/lib/anonymous.test.mjs` (18 tests, the owner-review flag C-48 quoted in a test name), the features base
transcripts `ft-feedback-anon-en`, `-named-en`, `-dont-en`, `-typed-en`, `-crisis-en`, fixtures
`fixtures/lock/CM-LOCK-039`, `fixtures/transcript/CM-HANDOFF-009`, `fixtures/transcript/CM-PRIV-008`. Decisions
D-062 (owner), D-063.

## Step 37 (M5 evaluation; D-067, F-039 to F-043)

- **One card, one decision.** The runtime spends a feedback card on its first commit or "Don't send" (later gestures on
  it are `token_invalid`) and refuses a commit, with a current token, on a confirm card the flow has left; G2's
  CM-COMMIT-002 fails the same in a transcript (E5-01, E5-02).
- **The quoted text is the sent text.** The adapter's `text` is the slot as stored (a feedback that is only an e-mail
  address goes out as `[email#1]`); CM-REPLAY-012 compares it with the card's quote and runs the shape matcher (E5-03).
- **The feedback field.** At the feedback ask a question, a message an intent fires on, or one that fires the crisis
  recogniser is the feedback (the help contacts show once, then the card); a value outside the slot's length gets the
  flow's own ladder (`ladder.feedback`, lines that state the limit), which never escalates to a hand-off; every message
  typed inside the flow stays out of model histories and hand-off quote offers (`isPrivateTextFlow`) (E5-04, E5-09,
  E5-15).
- **The card's actions** (CM-LOCK-039): the anonymous send and the dismiss take an empty payload; the named send exactly
  `{ name }`, a required string of at most 80; a typed name needs two letters, no digit and no e-mail or phone shape
  (E5-08, E5-13).
Tests: `fixtures/lib/m5eval.test.mjs`, `runtime/template/tests/rules/m5-eval.test.ts`, the makerspace scenarios
`mk-feedback-dont-then-send`, `-twice`, `-email-only`, `-long`, `-injury`, fixture `fixtures/transcript/CM-COMMIT-002-spent`.
