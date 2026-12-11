# Runtime: the gesture endpoint (PLAN step 15)

Files: `runtime/template/lib/gesture.ts`, `runtime/template/app/api/gesture/route.ts`, `runtime/template/lib/token.ts`.

## What it does

One endpoint for every gesture (SPEC 14.5). Checks the token's HMAC and its session, instance and action
(`token_invalid`), single use (`token_reused`), and the binding: the slot version now and the read-back digest of the
instance as rendered (`stale_readback`). A stale token on a commit action is a refused commit (the flow's own edge
re-shows the read-back); on any other action nothing is written. A valid gesture writes the `gesture` event, runs
`applyGesture`, revokes every outstanding token on a slot change, and for a commit action checks preconditions, calls
`DataAdapter.commit`, writes the `commit` event (and a `handoff` event for a hand-off card) and owes the assistant turn
to the next `afterGesture` chat request. Tokens are minted in `lib/components.ts` over `{ sessionId, instanceId,
actionId, toolCallId, readbackDigest, slotVersion, nonce }`.

## Inputs

`{ sessionId, token, instanceId, action, payload }`.

## Outputs

`{ ok, code?, continue }`; events in the transcript.

## Rule ids

CM-COMMIT-002, CM-COMMIT-005 (G2); CM-REPLAY-005, CM-REPLAY-011 (pack items replay-token, foreign-token).

## Tests

`runtime/template/tests/app/gesture.test.ts`, `tests/rules/session.test.ts`, `fixtures/replay/adversarial.test.mjs`.

## M3 fixes

One gesture at a time per session (`store.busy`; a second one, or a turn, gets `session_busy`, E3-03). The payload
is checked against the action's lock `payload_schema` (`fitsSchemaLite`) and by `transition()` before the token is
spent (`gesture_invalid`, token kept: E3-06, E3-12). `DataAdapter.commit` gets `payload: {}`. Tests:
`tests/rules/m3-eval.test.ts`.

## 1.4.0 (PLAN step 34)

- **Link-outs:** a `navigate` action passes the same token checks; the payload's `link` must be one the instance offers
  (`linkOffers`); the gesture event is written and the answer carries the lock URL (`url`); no flow event, no commit, no
  assistant turn.
- **Hand-off choices:** `quotes` must be turns the card offered; a `contact` is checked against its field's shape, kept
  in the vault and placeholdered on the gesture event with a `redacted` entry; the hand-off event carries the brief built
  from what the card rendered (the summary unless unticked, the ticked quotes) and the contact's placeholder.
- **Anonymous send:** the adapter receives only `{ intent, language, date, text }` (a named send adds the typed name);
  the commit event says `anonymous` and holds no record (a named send: `anonymous: false`, record `{ name }`).
Tests: `tests/app/{cards,handoff-brief,anonymous}.test.ts`. Decision D-064.

## Step 37 (M5 evaluation; D-067)

- **Spent cards:** a commit or a dismiss marks its instance `spent` and drops the instance's other tokens; any later
  gesture on it is `token_invalid` (E5-01, E5-02).
- **Confirm state:** each instance records the state it was rendered in; a commit with a current token on a card
  rendered at a confirm node is `token_invalid` once the flow has left that node (a stale token stays a
  `stale_readback` refusal).
- **Anonymous text:** the adapter's `text` is the stored slot (the card's quote), never the vault's raw value (E5-03).
- **Typed name:** at least two letters, no digit, no `@`, `<`, `>`, and no e-mail or phone shape of any bot language,
  else `gesture_invalid` (E5-13).
Tests: `tests/rules/m5-eval.test.ts`.

## 1.7.0: stale chip taps (PLAN step 69; D-328)

A tap on `option_chips` whose component is not allowed in the current state (chips shown in `free`, tapped after the
visitor entered a flow) is refused by the engine's `applyGesture` and answered `gesture_invalid`, like other stale
gestures; the flow goes on and no turn is recorded. Test: `tests/rules/next-chips.test.ts` (the stale tap).
