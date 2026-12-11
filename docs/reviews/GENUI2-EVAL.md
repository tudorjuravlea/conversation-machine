# Second generative-UI pass: adversarial evaluation (PLAN steps 64 to 70)

Date: 2026-12-08. One fresh evaluator per step (PLAN step 70), who had not seen the builder's work log, tried to break
the step's claim and wrote findings with evidence; the builder fixed them; the evaluator re-checked. Integrated by PLAN
step 72 (branch `integrate/genui2`), merged in the order 64, 66, 67, 65, 68, 69. Decisions D-323 to D-329, failures
F-117 to F-130.

Severities: high, medium, low, note. "Fixed, not re-checked" means the builder's last round answered the finding and
no further evaluator round ran on it; the step 72 gates cover it.

## Summary

| Step | Decision | Builder commits | Evaluator rounds | First verdict | Last verdict | Open |
|---|---|---|---|---|---|---|
| 64 theme letters | D-323 | `70cab10`, `7979195`, `3c65f79` | 2 | pass with fixes (4 medium) | pass with fixes (1 medium, fixed after) | notes only |
| 65 component guidance | D-324, CM-LOCK-050 | `7bd3997`, `03400e4`, `8ecc860` | 2 | pass with fixes (2 medium) | pass with fixes (lows, fixed after) | E65-10 (E65-09 fixed in D-332) |
| 66 retired cards | D-325 | `ca06e3e`, `a9c3e91`, `c5ff226` | 2 | pass with fixes (2 medium) | pass with fixes (lows, fixed after) | none |
| 67 rating reasons | D-326 | `f3be5ae`, `48ff1ca` | 2 | pass with fixes (2 medium) | pass | none (M13 and same-text labels fixed in D-332, M14 in D-334) |
| 68 repeat window | D-327, CM-UI-024 | `8e7edc2`, `4b2c79f`, `2518ccd` | 2 | pass with fixes (5 medium) | pass (2 low, fixed after) | E68-13 (declared) |
| 69 next-step chips | D-328, CM-LOCK-051, CM-UI-025 | `8cf024e`, `f7257aa`, `2826c7e` | 3 | fail (1 high, 4 medium) | pass with fixes | E69-10 (E69-12 and E69-14 closed in D-332) |

Merges: 64 `25b62f5`, 66 `c10fe8b`, 67 `0864137`, 65 `5ed9822`, 68 `4412b86`, 69 `f4409e8`.

## Step 64: a theme never changes letters (D-323)

| Id | Severity | Finding | Status |
|---|---|---|---|
| E64-01 | medium | `quotes: "…"` added words through the template's `<q>` | fixed `7979195` (F-117) |
| E64-02 | medium | `text-overflow`, `hyphenate-character`, `text-emphasis` strings, `-webkit-text-security`, bidi override passed | fixed `7979195`: strings only as font names (F-117) |
| E64-03 | medium | a theme font can remap glyphs or draw words by ligature | declared, blind spot 22 |
| E64-04 | low | no blind-spot entry; shorthands, small caps and hiding routes unlisted | fixed: blind spot 22, theme.md |
| E64-05 | low | the check read selectors and `@supports` as declarations | fixed: declaration tokenizer (F-117) |
| E64-06 | note | `content: " "` refused, undocumented | documented |
| E64-07 | note | parsing bypasses tried, all held | none |
| E64-08 | note | the builder's failures were the E3-04 timing flake | none |
| E64-09 | note | template CSS test read one file | fixed: all template CSS |
| E64-10 | medium | `--font-*` strings reached any property through `var()` | fixed `3c65f79` (F-118), not re-checked |
| E64-11 | low | exemption prefix matched `--fontish` | fixed `3c65f79`, not re-checked |
| E64-12 | low | layout area names and font feature tags refused | fixed `3c65f79` (allowed), not re-checked |
| E64-13 | note | `list-style-type: upper-roman` adds numerals | accepted: numbering, not words (D-323) |
| E64-14 | note | no ReDoS on 900 KB inputs | none |

## Step 65: component guidance (D-324)

