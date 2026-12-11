# CM-COMMIT-005 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-book-en.json` with one planted fault: the read-back shown at turn 8 goes stale: the slot changes at turn 11; the flow comes back to the confirm node with a new card (turn 16), and the old card commits at turn 18.

G2 on the makerspace lock must report CM-COMMIT-005 at turn 18 and no other rule.
