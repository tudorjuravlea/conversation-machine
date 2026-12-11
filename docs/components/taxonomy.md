# Intent taxonomy and collisions (PLAN step 46)

Files: `scripts/lib/taxonomy.mjs`, `scripts/lib/collisions.mjs`, `scripts/lib/g0-intents.mjs`.

## What it does

`taxonomy.mjs` reads `intent_taxonomy`: `nodesOf` (path, description, reserved, depth, parent, in lock order),
`leaves`, `levels` (the L0 and L1 prefixes for roll-ups), `intentPath` and `pathProblems` (the path grammar: one to
three segments `[a-z][a-z0-9-]{0,23}`, at most 64 characters).

`collisions.mjs` builds the routing collision matrix. `routingRecognisers` lists the recognisers that route, in the
order `recogniseAll` tries them: forbidden topics, then intents in lock order that are neither deprecated nor
informational. For every ordered pair (A, B) and every language, `matrix` records A's must-match sentences that fire B
and the phrases of A that contain a phrase of B at word boundaries after the match fold; `fold_only` says the pair
collides only because the match fold strips diacritics ("resume" and "résumé"). Row A is "captured by" for the
intent report (D-094). `precedenceFor` accepts a `precedence` record only when its winner is the recogniser the
runtime tries first and its decision is approved.

`g0-intents.mjs` is the G0 part `checkIntents(lock, ctx)`. It returns the findings of CM-INTENT-001 to 008 and the
report `collisions.json`, which `cm lint` writes to `<bot>/.report/collisions.json`.

## Inputs

A lock. Every rule judges locks of schema 1.5.0 and later; an older lock gets one SKIP per rule and no report (D-092).

## Outputs

Findings, and `{ languages: { <lang>: { pairs: [{ a, b, sentences, phrases, fold_only, precedence }] } } }`.

## Rule ids

CM-INTENT-001 (well-formed taxonomy), CM-INTENT-002 (intents on leaves, every leaf used or reserved, a 1.5.0 lock has a
taxonomy), CM-INTENT-003 (a dotted id equals its path), CM-INTENT-004 (diagonal matrix, precedence), CM-INTENT-005
(sibling sentences in must-not-match, first five siblings), CM-INTENT-006 (WARN: corpus balance, 10 times), CM-INTENT-007
(out-of-scope corpus: 10 sentences per language, no routing recogniser fires), CM-INTENT-008 (mapping records). All were
`later` until PLAN step 57 switched them to `v1`.

One fault, one rule: a missing taxonomy is CM-INTENT-002 once (001, 005, 007 and 008 then say nothing); an intent whose
path is missing, unknown or an inner node is CM-INTENT-002's; the roots `dialog` and `oos` are reserved, so a root left
without children is CM-INTENT-001's alone; empty corpora and missing languages stay with CM-LOCK-007 and CM-LOCK-006.

## Tests

`fixtures/intent/intent.test.mjs` judges every row of `fixtures/intent/manifest.json` with
`judgeFixture(row, { includeLater: true })`, plus in-memory cases (precedence, mappings, grammar, siblings, SKIPs,
forbidden topics, `cm lint` writing the report). `node fixtures/intent/build.mjs` rewrites the base
(`fixtures/intent/base`, the minimal desk at schema 1.5.0 with a taxonomy and a second routed intent `desk.rooms`) and
the fixtures. Mutations: `fixtures/intent/intent.mutations.mjs`.
