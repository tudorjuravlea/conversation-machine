# CM-INTENT-001-oos negative fixture

A copy of `fixtures/intent/base` with one planted fault: the taxonomy has no oos root (oos and oos.other removed).

CM-INTENT-001 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-001 (at least 1) and no other rule, and exit 1.
