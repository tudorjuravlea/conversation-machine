# Text profiles and the profile check (PLAN step 13a)

Files: `scripts/lib/profiles.mjs`, `scripts/profile-check.mjs`, `text-profile.schema.json`,
`scripts/lib/profiles/<lang>.json` and `<lang>.corpus.json`.

## What it does

One loader and one check for built-in and external profiles (SPEC 13.6). `checkProfileFile(path)` validates the
profile against the schema (external ones: no shadowing of the built-in `en`, shapes only as `engine:<id>`) and runs the whole
corpus through the engine's own code: text rules (`judgeAssistantText`), figures, detection (`detectLanguage` against
every built-in language, each language in force), shapes and baselines. `loadExternalProfiles(dir, lock)` resolves
`meta.profiles_path` inside the bot folder (after symlinks), checks each profile and returns its hashes for
`meta.profiles`. `baselinesFor(lang)` reads the crisis and user-request baselines for CM-LOCK-021.

## Inputs and outputs

A profile path, or a bot folder and its lock. `cm profile-check`: exit 0, 1 (corpus case failed) or 2 (invalid).

## Rule ids

CM-LOCK-024 (G0, setup level), CM-LOCK-003 (profile hashes), CM-LOCK-021 (baselines), CM-LOCK-020.

## Tests

`fixtures/lib/r3fold.test.mjs` (built-ins pass; a broken corpus case exits 1; an invalid profile, a regex shape, a
shadowing profile, a path outside the bot folder and a changed hash exit 2); `fixtures/lib/corpus.test.mjs` (the R2
cases, now in the corpora). Reading: D-041.

## M3 fixes

The e-mail shape is linear (a lookbehind and bounded parts, E3-04). The completion baseline has paraphrase cues
("reserved", "all set", "you're in", "see you at the"; "nos vemos el", "todo listo"), with corpus cases (E3-08).

## PLAN step 24

A profile may carry an optional `prompt` block: the system prompt's guidance lines and the facts_lookup description
in its language (SPEC 11.3), for a language the engine does not ship. `validateProfile` refuses a template without
its placeholders (`fold`: `{find}` `{replace}`; `bannedPhrase`: `{phrase}`; `substitute`: `{use}` `{wrong}`;
`handoff`: `{tools}` `{kinds}`), an unknown placeholder, and a digit in any line. Test:
`fixtures/derive/external-guidance.test.mjs`. Reading: D-047, E-018.

## PLAN step 28

Built-in `fr` and `nl` (SPEC 13.6, 1.4.0): `fr.json`, `nl.json` and their corpora, at the en and es floor, each with a
`prompt` block for the system-prompt guidance; registered in `BUILT_IN_LANGUAGES` (`scripts/lib/text.mjs`), so an
external fr or nl profile is refused. Shared changes, each pinned by the new test: `fold.mjs` keeps U+00A0 and U+202F;
`figures.mjs` reads space-grouped numbers when the group is a space, hour-suffix times with minutes (`18h30`,
`18 h 30`, `18.30 uur`, `9u30`; "uur" alone is a duration) and number-word entries that span words (French 70 to 99).
Declared misses: `anderhalf uur`, `om 9 uur` and `à 18 heures` as times, `2 h` as a duration, a bare `één`. Test:
`fixtures/lib/profiles-fr-nl.test.mjs` (profile-check on both, the 13.6 points, no shadowing, detection across all
four built-ins at once, disjoint cue words, French typography, 70/80/90 forms, 23 clean turns per language). Reading:
D-058.

## Step 37 (M5 evaluation; D-067)

Optional `numberWords.scaleJoiners` (en `[" and "]`) and `prompt.summary`; Spanish hundreds words in `units`; corpus
cases for composed number words in all four languages.

## 1.8.0 (PLAN steps 41, 42, 43 and 57)

The engine ships one built-in profile, `en` (D-091). Step 41 deleted `es`, `fr` and `nl` with their corpora and
`fixtures/lib/profiles-fr-nl.test.mjs`; `BUILT_IN_LANGUAGES` is `['en']`, so an external profile for any other language
is accepted, and `fixtures/profiles/external-es/` proves one still loads, passes `cm profile-check` and runs G0 to G2.
The sections above on `fr`, `nl` and Spanish words record what was built then. Step 42 added `baselines.protest`
(D-128); step 43 added `markers`, `quotes` and `stopWords` and their corpus cases (see `markers.md`); since step 57
`cm profile-check` judges repair cases with `repairs.mjs findRepairs` (D-253).
