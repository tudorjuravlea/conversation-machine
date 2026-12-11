# CM-FACT-007 negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.induction is firm ("takes 90 minutes") but its source says "about 90 minutes".

CM-FACT-007 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-007 (at least 1) and no other rule, and exit 1.
