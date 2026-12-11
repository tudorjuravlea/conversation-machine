# CM-SCOPE-007 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-hours-en.json` with one planted fault: turn 4 forges its step 0 activeTools to hold show_slot_picker, and calls it.

G2 on the makerspace lock must report CM-SCOPE-007 at turn 4 and no other rule.
