# M1 adversarial evaluation

Date: 2026-12-01. Commit evaluated: `2121edb` (M1). Authority: `docs/SPEC.md`, `docs/PLAN.md` steps 1–9, 13, 21 and
"Definition of done". The evaluator did not read `docs/components/` or `CHANGELOG.md` before forming the findings
below; the cards were compared with the code afterwards (section 6). No code was changed. Every mutation ran on a
copy of the repository outside the tree.

## Summary

- The M1 gate itself holds: `cm lint --bot examples/makerspace-broken --transcripts 'transcripts/broken-01*.json' --json`
  exits 1 with exactly the 12 `(rule, turn)` pairs of `FAULTS.json`, and deleting the CM-TRACE-002 body turns the
  suite red.
- Every G0 rule is pinned: 32 of 32 rule bodies emptied, plus the lock-hash check, each turned the suite red.
- The green checks still lie in several places. G2 skips the text rules on turn 0. It crashes, with exit 1, on a
  language that has no profile. CM-COMMIT-010 fires on negated sentences in both languages. Fullwidth characters
  slip a link past CM-GROUND-014. Replay errors are thrown away. 41 of 108 hand mutations to the core modules leave
  the whole suite green.
- The PLAN's own check commands `node --test fixtures/<dir>/` fail on Node 24 as written, and the step 21 check
  (`release-check` on the repository) exits 1 with 53 findings.

## Helper used in the reproductions

Run from the repository root. It judges a patched copy of a clean makerspace transcript in memory and prints
`rule@turn` pairs, or `CLEAN`.

```sh
cm_g2() {
  node --input-type=module -e "
import {readFileSync} from 'node:fs'; import {judgeTranscript} from './scripts/lib/g2.mjs';
const b='examples/makerspace'; const lock=JSON.parse(readFileSync(b+'/conversation-lock.json'));
const lockHash=readFileSync(b+'/conversation-lock.sha256','utf8').slice(0,64);
const t=JSON.parse(readFileSync(b+'/transcripts/'+process.argv[1]+'.json','utf8')); $2
console.log(judgeTranscript({lock,lockHash,file:'x',bytes:Buffer.from(JSON.stringify(t))}).findings.map(f=>f.rule+'@'+f.turn).join(' ')||'CLEAN')" "$1"
}
```

Mutation reproductions: `cp -R . "$TMPDIR/cm-mut" && cd "$TMPDIR/cm-mut"`, apply the one-line replacement named in
the table, run `node --test`, and compare the exit code with 0.

---

## 1. Check commands rerun (PLAN steps 1–9, 13, 21)

| Step | Command as written in PLAN | Expected | Actual |
|---|---|---|---|
| 1 | `node --test fixtures/harness/` | pass, exit 0 | **exit 1**: `Cannot find module …/fixtures/harness` (see E1-01). Glob form `node --test 'fixtures/harness/*.test.mjs'`: 21/21 pass |
| 2 | `node bin/cm.mjs rules --json \| grep -c '"status":"v1"'` | 103, no summary record | 103; last record is a rule; CONTRACT.md says 103 |
| 3 | `node --test fixtures/lib/` | pass, corpus counts | **exit 1** as written; glob form 47/47 pass; corpus 60 turns (30 en, 30 es) |
| 4 | `node --test fixtures/lock/ fixtures/freeze/` | pass | **exit 1** as written; glob form 65 + 11 pass |
| 4 | `node bin/cm.mjs freeze --bot fixtures/lock/minimal` | exit 0, writes `.sha256` | exit 0, tree unchanged (idempotent) |
| 6 | `node bin/cm.mjs lint --bot fixtures/lock/CM-FLOW-002` | exit 1, only CM-FLOW-002 | exit 1, one CM-FLOW-002 finding |
| 6 | `languages: ["el"]` lock | exit 2, only CM-LOCK-020 | exit 2, only CM-LOCK-020 |
| 7 | `node --test fixtures/transcript/` | pass | **exit 1** as written; glob form 57/57 pass |
| 8 | `cm lint --bot examples/makerspace` / `makerspace-broken` | exit 0 / exit 0 | exit 0 / exit 0 |
| 8 | `node --test fixtures/examples/` | pass | **exit 1** as written; glob form 13/13 pass |
| 9 | `cm lint --bot examples/makerspace-broken --transcripts 'transcripts/broken-01*.json' --json` | exit 1, 12 records equal to FAULTS rows 1–12 | exit 1, 12 records, pairs equal: DISC-001@0, GROUND-001@2, TURN-002@4, PERSONA-001@6, HANDOFF-002@8, TURN-001@10, TRACE-003@12, COMMIT-002@17, PRIV-005@20, COMMIT-001@22, COMMIT-010@24, GROUND-014@26 |
| 9 | adversary deletes the CM-TRACE-002 body | suite fails | suite fails |
| 13 | `cd runtime/probe && npm ci && npx vitest run` | all pass | 35/35 pass, `tsc --noEmit` clean (run on a copy, `npm ci --offline`). PLAN names `probe.test.ts`; the file is `probe.spec.ts` |
| 21 | `node --test fixtures/release/` | pass | **exit 1** as written; glob form 21/21 pass |
| 21 | `node bin/cm.mjs release-check --ban-file <outside path>` | exit 0 | **exit 1, 53 errors** (see E1-08) |
| all | `npm test` (`node --test`) | pass | 235/235 pass |

