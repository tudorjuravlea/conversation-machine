# CM-INTENT-003 negative fixture

A copy of `fixtures/intent/base` with one planted fault: the intent id ask.rooms contains a dot but its path is desk.rooms.

CM-INTENT-003 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-003 (at least 1) and no other rule, and exit 1.
