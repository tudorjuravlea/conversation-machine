# The server facts prefetch (PLAN steps 30 and 34)

Files: `scripts/lib/facts.mjs` (`selectFacts`, `serverRows`), `scripts/lib/g2.mjs` (CM-TRACE-006),
`scripts/lib/g4.mjs` (CM-REPLAY-013), `runtime/template/lib/handle-turn.ts` (`prefetchFor`), the lock schema
(`fact_topics`, `facts_policy`, node `facts`) and the transcript schema (`by: "server"`).

## What it does

Before every model turn of a lock at schema 1.2.0 or later, the server selects the facts the turn needs: the topics of
the `answer` intents and fact topics whose recognisers fire on the user's redacted text, the node's own `facts`, or the
previous result's topics when nothing else applies (carry-over, one step only). It records the selection first among
the turn's calls, as `facts_lookup` with `by: "server"` and no step, and gives the model that call and its result as
one assistant message, for this turn only. The model can still call `facts_lookup` for a follow-up. G2 recomputes the
selection from the replayed session (CM-TRACE-006); G4 checks that the model really received it before step 0
(CM-REPLAY-013). Approved-voice turns make no model call and carry no server result.

## Tests

`fixtures/lib/select-facts.test.mjs` (the selection table), `fixtures/transcript/trace006.test.mjs`,
`fixtures/replay/judges.test.mjs` (CM-REPLAY-013 on hand-built records), `fixtures/replay/g4.test.mjs` (a runtime that
drops the prefetch), `runtime/template/tests/app/prefetch.test.ts`, `runtime/template/tests/rules/prefetch-probe.test.ts`
(the SDK probe). Decisions D-059, D-064.
