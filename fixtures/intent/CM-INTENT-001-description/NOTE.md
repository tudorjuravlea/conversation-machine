# CM-INTENT-001-description negative fixture

A copy of `fixtures/intent/base` with one planted fault: the node desk.hours has an empty description.

CM-INTENT-001 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-001 (at least 1) and no other rule, and exit 1.
