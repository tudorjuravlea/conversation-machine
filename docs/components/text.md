# Text layer and profiles (PLAN step 3)

Files: `scripts/lib/text.mjs`, `scripts/lib/profiles/{en`, `digits}.json`, `scripts/dev/gen-digits.mjs`. (The `es`
profile of step 3 was removed in 1.8.0, D-091; `BUILT_IN_LANGUAGES` is `['en']`.)

## What it does

Locale-free text rules shared by every gate and the runtime: the display fold (style folds, whitespace, no space before punctuation), the match fold (NFKC, format characters removed, case, diacritics, display fold), phrases between Unicode word boundaries, sentence splitting that never breaks inside a figure, link, term or abbreviation, questions, word counts, and the script check. Other-script digits map to values through the pinned table `digits.json` (generated for Unicode 17.0; its hash is in CONTRACT.md).

## Inputs

Text, a language profile, a lock's style folds.

## Outputs

Folded strings, sentence spans, counts, script violations.

## Rule ids

CM-PERSONA-001, CM-PERSONA-006, CM-TURN-001, CM-TURN-002, CM-LOCK-010, CM-LOCK-020

## Tests

`fixtures/lib/text.test.mjs`, `fixtures/lib/digits.test.mjs`

## 1.3.0 (D-041)

`loadProfile` returns a built-in profile or a registered external one (`setExternalProfiles`, called by G0 after
validation). `detectLanguage(text, inForce, lock, getProfile?)` implements SPEC 13.5: clean, scripts, cue words unique
to one candidate, fallback to the language in force. Tests: `fixtures/lib/r3fold.test.mjs`.
