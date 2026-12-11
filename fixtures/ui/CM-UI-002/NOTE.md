# CM-UI-002 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-book-en.json` with one planted payload fault: the approved name turn (4) also renders start_options, which is allowed only in free.

G2 on the makerspace lock passes; G3 must report CM-UI-002 at turn 4 and no other rule.
