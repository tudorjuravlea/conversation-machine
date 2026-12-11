# Flow state machine (PLAN step 5)

Files: `scripts/lib/transition.mjs`.

## What it does

The node outcome table of SPEC 6.4.15 and the turn rules of SPEC 16.3: recognisers first, crisis lines, person requests, questions inside a flow, slot parsing, the repair ladder, gestures, commits and tool results. Each apply function returns a new session context with the state and the turn the lock now requires. A refused tool result or commit at a flow node puts the refusal's approved content first in the requirement, before the node its edge leads to (D-033).

## Inputs

A lock, a session context, one user turn, event or tool result.

## Outputs

A new context: state, slots, pending requirement, touched ids.

## Rule ids

CM-TRACE-002, CM-TRACE-003 (through replay), CM-FLOW-002, CM-FLOW-004

## Tests

`fixtures/lib/transition.test.mjs`, `fixtures/lib/conditions.test.mjs` (crisis, switch-off, forbidden topic at a node, flags, generic refused edge, empty results, show-action default, refusal content)

## 1.3.0 (D-041)

Every trigger kind with a recogniser is handled, with its case in force (`recognise.mjs triggerCase`): fixed actions and
`say` give the case's content canned, `offer-handoff` a model turn with the forced card; `pending.trigger` records it.
Enum-switch handlers run their `switch_cases` entry (`handlerFor`). `listen` slots fill from any user turn
(`slots.mjs listenValue`).

## Step 37 (M5 evaluation; D-067)

`privateTextField`, `isPrivateTextFlow` and `inPrivateText` name the free-text privacy fields the model may not see and
their flows. At such an ask node: a question, or a message an intent recogniser fires on, is parsed as the value; a
crisis message that parses fills the slot and enters the next node (the turn is the crisis content, then the card);
the repair ladder never escalates (its lines go round, so no reprompt repeats the one before it). Tests:
`fixtures/lib/m5eval.test.mjs`, `fixtures/lib/anonymous.test.mjs`.

## 1.7.0: next-step chips (PLAN step 69; D-328)

`startIntent` sets `pending.next` (`nextChips`) to the intent's `next` when its handler plays an `answer` or `content`
turn in `free`, not after a crisis (`ctx.crisis`), and not when any option of the chips leads to a line a switch has
turned off (the whole set is left out). Whether the turn's own line is a refusal is read from the turn by the runtime and
G3, not here. `applyGesture` refuses an `option_chips` select in a state the component is not allowed in (a stale tap on
free chips inside a flow, E69-13; `gesture on <id>, which is not allowed in <state>`). The same code runs in the runtime
and in G2's replay, so G3's CM-UI-025 reads the same `pending.next`. Tests: `fixtures/ui/next-chips.test.mjs`.