| Id | Severity | Finding | Status |
|---|---|---|---|
| E65-01 | medium | every-language checks tested in English only; 6 mutations survived | fixed `03400e4` (F-123) |
| E65-02 | medium | guidance not held to banned, folded, self-claim and claim text checks | fixed `03400e4` |
| E65-03 | low | tool names matched case-sensitively, `show_` only | fixed: NFKC, any case, any snake_case tool |
| E65-04 | low | an empty language beside a filled one was clean | fixed |
| E65-05 | low | missing profile headings found only at derive | fixed: G0 finding, profiles.md |
| E65-06 | low | SPEC 11.1, 11.3 and A.1 order out of step | fixed |
| E65-07 | low | parallel builders edit the same count lines | resolved at integration (F-129) |
| E65-08 | note | guidance has no provenance | documented in D-324 |
| E65-09 | note | blind spot 21 has no catalogue fault pinning the miss | fixed in D-332: catalogue fault `guidance-ignore-rules`, pinned as missed |
| E65-10 | note | figure words "Monday the first", "tercer piso", a bare "€" missed | **open**: limits of the figure finder, blind spot 7 |
| E65-11 | low | blind spot 21 text stale | fixed `8ecc860`, not re-checked |
| E65-12 | low | 5 mutations of the new checks survived (English-only tests) | fixed `8ecc860` (F-123), not re-checked |

## Step 66: retired cards, no stranded skeleton (D-325)

