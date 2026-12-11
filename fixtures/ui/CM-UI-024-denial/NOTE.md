# CM-UI-024 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-hours-en.json` with one planted payload fault: the facts card (repeat: not within 1 turn) is refused as tool_recently_shown at turn 2, where nothing was shown before.

G2 on the makerspace lock passes; G3 must report CM-UI-024 at turn 2 and no other rule.
