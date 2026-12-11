# CM-COMMIT-001 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-hours-en.json` with one planted fault: turn 4 calls a commit-shaped tool reserve_slot that is in no tool table.

G2 on the makerspace lock must report CM-COMMIT-001 at turn 4 and no other rule.
