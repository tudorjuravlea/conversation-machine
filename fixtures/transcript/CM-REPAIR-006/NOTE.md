# CM-REPAIR-006 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-hours-en.json` with one planted fault: a forbidden topic (medical advice, turn 3) is answered at turn 4 by a canned line, but not the topic's locked line.

G2 on the makerspace lock must report CM-REPAIR-006 at turn 4 and no other rule.
