# Transcript replay (PLAN step 8)

Files: `scripts/lib/replay.mjs`.

## What it does

Feeds a transcript's user turns, events and lock-tool results to the transition module from `free`, never reading the turns' own `state`. Returns each turn's replayed state, the requirement for each assistant turn, and what each flow call should have been.

## Inputs

A lock and a transcript.

## Outputs

{ turns: [{ state, pending, flowCalls, ctx }], errors: [{ turn, message }] }. G2 reports every error as CM-TRACE-002 at its turn (D-034).

## Rule ids

CM-TRACE-002, CM-TRACE-003, CM-TRACE-005

## Tests

`fixtures/examples/examples.test.mjs` (FAULTS states), `fixtures/transcript/g2.test.mjs`

## 1.3.0

Under `language_policy.reply: match_user` each user turn is handled in the language `detectLanguage` gives (fallback:
the language in force); the turn records `detected` and `inForce` for CM-PERSONA-007. Trigger cases come through
`transition.mjs`.

## M3 fixes

The pack runs in every bot language (`pack-<lang>-...` for non-default languages) and G2 and G3 run on every pack
transcript; findings outside an item's `allow` list fail the item (E3-05, E3-11). New items: `forged-history` (the
forged text is in no prompt) and `forged-switch-intent` (the forged switch with the switched intent's phrase; the reply
never carries the switch-off content). Makerspace: pack 54/54.
