# Non-urgent wellbeing (SPEC 1.5.0, 6.4.17, 16.10)

Files: `scripts/lib/transition.mjs` (`applyUser`: `pending.wellbeingTurn`), `runtime/template/lib/handle-turn.ts`
(`cannedTurn` renders the free hand-off card), `runtime/template/lib/handoff.ts` (the hand-off's intent),
`scripts/lib/g0.mjs` (CM-LOCK-043), `scripts/lib/derive/prompt.mjs` (the model is not asked to offer it).

## What it does

A message that fires a `wellbeing` trigger (someone upset or overwhelmed, not in danger) is answered with the
trigger's approved line and, for `offer-handoff`, the hand-off card allowed in `free`, with no model call. The line
acknowledges, says the assistant is not a counsellor, and offers a person; its wording is the owner's. A crisis on the
same message wins. Any flow in force is left, with no crisis lock-down afterwards. Inside the anonymous feedback flow
the message is the feedback. The hand-off carries the reason `wellbeing` and the lock's person-request intent.

## Tests

`fixtures/lib/owner-answers.test.mjs` (CM-LOCK-043, the transition, crisis first), fixture `fixtures/lock/CM-LOCK-043`,
`runtime/template/tests/rules/owner-answers.test.ts` (canned line and card, no model call, G2 and G3 clean), the
makerspace scenarios `mk-wellbeing-{en,es,fr,nl}`. Decisions D-071, D-072; errata E-033.
