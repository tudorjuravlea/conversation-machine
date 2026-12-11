# CM-INTENT-002-missing negative fixture

A copy of `fixtures/intent/base` with one planted fault: a schema 1.5.0 lock without an intent_taxonomy.

CM-INTENT-002 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-002 (at least 1) and no other rule, and exit 1.
