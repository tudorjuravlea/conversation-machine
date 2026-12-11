# CM-FACT-002 negative fixture

A copy of `fixtures/fact/base` with one planted fault: two current facts with key induction.length and values 90 min and 60 min.

CM-FACT-002 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-002 (at least 1) and no other rule, and exit 1.
