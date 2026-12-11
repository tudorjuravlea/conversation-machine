# CM-INTENT-004-fold negative fixture

A copy of `fixtures/intent/base` with one planted fault: ask_topic says "resume review" and desk.rooms "résumé": they collide only after diacritic folding.

CM-INTENT-004 is a later rule until PLAN step 57: `fixtures/intent/intent.test.mjs` judges this folder with later rules included, and it must report CM-INTENT-004 (at least 1) and no other rule, and exit 1.
