# skill-scaffold: the tree around a bot's SKILL.md

`skill-template.md` gives a new bot its `SKILL.md`. This folder gives it the rest of the files SPEC 21 names.
`cm new-bot <id> --dir <path>` copies every file here except this README into the new bot folder, fills
`{{BOT_ID}}`, `{{BOT_TITLE}}`, `{{ENGINE}}` and `{{BOT}}`, then runs `cm init` (the empty lock draft, the interview
bank and an empty `sources/`).

- `AXIOMS.md`: about ten non-negotiables.
- `DECISIONS.md`, `LESSONS.md`, `CHANGELOG.md`: the bot's ledgers.
- `REGENERATE.md`: what can be rebuilt and what cannot (the lock and the interview cannot).
- `transcripts/APPROVALS.md`: how a golden transcript is approved.
- `scenarios/README.md`: the G4 scenario suite lives here, written before the flows.
- `evals/evals.json`: a should-not-trigger case and the temptation tasks.

The lock itself is never scaffolded: it is captured, interviewed and frozen, and its absence is the skill's blocking
gate.
