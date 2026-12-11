# CM-INTENT-004-precedence negative fixture

A copy of `fixtures/intent/base` with one planted fault: the collision of CM-INTENT-004 with a precedence record naming desk.rooms as winner, which comes later in lock order.

CM-INTENT-004 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-004 (at least 1) and no other rule, and exit 1.
