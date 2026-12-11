# CM-LOCK-025-duplicate negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.induction cites the same span twice.

CM-LOCK-025 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-LOCK-025 (at least 1) and no other rule, and exit 1.
