# CM-FACT-003 negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.induction's bound hash is one source version behind.

CM-FACT-003 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-003 (at least 1) and no other rule, and exit 1.
