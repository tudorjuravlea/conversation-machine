# CM-INTENT-006 negative fixture

A copy of `fixtures/intent/base` with one planted fault: desk.rooms has 30 must-match sentences and ask_topic 3 (WARN).

CM-INTENT-006 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-006 (at least 1) and no other rule, and exit 0.
