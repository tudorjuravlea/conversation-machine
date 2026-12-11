# Tool policy (PLAN step 5)

Files: `scripts/lib/policy.mjs`.

## What it does

The tool table (lock tools, `facts_lookup`, one `show_<id>` per component), the model tools of each state, the forced tool of a step, approvals with a reason, and the commit-shaped test for tool ids. G0, G2 and the runtime call it directly.

## Inputs

A lock, a state, the recognisers that fired, a step index.

## Outputs

Tool lists, `{ activeTools, toolChoice }`, approval decisions.

## Rule ids

CM-SCOPE-006, CM-SCOPE-008, CM-COMMIT-001 (CM-SCOPE-007 in M2)

## Tests

`fixtures/lib/policy.test.mjs`

## 1.7.0: the repeat window (PLAN step 68; D-327; SPEC 6.4.19, 14.6, 16.3 step 5)

`approvalFor(lock, state, tool, shown?)` returns `{ decision, code?, reason? }`; a denial carries its engine code
(`tool_not_allowed`, or `tool_recently_shown`). With `shown = { log, now }` a show tool of a component that declares
`repeat` is denied while the window holds. Helpers: `shownLogOf(turns)` (the session's model shows: `by: model`,
`show_<id>`, `output-available`, `shown: true`; each with `at`, the count of `user` turns when it was made),
`userTurnsIn(turns)`, and `repeatBlocks(repeat, atList, now)`, the one window test, shared by the runtime and G3:
`not_within_turns: k` blocks `now - at <= k` (shown at n: denied at n to n + k, allowed at n + k + 1); `once_per:
"session"` blocks for ever. Decisions: a "turn" is a user turn (a gesture turn shares its predecessor's number, so a card
shown just before a gesture is still inside the window); flow-node renders, closing cards and server-attached cards are
no model calls: they are never denied and do not count, and neither does a forced call (`isForcedCall`: step 0 `required` with exactly that tool; `isModelShow` is the one "counts as shown" predicate, shared with G3) (the lock decided them, and the window is a rule on the model's
discretion; counting them would let a deterministic closing silently take the model's later show away). Without `shown`
no window is checked (derive, G2, G4 judge the state policy alone). Tests: `fixtures/ui/repeat.test.mjs`; mutations
`ui024-window-edge` and `ui024-once-off` (killed).

## 1.4.0: voice (PLAN step 29; SPEC 6.4.26, 16.4; D-058)

`isLegacyVoice`, `voiceDefault`, `voiceAt` (node, then flow, then default; `model` read as `free`),
`alwaysApprovedKeys` (content shown verbatim in every voice) and `freeNode`. `forcedToolFor` forces a free node's show
tool; `prepareStepFor` gives a free node without a component one step with no tools. `transition.mjs` routes free
nodes as model turns with `pending.brief`, approved-voice answers and unrecognised messages as canned (the fallback),
except in a legacy lock. G0: CM-LOCK-032 (WARN per explicit approved scope), CM-LOCK-033 (ERROR with a fix per
content-less node and answer handler in approved scope). G2: CM-TRACE-003 also fires on a non-model turn at a free
node. Freeze rewrites node `voice: model` to `free` (patch). `cm init` writes schema 1.2.0 and `voice.default: free`.
Tests: `fixtures/lib/voice.test.mjs`, fixtures `CM-LOCK-032`, `CM-LOCK-033`.