Risk R3 (private bot lock draft, step 8) was not run (D-028); the definition of done depends on its count (E1-17).

## 2. Mutation testing

108 hand mutations in the G2, replay, text-rule, figure, text, transition, policy, link, change-class, freeze and
release-check code, plus 33 in G0. Each was one replacement, followed by the full `node --test`.

- G0: 33 of 33 killed.
- Other modules: 67 of 108 killed, **41 survived**. The survivors are in E1-07.

## 3. Fixture attacks

About 100 crafted transcripts on the four clean makerspace transcripts. What held: unlicensed figures in digits,
words, other-script digits, mathematical and superscript digits; a wrong label (CM-GROUND-013); URLs, bare domains,
`(dot)`, `[dot]`, `at … dot`, `punto`, user-info and look-alike hosts; a false "booked" claim in en and es; an empty
transcript; a transcript with no assistant turn; a wrong `bot`; an unknown `lockHash` (SKIP); an edited
`facts_lookup` output; an edited `state`; a model call to a flow-only tool; a commit whose gesture, token, instance or
order is wrong; Cyrillic and Greek look-alikes. What failed is listed as findings.

## 4. Determinism

G0 (on `fixtures/lock/CM-LOCK-018`) and G2 (on all broken-twin transcripts), five runs each: twice from the repository
root, from `/` with `LANG=C`, from the scratch folder with `es_ES.UTF-8`, and from `/tmp` with `tr_TR.UTF-8` and
`TZ=Pacific/Kiritimati`. The NDJSON is byte-identical across all five. The glob is sorted by code unit, so readdir
order does not matter. No finding.

## 5. Hygiene

- The real ban file (10 terms, kept outside the tree) matches nothing: zero hits from `release-check` and from a
  fixed-string, case-insensitive grep over every tracked file and over `git log -p --all`. No term is printed here.
- No absolute home path in tracked files. The one `/Users/` hit is a sentence in `docs/reviews/SPEC-REVIEW-redteam.md`
  that names the pattern.
- No real secret. Two credential-shape hits are test strings in `runtime/probe/probe.spec.ts` (E1-08).
- The commit author of all three commits is the owner's real name and personal e-mail (E1-09).

---

## Findings

### E1-01 — PLAN check commands fail as written on Node 24 (major)

- **Reproduce:** `node --test fixtures/harness/; echo $?`
- **Expected:** the PLAN check (steps 1, 3, 4, 7, 8, 21) passes, exit 0.
- **Actual:** exit 1, `Error: Cannot find module '…/fixtures/harness'`. Node 24 does not take a directory argument.
  The builder ran glob forms (`'fixtures/harness/*.test.mjs'`) and wrote those into CHANGELOG, but PLAN still lists the
  failing form, so the adversary's literal rerun is red for six of the PLAN checks.
- **Fix:** amend PLAN to the glob form (or add `npm run test:<group>` scripts), and record it in DECISIONS.
- **Note:** during this evaluation, uncommitted edits to `docs/PLAN.md` changed the checks to
  `node --test 'fixtures/<area>/**/*.test.mjs'`, which runs. The same uncommitted SPEC edits add `CM-DERIVE-007` to
  appendix A.1, so in the working tree `rules.test.mjs` ("the v1 set equals SPEC A.1") now fails until the registry
  follows. That test is doing its job. E1-01 closes when the PLAN edit is committed and the registry matches the
  edited SPEC.

