# New bot, init, the skill template and scaffold (PLAN step 22)

Files: `scripts/new-bot.mjs`, `scripts/init.mjs`, `scripts/lib/interview-bank.mjs`, `skill-template.md`,
`skill-scaffold/`, `references/interview.md`, `references/lock-authoring.md`, `references/compose.md`,
`references/unscripted-turns.md`.

## What it does

`cm new-bot <id> --dir <path>` refuses any existing path, copies `skill-scaffold/` (AXIOMS, DECISIONS, LESSONS,
REGENERATE, CHANGELOG, `transcripts/APPROVALS.md`, `scenarios/`, `evals/evals.json` with a should-not-trigger case and
the four SPEC 21 temptation tasks), renders `skill-template.md` into `SKILL.md` (the agent's skill: no lock, no
generation; capture → interview → draft → freeze → derive → generate → verify; `<spec_adherence>` before producing;
the forbidden list), fills the placeholders, and calls `cm init`. `cm init` writes the empty lock draft, the SPEC 7.4
bank as `capture/interview.json` and an empty `sources/SOURCES.json`, refusing to overwrite any of them.

## Inputs

An id, a path, optional name, languages and owner role.

## Outputs

The bot folder. A fresh bot has no hash file, so lint, derive and generate exit 2 (CM-LOCK-003) and
`freeze --draft` lists the schema gaps. Exit 0 or 2.

## Rule ids

None of its own. Readings: D-044.

## Tests

`fixtures/capture/capture.test.mjs`: the scaffold tree and rendered SKILL.md, refusals, no lock no generation, and the
bank equal to SPEC 7.4.

## Stranger evaluation fixes (2026-12-01)

- No absolute path in a bot folder: `{{BOT}}` is `.`, `{{ENGINE}}` is the engine's path relative to the bot, or `$CM_ENGINE` when that would name the home folder (S-16). `examples/minimal` is the first lock to read (S-08). Test: `fixtures/capture/capture.test.mjs`, `fixtures/examples/minimal.test.mjs`.
