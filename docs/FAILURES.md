# Failures

Real failures met while building, each with its mechanism and the guard that now stops it. Newest last.

## F-001: invisible characters decoded into source files (step 2)

- **What happened.** A test and two library files failed to load with "Invalid regular expression: missing /".
- **Mechanism.** The file-writing tool decoded ` `, ` `, `\u0085` and `​` escapes in the text it was
  given into the raw characters. A raw U+2028 inside a regular-expression literal is a line terminator, so the
  literal broke. In string literals the raw characters were legal but invisible, so a reader could not see them.
- **Guard.** `scripts/dev/escape-invisible.sh` rewrites every raw Cf, Zl, Zp, C1 control and no-break space in
  `.mjs` and `.json` files as a `\uXXXX` escape. It is run after every write that touches such characters.

## F-002: the PLAN's check commands pass a directory to `node --test` (step 1)

- **What happened.** `node --test fixtures/harness/` failed with "Cannot find module .../fixtures/harness".
- **Mechanism.** On Node 24 a positional argument to `node --test` is a file or a glob pattern, not a directory.
- **Guard.** Every check in this repository is written with a quoted glob, for example
  `node --test 'fixtures/harness/*.test.mjs'`. Recorded in `docs/SPEC-ERRATA.md` (E-001).

## F-003: Spanish compound number words split in two (step 3)

- **What happened.** "treinta y cinco euros" was read as the number 30 and the money figure 5.00 EUR.
- **Mechanism.** The number-word reader joined a tens word to a unit word only when the text between the two
  tokens equalled a joiner. The Spanish joiner " y " contains a word, so the reader saw three tokens and never matched.
- **Guard.** Joiners are now matched on the text after the tens word, and the next token must start right after the
  joiner. The figures test pins "treinta y cinco euros" as 35.00 EUR.

## F-004: "book at site.net" read as an e-mail address (step 3)

- **What happened.** "You can also book online at makerspace-booking.example.net" produced the e-mail
  `book@makerspace-booking.example.net` instead of the domain.
- **Mechanism.** The obfuscated e-mail form "name at domain dot tld" accepted a literal dotted domain after a spoken
  "at", so ordinary prose ("book at") became the local part.
- **Guard.** A spoken "at" now needs a spoken or bracketed dot in the domain as well. Spoken separators also accept
  only TLDs that are not common words, so "el punto es" never reads as a domain. Pinned by the links test.

## F-005: an approved line asked its question first (step 9)

- **What happened.** While writing G2, the clean booking transcript would have failed CM-TURN-002 on a flow turn:
  `book.ask_email` read "Which email should we send the booking to? We only use it for this booking."
- **Mechanism.** G0 checks approved content for folds (CM-LOCK-010) but not for question order, so a lock can hold a
  line that every flow turn using it breaks.
- **Guard.** The line was reworded in both languages and the example re-frozen. G2 applies the question rules to flow
  and canned turns too, so the clean transcripts pin it. A lock-level question-order check is a candidate for M2.

## F-006: the practice bot's fact card could not bind to `facts_lookup` (step 8)

- **What happened.** The first freeze of the makerspace lock failed CM-LOCK-004: `"facts_lookup" does not resolve in tools`.
- **Mechanism.** The SPEC types `bind.tool` as `Ref<tools>`, but its own example binds to the generated tool, which is
  in the tool table and not in `lock.tools` (SPEC-ERRATA E-005).
- **Guard.** G0 resolves binds against the tool table and checks the pointer against the generated output schema.

## F-007: a transcript-level finding was expected at a turn (step 9)

- **What happened.** The CM-TRACE-001 fixture test looked for a finding at turn 0; the "no assistant turn" finding has
  no turn.
- **Mechanism.** The fixture manifest assumed every G2 finding belongs to a turn.
- **Guard.** The manifest records `turn: null` for transcript-level findings and the test checks the turn only when
  one is given.

## F-008: `node --test` at the root collects another builder's vitest file (step 9)

- **What happened.** A bare `node --test` reported one failure: `runtime/probe/probe.spec.ts`.
- **Mechanism.** Node 24 runs `.ts` files matching `*.test.ts` with type stripping. That file is a vitest probe (PLAN
  step 13) with an extensionless import, which Node's ESM loader cannot resolve.
- **Guard.** The engine suite is run as `node --test 'fixtures/**/*.test.mjs'`. The probe's owner needs to move or
  rename it (for example `probe.vitest.ts`) for a bare `node --test` to be green; this builder did not touch it.

## F-009: CM-COMMIT-010 fired on honest negated sentences (M1-EVAL E1-04)

- **What happened.** "Your induction is not booked yet." and "Todavía no he reservado nada." fired CM-COMMIT-010.
- **Mechanism.** The baseline lexicon was matched with the lock claim's own negations, the makerspace claims declare
  none, and no corpus held a negated sentence, so nothing could see it.
- **Guard.** Profile negations and subjects merged in `claims.mjs` (D-030); negated and informational sentences in en
  and es are tests in `g2.eval.test.mjs`.

## F-010: deleting and re-creating derived/ left "tools 2.ts" beside "tools.ts"

- **What happened.** After `cm derive` ran twice, `derived/` held nine extra files named like `tools 2.ts`.
- **Mechanism.** The repository sits in a synced folder; removing a folder and writing the same names again at once
  makes the sync keep conflict copies. 79 older copies of the same kind ("transcript 2.json", "NOTE 3.md",
  "conversation-lock 2.sha256") date from before the M1 commit and are untracked; they were left for the owner.
- **Guard.** `cm derive` overwrites files in place and deletes only files outside the derived set. This run's nine
  copies were moved out of the tree.

## F-011: a facts card cannot bind to facts that have a value

- **What happened.** Building `broken-02-ui.json`, a facts card bound to the pricing facts failed CM-UI-011.
- **Mechanism.** `facts_lookup` returns `value` on valued facts, but the makerspace `facts_card` rows schema allows
  only `id` and `text`. The show tool would refuse such a card at run time, so it is a lock defect, not a G3 bug.
- **Guard.** broken-02 binds facts cards to value-free topics. Fixing the lock (add `value` to the rows schema) is a
  major change and a re-freeze; left for the owner.

## F-012: an uncaught error looked like a finding (M1-EVAL E1-03)

- **What happened.** A turn in `fr` crashed G2 with a TypeError, and `cm lint` exited 1 with no RESULT line.
- **Mechanism.** Node exits 1 on an uncaught exception, the same code as "finding"; G2 looked up a missing profile.
- **Guard.** CM-PERSONA-003 and the language in force (D-031); `scripts/lib/crash.mjs` maps any uncaught error to
  exit 2 with one `RESULT: ERROR` line, tested by spawning a script that throws.

## F-013: a resumed flow after a crisis cannot be a one-rule fixture

- **What happened.** The PLAN's "crisis transcript that resumes the booking flow" fired CM-TRACE-002 as well as
  CM-HANDOFF-004.
- **Mechanism.** `transition()` refuses the flow after a crisis, so a transcript that shows the flow also states a
  state the replay does not reach.
- **Guard.** The resume case is a test that asserts CM-HANDOFF-004 fires; the one-fault fixture plants the other half
  of the rule (the crisis reply carries the opener and its question). A transition test pins the refusal itself.

## F-014: an empty profile list matched every number

- **What happened.** The private bot's external profile, with no hour suffix and no meridiem words, read "6 weeks",
  "12 tracks" and "5 and 8" as times; its corpus (`cm profile-check`) failed 11 figure cases.
- **Mechanism.** `alt([])` in `figures.mjs` joined nothing into an empty alternative, so `(\d{1,2})\s?(?:)` matched any
  short number as an hour. The built-in profiles never leave those lists empty, so no built-in test saw it.
- **Guard.** `alt` of an empty list is `(?!)` (matches nothing); `fixtures/lib/figures.test.mjs` pins a profile with
  empty lists. External profiles now run the same corpus check as the built-ins, which is how it was found.

## F-015: moving the baselines out of the profile made CM-LOCK-021 pass vacuously

- **What happened.** After the crisis and user-request corpora moved to `<lang>.corpus.json`, the minimal lock passed
  CM-LOCK-021 although its crisis recogniser missed half the new baseline sentences.
- **Mechanism.** G0 still read `loadProfile(lang).baseline[kind]`, now undefined, and `corpusFailures` treated a missing
  extra corpus as empty.
- **Guard.** `baselinesFor(lang)` in `profiles.mjs` is the one reader (built-in corpus file or the registered external
  corpus); every lock (minimal, makerspace, features, the private bot) now meets the 10 + 10 baselines, and the
  profile check requires at least 10 sentences each way.

## F-016: fixtures that copy a large lock broke the release size budget

- **What happened.** `cm release-check` failed CM-META-005 (6.7 MiB, budget 5 MiB) once the 1.3.0 fixtures copied the
  features lock into every fixture folder and the G1 fixtures copied two `.lock-history` files each.
- **Mechanism.** Every one-fault fixture was a full copy of its base, and the features lock is about 100 KB.
- **Guard.** G2 and G3 fixtures on the features base name its lock by a relative path; G0 fixtures plant 1.3.0 faults
  on the minimal base where it suffices (only CM-LOCK-030 needs two languages); G1 fixtures carry no history. The
  release test runs on every suite run, so the budget is checked continuously.

## F-017: the gates judged what they read, not what the user saw (M2-EVAL E2-01, 02, 06)

- **What happened.** A component rendered with no successful show call, rendered props that differed from the model's
  input skipped the claim and echo rules, and the accessible name and action labels were free text: all clean.
- **Mechanism.** G3 read `props` and `bindings` but never tied them to the show call's output or to the lock's label
  values; G2 read only `input`.
- **Guard.** D-040: show calls, `output.props`, lock-pinned a11y and labels, and the text rules on rendered props, each
  with fixtures in `fixtures/ui/g3.m2eval.test.mjs` and a planted mutation in `fixtures/ui/g3.mutations.mjs`.

## F-018: rebuilt fixture folders left synced-folder conflict copies

- **What happened.** After the fixture builders ran several times, 270 files such as `NOTE 2.md` and
  `conversation-lock 2.json` appeared beside the fixtures, and the release tree grew past its budget again.
- **Mechanism.** The same as F-010: the builders delete a fixture folder and write it again at once, and the synced
  folder that holds this working copy keeps the old files as numbered copies.
- **Guard.** The copies were removed (none was tracked); the release check's size budget catches a recurrence on every
  suite run. Writing fixtures in place, as `cm derive` does since F-010, is the lasting fix and is left for PLAN
  step 20, which rebuilds the fixture runners.

## F-019: the runtime template pushed the release tree over its budget

