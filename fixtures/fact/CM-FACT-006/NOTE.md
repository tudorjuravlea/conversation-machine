# CM-FACT-006 negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.induction is approximate with the cue "around", which is not in its statement.

CM-FACT-006 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-006 (at least 1) and no other rule, and exit 1.
