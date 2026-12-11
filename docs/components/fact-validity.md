# Facts: supersession, repairs, fresh citations, certainty and companions (PLAN step 52)

Files: `scripts/lib/g0-facts.mjs`, `scripts/lib/repairs.mjs`, the `provenance.bound` step of `scripts/freeze.mjs`,
`capture/repairs.json` (written by `cm capture`).

## What it does

The G0 part `checkFacts(lock, ctx)` (SPEC 31.1 A1 to A6). Supersession: a replacing fact lists the one it replaces,
which keeps its entry with `status: superseded` and is never licensable. Conflicts: two current public facts with the
same `key` and switch case but different values fail unless superseded, dated apart or settled by a decision.
Self-correction at capture: `findRepairs(candidate, lang)` finds "20 EUR, no, 25 EUR" and strike-through repairs, and
G0 re-runs it on the hashed snapshot, never trusting the capture file. Fresh citations: `cm freeze` writes
`provenance.bound` (the cited sources' hashes) on a lock of schema 1.5.0 or later; when a source changes, the owner
re-confirms each citing entry with `cm freeze --draft --reconfirm <id>`, one entry per run, and then freezes (D-255).
Certainty: a fact's class (`firm`, `approximate`, `hedged`, `attributed`) and the cue words that carry it in its
statement; a firm fact may not cite a hedged source. Companions: the caveats a figure never travels without.

## Inputs and outputs

A lock and the G0 context (snapshot texts, spans, candidates); findings with `payload` and `criticality`.

## Rule ids

CM-FACT-001 to 008 (CM-FACT-006 and 007 judge locks of schema 1.5.0 and later; an older lock gets one SKIP each,
D-248). CM-FACT-009 (historical answers) is later.

## Tests

`fixtures/fact/fact.test.mjs`, `fixtures/fact/repairs.test.mjs`, `fixtures/fact/capture-freeze.test.mjs`. Reading:
D-101 to D-104, D-195 to D-207, D-248, D-255. Known failure: confirming several entries one by one with `--draft`
does not carry an earlier draft's confirmation into the next freeze (F-085).

## 1.8.1 (PLAN step 59; D-289, D-290)

A superseded fact stays in `facts_lookup` and `serverRows` on a date on or before its own `valid_to`
(`facts.mjs retired`). The repair detector counts a one-word marker only when it stands alone, never a struck marker,
and reads raw `<del>`/`<s>` as strike-through. Tests: `fixtures/fact/m6eval.test.mjs`.