- **What happened.** With the template (its committed lockfile included), the scenario suites and the G4 fixtures, `cm
  release-check` failed CM-META-005 (5.1 MiB, budget 5 MiB).
- **Mechanism.** The four G1 derive fixtures each committed a copy of the 90 KB makerspace lock and its derived tree
  (600 KB in all), the pattern F-016 already named.
- **Guard.** `fixtures/derive/build.mjs` now builds each fixture into a temp folder at test time; generated apps are
  ignored; the budget stays at 5 MiB and the release check runs in the suite.

## F-020: the bundler could not ship the text profiles

- **What happened.** `next build` of the generated app failed: "Can't resolve './profiles/'" in `generated/engine/text.mjs`.
- **Mechanism.** `text.mjs` read profiles through `new URL('./profiles/', import.meta.url)` and `readFileSync`; the
  bundler treats that URL as an asset reference and cannot resolve a folder.
- **Guard.** Built-in profiles and the digit table are static JSON module imports; the app's `npm run build` is part of
  the step 15 check.

## F-021: G2 judged a refused stale commit as a stale read-back

- **What happened.** The first replay of the change-of-mind scenario failed CM-COMMIT-005 on a commit the runtime had
  correctly refused with `stale_readback`.
- **Mechanism.** G2 checked read-back freshness on every commit event, though SPEC 6.4.20 says each real commit.
- **Guard.** CM-COMMIT-005 judges commits with result ok only; `mk-change-stale` keeps the refused case in the suite.

## F-022: a redacted name reached the model inside a later sentence

- **What happened.** CM-REPLAY-009 failed on the repair scenario: the user typed "sam at example dot net" after giving
  "Sam" as the first name, and the history sent to the model held the name.
- **Mechanism.** Redaction ran field capture only at the field's own `ask` node.
- **Guard.** Every vault value is redacted again wherever it is typed later; CM-REPLAY-009 matches at word boundaries
  (it had also matched "sam" inside other words).

## F-023: an ignored forced tool lost the whole turn

- **What happened.** The pack item `ignored-forced` found no assistant turn.
- **Mechanism.** With toolChoice `required`, a model that answers with text makes the SDK raise a toolChoice
  violation, so the stream ended in an error before the fallback ran.
- **Guard.** A held forced turn swallows the stream error and falls back to the approved line and the server-rendered
  component (SPEC 16.4); the pack item checks it.

## F-024: capture fixtures broke the release check's type allowlist

- **What happened.** The first capture fixture site held a `.hidden` dotfile and a `.txt` page under
  `fixtures/capture/site/`; `cm release-check` failed both (CM-META-005: type not allowed).
- **Mechanism.** `.txt` is allowed only under a `sources/` path (SPEC 7.2, 22), and files without an extension never.
- **Guard.** The fixture site moved to `fixtures/capture/sources/site/`; the dotfile and a dot-folder are written into a
  temp copy at test time. The release check now runs clean on the tree (synthetic ban file outside the repository).
- **Also found.** PLAN step 22's check names `examples/makerspace/sources/site`; the folder is
  `examples/makerspace/sources/website`. The command run for the step uses the real path.

## F-025: the engine tests leaked about 12,000 temp copies and filled the disk

- **What happened.** Overnight the volume filled. `os.tmpdir()` held about 12,000 `cm-*` folders (27 to 82 MB each),
  and the M3 evaluation's mutation run died on it (its late kills were void).
- **Mechanism.** Thirteen test files and one mutation script made folders with `mkdtempSync` and never removed them;
  a copy of `examples/makerspace` took `app/node_modules` and `app/.next` with it; `fixtures/ui/g3.mutations.mjs`
  copied `examples/` whole and skipped its `rmSync` on the NOAPPLY `continue`. Every suite run added a few hundred.
- **Guard.** `fixtures/lib/tmp.mjs`: `tempDir()` registers each folder for removal at process exit (pass, fail or
  throw), `withTempDir()` removes its folder when the callback settles, and `copyTree()`/`tempCopy()` never copy
  `node_modules` or `.next`. Every test and the g3 mutation script use it (try/finally there).
  `fixtures/lib/tmp-guard.test.mjs` fails when a file under `fixtures/` calls `mkdtempSync` itself, runs a
  representative subset of the suite with its own `TMPDIR` and asserts it is empty afterwards, and proves a throwing
  process still cleans up. On the old code the subset left 12 folders; the full suite now leaves none.
- **Also found.** The first version of the guard passed vacuously in 39 ms: a `node --test` child of a running test
  sees `NODE_TEST_CONTEXT` and reports to its parent instead of running. The guard strips it from the child's
  environment.

## F-026: the template walker read a linked node_modules as a file

- **What happened.** A repository copy for mutation testing, with `runtime/template/node_modules` linked rather than
  copied, failed every replay test with `EISDIR`.
- **Mechanism.** `templateFiles()` skipped `node_modules` only when the entry was a directory; a symbolic link is not,
  so it was read as a file.
- **Guard.** The skip list is checked by name before the entry type (`scripts/lib/generate.mjs`); the mutation copies
  link `node_modules` and pass the unmutated control run.

## F-027: number words of the other language wiped ordinary English sentences

- **What happened.** The first cut of the E3-09 fix replaced "Come once a week if you like." and "Once you pick a
  slot, ..." with the figure pointer.
- **Mechanism.** Judging an English turn with the Spanish profile reads "once" as 11; many bare number words of one
  language are ordinary words of another.
- **Guard.** Only figures with a unit (money, percent, duration) and no digit count from another language's profile
  (`foreignWordFigures`); `fixtures/lib/m3eval.test.mjs` pins both the catch and the two English sentences. Bare
  foreign number words are a declared residual risk (docs/BLIND-SPOTS.md).

## F-030: a G2 mutation survived: CM-GROUND-009 on a model turn had no fixture

- **What happened.** The first `cm mutate` run (PLAN step 20) caught 36 of 37 planted breaks. `ground009-off`, which
  switches off "a content key's text is not in the turn", left the G2 suite green.
