# CM-INTENT-007 negative fixture

A copy of `fixtures/intent/base` with one planted fault: the out-of-scope sentence "Can I reserve a room for Friday?" fires desk.rooms.

CM-INTENT-007 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-007 (at least 1) and no other rule, and exit 1.
