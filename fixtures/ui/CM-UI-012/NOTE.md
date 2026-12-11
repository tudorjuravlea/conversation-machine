# CM-UI-012 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-book-en.json` with one planted payload fault: the bound slots prop (turn 2) has no bindings entry.

G2 on the makerspace lock passes; G3 must report CM-UI-012 at turn 2 and no other rule.
