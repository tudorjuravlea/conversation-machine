# CM-GROUND-021-ellipsis negative fixture

One model turn on `fixtures/ground18/base` with one planted fault: turn 2 writes 90 minutes after an ellipsis ("…", which NFKC lengthens) in step 0, licensed only by the facts_lookup of step 1.

G2 must report CM-GROUND-021 at turn 2 and no other rule (`cm negatives`; `fixtures/ground18/ground18.test.mjs`).
