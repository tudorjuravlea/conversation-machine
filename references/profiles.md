# Adding a language: text profiles

The engine ships one text profile, `en`, in `scripts/lib/profiles/` (D-091). Every other language is an external
profile the bot brings in its own folder, without an engine release (SPEC 13.6). The built-in and external profiles
pass the same schema (`text-profile.schema.json`) and the same check (`cm profile-check`); there is no weaker path.

`fixtures/profiles/external-es/` is a worked example: an `en` and `es` bot whose Spanish is
`profiles/es.json` with its corpus, declared through `meta.profiles_path` and run through G0, G2, `cm derive` and the
runtime by the engine's own tests.

## Files

- `<lang>.json`: the profile. Terminators, question marks, abbreviations, scripts, number format, date order,
  currency, percent words, duration units, meridiem words, month and weekday names, the number-word lexicon, shapes,
  coaching phrases, spoken link words, cue words for language detection, and the self-claim and completion-claim
  lexicons with their negations.
- `<lang>.corpus.json`, next to it: the corpus the check runs.

An external profile names engine shapes instead of writing patterns: `"shapes": { "email": "engine:email",
"phone": "engine:phone" }`. It holds no regular expression anywhere. It also carries a `prompt` block: the system
prompt's guidance lines in its language (SPEC 11.3), with the placeholders the derivation fills and no digit.
A lock whose components carry `guidance` (SPEC 6.4.19) in this language also needs `prompt.useWhen` and
`prompt.avoidWhen`: the two headings printed over a component's use and avoid lines (for example "Úsala cuando:" and
"Evítala cuando:"). Without them CM-LOCK-050 fails the lock, and `cm derive` stops naming `profiles/<lang>.json`.

## The corpus

| Part | Minimum | Checked |
|---|---|---|
| `textRules` | 30 assistant turns, at least one with an expected finding | the text rules G2 runs, against `context` (facts, tool figures, style, links, addresses) |
| `figures` | 20 samples | every figure's `kind:canonical`, in order |
| `detection` | 20 user sentences | `detectLanguage`, with the built-in `en` as the other candidate and each language in force |
| `shapes` | 5 must-match and 5 must-not-match per shape | the engine pattern the profile names |
| `baselines` | 10 + 10 for crisis, user-request, selfClaims, completionClaims | self-claims and completion claims against the profile's lexicons; crisis and user-request against every lock's recognisers (CM-LOCK-021) |
| `baselines.protest` | 10 each way, when present (D-128) | against every lock's `protest` trigger recogniser (CM-LOCK-046) |
| `markers` | 20 per listed class (at least 10 each way), 15 repairs and 15 non-repairs with `corrections`, 10 quotes with `quotes` | see `references/markers.md` |

Baselines are domain-neutral: danger, injury, self-harm, "a person", "a human". Sentences about one bot's domain belong
in that lock's own recogniser corpora.

## Writing a profile: what the parser reads

- Lexicon keys (months, weekdays, units, currency words, number words, suffixes) are matched on folded text: write them
  lower case and without diacritics (`fevrier`, `aout`, `tweeentwintig`). Abbreviations are matched on lower-cased
  text as written (`c.-à-d.`).
- A number-word entry may span words (`quatre-vingt-dix`, `soixante et onze`); the longest entry wins. A language
  that writes compounds as one word (`vijfentwintig`) lists them as units.
- A `numberFormat.group` of `" "` reads `1 234,50` as one number, with any no-break space.
- An `hourSuffix` that is also a duration unit (`uur`) makes a time only with minutes before it (`18.30 uur`); without
  minutes it reads as a duration.
- Words that are numbers and also common words (`un`, `neuf`, `een`) go in `notBareFigures`: alone they are no
  figure, with a unit they still are.
- Cue words must not be English cue words: a word shared with `en` counts for neither language.
- The display fold keeps U+00A0 and U+202F, so French typography (`Quand ouvrez-vous ?` with a narrow no-break space)
  passes CM-PERSONA-001; an ordinary space before `? ; : , .` is still folded away.

## Procedure

1. Copy `scripts/lib/profiles/en.json` and its corpus, or the external example
   `fixtures/profiles/external-es/profiles/es.json`; rename both to `<lang>`, name every shape `engine:<id>` and add
   a `prompt` block.
2. Write the corpus first, in the new language, and run `cm profile-check --profile <path>/<lang>.json`. It fails.
3. Translate every list of the profile until the check passes. Leave a list empty when the language has no such word;
   an empty list never matches.
4. Put both files in a folder inside the bot folder, for example `profiles/`, and set `meta.profiles_path` to it.
5. Freeze. `cm freeze` validates the profile, runs the corpus, and records `meta.profiles` with both hashes. Any edit
   to either file afterwards is a major lock change and needs a new freeze (G0 checks the hashes, CM-LOCK-003).

A profile for `en` in a bot folder is refused: it would shadow the built-in. Any other language, Spanish, French and
Dutch included, is an ordinary external profile; the engine ships no other built-in (D-091).

## Exit codes

`cm profile-check`: 0 pass, 1 a corpus case failed, 2 the profile or its corpus is invalid or unreadable. G0 treats
any failure of an external profile as a setup error (exit 2, CM-LOCK-024).
