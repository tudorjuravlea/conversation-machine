# CM-FACT-002-key negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.age has a value and no key on a schema 1.5.0 lock.

CM-FACT-002 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-002 (at least 1) and no other rule, and exit 1.
