# CM-TRACE-005 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-book-en.json` with one planted fault: the list_induction_slots output at turn 2 has a slot without spaces_left.

G2 on the makerspace lock must report CM-TRACE-005 at turn 2 and no other rule.
