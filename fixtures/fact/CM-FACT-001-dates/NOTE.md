# CM-FACT-001-dates negative fixture

A copy of `fixtures/fact/base` with one planted fault: the superseded fact is dated 2026-06-01, after its superseder (2026-01-01).

CM-FACT-001 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-001 (at least 1) and no other rule, and exit 1.
