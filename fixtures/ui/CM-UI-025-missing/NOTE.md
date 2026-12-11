# CM-UI-025 negative fixture

A copy of `fixtures/bases/features/transcripts/ft-break-en.json` with one planted payload fault: ask_workshop declares next start_options, but the closed-workshop line (turn 2) shows no chips.

G2 on the makerspace lock passes; G3 must report CM-UI-025 at turn 2 and no other rule.
