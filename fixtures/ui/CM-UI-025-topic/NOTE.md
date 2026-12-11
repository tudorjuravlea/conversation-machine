# CM-UI-025 negative fixture

A copy of `fixtures/bases/topic-chips/transcripts/tc-hours-en.json` with one planted payload fault: the facts-answered hours turn (turn 2) answers ask_hours, which declares next start_options, but shows no chips.

G2 on the makerspace lock passes; G3 must report CM-UI-025 at turn 2 and no other rule.
