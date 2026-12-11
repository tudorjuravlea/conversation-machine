# CM-UI-014 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-book-en.json` with one planted payload fault: the change action on the confirm card (turn 8) has no token.

G2 on the makerspace lock passes; G3 must report CM-UI-014 at turn 8 and no other rule.
