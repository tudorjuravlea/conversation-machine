# CM-UI-025 negative fixture

A copy of `fixtures/bases/features/transcripts/ft-break-en.json` with one planted payload fault: the closed-workshop line (turn 2) shows the chips start_options, but its intent ask_workshop declares no next.

G2 on the makerspace lock passes; G3 must report CM-UI-025 at turn 2 and no other rule.
