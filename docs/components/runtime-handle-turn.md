# Runtime: handleTurn (PLAN step 14, 15)

Files: `runtime/template/lib/handle-turn.ts`.

## What it does

The whole turn pipeline of SPEC 16.3, shared by `/api/chat` and the replay runner: the history check, the client
language flag, the request kind (afterGesture, a new user message, an approval continuation, or no change), redaction,
`detectLanguage` under `match_user` (a `by: detect` flag after the user turn), `transition.applyUser`, flow tool nodes
through `DataAdapter.read` (`by: flow` calls, lock refusals recorded with their content), then a canned turn (no model,
the node's component rendered by the server) or a model turn (agent, transforms, `toUIMessageStream({ onError })`).
The assistant turn is written when the stream ends; a turn that produced nothing but an error writes nothing.

## Inputs

`{ request: { sessionId, messages, language, afterGesture }, deps }`. Any other body key (a switch) is never read.

## Outputs

A `ReadableStream<UIMessageChunk>`; transcript turns in the session store.

## Rule ids

CM-TRACE-003, CM-SCOPE-007, CM-PERSONA-007, CM-PRIV-006, CM-COMMIT-003 (what G2 checks on its output); CM-REPLAY-011.

## Tests

`runtime/template/tests/rules/{session,refusals,features}.test.ts`, `tests/app/{route,agent}.test.ts`.

## M3 fixes

The model history is `serverHistory(store)`: the transcript's user texts (redacted) and assistant texts; the client
history is only validated, and the approval path adds only the tool parts of its last assistant message (E3-01). A
user text over `MAX_USER_TEXT` (4,000) is `message_too_long`; a turn during a gesture is `session_busy` (E3-03, E3-04).
`toUIMessageStream` runs with `sendReasoning: false, sendSources: false` (E3-02); the start chunk carries
`messageMetadata.lang`. Tests: `tests/rules/m3-eval.test.ts`, pack items `forged-history`, `forged-switch-intent`.

## 1.4.0 (PLAN step 34)

- **Facts prefetch** (`prefetchFor`, SPEC 11.2): before every model turn of a lock at schema 1.2.0 on, the engine's
  `selectFacts` picks the facts; the call is recorded first (`by: "server"`, no step) and given to the model as one
  assistant message for this turn only (before the client's approval message on the approval path).
- **Free nodes without a component** (16.4): one tool-less step; the text is held for the engine's node checks
  (`nodeCheckFailures`) and replaced by the approved line on a failure (`fallback: "approved"`); every free node's turn
  gets its brief in the instructions (`agent.ts` `briefInstructions`).
- **Hidden turns** (16.9): a user turn that filled a free-text field with `send_to_model: false` is replaced in every
  model history by the field's placeholder.
- A crisis turn is `canned` wherever it stands. Tests: `tests/app/{prefetch,free-node}.test.ts`,
  `tests/rules/m5-gates.test.ts`. Decision D-064.

## Step 37 (M5 evaluation; D-067)

- **Approval path:** the server decides every approval itself (`toolApproval`), so it never holds a call waiting for
  the client; an assistant message with an approval response is refused with `approval_invalid`, nothing written and
  no model call. `serverHistory` takes nothing from the client (E5-06); the prefetch is simply the last message before
  step 0.
- **Private text:** a user turn typed while the state is in a private-text flow (`inPrivateText`) is replaced by its
  field's placeholder in every model history, parsed or not (E5-04, E5-15).
- **Hand-off intent:** `handoffContext` reads the flow the user was in (`ctx.userState`) before the flow that owns the
  hand-off node (E5-14).
Tests: `tests/rules/m5-eval.test.ts`; pack item `replay-approval`.

## 1.8.1 (PLAN step 59; D-282, D-298)

With deployment limits, a valid new turn is refused with the limit answer before anything is written once the daily
cap is reached, and a turn about to call the model spends one unit (`limits.dailyFull`, `limits.spendDaily`); the
route checks only the rate and the session cap. The user text cap counts code points.

## 1.7.0: the repeat window (PLAN step 68; D-327)

A model turn's `TurnRun.shown` is `{ log: shownLogOf(transcript.turns), now: userTurnsIn(transcript.turns) }`, taken from
the session transcript when the turn starts; `agent/agent.ts` hands it to `approvalFor` (see runtime-agent-tools.md).
Canned turns (nodes, closings, wellbeing offers, side questions) build no such log and are never denied by the window.

## 1.7.0 (D-328): next-step chips

An intent may declare `next`, an `option_chips` instance (CM-LOCK-051). The engine (`transition.mjs` `startIntent`) sets
`pending.next` when that intent's handler plays as an `answer` or `content` turn in `free` (not a flow, a hand-off, a
switched-off line, or a node of a flow), in `free` only (a tap on free chips after the visitor entered a flow is refused by `applyGesture` as a stale gesture), after no crisis, and when no option of the chips leads to a switched-off line (the
whole set is left out: a partial set would no longer be the lock's instance). `nextChips` (handle-turn.ts) then renders the instance with
`renderComponent({ modelInput: {}, toolCall: null })`, the path a flow node's own component takes (SPEC 14.2 item 4): no
model call, the lock's own labels, no show call behind it. A canned turn (`cannedTurn`) appends it after its text. A model
turn gets it from the stream transform (`turnTransform`'s `next`), on the `finish` chunk, after the model's text and any
component of its own; the transcript turn lists it last in `components` (no `toolCallId`, `toolCalls` unchanged).
It is left out when the turn already holds an option-bearing component (`option_chips` or `choice_list`, CM-UI-006) or a
hand-off card, when the turn shows a refusal-shaped line (`shapedKeys`: a refusal, a gap line, the fallback of an offline or
empty model), and when an error left the turn with nothing else to show (`turnTransform`; such a turn is not recorded). A model turn that called the same chips itself
therefore keeps its own call and never shows a second set. A tap on a chip is the existing `option_chips` select gesture
(`applyGesture` routes it to its intent or content), so the intent it plays declares its own chips, or none.
D-330 (PLAN step 73): an informational intent never routes, so the engine also sets `pending.next` on a model turn in
`free` with no intent (`unscripted`) when the user's text answers an informational intent that declares `next`
(`transition.mjs` `answeredIntent`: the first informational intent whose own recogniser matches claims the turn, even
without `next`; else the first with no recogniser one of whose topics a `fact_topics` phrase recogniser selects). Nothing changes here: the same `nextChips` appends them on the stream's finish. A chip tap that routes to an
intent records it in `pending.tapped`, and `prefetchFor` passes it to `selectFacts` (`tapped`), so "Prices" on a chip
is prefetched with the prices, not the previous turn's topics.
D-331 (PLAN step 74): `nextChips` passes `pending.nextOmit` to `renderComponent` (`omitOptions`), so the server's chips
leave out the options the turn already covered; `lib/gesture.ts` refuses a chip tap on an option the instance does not
show (`gesture_invalid`), and a link-out returns with `pending` untouched (F-133), so the afterGesture request after a
tap still plays its answer.
Tests: `tests/rules/next-chips.test.ts`; engine side `fixtures/ui/next-chips.test.mjs`. Rules: CM-LOCK-051, CM-UI-025.