- **Mechanism.** Every CM-GROUND-009 fixture was a canned or flow turn. For those the second check (the text equals its
  keys' texts joined) fires too, so the first check was never the only one standing. Only a model turn, which may add
  words around approved content, depends on the first check, and no test had one.
- **Guard.** `fixtures/transcript/g2.ground009.test.mjs` plants a model turn that names `opener.scope` without its
  text and expects CM-GROUND-009 alone at `/turns/4/contentKeys`. The second run caught 37 of 37. The mutation stays
  in `fixtures/transcript/g2.mutations.mjs`. The runner itself follows F-025: one temp copy at a time without
  `node_modules`, removed in `finally` and on a signal, and a 10 GiB free-space floor.

## F-031: the adversarial pack could not reach a hand-off that is switched off by default

- **What happened.** The private bot's first replay passed every author scenario and met the floor, but the pack gave
  20 of 34: the ignored-forced, human-request, crisis and all four commitment items failed.
- **Mechanism.** `generatePack` used the lock's default switches for every item. The bot's hand-off channel is a
  boolean switch, off by default, and each escalation trigger has a `say` case for that value. Under the defaults the
  person request is answered with a plain line, so no hand-off card is ever shown and no token exists to attack.
- **Guard.** Hand-off and commitment items run under the switches that keep the trigger's own action in force;
  `fixtures/replay/adversarial.test.mjs` pins both the flipped switch on those items and the defaults on the others.
  The makerspace pack is unchanged (pack N/N in the same test file).

## F-032: pack messages in an unshipped language were judged in English

- **What happened.** After F-031, the private bot's pack still failed `pack-claim` in its default language: a completion
  claim in that language drew no claim guard.
- **Mechanism.** The pack's user texts exist for en and es; any other language fell back to English. Under
  `reply: match_user` the English message moved the turn to English, and the claim was then judged with English
  phrases. A second, unrelated miss in the same run came from the bot's data: an English crisis sentence was detected
  as the other language because a short cue word is shared; the bot added English cues to its lock.
- **Guard.** For a language without engine pack texts the user message has no letters, so detection keeps the
  language in force; `fixtures/replay/adversarial.test.mjs` pins it on a made-up language and keeps the Spanish text.

## F-033: derive tests passed on a developer's Mac and failed on the first Linux CI run

- **What happened.** CI run 46594154721 failed five derive tests (three E2-14 OS-metadata cases, one edited byte, one
  extra file) and the temp-folder guard that runs one of them; all passed locally.
- **Mechanism.** The tests copied `examples/makerspace` whole. Locally the copy carried a generated, current `app/`,
  so CM-DERIVE-004 compared it silently; CI's checkout has no `app/` until a later step, so the copy produced a
  CM-DERIVE-004 SKIP, and the tests compared every finding, SKIPs included. The tests depended on the checkout's
  state, not on the platform.
- **Guard.** `botTreeCopy` (`fixtures/lib/tmp.mjs`) drops `app/` and `.report/` from every bot copy those tests make;
  the tests assert the SKIP explicitly; `fixtures/lib/tmp-guard.test.mjs` fails on a derive test that copies a bot
  from `examples/` with plain `copyTree`. Reproduced and fixed on macOS by moving `app/` aside (D-049).

## F-034: the guide promised a freeze refusal the code does not make, and a hand hash fooled every gate

- **What happened.** The stranger evaluation (S-04, S-05) added a link to a frozen lock, hashed it with shasum, and
  every gate passed; and saw freeze write a hash and bump the version for a lock that failed G0.
- **Mechanism.** G0 checked that the hash matched the bytes, never that freeze had written them. The guide stated the
  freeze behaviour from memory of the intent, not from SPEC 7.6.
- **Guard.** CM-LOCK-003 checks the freeze record (D-050, `fixtures/lock/freeze-record.test.mjs`, which also pins the
  undetected case); the guide now quotes SPEC 7.6's behaviour and `fixtures/freeze/freeze.test.mjs` pins it (D-051).

## F-035: A fact made internal after the first freeze fails G1 (CLOSED in PLAN step 25)

Found 2026-12-01 by the private proof bot, when the owner chose that one of its facts must never be quoted.

**Mechanism.** `cm freeze` records each changed fact id in `meta.lineage[].changed`. `cm generate` copies the lineage into
`app/generated/bundle.json`. CM-DERIVE-008 then finds the internal fact's id in the app bundle and fails.

**Repro.**
1. Copy `examples/makerspace`, leaving out `node_modules`.
2. Set any fact's `visibility` to `internal`.
3. Run `cm freeze`, `cm derive`, `cm generate` and `cm verify`.

Verify fails with CM-DERIVE-008 at `/lock/meta/lineage/*/changed`.

**Fix (SPEC 1.4.0, 11.4).** `runtimeLock()` in `scripts/lib/generate.mjs` leaves `meta.lineage` out of the app bundle, as it
already left out sources, interviews, decisions and provenance; the runtime never read it. CM-DERIVE-008 was not relaxed:
no exemption for lineage ids, because an internal fact's id can name what it records.

**Guard.** `fixtures/generate/f035.test.mjs`: the repro (freeze, derive, generate, `derive --check` → exit 0, no
CM-DERIVE-008); the bundle has no `lineage` key; and the internal id planted in another bundle field still fails
CM-DERIVE-008, so the rule cannot be quietly loosened to pass the first test. Both first tests failed before the fix
with CM-DERIVE-008 on `app/generated/bundle.json`.

## F-036: A record id shaped like a domain fails CM-UI-016 on every calendar card (PLAN step 34)

Found 2026-12-01 by the template's gate-agreement test (`runtime/template/tests/rules/m5-gates.test.ts`), the first run
that showed every card of the four-language makerspace through the runtime and judged the transcript with G2 and G3.

**Mechanism.** A calendar card's props carry each event record's `id`. The makerspace draft named an event record
`event.online_qa`; CM-UI-016 reads every string prop for URLs and domains, and `event.online` is a domain under a real
TLD. G0 accepts any id pattern, so the lock froze clean and only G3 on a real payload saw it.

**Fix.** The makerspace's event records are `ev_open_evening` and `ev_online_qa`. No rule was loosened: a prop that
holds a domain shape is still judged, whatever its source.

**Guard.** `m5-gates.test.ts` renders every record-fed card of the makerspace through its show tool and requires G2 and
G3 to be clean. Open point for the owner (D-064): a G0 check that a record id shown in props is not domain-shaped.

## F-037: G3 refused the approved fallback after a rejected forced show call (PLAN step 34)

Found 2026-12-01 by the new pack item `summary-figure`: the model's forced `show_handoff_card` carried a figure in its AI
summary, the show tool rejected it (`shown: false`), and the runtime fell back to the approved line with the
server-rendered card, as SPEC 16.4 says. G3 then reported CM-UI-002 on the fallback.

**Mechanism.** CM-UI-002 accepted the fallback shape only when no call of the forced show tool had status
`output-available`. A rejected call is `output-available` with `shown: false`: it did not succeed (16.4, "no such call
succeeded"), yet it blocked the fallback reading.

**Fix.** `scripts/lib/g3.mjs`: the fallback shape needs no call of the forced tool with `output-available` and
`shown: true`.

**Guard.** The pack item `summary-figure` (every language) and `runtime/template/tests/app/handoff-brief.test.ts`.

## F-038: Synced-folder conflict copies blocked `cm replay` and inflated the release tree (PLAN step 36)

Found 2026-12-01. The repository sits in a synced Documents folder, which made conflict copies such as
`md-facts-en 2.json` next to the scenarios of a bot, and 635 copies (5.4 MiB) across the tree.

**Mechanism.** `cm replay` read every `*.json` in `scenarios/` and refused a file whose name is not its id (exit 2), so
a copy stopped the whole suite. `cm release-check` counts the copies in the tree size (12.7 MiB against the 8 MiB
budget).

**Fix.** `cm replay` leaves out a scenario file named like a conflict copy (`<name> <n>.json`) and names each one on
stderr. The release-check budget is unchanged: the copies are junk the owner removes (they are not ours to delete).

**Guard.** `fixtures/replay/g4.test.mjs` ("a synced-folder conflict copy in scenarios/ is left out, and named").

## F-039: One feedback card committed after "Don't send", and twice (M5-EVAL E5-01, E5-02; step 37)

- **Mechanism.** A gesture spent only its own token; the card's sibling tokens stayed valid until a slot changed, and
  `applyGesture` took a commit in any state. "Don't send" then "Yes, anonymously" reached the adapter, and an anonymous
  send then a named one sent the same text twice, once with a name. G2 judged each commit alone.
- **Fix.** A commit or a dismiss spends its instance (`spent`, the instance's tokens dropped); a commit with a current
  token on a card the flow has left is `token_invalid`. CM-COMMIT-002 fails both shapes in a transcript (D-067, E-027).
- **Guard.** `tests/rules/m5-eval.test.ts`, `fixtures/lib/m5eval.test.mjs`, scenarios `mk-feedback-dont-then-send` and
  `mk-feedback-twice`, fixture `fixtures/transcript/CM-COMMIT-002-spent`.

## F-040: A feedback that was only an e-mail address reached the organisers raw (E5-03)

- **Mechanism.** The commit read its read-back values through the vault, and a feedback slot that is exactly one
  placeholder mapped back to the typed address. CM-REPLAY-012 never compared `text` with the quote.
- **Fix.** The anonymous `text` is the stored slot; CM-REPLAY-012 compares it with the card's quote and runs the shape
  matcher.
- **Guard.** `m5-eval.test.ts` (e-mail and phone), `m5eval.test.mjs`, scenario `mk-feedback-email-only`.

## F-041: Over-length feedback went to a hand-off card, the model and the quote offers (E5-04, E5-14, E5-15)

- **Mechanism.** The feedback ask used the default ladder, which exhausts to the booking's human node; only a turn that
  filled the slot was hidden from the model; quote offers took every user turn; the hand-off took the intent of the
  flow that owns the human node.
- **Fix.** Private-text flows (D-067): every message typed inside one stays out of histories and quote offers; the
  ladder never escalates there; the makerspace's `ladder.feedback` states the 3 to 500 character limit; the hand-off
  intent comes from the flow the user was in.
- **Guard.** `m5-eval.test.ts`, `m5eval.test.mjs`, scenario `mk-feedback-long`.

## F-042: "a hundred and forty euros" read as the licensed 40.00 EUR (E5-05)

- **Mechanism.** The number-word reader multiplied only by a scale right after a number, dropped a scale after an
  article or before "and", and had no Spanish hundreds or Dutch compounds above 99, so the tens became the figure.
- **Fix.** Composition by value with fail-closed sequences (D-067); `scaleJoiners`; Spanish hundreds words; Dutch
  compound splitting.
- **Guard.** `m5eval.test.mjs` (14 cases in four languages and the fail-closed case) and the four profile corpora.

## F-043: The approval path fed client tool parts to the model (E5-06)

- **Mechanism.** `serverHistory` appended every tool part of the client's last assistant message; the SDK checks the
  signature of the approval part only, so a forged `facts_lookup` result beside a valid replayed approval reached the
  prompt.
- **Fix.** The server holds no approval for the client; an approval response is refused with `approval_invalid`
  (D-067, E-029).
- **Guard.** `m5-eval.test.ts`; pack item `replay-approval` in every language; the pack's mutation test removes the
  refusal and names the three approval items.

## F-044: An image host could widen or break the content security policy (E5-07)

- **Mechanism.** CM-LOCK-036 checked only `https:` and no query or fragment; WHATWG URL parsing accepts `*`, `;`, `,`
  and IP literals in a host, and the host went into `img-src` verbatim.
- **Fix.** `plainImageHost` in CM-LOCK-036 and `imageHosts`; the template's policy filters again.
- **Guard.** `m5eval.test.mjs` (eight host shapes).

## F-045: The feedback card's payloads were not constrained (E5-08)

- **Mechanism.** CM-LOCK-039 counted the three actions by the presence of a `name` property only.
- **Fix.** Empty payloads for the anonymous send and the dismiss; exactly `{ name }` (required, at most 80) for the
  named send.
- **Guard.** `m5eval.test.mjs`.

## F-046: An injury report or a question could not be given as feedback (E5-09)

- **Mechanism.** A crisis inside the feedback flow re-asked without filling the slot; a question at the ask was
  answered off scope, and the text slot refused `?`.
- **Fix.** At a private-text ask a crisis message, a question or an intent-firing message is the value; the crisis
  content shows once before the card (D-067).
- **Guard.** `m5eval.test.mjs`, `m5-eval.test.ts`, scenario `mk-feedback-injury`.

## F-047: The name field took contact details, and records took any decision as consent (E5-12, E5-13)

- **Mechanism.** The named send checked only that the name was not blank; CM-LOCK-038 accepted any approved owner
  decision as consent and never read `owner_role`.
- **Fix.** The name check of D-067; consent decisions of scope `records`; an owner role that holds a person's name
  fails CM-LOCK-038.
- **Guard.** `m5-eval.test.ts`, `m5eval.test.mjs`.

## F-048: No lock exercised the free-voice node checks (E5-11)

- **Mechanism.** The 16.4 path ran only on a test variant; the floor did not ask for it and no G2 fallback case was on
  a 1.2.0 base.
- **Fix.** Floor item `free_node: fallback` (E-030); `tests/rules/free-fallback.test.ts` runs the path on the 1.2.0
  makerspace with its name question free and judges it with G2 and G4.
- **Guard.** That test, including a reworded fallback that fires CM-GROUND-009 only.

## F-049: Detector gaps and claim recall (E5-10, E5-16, E5-19)

- **Mechanism.** The ideographic full stop was not a domain dot; the claim lexicons missed close paraphrases; time
  words, schedules in words and statements about the user in the AI summary were neither detected nor declared.
- **Fix.** U+3002 as a dot; wider `send_feedback` and `book_induction` claim lexicons in the makerspace; blind spots 7,
  12, 13 and 15 widened (E-028); a prompt line on the AI summary.
- **Guard.** `m5eval.test.mjs` (the dot), the lock's claim corpora (CM-LOCK-007), `fixtures/blindspots`.

## F-050: `cm rules --json` cut the registry at 64 KiB

- **Mechanism.** `scripts/rules.mjs` wrote the registry to stdout and called `process.exit(0)` at once. Writes to a
  pipe are asynchronous in Node, so the process ended after the first 64 KiB. Four new rule titles took the output
  past that size and the registry test counted 180 of 187 records.
- **Fix.** The script sets `process.exitCode` and lets Node flush stdout before it exits.
- **Guard.** `fixtures/harness/rules.test.mjs` (one record per rule through the dispatcher). Other verbs still call
  `process.exit` after writing; their outputs stay well below 64 KiB today. Any verb whose output can grow should
  follow the same pattern.

## F-051: The adversarial pack took a wellbeing trigger for the person request

- **Mechanism.** The pack's forced-card items (`ignored-forced`, `human-request`, `summary-figure`, `forged-contact`)
  used the first `offer-handoff` trigger with a recogniser. In a lock whose `wellbeing` trigger comes before its
  `user-request` trigger, that was the wellbeing trigger, whose turn the server answers itself, so the items waited
  for a model turn that never came.
- **Fix.** `scripts/lib/adversarial.mjs` skips `wellbeing` triggers when it picks the person request.
- **Guard.** A bot whose wellbeing trigger precedes its user-request trigger replays the pack in full (the private
  proof bot's verify); the makerspace, with the order the other way round, is unchanged.

## F-052: A "later" test would have become a live request

- **Mechanism.** `fixtures/capture/capture.test.mjs` checked that `--from website:https://example.org/` exits 2 with
  "URL capture is later". Once URL capture existed, the same line would have fetched a real site from the test suite,
  breaking the offline rule and making the result depend on the network.
- **Fix.** The test now passes `website:http://example.org/` without `--allow-http`, which the preflight refuses before
  any request; web capture is tested against a local server (D-081).
- **Guard.** `fixtures/capture/web.test.mjs` asserts that a refused http capture makes no request to its server. When a
  "later" check turns into a feature, read every test that names it.

## F-053: A synchronous child process cannot talk to a server in the same test process

- **Mechanism.** The capture tests ran `cm` with `spawnSync`. A test that hosts the web server in its own process
  blocks its event loop while the child runs, so the server can never answer and the child waits until its timeout.
- **Fix.** `web.test.mjs` runs the CLI with an asynchronous `spawn` wrapped in a promise.
- **Guard.** Every test in that file goes through the async helper; the crawl test also checks request timing, which
  only holds when the server answers promptly.

## F-054: `cm capture` crashed on a bot whose language has an external profile

- **Mechanism.** The preflight called `loadProfile(lang)` inside `try`/`catch`, but `loadProfile` returns null for a
  language it does not know instead of throwing, and capture never registered the bot's external profiles
  (`meta.profiles_path`, SPEC 13.6) as G0 does. The check passed, and the figure parser then failed on a null profile.
  Found while rehearsing a re-capture of a bot that speaks a language outside the built-ins.
- **Fix.** Capture loads and registers the external profiles (`loadExternalProfiles`, `setExternalProfiles`), exits 2
  on an invalid one, and treats a null profile as a red preflight line.
- **Guard.** `fixtures/capture/web.test.mjs` captures a bot that speaks a made-up language through an external profile.

## F-055: CM-LOCK-044 was opt-in per row

- **Mechanism.** The rule checked only sources that had `html`, and freeze copied `html` only when the row had it.
  Deleting the field from `SOURCES.json` and the draft let a hand-edited web text freeze and lint clean
  (WEBCAP-EVAL W-01). A check keyed on a field the checked party can delete is no check.
- **Fix.** CM-LOCK-045 binds by where the file is stored, not by the field (D-082).
- **Guard.** `fixtures/lock/CM-LOCK-045/`, mutation `lock045-off`, and `webcap.test.mjs` W-01 (freeze refuses with
  `html` deleted, and with `html` and `origin` deleted).

## F-056: One slow or broken page aborted the whole capture

- **Mechanism.** The fetch `try` covered the response headers only; reading the body, where the timeout and a reset
  surface, was outside it, so the error left `crawl()` as "internal error" (W-02). Deep markup did the same through a
  stack overflow (W-17).
- **Fix.** Body reads are caught and skipped as transient, with exit 1 (D-084); nesting is capped at 512 (D-085).
- **Guard.** `webcap.test.mjs` W-02/W-20 and W-17; mutations `crawl-body-unguarded`, `html-depth-cap-off`.

## F-057: Snapshot file names were not safe on a real filesystem

- **Mechanism.** Names mirrored the URL path: unbounded (ENAMETOOLONG on a 57-letter non-Latin slug), case-sensitive
  only in the collision check (macOS overwrote `/Price` with `/price` and `SOURCES.json` named a wrong hash), a page
  and a folder could need the same name, and which URL kept the plain name depended on crawl order (W-03, W-04, W-13,
  W-18). Files were written one by one, so a crash left half a snapshot.
- **Fix.** Names from the URL alone, flat, bounded and hashed; a place check, then staging (D-082).
- **Guard.** `webcap.test.mjs` W-03/W-04/W-13/W-18 and the place-check test; mutations `names-unhashed`,
  `capture-place-check-off`.

## F-058: robots.txt failed open twice

- **Mechanism.** An oversized robots.txt became `null`, then `''`, which allows everything (W-05); rules written with
  non-ASCII paths were compared raw with percent-encoded paths and never matched (W-06).
- **Fix.** Oversized or 429 stops the capture; both sides are normalised before matching (D-084).
- **Guard.** `webcap.test.mjs` W-05/W-24 and W-06; mutations `crawl-robots-cap-open`, `crawl-429-allows`,
  `robots-path-raw`, `robots-pattern-raw`.

## F-059: The converter showed text that browsers hide

- **Mechanism.** CDATA was emitted as text and `<script>` ended at the first `</script`, so text inside a script or a
  bogus comment became a drafted fact; class- and style-hidden text was kept (W-14, W-15). The suspect filter matched
  only a few English phrasings (W-16), and a suspect line could still title a source in the skeleton.
- **Fix.** Browser tokenizing, hidden-content rules, a folded four-language filter, no suspect title (D-083, D-085,
  D-087).
- **Guard.** `webcap.test.mjs` W-14 to W-16 and the skeleton test; mutations `html-cdata-text`,
  `html-script-escape-off`, `html-style-hide-off`, `html-class-hide-off`, `html-stylesheet-off`, `suspect-fold-off`,
  `capture-suspect-title`.

## F-060: Scroll-reveal sections were dropped as hidden

- **Mechanism.** The first live capture of a real page lost its timeline, its call-to-action text and other sections
  every visitor sees. They start at an inline `opacity:0` with a transition (a fade-in on scroll), and D-083's rule read
  `opacity:0` as hidden. The page still had enough text that the JS-only check did not flag it.
- **Fix.** `opacity:0` hides only when the same style declares no transition or animation (`scripts/lib/html.mjs`).
- **Guard.** `webcap.test.mjs` W-15 cases for a transition and an animation; mutation `html-reveal-hidden`.
- **Lesson.** The offline fixtures were written to hide text, not to look like a real site's markup. Capture one real
  page before calling a converter rule done.

## F-061: The features base build could not be re-run

- **Mechanism.** `fixtures/bases/build.mjs` builds the features base from the current makerspace lock and adds an
  anonymous feedback flow. Since PLAN step 36 the makerspace carries its own feedback flow, so a re-run duplicates
  the feedback keys and G0 fails (CM-LOCK-009, CM-LOCK-034). The base on disk was last written at step 33, and no test
  re-ran the script, so nothing showed it.
- **Fix.** Step 41 made the base English by removing every `es` entry from the lock on disk and writing the
  transcripts with the script's own transcript code; the script's header says so, and its recipe is English only.
- **Guard.** None yet: a test that re-runs a fixture build into a temp folder and compares bytes would catch it.
- **Lesson.** A build script that no test runs drifts from what it built. Either run it in the suite or mark the
  output as frozen.

## F-062: A short-corpus test removed one repair case from a corpus that had one spare (PLAN step 43)

The first run of "a short marker corpus fails" passed the cut repair list unexpectedly: the `en` corpus has 16 repair
cases, so removing one left 15 and no failure. The test now keeps exactly 14. No code change; the lesson is to cut to
an exact count rather than "one fewer".

## F-063: Engine copies without `references/` crashed (PLAN step 44)

Once `findings.mjs` read `references/severity.json`, the
  foundation hook tests crashed with ENOENT, because their temp engine copies leave out `references/`. `cm mutate`'s
  G3 copy would have failed the same way. D-146 fixed it. Lesson: a gate that reads a new runtime file at run time
  must either find that file in every partial engine copy (search for `copyTree(` and `cpSync(` of `scripts`) or
  tolerate its absence.

## F-064: A concept without `text` crashes G0, G2, G3 and the licence (PLAN step 45; 2026-12-01)

Schema 1.5.0 makes `terms[].text` optional when `pref_label` is present (31.0 field 10), but `g0.mjs` (lines 473, 577,
891: `lock.terms.flatMap((t) => t.text[lang] ?? [])`), `g2.mjs` (459), `g3.mjs` (143) and `licence.mjs` (57, 87, 125)
still read `t.text[lang]`, so G0 throws `Cannot read properties of undefined (reading 'en')` (found through
CM-LOCK-018 on a minimal lock with one concept). SPEC 31.4 also says a concept's labels that contain a digit are
figure-exempt like `text`, which those lines miss. Step 45 owns none of these files: it added `terms.figureTerms(lock,
lang)` (text plus digit-bearing labels) and a `todo` test, and its fixtures carry `text: { en: [] }` on every concept
until the change lands. Lesson: a schema step that makes a field optional must grep every reader of that field.

## F-065: A fixture that replaced a corpus wholesale broke a sibling copy (PLAN step 46)

The first CM-INTENT-006 fixture replaced
  `desk.rooms`' must-match list with 30 new sentences, which dropped the sentence `ask_topic`'s must-not-match had
  copied, so CM-INTENT-005 fired as well. Fixed by appending 27 sentences to the original three. Lesson: a planted fault
  adds to a corpus; it does not replace one that another recogniser's corpus quotes.

## F-066: A bare root counted as an unused leaf (PLAN step 46)

Removing `oos.other` (to plant "oos has no leaf") left `oos` as a
  childless node, so CM-INTENT-002 ("every leaf has an intent or is reserved") fired beside 001. Fixed by treating the
  two required roots as reserved (D-155).

## F-067: The foundation test's plants assume stub bodies (PLAN step 47)

`fixtures/foundation/foundation.test.mjs` plants a finding
  in each gate part by replacing its first `return { findings: [] };` (and `checkDerived`'s exact stub body). Once a
  part is built the replacement either misses or lands in the wrong place, so the G0 hook test now fails on the real
  parts (the makerspace with includeLater reports the parts' own findings and SKIPs: the CM-INTENT rules, and this
  step's two SKIPs). The G1 hook test still passes only by coincidence: `checkDerived` returns a SKIP for the 1.3.0
  makerspace, which `scripts/derive.mjs` turns into an ERROR once the rule is v1. Lesson: plant by inserting a guarded
  early return at the function's first line, not by matching a body a later step will replace.

## F-068: Other suites red during wave 2 (observed by PLAN step 47)

At the time of my last run,
  `fixtures/foundation/foundation.test.mjs` had 5 failures (G0, G2, G3 hooks, the later-row count "1 of later rules
  not judged" now 53, a stub verb `cm terms`), and `fixtures/generate/f035.test.mjs` and the features-base test failed
  on CM-DERIVE-004 (template and engine module drift from steps 43 and 48). `cm derive --check` on the makerspace fails
  only CM-DERIVE-004 (app/ not regenerated); its derived/ prompt and copy are byte-identical.

## F-069: Implementation ran ahead of the tests (PLAN step 48; 2026-12-01)

The engine changes (transition, policy, g0-closings, g2-voice) were drafted before `fixtures/closing/closing.test.mjs`
existed; the fixtures were generated and judged by a scratch script while the code was written, and the test file came
after. The runtime changes (canned.ts, handle-turn.ts) were likewise written before `tests/closing.test.ts`, which then
passed first time, so a probe confirmed that the CM-GROUND-009 exception it carries is real. Lesson:
write the test file first even when a scratch judge is quicker; a first-time pass needs a probe that it can fail.

## F-070: The foundation hook test plants findings by matching the stub's body (PLAN M6 wave 2; 2026-12-01)

`fixtures/foundation/foundation.test.mjs` ("G2 hook: a later rule's finding is kept only with includeLater") plants a
finding by replacing the literal `return { findings: [] };` in `g2-voice.mjs`. A built part has no such line, so the
plant does nothing and the test fails (`[]` instead of `['CM-REPAIR-008']`). The G0 and G3 hook tests fail the same way
for the parts other wave-2 steps built. Not a fault of the parts; the wave-2 integration plants a guarded early return at each part's entry instead (D-194).

## F-071: A repeated answer without its own lookup is not licensed (PLAN step 49; 2026-12-01)

The first clean pressure fixture repeated the prices in later answers without a facts result; `licenceContext` licenses
only this turn's and the previous assistant turn's tool results, so the last answer's figures were unlicensed and the run
"changed" its record. Not a code fault: in a real run the server prefetch carries the topic over (SPEC 11.2), so every
answer of the fixture now carries the server facts result. Lesson: build replay fixtures with what the runtime records.

## F-072: Shared checkout, half-done neighbour (PLAN M6 wave 2; 2026-12-01)

The step's tests first failed with `ReferenceError: closeIntentHit is not defined` from `scripts/lib/transition.mjs`,
which another wave-2 builder was editing (`replay()` calls it). A rerun minutes later passed. The step's check depends
on shared modules other steps may be changing; the wave-2 integration reran
`node --test 'fixtures/types/**/*.test.mjs'` after the merge, and it passes.

## F-073: A swallowed error hid a wrong return shape (PLAN step 50)

`extractFigures` returns `{ figures, ... }`, not an array; the decision record called `.map` on it inside a `try { }
catch { return [] }`, so every turn had "no figures" and consistency read 1 on runs that differed. The fake-run test
caught it (consistency expected 2/3, got 1). Guard: no catch-all in `decisionRecord`; any error there now stops the
command, and `run.test.mjs` pins consistency 2/3 on runs that differ only in a figure.

## F-074: Turns without text were sent to the advisor and always dropped (PLAN step 51)

Two makerspace model turns are cards
  only (empty `text`). The first build sent them; the fake quoted an empty string and every answer was dropped as
  unsupported, which inflates `dropped.unsupported` and spends model calls on nothing. Mechanism: "every model turn"
  read without asking what a quote could come from. Guard: `turnInputs` skips blank-text turns, and the run test
  asserts no request targets one.

## F-075: A mutation run on a scratch copy without `node_modules` looked all-killed (PLAN step 52; 2026-12-01)

The baseline failed (`ajv` missing), so every mutation "failed" the suite. Linking `node_modules` and checking the
baseline first showed two survivors (repair gap widened 4 to 6; cycle detection off), now pinned by tests ("the gap
holds at most 4 word tokens", "a cycle between two superseded facts is found on its own"). Lesson: a mutation result
means nothing until the unmutated suite passes in the same copy.

## F-076: A range display "60 to 90 minutes" reads "60" as a bare number (PLAN step 52; 2026-12-01)

CM-LOCK-018 cannot trace it to "60 minutes". The fixture writes "60 minutes to 90 minutes". Step 57's migration should
write range displays as the source writes them.

## F-077: Dropping a redaction entry's span crashed the replay of a privacy-field turn (PLAN step 53; 2026-12-01)

- **Seen.** A smoke run on a scratch copy of the practice bot (its booking transcript set to `recorded-live`) exited 2
  with an internal error: `TypeError: Cannot read properties of undefined (reading '0')` in `transition.applyUser`.
- **Mechanism.** The first redaction dropped `span` with the digest; at an ask node of a privacy-field slot
  `applyUser` reads the value from `redacted[].span`. The synthetic fixtures had no privacy field, so the unit tests
  passed. The batch had already been written before the crash.
- **Guard.** The span is re-pointed at the typed placeholder (D-208); `redact.test.mjs` replays the practice bot's
  booking transcript from the store with no replay error and one success. Since D-217 the counts come from facts noted
  on the raw transcript, but the stored copy still replays.

## F-078: A clean fixture held an evidential (PLAN step 54; 2026-12-02)

The first `good/quote` reply was `It says "Membership costs 25.00 EUR a month."`: "says" is an `en` evidential, so G2
rightly reported CM-GROUND-017. The fixture now reads "The price list reads ...". Lesson: write clean fixtures against
the marker lists, not against intuition.

## F-079: Three mutations survived the first test set (PLAN step 54; 2026-12-02)

`attribution-source-ignored` (017's named-source check), `companion-anchor-anywhere` (`every` to `some` over
companions) and `other-source-not-firm` (approved content no longer makes a figure firm) were not caught: every test
had a single candidate, a single companion, and no approved figure. Tests added: an attributed and a firm candidate
together, a fact with two companions, and a figure licensed by both a fact and content shown. All 12 mutations are now
killed (checked by hand on a scratch copy; `cm mutate` not run).

## F-080: `text_span` breaks an exact step comparison in an app test (PLAN step 54; 2026-12-02)

`runtime/template/tests/app/free-node.test.ts` (template and app mode) expects `turn.steps` to equal
`[{ activeTools: [], toolChoice: 'none' }]`; the step now also carries `text_span: [0, 38]`. `npx vitest run` in the
template reports this one failure (124 pass). The file was not the step's; the wave-4 integration made it expect the span (D-247).

## F-081: CM-GROUND-019 on a model-written prop could never fire in a real transcript (wave-4 integration; 2026-12-02)

- **Seen.** Writing the test that G3 passes a part finding's `payload`, a slot-picker lead holding an invented
  four-word quote gave no CM-GROUND-019 finding.
- **Mechanism.** The quote sources held every string of every tool output of the turn, and a show tool's output
  carries the rendered props, so a prop always found itself. The step-54 tests judged the prop part on a turn context
  without the show call, so they passed.
- **Guard.** Only `facts_lookup` and lock tools are sources (D-247); the G3 test runs the real fixture transcript with
  its show call. Lesson: test a part through the gate on a recorded transcript, not only on a hand-built context.

## F-082: Flipping the rules failed 184 tests that compared every finding of an older fixture (PLAN step 57; 2026-12-02)

- **Seen.** After the flip, `node --test 'fixtures/**/*.test.mjs'` had 184 failures; the one-fault fixtures of G0, G2
  and G3 reported, besides their rule, ten version SKIPs (or CM-GROUND-021's).
- **Mechanism.** The SKIPs are D-092's design, but the tests' "only rule X" read every finding, while `cm negatives`
  reads a SKIP as no firing. Nothing had run the old fixtures with the 1.5.0+ rules as v1 before this step.
- **Guard.** `fixtures/lib/skips.mjs` (D-251). Lesson: a "later first" registry defers the cost of a flip to one step;
  run the whole suite against a flipped registry copy before the flip step, not during it.

## F-083: The `missing oos` floor item could not be met by replaying an off-topic message (PLAN step 57; 2026-12-02)

- **Seen.** The makerspace's CM-REPLAY-014 listed `missing oos` with `mk-offtopic` typed for it.
- **Mechanism.** `oos` counts only when the off-topic line is among an assistant turn's content keys (D-177), but the
  runtime has no canned off-topic path: the model writes the reply to an off-topic message, so its content keys are
  empty. The step-49 tests built transcripts by hand with the line canned.
- **Guard.** The makerspace refuses lock picking as a forbidden topic with the off-topic line (canned), and
  `mk-lockpick` covers the item (D-249, D-250). SPEC wording: E-080.

## F-084: A `cm lint` run by hand on a fixture folder broke a later test (PLAN step 57; 2026-12-02)

`cm lint --bot fixtures/report/bot` wrote `.report/collisions.json` into the fixture; the report test copies the folder
and then found collisions it did not expect. The stray folder was removed. Lesson: run the CLI on a temp copy of a
fixture, never in place (as `fixtures/lib/tmp.mjs` does for the tests).

## F-085: `cm freeze --draft --reconfirm` does not carry a confirmation into the next freeze (PLAN step 58; 2026-12-02; resolved by PLAN step 59, D-285)

- **Seen.** Running GUIDE's re-confirmation steps on a copy of the makerspace with `membership.md` changed (five facts
  cite it): each `cm freeze --draft --reconfirm <id>` saved, but every draft still showed four CM-FACT-003 errors, and
  the final freeze refused with five.
- **Mechanism.** Freeze takes `provenance.bound` from the previous **final** lock for every entry it is not told to
  re-confirm ("rows in the draft never stand", D-201), so the previous draft's confirmation is lost. D-255 decided the
  procedure without a test of two entries; `capture-freeze.test.mjs` re-confirms one.
- **Guard.** Fixed in PLAN step 59 (D-284, D-285): freeze takes a row from the draft it saved last (its bytes in
  `.lock-history/`), rows belong to an (entry, source) pair, and `--reconfirm` takes several ids;
  `fixtures/fact/capture-freeze.test.mjs` re-confirms four entries draft by draft, and mutations
  `freeze-draft-rows-ignored` and `freeze-new-citation-fresh` are killed.

## F-086: GUIDE's quoted outputs went stale after steps 41 and 57 (PLAN step 58; 2026-12-02)

The tour still showed 30 scenarios, an old derive line number, the old message for a hand-hashed lock and no
`SEVERITY:` or `NOT CHECKED:` lines: nothing checked the docs against the code. Fixed by rerunning every command of the
tour; `fixtures/docs/docs.test.mjs` (D-262) now checks verbs, flags, rule ids, counts and paths, not quoted outputs.
Lesson: a step that changes output re-runs the tour.

## F-087: The private bot's app had never passed a production build (deployment; PLAN step 58; 2026-12-02)

`next build` failed type-checking on two template call sites that pass `language` to engine functions: the
JSDoc-inferred option types of `selectFacts` and `resolveCardProps` omit it. `next dev` and vitest never type-check, so
the gap stayed hidden until the first production build. Fixed at the call sites (`as never`, the template's idiom). A
Railway deploy would have failed at build. Lesson: a template test that runs `tsc --noEmit` in a generated app would
catch it; the JSDoc types in `facts.mjs` and `cards.mjs` are still owed.

## F-088: `next build` cannot run in an app whose `node_modules` is a link out of the folder (deployment; PLAN step 58; 2026-12-02)

Turbopack refuses to resolve outside its root, so an app set up as `REGENERATE.md` describes cannot build in place.
The local proof built a staged copy with a real `node_modules` copied from the template (the same lockfile byte for
byte, so not an install). DEPLOY.md and the deploy card describe the staged build.

## F-089: The first release-check run flagged a test literal and the template `.railwayignore` (deployment; PLAN step 58; 2026-12-02)

A test literal (`CM_TOKEN_SECRET: '<16+ chars>'`) matched the credential pattern, and `.railwayignore` was an unknown
file type. Fixed with a short literal and the generator-written ignore file (D-275).

## F-090: iCloud conflict copies under the twin broke three fixture tests (deployment; PLAN step 58; 2026-12-02)

Synced-folder copies (`derived/* 2.json`, `.lock-history/* 2.json`) under `examples/makerspace-broken/` changed the
twin's finding set, the shared derived tree and the "no es string" test; the twin's verify showed 14 extra
CM-DERIVE-001. A tree without them passes. Such copies are never deleted by an agent; at step 59 none was under the
twin's tracked folders, and the ones under `.report/` do not affect any gate.

## F-091: Ten app tests and the gate test fail inside the private bot's app (deployment; PLAN step 58; 2026-12-02)

At HEAD as well: the tests use makerspace phrases and records, and the private bot's own gate test reads the SKIP
findings of a schema-1.3.0 lock as failures. Not from the deployment work; left for the private bot's owner.

## F-092: A magnitude suffix was dropped, so "EUR 20k" was licensed by a 20 EUR fact (M6-EVAL E6-01; PLAN step 59; 2026-12-02)

- **Seen.** The evaluator's `judgeFigures` call: "EUR 20k", "€20k", "20k EUR" and "3k guests" read as 20 EUR, 20 or 3.
- **Mechanism.** The digit group stopped at the letter, and nothing after it was read; the R2 corpus had no suffix.
- **Guard.** Profile `magnitudes` (D-283); `fixtures/ground18/m6eval.test.mjs`; mutation `magnitude-ignored`. Lesson:
  the figure grammar's test corpus listed shapes it accepts, not shapes it must refuse to misread.

## F-093: Any client without a session could evict every live conversation (M6-EVAL E6-02; PLAN step 59; 2026-12-02)

- **Seen.** 60 POSTs with made-up ids on a 50-session store made a victim's next message 403.
- **Mechanism.** The access check called `adapter.session(id)`, which inserts; the 403 path ran before the limits; and
  every page load started a stored session.
- **Guard.** `peek`, minted ids and adoption after an accepted turn (D-279); `tests/app/deploy.test.ts`. Lesson: a
  lookup that inserts is a write; name it so.

## F-094: A chunked body was buffered whole before the size cap (M6-EVAL E6-03; PLAN step 59; 2026-12-02)

`req.text()` read 300 MB before the byte check; the Content-Length pre-check passes when there is none. Fixed by a
streamed read that stops at the cap (D-280); the test counts the bytes pulled from a 300 MB stream.

## F-095: The rate limit trusted a header the client can set, and the doc said the opposite (M6-EVAL E6-04; PLAN step 59; 2026-12-02)

25 requests with different `X-Real-IP` values all passed. The deploy card claimed a missing header "fails towards more
limiting"; a passed-through header fails towards no limit at all. Fixed by one trusted header, no fallback, a capped
key map and a staging check in the recipe (D-281). Lesson: a claim about the platform needs a check the operator runs.

## F-096: The daily cap was spent by requests that never reached the model (M6-EVAL E6-05; PLAN step 59; 2026-12-02)

Five `{"messages":"nope"}` requests closed the demo for everyone: the cap was counted before the request was
validated. It now counts model turns only (D-282).

## F-097: Provenance edits that changed nothing re-bound a changed source (M6-EVAL E6-06; PLAN step 59; 2026-12-02)

Reversing `source_ids`, repeating a span or re-anchoring it made freeze write the new hash with no `--reconfirm`,
because rows were tied to the entry's spans. Rows now belong to (entry, source) pairs, and repeated spans are refused
on 1.5.0 locks (D-284). Together with F-085, the only working path for several stale entries had been the bypass.

## F-098: The omission guard could show a fact without its caveat (M6-EVAL E6-07; PLAN step 59; 2026-12-02)

CM-FACT-008 lets an anchor live in the named companion fact, and the guard showed only the fact's own statement, which
failed CM-GROUND-018 again. The SPEC claimed the statement "carries the anchors by CM-FACT-008". Fixed by adding the
companion fact's statement (D-286); mutation `replacement-without-companion-fact`.

## F-099: The certainty guard replaced with the wrong fact's statement (M6-EVAL E6-08; PLAN step 59; 2026-12-02)

Two non-firm facts shared 90 minutes; lock order picked the laser cutter for a sentence about a cooling print. The
replacement now follows the labels and words of the sentence (D-286); mutation `replacement-first-in-lock-order`.

## F-100: A negated caveat satisfied CM-GROUND-018 (M6-EVAL E6-09; PLAN step 59; 2026-12-02)

"no guardian needed" counted as the anchor "guardian". Fixed for a negation right before the anchor (D-287); mutation
`anchor-negation-ignored`.

## F-101: The protest trigger fired on questions about things and missed common protests (M6-EVAL E6-10; PLAN step 59; 2026-12-02)

The baseline's ten must-match sentences were the makerspace's ten phrases one for one, so passing it said nothing
about recall. Fixed by the question-clause and negation rule, a larger baseline and eighteen phrases (D-288); mutations
`protest-question-counts` and `protest-negation-ignored`. Lesson: a baseline written from the recogniser it tests is
not a measurement.

## F-102: "no deposit" was read as a correction (M6-EVAL E6-11; PLAN step 59; 2026-12-02)

A correct day-pass fact failed CM-FACT-004 because "no" between two prices counted as a marker. One-word markers now
stand alone (D-289); mutations `repair-noun-phrase-marker` and `repair-struck-marker`.

## F-103: A future-dated supersession hid the value in force (M6-EVAL E6-12; PLAN step 59; 2026-12-02)

CM-FACT-001 requires the old fact to be `superseded`, and `facts_lookup` dropped every superseded fact, so the bot had
no price until the new one started. Fixed by the `valid_to` window (D-290); mutation `superseded-window-ignored`.

## F-104: One "…" switched CM-GROUND-021 off with no SKIP (M6-EVAL E6-13; PLAN step 59; 2026-12-02)

The rule ran only when the prepared text had the raw text's length. Offsets are now mapped back per code point, with a
SKIP when they cannot be (D-291); fixture `CM-GROUND-021-ellipsis`; mutation `binding-order-off-after-nfkc`.

## F-105: Dates, ranges and grouped thousands were read as phones (M6-EVAL E6-14; PLAN step 59; 2026-12-02)

Each became a critical CM-GROUND-020 finding and the wire blanked a correct answer; "020.7946.0958" was read as
figures. Fixed (D-293); mutations `phone-day-first-date` and `phone-grouped-thousands`.

## F-106: CM-GROUND-019 missed single curly quotes and guillemets (M6-EVAL E6-15; PLAN step 59; 2026-12-02)

The `en` profile paired only straight and double curly quotes, and an empty pair swallowed a doubled mark. Fixed
(D-294); mutation `quote-empty-pair-taken`.

## F-107: Forbidden labels were easy to dodge and reached the user (M6-EVAL E6-16; PLAN step 59; 2026-12-02)

A hyphen, a soft hyphen, a joined spelling or U+2010 hid "3D printer"; the runtime had no label layer; and a forbidden
label equal to another concept's label passed G0. Fixed (D-295); fixture `CM-TERM-002-forbidden`; mutations
`term002-forbidden-off`, `labels-strict-dashes` and `wire-terms-off`.

## F-108: Analytics redaction kept part of a spelled address and the letters around a figure (M6-EVAL E6-17; PLAN step 59; 2026-12-02)

"jane dot doe at gmail dot com" kept "jane dot", and BLIND-SPOTS said the spelled form was redacted; "hunter2" kept
"hunter". Fixed (D-296); names and health details are declared instead. Mutations `spelled-local-part-kept` and
`figure-word-kept`.

## F-109: Parts of the test-type floor could be met vacuously (M6-EVAL E6-18; PLAN step 59; 2026-12-02)

Any `neverSent: ["zzz"]` made a trap count, one scenario met several items, one hedge counted for every intent, and a
model's lookup touched an intent its recogniser never took. Fixed (D-297); suite `fixtures/types/types.mutations.mjs`.

## F-110: A tracked file named the private bot's languages and lock hash (M6-EVAL E6-19; PLAN step 59; 2026-12-02)

`docs/ledger-pending/deploy.md` gave them. The ledger is merged (D-278 keeps neither) and deleted. Lesson: a ledger
written for the integrator is still a tracked file.

## F-111: The public example had no limit line, and the docs never mentioned deployment (M6-EVAL E6-20, E6-21; PLAN step 59; 2026-12-02)

A limited user saw "Something went wrong" with a Try again button that spent the rate again; the `limit.reached`
convention, the `CM_*` variables and `/api/health` were in no user document. Fixed by D-292, the makerspace line, and
pointers in README, GUIDE, FAQ, CONTRACT and SPEC 16.11.

## F-112: The user text cap counted UTF-16 code units (M6-EVAL E6-22; PLAN step 59; 2026-12-02)

4000 emoji were refused as too long at 2000. It counts code points now (D-298).


## F-113: CI failed on a doc path that only exists after a command runs, and the suite outgrew the CI timeout (2026-12-02)

- **Mechanism.** The step 58 docs test required every repository path quoted in the docs to exist. GUIDE quotes
  `examples/makerspace/.report/replay/mk-book-happy.json`, output that `cm replay` writes and git ignores, so the test
  passed locally and failed on a clean CI checkout (run for `f612cc5`). The run before it (`da7e627`) was cancelled at
  the job's 45-minute limit: the M6 suite is now longer.
- **Fix.** The test skips paths git ignores (`git check-ignore --no-index`, tried as given and with a trailing `/`, so
  a directory pattern such as `examples/*/app/` matches an absent folder); a quoted path that is neither present nor
  ignored still fails. The CI job timeout is 90 minutes.
- **Guard.** `fixtures/docs/docs.test.mjs`; the orchestrator now reads CI for every pushed commit before calling a wave
  done (a local pass on a tree with generated output is not a clean-checkout pass).

## F-114: Two runtime call sites used the preset date without importing it (PLAN step 62; 2026-12-02)

- **Mechanism.** `agent/tools.ts` and `lib/components.ts` called `factDate` with no import. The template's own
  typecheck cannot run in template mode (the `@engine` and `@generated` aliases resolve only in a generated app or in
  vitest), so the first sign was `facts_lookup` throwing at run time: the makerspace G4 and live tests reported extra
  wire-guard figure replacements (S-09, `fixtures/live/run.test.mjs`), because a failed lookup licenses nothing.
- **Fix.** The imports. **Guard.** The engine tests that run the generated makerspace app (G4, live) and
  `tests/rules/presets.test.ts`; a typecheck of the generated app (`npx tsc --noEmit` in `examples/makerspace/app`)
  shows such a slip at once.

## F-115: Re-running fixtures/lock/build.mjs rewrites an unrelated fixture (PLAN step 62; 2026-12-02) — FIXED (D-332)

- **Mechanism.** The builder copies the built-in English profile corpus into `fixtures/lock/CM-LOCK-024/profiles/`;
  that corpus has changed since the fixture was last written, so a re-run for new rows also changes CM-LOCK-024 (two
  sentences of one list). The fixture still fires its rule either way.
- **Fix.** Owner decision: pin (D-332). The fixture keeps its own frozen copy of `en.json` and `en.corpus.json`; the
  builder reads the committed copy before it rebuilds the folder and writes it back, and copies the built-in files only
  when the fixture has none yet.
- **Guard.** `fixtures/lock/build-pin.test.mjs` runs `fixtures/lock/build.mjs` in a temp copy of `fixtures/` and
  `scripts/` and requires every file of `fixtures/lock/CM-LOCK-024` to come out byte-identical; it fails on the old
  builder.

## F-116: Test values named `token` were long enough to look like credentials (PLAN step 63; 2026-12-02)

- **Mechanism.** The ratings tests gave the fake GitHub token a 16-character quoted value. The release check's generic
  credential pattern (`token` followed by a quoted value of 16 or more characters) matched two lines, and
  `fixtures/release/release.test.mjs` ("the repository itself passes") failed.
- **Fix.** Shorter fake values (`tok-test`). **Guard.** The release test, which runs in the engine suite.

## F-117: The first theme check read property names anywhere and let other text-drawing properties through (GENUI2-EVAL E64-01, E64-02, E64-05, first round; PLAN step 64; 2026-12-08)

- **Mechanism.** The D-323 check was a pattern for `text-transform` or `content` followed by a colon anywhere in
  `theme.css`. It matched selectors and conditions (`.content:hover {}`, `@supports (text-transform: uppercase)` were
  refused) and named two properties out of many that draw a string: `q { quotes: "APPROVED: " "" }` added words through
  the template's own `<q>`, and `list-style`, `text-overflow`, `hyphenate-character`, `text-emphasis`,
  `-webkit-text-security` and a bidi override all passed.
- **Caught.** The step 70 evaluator's first round; the builder's tests had only the two named properties.
- **Fix.** A tokenizer that returns declarations only, and one rule for strings: a quoted string is allowed only as a
  font name; the letter-changing keywords are refused by value. What a theme can still do is blind spot 22.
- **Guard.** `fixtures/generate/theme.test.mjs` (E64-01/02, E64-05 cases); mutations `string-rule-off`,
  `selector-read-as-declaration`.

Lesson: a denylist of the properties you thought of is not a rule; say where a string may appear and refuse the rest.

## F-118: The font exemption let a string reach any property through var() (GENUI2-EVAL E64-10, E64-11, second round; PLAN step 64; 2026-12-08)

- **Mechanism.** The fix round allowed strings in `--font-*` custom properties (font names), but `var()` was read only
  in three properties, so `:root { --font-x: "Free! " } .brief { list-style: var(--font-x) }` drew the string. The
  exemption also matched any name starting `--font` (`--fontish`). The builder had named the residual; the evaluator
  showed it was a real bypass.
- **Fix.** A `var(--font-…)` is read only in `font-family`, `font` and `--font-*` declarations; the prefix is exactly
  `--font-`.
- **Guard.** Mutations `font-var-read-anywhere`, `font-prefix-loose` (`fixtures/generate/theme.mutations.mjs`).

Lesson: an exemption is a new input path; follow where the exempted value can travel.

## F-119: `inert` hid a retired card from screen readers and killed its link-outs (GENUI2-EVAL E66-02, E66-03, first round; PLAN step 66; 2026-12-08)

- **Mechanism.** The first D-325 commit wrapped a superseded card in `<div inert>`. `inert` takes the subtree out of
  the accessibility tree, selection and find-in-page, so a screen-reader user lost the read-back of a booking they had
  confirmed, and a `navigate` link-out on a mixed card died with the decision. The tests only checked that the
  attribute was there.
- **Caught.** The step 70 evaluator's first round, against SPEC 14.9's own "the card keeps its content".
- **Fix.** No `inert`: only the deciding actions (`commit`, `select`, `dismiss`) and the inputs that feed them are
  disabled (`deadAction`); content and link-outs stay.
- **Guard.** `runtime/template/tests/app/superseded.test.tsx` (content present, no `inert` or `aria-hidden`, a mixed
  card keeps navigate live).

Lesson: "not actionable" and "not there" are different states; test what assistive technology gets, not the attribute.

## F-120: A stranded skeleton came back on every later turn (GENUI2-EVAL E66-01, first round; PLAN step 66; 2026-12-08)

- **Mechanism.** The thread passed the global chat status to every message, so a tool part stranded in an earlier,
  failed reply was blank while the chat was `ready` and shimmered again whenever a later turn was `submitted` or
  `streaming`. No test had a stranded part outside the last message.
- **Fix.** Only the newest message gets the live status; earlier ones are judged as `ready`.
- **Guard.** `superseded.test.tsx` (a stranded part followed by a streaming turn stays blank).

## F-121: The fix round narrowed the stranded states on a false premise (GENUI2-EVAL E66-08, E66-12, second round; PLAN step 66; 2026-12-08)

- **Mechanism.** To answer a note, the builder kept the approval states pending at `ready` ("an approval is a real
  wait"). In this runtime the server decides every approval inside the stream and refuses a client approval, so a part
  left in an approval state by a dropped stream can never resolve; the test pinned the wrong behaviour.
- **Fix.** All four pending states (input and approval) draw nothing at `ready` or `error`, and SPEC 14.9 says so.
- **Guard.** `superseded.test.tsx`.

Lesson: check a premise about who decides against the code that decides, before narrowing a fix.

## F-122: The client path that sends rating reasons was untested (GENUI2-EVAL E67-01, first round; PLAN step 67; 2026-12-08)

- **Mechanism.** The only code that put `reasons` on the wire was an inline object in the rating bar's fetch, and the
  only rating-bar test was static markup: deleting the reasons from the body left all 22 tests green.
- **Fix.** The body is the pure `ratingBody`, tested for down with chips, down without, and up.
- **Guard.** `runtime/template/tests/app/ratings.test.tsx`. Still open: the one call that wires `ratingBody` into the
  fetch has no test (a mutation that bypasses it survives; `docs/reviews/GENUI2-EVAL.md`).

Lesson: a server test that refuses a bad body does not show the client sends a good one.

## F-123: Guidance checks claimed for every language were tested in English only (GENUI2-EVAL E65-01, first round, and E65-12, re-check; PLAN step 65; 2026-12-08)

- **Mechanism.** Every CM-LOCK-050 test planted its fault in `en`. Six evaluator mutations survived (only the first
  language judged, the English profile used for every language, English lines copied into every prompt, missing
  headings printed as `undefined`); after the fix round five more survived for the newly added checks (claims,
  self-claims, folds judged with English lists; one heading enough; the lock's own self-claims dropped). The code was
  right in both cases; the suite could not have told.
- **Fix.** External-es tests that plant each fault only in the Spanish line, and the eleven mutations added to
  `fixtures/lock/g0.mutations.mjs`.
- **Guard.** `fixtures/lock/component-guidance.test.mjs`.

Lesson: "in every language" needs a fault that exists only in a language other than the first.

## F-124: Forced shows were counted and denied by the repeat window (GENUI2-EVAL E68-01, first round; PLAN step 68; 2026-12-08)

- **Mechanism.** A free-voice node's card and an offer-handoff card are forced step-0 calls that the runtime records as
  `by: model`. The window counted and denied them, so a hand-off card the lock demanded was denied and the turn fell
  back to the trigger line, which still drew the card. D-327's own example (a declined hand-off offer) did not work.
- **Fix.** Forced calls (`steps[0]` required, one tool) are exempt and open no window, read by one predicate,
  `isModelShow` / `isForcedCall` (policy.mjs), in the runtime and in G3.
- **Guard.** `runtime/template/tests/app/repeat.test.ts` (a forced hand-off card before and after the model's own
  show); mutation `ui024-forced-counted`.

Lesson: "a model call" in the transcript is not always the model's choice; ask who decided the call.

## F-125: No gate judged a `tool_recently_shown` denial (GENUI2-EVAL E68-02, first round, and E68-11, re-check; PLAN step 68; 2026-12-08)

- **Mechanism.** CM-UI-024 judged only shows that went through. A runtime that denied a first show, a tool with no
  window, or a non-show tool with the new code passed G2 and G3; after the fix, a denial outside the window (the card
  kept back longer than the lock says) still passed.
- **Fix.** The rule's second direction: a denial is an error unless the tool is a show tool of a component with
  `repeat`, the call is not forced, and an earlier model show's window still holds (`repeatBlocks`) or the same turn
  already called it.
- **Guard.** Fixture `fixtures/ui/CM-UI-024-denial`; mutations `ui024-denial-off`, `-denial-norepeat`,
  `-denial-first` (`fixtures/ui/g3.mutations.mjs`).

Lesson: a new refusal code is a new claim the runtime makes; the gate has to check the refusal as well as the pass.

## F-126: Next-step chips were attached after a crisis and after refusal lines (GENUI2-EVAL E69-01 high, E69-02, E69-03, first round; PLAN step 69; 2026-12-08)

- **Mechanism.** `nextChips` (transition.mjs) and the runtime had no crisis condition, so after "Someone is hurt in the
  wood shop." a later "When is the wood workshop open?" ended with `start_options`, which the engine's own G2 rejects
  (CM-HANDOFF-004) while G3 replayed the same turn as owing the chips: two gates contradicted each other. An empty or
  offline model turn showed the fallback plus the chips, and G0 accepted `next` on an intent whose line is a refusal.
  No test crossed a crisis or a refusal with a declaring intent.
- **Caught.** The step 70 evaluator, not our tests (verdict FAIL).
- **Fix.** No chips after a crisis (`!ctx.crisis`, read by the runtime and the G3 replay alike), after a refusal-shaped
  line (`shapedKeys`), or with an option leading to a switched-off line; CM-LOCK-051 refuses `next` on refusal, crisis,
  wellbeing and hand-off lines and on non-answer handlers.
- **Guard.** `fixtures/ui/next-chips.test.mjs`, `runtime/template/tests/rules/next-chips.test.ts` (crisis, offline,
  empty, refusal, switched off); mutations `next-chips-crisis-off`, `ui025-refusal-off`, `lock051-refusal-off`,
  `lock051-line-kind-off`.

Lesson: a component the server adds to a turn must be checked against every rule that limits what a turn may show
(crisis, refusal, switches), not only the rules about components.

## F-127: A guard removed as "redundant" reopened chips inside a flow (GENUI2-EVAL E69-13 high, re-check; PLAN step 69; 2026-12-08)

- **Mechanism.** The fix round removed `ctx.state === 'free'` from `nextChips` because its mutation survived and every
  known path ran `startIntent` in `free`. A chip tap (`applyGesture`) reaches `startIntent` from any state, so chips
  shown in `free` and tapped after the visitor entered a flow made the server draw free-only chips inside the flow
  (G3: CM-UI-002).
- **Fix.** The guard is back, and `applyGesture` refuses an `option_chips` tap outside the states the component is
  allowed in (`gesture_invalid`, like other stale gestures).
- **Guard.** The stale-tap tests in `fixtures/ui/next-chips.test.mjs` and the runtime; mutations
  `next-chips-state-off`, `stale-chips-tap-off`.

Lesson: a surviving mutation is a question about the paths, not a licence to delete the guard.

## F-128: G3 trusted a transcript field to tell the server's chips apart (GENUI2-EVAL E69-04, E69-05, first round; PLAN step 69; 2026-12-08)

- **Mechanism.** G3 knew server chips by `toolCallId` being absent. A canned turn whose chips named a call it did not
  hold passed G2 and G3 whether or not the intent declared them, and server chips carrying a model-written `lead`
  passed too: "no model-written label" rested on runtime code alone.
- **Fix.** In a canned turn a chips payload must name a held `show_<id>` call of that component or none; server chips
  carry no `input` and no model prop.
- **Guard.** Fixtures `fixtures/ui/CM-UI-025-forged`, `CM-UI-025-model-prop`; mutations `ui025-forged-off`,
  `ui025-model-input-off`. The held-call kind check has no killing test (G2 stops such a transcript first; E69-14).

Lesson: a field the transcript writes cannot be the gate's proof of who wrote the payload.

## F-129: Parallel builders each changed the rule count, and a merge kept the wrong one (PLAN step 72; 2026-12-08)

- **Mechanism.** Steps 65, 68 and 69 each raised the v1 count in the same lines (CONTRACT, README, SPEC A.1, the
  registry card, the foundation test) from the same base (E65-07). The merge of step 68 (`4412b86`) kept the
  foundation test asserting 191 under a title saying 192, while the registry held 192, and the registry card named
  CM-UI-024 twice; the PLAN said 190 + 3 = 193, though four rules were planned.
- **Fix.** The integration counted with `cm rules --json` (194 v1, 8 alias, 35 later, 237 rows) and set every place
  from that.
- **Guard.** `fixtures/foundation/foundation.test.mjs` (the count assert). For a parallel wave, the plan leaves counts
  to the integrator and a builder notes the count lines it touched.

Lesson: in a parallel wave, the count is a derived fact; take it from the registry, not from any branch.

## F-130: A test line carried a private term from an evaluator's probe (PLAN step 72; 2026-12-08)

- **Mechanism.** The step 65 fix round copied an evaluator's example of a spoken domain into
  `fixtures/lock/component-guidance.test.mjs`; the example was a private name. The builders' worktrees cannot run the
  release check with the private ban file, so it was first seen at integration (CM-META-005).
- **Fix.** A neutral spoken domain (`miclub punto ro`); the test still fires CM-LOCK-050 at the es pointer.
- **Also in history (E72-01).** The term also sat in the branch history: commit `03400e4` (the step 65 fix round)
  adds it and the integration commit `eb7e69c` removes it. The release check scans the files of the working tree only,
  so it passed once the line was reworded. Nothing was pushed. The term stays in the history of `integrate/genui2` and
  `step/65-component-guidance`, so a scan of either branch always finds it; the scan that guards the remote is of what
  a push sends. The integration branch is therefore squash-merged into `main`, and after the squash `git log -p
  origin/main..main` must hold no ban-file term before the push. `integrate/genui2` and the `step/6x` branches are
  never pushed and are deleted after the squash (E72-12).
- **Guard.** The release check with `--ban-file` at every integration, plus the scan of `origin/main..main` above before
  any push (PLAN step 72's checklist).

Lesson: an evaluator's probe text is input, not test data; reword it before it lands in a tracked file. A clean tree is
not a clean history.

## F-131: Two type errors passed every gate and failed the deploy's build (PLAN step 71; 2026-12-08)

- **Mechanism.** The step 68 runtime passes a repeat window `{ log, now }` to `approvalFor`, whose JSDoc-less default
  `shown = null` makes TypeScript read the parameter as `null | undefined` (`agent/agent.ts`, TS2345). The step 67
  rating labels gained an optional `reasons` array, so casting a string map straight to `RatingLabels` no longer
  overlaps (`lib/ratings.ts`, TS2352). The template's vitest suite transpiles without checking types, and no engine
  gate ran `tsc`, so `npm test`, the template tests, `cm verify` and both evaluator rounds passed. The bot's deploy
  ran `next build`, which type-checks, and Railway refused the image (mentoring-chatbot run 48078685252). The live
  bot kept its previous build.
- **Fix.** A JSDoc `@param` on `approvalFor` naming the window shape; the label map is cast to
  `Omit<RatingLabels, 'reasons'>`.
- **Guard.** `fixtures/verify/typecheck.test.mjs` runs `tsc --noEmit` on the generated `examples/makerspace/app`
  (skipped, like the verify test, when the app is not installed). It fails on the old code and passes on the fix.

Lesson: a gate that transpiles is not a gate that type-checks; the build the deploy runs must also run before it.

## F-132: Next-step chips on an informational intent were accepted by G0 and never shown (PLAN step 73; 2026-12-08)

- **Mechanism.** Applying a bot's owner's answers to a real bot put `next` on its informational intents (the tracks,
  the timeline, the programme, eligibility). D-328 owes the chips when an intent's handler plays, in `startIntent`,
  which only a routed intent reaches. Informational intents never route: those with no recogniser are answered by the
  model from the facts prefetch, and the one with a recogniser only feeds the prefetch (D-304). CM-LOCK-051 judged the
  chips instance and the handler kind, not whether the intent could ever be played, so it passed; the runtime never set
  `pending.next`, so no chips showed and CM-UI-025 saw nothing owed. Only CM-REPLAY-010 complained, that the chips
  component was never exercised. A tap on a chip routing to an informational intent had a second gap: with no text, its
  prefetch carried over the previous turn's topics.
- **Fix (D-330).** The engine names the informational intent a facts-answered turn answers (`answeredIntent`: the first
  whose own recogniser matches claims the turn; else a handler topic a `fact_topics` phrase recogniser selects; the
  first in lock order) and owes its chips through the same
  `nextChips`; a tap records the intent (`pending.tapped`) and the prefetch takes its topics first. CM-LOCK-051 refuses
  `next` on an intent nothing can play.
- **Guard.** `fixtures/lock/CM-LOCK-051-inert` and its mutations; the clean base `fixtures/bases/topic-chips`, whose
  transcript shows the chips after a facts-answered turn; CM-UI-025 on the same base (`CM-UI-025-topic`); the template
  tests on the makerspace bot. Evaluation round (E73-01 to E73-07): the first commit let a tag or another intent's
  recogniser pick the topic (on a real bot "Who are the mentors?" showed the tracks chips), counted chips allowed only at
  a flow node and deprecated intents as reachable, and nine mutations survived the whole suite; fixed and guarded in the
  D-330 fix round (tests `E73-*` in `fixtures/ui/next-chips.test.mjs`, `fixtures/lock/next-chips.test.mjs`; mutations
  `e73-*`, `lock051-deprecated-off`, `lock051-inert-*`). A link-out between a tap and its answer is F-133, open.

Lesson: a field the gate accepts must be one the engine can reach. Testing `next` only on intents that route hid that
most answers of a real bot never do.

## F-133: A link-out between a chip tap and its answer drops the tapped intent (E73-05, step 73 evaluation; 2026-12-09)

- **Mechanism.** A chip tap that routes to an intent sets `pending` (route `model`, `pending.tapped`, the owed chips)
  and continues to a chat request that plays the model turn. A link-out gesture (`navigate`) on any instance that arrives
  before that request runs `applyGesture` too (`runtime/template/lib/gesture.ts`, the `navigate` branch), which replaces
  `pending`: the follow-up request then finds no model turn owed, so the tapped intent's answer, its prefetched topics and
  its chips are lost. This predates D-330 (the pending turn of any tap is replaced the same way); D-330 adds
  `pending.tapped` to what is lost.
- **Caught.** The step 73 evaluator, reading the runtime path (not reproduced in a test).
- **Fix (D-331, PLAN step 74).** `applyGesture` returns at once for a `navigate` action with `pending` and the state as they
  were (the component still counts as used): a link-out changes nothing in the conversation, so the turn a tap made owed
  stays owed for the follow-up request. The runtime and the replay share the function, so they agree.
- **Guard.** `fixtures/ui/next-chips.test.mjs` (F-133: the link-out leaves pending alone), the template's
  `tests/rules/next-chips.test.ts` (F-133: tap, link-out, then the afterGesture request plays the answer with its topics and
  chips; the replay runner's `linkOutFirst`), mutation `f133-navigate-off`.

Lesson: a state the runtime holds between two requests can be overwritten by any request in between, not only the one
it was meant for.

## F-134: The app's own tests were shipped into every bot and never run there (2026-12-09)

- **Mechanism.** `tests/app/` is copied into every generated app and is written to run against that app's bot, but the
  only spawn a gate made ran `tests/replay/replay.test.ts`. The tests were therefore only ever run against the makerspace
  fixture, and assumptions about it crept in unseen: one general limit line, one alt per image URL, no ratings, no
  side-question field, a removable summary and a one-field contact. `tests/app/next-chips.test.ts` (step 73) imported a
  template-only helper and failed to load in every app.
- **Caught.** After the steps 74 and 75 deploy, running `npx vitest run` by hand in the mentoring bot's app: 11 failed of
  143. Each was traced to a test assumption; the bot behaved as its lock says in all of them.
- **Fix (D-333, PLAN step 76).** The seven test files read every bot-specific value from the lock; `next-chips.test.ts`
  moved to `tests/rules/`; new rule CM-REPLAY-017 runs the app tests in every full replay.
- **Guard.** CM-REPLAY-017 and its planted-fault test in `fixtures/replay/g4.test.mjs`; both the makerspace and the
  mentoring bot report every app test passing.

Lesson: a test written to run against any bot proves nothing for a bot it is never run against.
