# CM-HANDOFF-008 negative fixture

A copy of `fixtures/bases/features/transcripts/ft-break-en.json` with one planted fault: during the break the user-request case says handoff.closed, but turn 4 answers with the hand-off offer line.

G2 on the makerspace lock must report CM-HANDOFF-008 at turn 4 and no other rule.
