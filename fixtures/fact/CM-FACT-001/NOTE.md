# CM-FACT-001 negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.fee supersedes fact.fee.2025, which is not marked superseded (status known).

CM-FACT-001 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-001 (at least 1) and no other rule, and exit 1.
