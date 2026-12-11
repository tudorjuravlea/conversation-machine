# CM-HANDOFF-003 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-person-en.json` with one planted payload fault: the hand-off event (turn 5) leaves out the required reason field.

G2 on the makerspace lock passes; G3 must report CM-HANDOFF-003 at turn 5 and no other rule.