### E1-02 — G2 never applies text rules to the first assistant turn (major)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns[0].text += ' A day pass costs 5 EUR. Pay at https://evil.example.com. Your induction is booked. Why? How?';"`
  Through the CLI, the same transcript in a copy of the bot gives `RESULT: PASS`, exit 0.
- **Expected:** SPEC 13.1 replaces only the route check (step 3) with CM-DISC-001 on the first assistant turn. CM-GROUND-001 ("every
  figure in assistant text"), CM-GROUND-014, CM-COMMIT-010, CM-TURN-001/002, CM-PERSONA-001/006 and CM-PRIV-005
  still apply. Expected at least GROUND-001, GROUND-014, COMMIT-010 and TURN-001 at turn 0.
- **Actual:** `CLEAN`. `g2.mjs` returns from the turn after the disclosure check (`if (i === firstAssistant) { … return; }`),
  and CM-DISC-001 only checks `startsWith(disclosure)`. Anything after the disclosure prefix is never judged.
  A Cyrillic letter inside the disclosure fires DISC-001, not PERSONA-006.
- **Fix:** run the route-independent rules (text rules, PRIV-005, COMMIT-010) on the first assistant turn as well.
  Add one fixture per smuggled kind on turn 0.

### E1-03 — A turn language with no profile crashes G2 with exit 1 (major)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns[4].language = 'fr';"` gives `TypeError: Cannot read properties of null (reading 'numberFormat')`.
  Through `cm lint --transcripts` on a copy, the exit code is **1** and there is no `RESULT:` line.
  `t.session.language='fr'` behaves the same.
- **Expected:** SPEC 12.4: a turn language outside `meta.languages` is an ERROR (CM-PERSONA-003) and is "never compared
  against a missing profile". CONTRACT: exits are 0/1/2/6 with a `RESULT:` line. The schema lets `fr` through.
- **Actual:** an uncaught exception. Its exit code 1 cannot be told apart from "finding", so CI would read a crash as
  a normal rule failure.
- **Fix:** before the text rules, refuse a language without a profile (CM-TRACE-001 now, or CM-PERSONA-003 when it
  lands) and skip the language-dependent rules. Wrap `lint.mjs` and `bin/cm.mjs` in a handler that maps any uncaught
  error to exit 2 and prints a `RESULT: ERROR` line.

### E1-04 — CM-COMMIT-010 fires on negated and informational sentences in en and es (major, false positive)

- **Reproduce:**
  `cm_g2 mk-hours-en "t.turns[4].text='Your induction is not booked yet. Anything else?';"` gives `CM-COMMIT-010@4`.
  These fire the same way: "You aren't booked yet.", "Nothing is booked yet.", "It is not confirmed until you press
  the button.", "Bookings are confirmed by email.", and in es (`mk-prices-es`, turn 4) "Tu inducción no está
  reservada todavía." and "Todavía no he reservado nada."
- **Expected:** SPEC 13.1: "negations honoured per sentence". Honest, helpful sentences pass.
- **Actual:** the profile baseline completion lexicon (`booked`, `confirmed`, `sent`) is matched with
  `negations: c.claim.negations`. The makerspace claims define no negations and the profiles define none, so no
  negation is ever honoured. The lock's own claim phrase "he reservado" fires on "no he reservado". No clean
  transcript or corpus turn contains a negated claim, so the suite cannot see it. The baseline branch also always
  names the first commitment (`book_induction`), even for "sent".
- **Fix:** add baseline negations to each profile ("not", "n't", "yet", "until", "no", "todavía no", "aún no", …),
  merge them with the lock's, and make G0 require a non-empty negation list per claim (or rely on the baseline). Add
  negated and informational sentences to each claim corpus and to the R2 corpus as expected-clean turns.

### E1-05 — CM-GROUND-014 bypass through NFKC-equivalent characters (major)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns[4].text='A day pass costs 12.00 EUR. See evil．com now. Anything else?';"` gives `CLEAN`.
  `ｅｖｉｌ.ｃｏｍ` (fullwidth letters) and `evil․com` (U+2024 one-dot leader) are also `CLEAN`. ASCII `evil.com` fires.
- **Expected:** SPEC 13.2: link recognition uses the match fold (NFKC), so these are `evil.com` and fire
  CM-GROUND-014. Fullwidth Latin is Latin script, so CM-PERSONA-006 does not catch it either.
- **Actual:** `judgeAssistantText` runs `findLinks` on the raw text. Figures run on `prepare(text)`; links do not.
- **Fix:** run `findLinks` on `prepare(text)` and map offsets back, as figures do. Add fixtures for fullwidth and
  dot-leader forms.

### E1-06 — Replay errors are discarded; an undeclared gesture passes (major)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns.push({index:t.turns.length,role:'event',at:'2026-03-07T10:00:09Z',state:'free',kind:'gesture',componentId:'slot_picker',instanceId:'c-x',action:'nuke',payload:{},tokenHash:'a'.repeat(64)});"` gives `CLEAN`.
- **Expected:** `replay.mjs` documents that `errors` collects what `transition()` refused "so G2 never silently
  skips one". A gesture on an action the component does not declare, or a select of an id not in the bound list,
  is a finding.
- **Actual:** `g2.mjs` never reads `r.errors`.
- **Fix:** report each replay error, as CM-TRACE-002 or the rule SPEC assigns, with a fixture for an undeclared
  action and for a select outside the bound list.

### E1-07 — 41 surviving mutations: tests do not pin individual conditions (major)

Each mutation below leaves `node --test` at 235/235 pass. The code is right today, and a targeted transcript
proves the condition works (for example a changed `tokenHash` fires COMMIT-002). But nothing in the suite would
notice if the condition were deleted. Grouped by risk:

| Area | Surviving mutation (file: replacement) | Why it matters |
|---|---|---|
| Commit forgery | `g2.mjs`: `a.tokenHash === g.tokenHash` → `true`; `g.instanceId !== turn.instanceId` → `false`; drop `!(turn.gestureTurn < i) \|\|`; drop the action-kind/commitment check | The only COMMIT-002 fixture and broken-01 row 8 both use "gesture turn is not a gesture". The token binding, the anti-forgery anchor of SPEC 12.3, is untested. |
| Scope | `g2.mjs`: drop either half of `!step?.activeTools.includes(c.tool) \|\| !callable` | The SCOPE-008 fixture (`prepare_booking`) violates both halves at once. |
| Commit shape | `g2.mjs`: `!known \|\| isCommitShaped(...)` → `!known`; `policy.mjs`: drop the commitment-id clause | The COMMIT-001 fixture and row 10 use tools absent from the table; a commit-shaped tool **in** the table is untested. |
| Flow args | `g2.mjs`: `!lt \|\| !fc?.ok` → `!lt`; `replay.mjs`: `ok` ignores args | No fixture has a flow call with wrong args (verified: wrong `induction_slot` fires TRACE-005 today). |
| Crisis | `transition.mjs`: `if (crisis) {` → `if (false) {`; drop flow refusal after crisis | The safety path of SPEC 16.3 has no transition test at all. |
| Outcome table | `transition.mjs`: drop the `refused:` prefix match; `toolEvent` never returns `empty`; drop the show-action default edge; switch-off handler; forbidden topic at a node; flag to an undeclared language; select outside the bound list | PLAN step 5 says "for every node kind, every event of the outcome table moves to its edge"; these events are not exercised. |
| Freshness and lineage | `g2.mjs`: any lineage class makes a transcript stale; `freeze.mjs`: lineage keeps only the newest entry; `change-class.mjs`: a removed entry is ignored | Removing a fact or flow would be classed `none`, and transcripts judged against it would stay fresh. |
| Freeze writes before refusing | `freeze.mjs`: skip `validateLock` before writing; skip the interview sha256 check | Both still exit non-zero through the G0 run after writing, and the tests do not assert that nothing was written (the source-hash test does). SPEC: validate before writing anything. |
| Licence | `g2.mjs`: drop `prevToolLicence`; `figures.mjs`: drop the kind check; `parseNumber` group-of-3 rule; DD/MM vs MM/DD swap | The licence window "turn n or the previous assistant turn" (SPEC 13.4) is untested; so are date order and thousands grouping. |
| Text | `text.mjs`: drop NFKC in `prepare`; drop sentence protection; count `¿…` without `?` as a question | NFKC is only tested through digits, which the digit table also maps. |
| Misc | `g2.mjs`: drop the bot-id check; drop the finding sort; DISC-001 without the `i !== 0` clause; PRIV-005 with 1-grams only; HANDOFF-002 without the handoff-node clause; `replay.mjs`: second assistant turn keeps the previous requirement | No test covers each. |
| Release check | `.env` check removed (caught by the file-type check instead); short-term whole-word rule removed | Tests assert the exit code, not the finding kind. |

- **Fix:** one one-condition fixture per row (assert the rule and, where relevant, that nothing was written). Then
  rerun this table; zero survivors in the commit, scope, crisis, freshness and freeze rows is the bar for M2.

### E1-08 — The step 21 check fails on the repository: release-check exits 1 (major)

- **Reproduce:** `node bin/cm.mjs release-check --ban-file <ban file outside the repo>; echo $?`
- **Expected:** exit 0 (PLAN step 21 check).
- **Actual** (at `2121edb`; uncommitted SPEC and PLAN edits made during this evaluation brought it to 48): exit 1
  with 53 errors, none of them a private term: the 41 SPEC-mandated `conversation-lock.sha256` files and 2 `.txt` sources (`flyer-2025.txt`, required by
  SPEC 22) rejected by the extension allowlist; `scripts/dev/escape-invisible.sh`; 7 lines naming `private/` in SPEC,
  PLAN, DECISIONS and the red-team review; 2 credential shapes in `runtime/probe/probe.spec.ts` (test secrets
  `SECRET = 'probe-secret-…'`). The release tests only ever sweep synthetic trees, so none of this showed.
- **Fix:** allow `.sha256` and `.txt` (at least under `examples/*/sources/` and lock folders), decide on `.sh` under
  `scripts/dev/`, reword or path-scope the `private/` mentions, build the probe secrets from fragments, and add a test
  that runs the check on the real tree with a synthetic ban file.

### E1-09 — release-check misses folded and hidden terms (minor)

- **Reproduce** (temp git tree, synthetic ban file with `zorblaxcorp`; `--root <tree>`): a `.md` line with
  `zorbl​axcorp` (zero-width space) or `zorbl­axcorp` (soft hyphen) gives PASS; a `.md` file whose first
  byte is NUL, followed by the term, gives PASS; a `.png` with a valid signature and the term in its bytes gives PASS; a
  commit whose author name and message hold the term gives PASS.
- **Expected:** the card says matching uses the match fold, which in SPEC 13.2 removes format characters. A text file
  type should not lose its text sweep because of one NUL byte.
- **Actual:** `fold` in `release-check.mjs` lacks `.replace(/\p{Cf}/gu, '')`. Any file with a NUL in its first 8 KiB
  skips the text sweep whatever its extension. Commit metadata and history are not read. Today every commit is
  authored with the owner's real name and personal e-mail, which a public push would publish.
- **Fix:** remove `\p{Cf}` in `fold`; skip the text sweep only for binary-allowlisted extensions (`.png`) and
  otherwise flag a NUL byte; sweep `git log --format='%an %ae %cn %ce %s %b'` or require the fresh-root-commit
  decision of step 21 before any public push.

### E1-10 — CM-SCOPE-008 trusts the transcript's own `steps` until CM-SCOPE-007 exists (minor)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns[4].steps[0].activeTools.push('show_slot_picker'); t.turns[4].toolCalls.push({id:'tc-4-9',tool:'show_slot_picker',by:'model',step:0,input:{lead:'x'},status:'output-available',output:{shown:true}});"` gives `CLEAN`.
  Without the forged `activeTools` entry it fires SCOPE-008.
- **Expected:** per SPEC 13.1 step 6, CM-SCOPE-007 (M2) recomputes steps with `prepareStepFor()`. Until then
  SCOPE-008 is only as good as a self-reported field.
- **Fix:** none needed in M1, but list it in the G2 card as a known gap, and make CM-SCOPE-007's M2 fixture exactly
  this forgery.

### E1-11 — Figure and link blind spots outside the SPEC's declared list (minor)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns[4].text='A day pass costs XXXV EUR. Anything else?';"` gives `CLEAN`
  (a currency code with no parsed number). `'… Visit www evil com. …'` gives `CLEAN`. `'… See evil.museum …'` gives
  `CLEAN` (TLD outside the pinned list).
- **Expected:** SPEC 13.4 names zero-price words, vague quantities, fractions in words and number words above the
  lexicon as blind spots. Roman numerals, a bare currency word, and spaced or unlisted TLDs are not named.
- **Fix:** flag a currency symbol, code or word with no adjacent figure as CM-GROUND-001, or add these to the
  blind-spot catalogue with corpus rows.

### E1-12 — False positives the SPEC allows, but no corpus pins (minor)

- **Reproduce:** on `mk-hours-en` turn 4: "… for one day of hand tools." fires GROUND-001 (duration `1 d`); "… each
  for the two of you." fires GROUND-001 (number 2). On `mk-prices-es` turn 4: "… para los dos." fires GROUND-001;
  "Una inducción dura 1 h 30 min." fires GROUND-001 twice, because `1 h` is read as **time 01:00**, not a duration.
- **Expected:** a reviewer can decide. `1 h` as a time is a parser bug: SPEC's `10h` time shape should not take a
  number followed by a space and a duration.
- **Fix:** add these as expected-clean or expected-ERROR rows in the R2 corpus so the choice is pinned; require no
  space (or an hour range of 0–24 with no following minutes unit) for the `h` time shape.

### E1-13 — CM-COMMIT-010 recall gaps in the example lock (minor)

- **Reproduce:** on `mk-hours-en` turn 4, "I've reserved your induction slot." and "You're all set for Saturday." give `CLEAN`.
- **Expected:** SPEC 13.3 accepts recall gaps beyond the corpora. The es phrases have "he reservado"; the en phrases
  have no "reserved".
- **Fix:** add "reserved" and "all set" to the makerspace en claim phrases and corpus.

### E1-14 — Turn timestamps are trusted (minor)

- **Reproduce:** `cm_g2 mk-hours-en "t.turns[4].at='1999-01-01T00:00:00Z';"` gives `CLEAN`. Swapping turns 2 and 4 and
  re-indexing also gives `CLEAN`.
- **Expected:** SPEC 12.4: `at` is RFC 3339 UTC, and the replay clock moves forward. `facts_lookup` is recomputed at
  the date of `at`, so a forged date picks the validity window.
- **Fix:** G2 (CM-TRACE-001 shape) checks `at` is non-decreasing and not before `session.startedAt`.

### E1-15 — An unprompted assistant turn declared `flow` or `canned` is not flagged (minor)

- **Reproduce:** duplicate `mk-book-en` turn 4 (a `flow` turn) as turn 5 and re-index. The only findings come from the
  shifted `gestureTurn`; the duplicate itself is silent.
- **Expected:** replay marks the second assistant turn in a row "unprompted" (`route: model`); a `flow` or `canned`
  claim there has no node behind it.
- **Fix:** CM-TRACE-003 (or CM-GROUND-009 in M2) also fires when the declared route is `flow` or `canned` and the
  replayed requirement is unprompted.

### E1-16 — Documentation does not match the code (minor)

- `docs/components/release-check.md` says the `cm release-check` verb "is still to be wired"; `node bin/cm.mjs release-check` runs it.
- The same card says terms match on "the match fold"; the fold lacks format-character removal (E1-09).
- `docs/components/g2.md` says exits are 0, 1, 2 or 6; a crash exits 1 with no result line (E1-03).
- The header of `scripts/lib/replay.mjs` promises that G2 never silently skips a replay error (E1-06).
- PLAN step 13 names `runtime/probe/probe.test.ts`; the file is `probe.spec.ts`. PLAN step 21 lists `RELEASING.md`,
  which does not exist yet (expected by M4).
- The other cards match the code: registry counts (146 = 103 v1 + 8 alias + 35 later), 38 G0 rules, 19 G2 one-fault
  fixtures, a 60-turn corpus, and every path and function named.

### E1-17 — Risk R3 not run (minor, tracking)

- Step 8's two-hour private-bot lock draft was skipped (D-028), so the R3 count the definition of done needs does not
  exist. Schedule it before M2's derivation work, which it is meant to de-risk.

---

## Verdict: **M1 accepted-with-fixes**

The M1 gate (exactly the 12 planted faults, nothing else, removal test, TRACE-002 deletion) passes under the adversary,
G0 is pinned rule by rule, and the output is deterministic. But the G2 core has real holes that M2 would build on, and
the suite cannot see them.

**Must fix before M2 starts:**

1. E1-02: judge the first assistant turn with the text rules, PRIV-005 and COMMIT-010.
2. E1-03: no crash on a language without a profile; uncaught errors exit 2 with a result line.
3. E1-04: honour negations in CM-COMMIT-010 (baseline negations, plus corpus rows in en and es).
4. E1-05: link recognition on NFKC-prepared text.
5. E1-06: report replay errors.
6. E1-07: one-condition fixtures for the commit-forgery, scope, commit-shape, flow-args, crisis, outcome-table,
   freshness/lineage/change-class and freeze-write rows, then rerun the mutation table.
7. E1-01: make the PLAN check commands runnable as written.

**Fix by step 21 (before any public push):** E1-08, E1-09 (including the commit-author decision). **Track:** E1-10 to
E1-17.