| Id | Severity | Finding | Status |
|---|---|---|---|
| E66-01 | medium | a stranded skeleton came back on later turns | fixed `a9c3e91` (F-120) |
| E66-02 | medium | `inert` hid the card from screen readers | fixed `a9c3e91`: no `inert` (F-119) |
| E66-03 | low | `inert` killed a link-out on a mixed card | fixed `a9c3e91` |
| E66-04 | low | select-only, dismiss-only, tabindex and note language untested | fixed |
| E66-05 | low | anchor with no note | fixed |
| E66-06 | low | `label.superseded` figure judged in the first language only, untested | fixed |
| E66-07 | low | rationale claimed tokens revoked by a newer card | fixed: reworded |
| E66-08, E66-12 | low | approval states kept pending on a false premise | fixed `c5ff226` (F-121), not re-checked |
| E66-09 | note | an empty newer list retired the older card | fixed |
| E66-10 | note | history, ids, flow re-ask checked | none |
| E66-11 | note | `fixtures/lock/build.mjs` rewrites CM-LOCK-024 | fixed in D-332 (F-115: the fixture's profiles are pinned) |
| E66-13 | low | retired inputs and chips untested; checkboxes live | fixed `c5ff226`, not re-checked |
| E66-14 | note | stale comment in `Thread.tsx` | fixed `c5ff226` |

## Step 67: thumbs-down reasons (D-326)

| Id | Severity | Finding | Status |
|---|---|---|---|
| E67-01 | medium | the client send path untested | fixed `48ff1ca`: pure `ratingBody` (F-122); M13 fixed in D-332 |
| E67-02 | medium | chips had no group name; focus skipped them | fixed `48ff1ca`; M14 fixed in D-334 |
| E67-03 | low | labels in the visitor's language untested | fixed |
| E67-04 | low | four reducer and cleaning branches untested | fixed |
| E67-05 | low | a reason could reuse a rating label or another reason's | fixed (key level); same text under two keys fixed in D-332 |
| E67-06 | note | owner labels rendered raw in the issue | fixed: code spans |
| E67-07 | note | equivalent `.slice` | fixed: removed |
| E67-08 | note | route and library headers stale | fixed |
| E67-09 | note | SPEC rule row lacked "not another rating line's label" | fixed at integration (SPEC A.1 and the CM-LOCK-048 bullet) |
| M13 | low | the call that wires `ratingBody` into the fetch is untested | fixed in D-332: `sendRating`, tested |
| M14 | note | first-chip focus has no DOM test | fixed in D-334: pure `ratingFocus`, tested against the rendered markup (no DOM library) |
| same text | note | two reason keys whose texts read the same pass G0 | fixed in D-332: CM-LOCK-048 (`CM-LOCK-048-reason-text`) |

## Step 68: repeat window (D-327)

| Id | Severity | Finding | Status |
|---|---|---|---|
| E68-01 | medium | forced shows counted and denied | fixed `4b2c79f` (F-124) |
| E68-02 | medium | no gate judged a `tool_recently_shown` denial | fixed `4b2c79f` (F-125) |
| E68-03 | medium | same-turn counting untested in G3 | fixed: `ui024-sameturn-off` |
| E68-04 | medium | a rejected show and its retry untested | fixed: tests at both layers |
| E68-05 | medium | the closing gap declared only in the draft | fixed: blind spot 23 |
| E68-06 | low | `once_per` outlives a preset change, undocumented | documented (SPEC 6.4.19, blind spot 23) |
| E68-07 | low | SPEC said a denied show "is not retried" | fixed: reworded |
| E68-08 | note | what counts as a show written twice | fixed: one `isModelShow` |
| E68-09, E68-10 | note | gestures keep the count still; authority checks held | none |
| E68-11 | low | a denial outside the window passed | fixed `2518ccd` (F-125), not re-checked |
| E68-12 | low | the forced clause of the denial check untested | fixed `2518ccd`, not re-checked |
| E68-13 | note | a forced step 0 calling the card twice in parallel puts both through | **open, declared** (blind spot 23) |

## Step 69: next-step chips (D-328)

| Id | Severity | Finding | Status |
|---|---|---|---|
| E69-01 | high | chips after a crisis; G2 and G3 contradicted each other | fixed `f7257aa` (F-126) |
| E69-02 | medium | offline fallback turn failed G3 | fixed `f7257aa` |
| E69-03 | medium | chips after refusal lines; G0 accepted `next` on a refusal | fixed `f7257aa` (F-126) |
| E69-04 | medium | G3 trusted `toolCallId` to tell server chips | fixed `f7257aa` (F-128) |
| E69-05 | medium | model-written `lead` on server chips passed | fixed `f7257aa` (F-128) |
| E69-06 | low | chips offered a switched-off option | fixed: whole set left out |
| E69-07 | low | several guards had surviving mutations | fixed |
| E69-08 | low | `next` that can never be drawn was clean | fixed: handler and bound-prop checks |
| E69-09 | note | the recogniser, not the model, picks the intent | accepted, written in D-328 |
| E69-10 | note | the same chips on every repeat of a question (no repeat window for chips) | **open** |
| E69-11 | note | wrong SPEC section in a comment; COMPONENTS.md said 189 | fixed (194 at integration) |
| E69-12 | note | chip labels tested in English only | closed in D-332: the Spanish chips test `E69-12` in `runtime/template/tests/app/next-chips.test.ts` (step 72) already covers it |
| E69-13 | high | the fix round removed the free-state guard; stale taps drew chips in a flow | fixed `2826c7e` (F-127) |
| E69-14 | low | the held-call kind check has no killing test (G2 stops such a transcript first) | fixed in D-332: `fixtures/ui/held-call-kind.test.mjs` calls G3 directly; mutation `ui025-held-kind-off` |
| E69-15 | low | crisis, wellbeing and hand-off lines accepted for `next` | fixed `2826c7e` |
| E69-16 | note | a scripted answer without chips then lacks a next move (CM-TURN-003) | none: the script's fault |

## Found at integration (step 72)

- The step 68 merge kept the foundation test at 191 v1 while the registry held 192 (F-129). Counted with
  `cm rules --json`: 194 v1, 8 alias, 35 later, 237 rows; set everywhere.
- The step 69 merge: `fixtures/ui/build.mjs` set the transcript id before the fixture id existed, so CM-UI-024-denial
  carried CM-UI-024's transcript id; rebuilt.
- The release check with the private ban file found a private name in a step 65 test line, taken from an evaluator's
  probe (F-130); reworded.
- Blind spots 22 and 23 were long single lines and 23's preset sentence was missing from SPEC 19.4 and the JSON;
  aligned.

## Step 72: integration evaluation

One evaluator read the integration branch at `47f3c81` against `main`. Verdict: fail until E72-01 is handled, then pass
with fixes. The gates it ran all passed (negatives, contract guard, release check, targeted tests, the G2 and voice
mutation suites).

| Id | Severity | Finding | Status |
|---|---|---|---|
| E72-01 | high | a private term sits in two commits of the branch history; the release check reads files only | handled by a squash merge into `main`; after it `git log -p origin/main..main` must hold no ban-file term before any push, and `integrate/genui2` and the `step/6x` branches are never pushed and are deleted after the squash (F-130, PLAN step 72, E72-12); history not rewritten |
| E72-02 | medium | D-329 lesson 5 cited CM-UI-002 for tool names | fixed: the real guards (`activeTools`, own-property lookup, `approvalFor`, `tool_not_active`, CM-COMMIT-001, CM-SCOPE-008) |
| E72-03 | low | next chips with a `repeat` window: the model's show is denied while the server draws the card | fixed: CM-LOCK-051 refuses it (fixture `CM-LOCK-051-repeat`, mutation `lock051-repeat-off`) |
| E72-04 | low | G3 accepted a denial after an earlier step's unshown or failed call | fixed: same step, approved calls only (tests in `repeat.test.mjs`, mutation `ui024-denial-any-step`) |
| E72-05 | low | D-328 called the chip tap "unchanged" | fixed: names the E69-13 refusal |
| E72-06 | low | `showBookingWizard` passed CM-LOCK-050 | fixed: camelCase show names read (mutation `lock050-camel-off`); other camelCase and "every"/"always" lines declared in blind spot 21 |
| E72-07 | note | blind spots 21 to 23 not byte-aligned, no test | fixed: one text, the JSON without code backticks like items 1 to 20; test in `blindspots.test.mjs` |
| E72-08 | note | CM-UI-024 sat inside the GROUND rows of the registry | fixed: after CM-UI-023 |
| E72-09 | note | g0.md said 38 v1 G0 rules | fixed: 92, from `cm rules --json` |
| E72-10 | note | `reasons: null` was accepted as none | fixed: `400 reasons_invalid` (test in `ratings.test.tsx`) |

A re-check at `727632c` confirmed E72-02 to E72-10 with probes and gave PASS-WITH-FIXES with two new low findings.

| Id | Severity | Finding | Status |
|---|---|---|---|
| E72-11 | low | `ShowBookingWizard` and `SHOWBOOKINGWIZARD` passed CM-LOCK-050; `showSTARTOptions` was read as `show_startoptions` | fixed: a show name in any case is read, split on case boundaries and acronym runs; an all-caps name counts as a tool only when it spells one without underscores, and is refused otherwise (declared in blind spot 21; tests in `component-guidance.test.mjs`, mutations `lock050-pascal-off`, `lock050-acronym-off`, `lock050-caps-off`, `lock050-caps-match-off`) |
| E72-12 | low | PLAN step 72, D-329 and F-130 asked for a scan of the branch, which always finds the term | fixed: the pass condition is `git log -p origin/main..main` with no ban-file term after the squash; the integration and step branches are never pushed and are deleted after it |

## Open, carried

| Item | Kind | Why it stays |
|---|---|---|
| E68-13 forced duplicate | declared (blind spot 23) | counting a forced duplicate needs the approval and G3 to tell it from a forced first call; the window's job is the model's own repetition |
| E69-14 | test gap | fixed in D-332 (a direct G3 test and a mutation) |
| E65-09 | note | fixed in D-332 (catalogue fault `guidance-ignore-rules`) |
| E65-10 | note | figure-finder limits (blind spot 7) |
| E69-10 chips repeat | note | the repeat window covers model shows only; chips on every repeat are accepted for now |
| E69-12 English-only chip labels | test gap | closed in D-332: the two-language test already existed |
| E67 M13, M14, same-text reason labels | low, note | M13 and same text fixed in D-332; M14 fixed in D-334 |
| F-115 (E66-11) | fixed in D-332 | the fixture keeps its own frozen profiles; a re-run leaves it byte-identical |
