# Runtime: agent and tools (PLAN step 15)

Files: `runtime/template/agent/agent.ts`, `runtime/template/agent/tools.ts`.

## What it does

`agentSettings`: instructions from the generated prompt; `prepareStep` from `prepareStepFor` (recorded per step);
`toolApproval` from `approvalFor` (denial reason `tool_not_allowed`, or `tool_recently_shown` inside a component's
`repeat` window, D-327); `experimental_toolApprovalSecret`; `stopWhen` a
step bound (default 5) or one more step after a component with actions. `buildTools`: every lock tool (execute through
`DataAdapter.read`), `facts_lookup` (the engine's `facts.mjs`), one show tool per component (the component resolver),
each with the generated input and output schemas.

## Inputs

Deps, the turn, the state, what the recognisers found, whether the turn is a node's own lead.

## Outputs

ToolLoopAgent settings; an AI SDK tool set.

## Rule ids

CM-SCOPE-007, CM-SCOPE-008, CM-REPLAY-003.

## Tests

`runtime/template/tests/app/agent.test.ts` (inactive tool: no approval call, no execution; widened activeTools:
`output-denied` with `tool_not_allowed`).

## 1.7.0: the repeat window (PLAN step 68; D-327)

`toolApproval` passes `approvalFor` the session's model shows: `turn.shown = { log, now }`, set by `handleTurn` from the
session transcript (`shownLogOf`, `userTurnsIn`; server state, never the client's history, so a reloaded browser or a
client that lost its messages is judged the same), plus the shows this turn's approval has let through that have not
failed or come back unshown. A show of a component with `repeat` inside the window is denied: the part ends
`output-denied`, the transcript records `refusal: { code: "tool_recently_shown" }` (no `content_ref`), and the loop
continues, so the model answers in words and the turn keeps its text. Two shows of the card in one step: the second is
denied. A forced call (`toolCall.toolName === turn.forced` at step 0) is approved without the window and not counted
(E68-01): a window on a hand-off card would otherwise deny the offer the lock demands and only trigger the fallback. A denied
show stays in `activeTools` (CM-SCOPE-007), so a retry in a later step is denied again (E68-07). The log is not a new store: it is the transcript, which is what reloads with the session.
Tests: `runtime/template/tests/app/repeat.test.ts` (window 1 and 2 edges, once per session, no `repeat`, same turn, a
client that lost its history).
