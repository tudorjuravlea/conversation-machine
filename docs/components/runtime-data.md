# Runtime: DataAdapter and session store (PLAN step 14)

Files: `runtime/template/agent/data.ts`.

## What it does

The SPEC 16.7 interface (`read`, `commit`, `session`) and the memory adapter, seeded from a backend seed: tables,
query templates (`{{param}}`, `{{mask:param}}`, `{{table:name}}`, `{{table:name:param:field}}`, cases by parameter) and
commit outcomes. The session store holds the transition context, the transcript, outstanding and used tokens,
rendered instances, the raw-value vault, redacted user texts by message id and the owed afterGesture turn.

## Inputs

A seed object.

## Outputs

A DataAdapter.

## Rule ids

None directly.

## Tests

Through every scenario of `examples/makerspace/scenarios/` and the template tests.

## 1.8.1 (PLAN step 59; M6-EVAL E6-02; D-279)

`DataAdapter` gains `peek(id)` (a lookup that never inserts) and `adopt(store)`. The routes use `peek`; a minted
session enters the store through `adopt` only after its first accepted turn, so made-up ids can never evict a live
conversation. `session(id)` still creates (the replay runner and tests).

## 1.7.0 (PLAN step 68; D-327)

No store field was added for the repeat window: the log of components the model has shown is derived from the session
transcript (`policy.mjs shownLogOf`) each model turn, so it lives and reloads exactly as the transcript does, and a
request cannot set it. A session the store drops is an unknown session, and its log goes with it.
