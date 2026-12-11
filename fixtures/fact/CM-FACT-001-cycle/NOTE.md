# CM-FACT-001-cycle negative fixture

A copy of `fixtures/fact/base` with one planted fault: a supersession cycle: fact.fee.2025 also supersedes fact.fee.

CM-FACT-001 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-001 (at least 1) and no other rule, and exit 1.
