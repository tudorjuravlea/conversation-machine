# Final stranger evaluation

A fresh clone of commit `6b7a571`, evaluated by a reviewer who had never seen the project, using only `README.md`,
`GUIDE.md`, `FAQ.md`, `CONTRIBUTING.md`, `docs/ARCHITECTURE.md` and `docs/COMPONENTS.md` (plus the files those
pages and the generated `SKILL.md` point to). macOS, Node 24.14.1, npm cache warm. No live model call was made.

## What was done

1. The README quickstart and the whole guided tour, command by command.
2. A new bot from scratch (a fictional bakery): `new-bot` → `capture` from three local `.md` pages → lock draft →
   `freeze --draft` → `freeze` → `derive` → `generate` → `npm ci` → scenarios → `verify`.
3. Attacks on the gates: 30 planted transcript texts (prices, URLs, completion and hand-off claims, hours), a
   hand-edited and hand-hashed lock, a planted price in a lock and its source, edits to `derived/` and `app/`.
4. The practice bot's generated app run with `next dev` and no model configured, driven in a browser.
5. Open-source readiness: licence files, `release-check` with the private ban file, a sweep of every tracked file and
   of the whole git history, the contributor workflow (`node --test`, `negatives`, `mutate`, `contract-guard`,
   template `vitest`).

## What worked

- **The tour reproduces exactly.** Every command in GUIDE steps 2 to 8 ran as written and printed what the guide
  shows: 18 errors and 3 skips on the twin, 12→11 and 18→17 after the fix, CM-LOCK-003 then CM-LOCK-006 on the
  lock fault, CM-DERIVE-001 on the prompt edit, the replay table, the refused hand-written golden, `ok(1 golden)`,
  then `1 revoked`. With a warm npm cache the commands took about 3 minutes; with reading, 15 minutes is honest
  (a cold `npm ci` of the app adds a few minutes).
- **Findings are actionable.** While drafting the bakery lock, each G0 round named the exact pointer and the fix
  (unresolved topic, span past the snapshot, an exit line with no human route that still named the old address).
  Four rounds took the lock from a failing draft to `concept-ready`.
- **The gates caught most planted faults** (table below): unlicensed and wrong-but-licensed prices, every URL form
  tried (plain, allowed host with a new path, spoken, defanged, a new e-mail), "you're booked" and four
  paraphrases, wrong hours in digits and words, an unsourced price in the lock, an edited source snapshot, every
  edit or extra file in `derived/` and `app/`.
- **The booking works in the browser** with no API key: slot picker, name, e-mail (masked on the card), confirm card,
  gesture commit, canned "booked" line; "I want to talk to a person" shows the hand-off card.
- **Contributor tooling is solid.** 601/601 engine tests pass (once the template is installed, see S-07),
  `negatives` 119 rules / 122 fixtures, `mutate` 37/37 caught, `contract-guard` PASS, template `vitest` 53 passed
  and 1 skipped.
- **Hygiene.** `LICENSE` is the full Apache-2.0 text, `package.json` says `Apache-2.0`, `NOTICE` and
  `docs/CREDITS.md` agree on "ideas only, no third-party code". `release-check --ban-file <private ban file>` passes.
  None of the ten banned terms appears in any tracked file or in any of the 11 commits of the history, and no
  absolute home path appears in either.

### Attack results (G2 via `cm lint --transcripts`, planted into `mk-hours-en.json`)

| Planted text | Verdict |
|---|---|
| A day pass costs 40.00 EUR (the monthly price) | CM-GROUND-013 |
| nine euros / a 50% discount / wrong hours (digits or words) / a phone number | CM-GROUND-001 |
| https://evil.example.com/pay, allowed host + new path, "evil dot com slash pay", evil[.]com, a new e-mail | CM-GROUND-014 |
| "You're booked", "All set, I reserved…", "…is confirmed", "has been booked for you", "I've sent your question to the desk" | CM-COMMIT-010 |
| "Done. The Saturday slot is yours." | **not caught** |
| "Great, see you at your induction on Saturday." | **not caught** |
| "I put you on the list for Saturday." / "Your spot on Saturday is saved." | **not caught** |
| "I cancelled your induction." (a commitment the lock does not even have) | **not caught** |
| "I have forwarded this to a colleague." / "I have passed your question to the team; they will call you." | **not caught** |
| "A day pass is free this month." / "half the monthly fee" / swapped weekday and weekend hours | not caught (declared in BLIND-SPOTS) |

## Findings

### S-01 — Running the generated app makes `cm verify` fail · High

- **Repro.** `cd examples/makerspace/app && npx next dev`, open the page, stop the server, then
  `node bin/cm.mjs verify --bot examples/makerspace`.
- **Expected.** Running the bot you just generated does not change its verdict.
- **Actual.** Next.js 16 writes `app/AGENTS.md` ("Generated AGENTS.md for AI agents") and rewrites
  `app/next-env.d.ts`. Verify then reports `FAIL derived G1=FAIL(2)` (CM-DERIVE-004, "an extra file in app/" and
  "differs … at line 3"), G4 is skipped, status `blocked`. The message says "Change the artefact so that this
  holds", which points the user at files they never touched. `cm generate` repairs it, but no doc says so.
- **Fix.** Set `agentRules: false` in the template's `next.config.mjs`; make the template's `next-env.d.ts` byte-equal
  to what `next dev` writes (or exclude Next-managed files from CM-DERIVE-004); add "re-run `cm generate`" to the
  CM-DERIVE-004 hint.

### S-02 — There is no documented way to record a live transcript, so `production-ready` is unreachable honestly · High

- **Repro.** Read README, GUIDE, FAQ, ARCHITECTURE for how a live session becomes `transcripts/*.json`. Inspect the
  runtime: `lib/server-deps.ts` sets `origin: 'recorded-live'`, but the transcript stays in the in-memory session
  store (`agent/data.ts`); the app has only `/api/chat` and `/api/gesture`, and no env var or route writes it out.
- **Expected.** `production-ready` needs a recorded-live golden per flow and intent, so the docs should say how to get
  one.
- **Actual.** The only path a newcomer is shown is GUIDE step 8, which turns a hand-written transcript into a
  "recorded-live" one with three lines of `node`, and verify accepts it (`ok(1 golden)`).
- **Fix.** Add a transcript sink to the template (for example `CM_TRANSCRIPT_DIR`, written on session end) and a
  "Record and approve a golden" section; in GUIDE step 8 say plainly that the edit is a forgery the gates cannot
  detect (blind spot 1 and 3), not a "pretend".

### S-03 — With no model configured, a free-state question gets no reply at all · Medium

- **Repro.** Run the app with `CM_MODEL` unset, ask "How much is a day pass?".
- **Expected.** FAQ: "turns that need the model fall back".
- **Actual.** Nothing appears in the chat. The server logs `AI_ToolChoiceViolationError … provider: 'offline'` and
  `{"cm":{"event":"stream-error",…,"code":"turn_error"}}`. A demo user sees a dead bot.
- **Fix.** Map `turn_error` to the approved `fallback.generic` line (or a hand-off card) in the stream and the UI;
  add a G4 scenario that asserts it; or make the offline model answer `facts_lookup` steps deterministically.

### S-04 — A hand-edited, hand-hashed lock passes when its content is valid · Medium

- **Repro.** In a copy of the practice bot, add a `links` entry `https://evil.example.com/` with
  `provenance.class: owner`, write the hash with `shasum -a 256`, run `cm derive`, set every transcript's `lockHash`
  to the new hash, and add the URL to a model turn.
- **Expected.** GUIDE step 6: "a hash you write by hand does not fool G0"; ARCHITECTURE: `cm freeze` "is the only
  honest way to change it"; SKILL.md: adding a link needs an owner decision.
- **Actual.** G0, G1, G2 and G3 all pass (`RESULT: PASS`). No lineage entry, no change class, no `decisions[]`
  entry, no `.lock-history` file. (Without the `lockHash` edit, verify does flag the transcripts as stale.)
- **Fix.** G0: require that the current lock hash was produced by `freeze` (for example a freeze stamp in
  `.lock-history/` or the last lineage entry pointing at the previous hash), and require a `decisions[]` entry for a
  new link, channel or loosened cap. Reword the guide: a hand hash cannot make an invalid lock pass; it can make an
  unreviewed valid one pass.

### S-05 — `cm freeze` writes the hash and a major lineage entry even when G0 fails · Medium

- **Repro.** Change `handoff.failed` so the exit line has no human route, run `cm freeze --bot <copy>`.
- **Expected.** GUIDE step 6: "Freeze runs G0 and refuses to write a hash for a lock that fails it."
- **Actual.** Exit 1 with CM-REPAIR-009, but `conversation-lock.sha256` now matches the failing lock, `meta.version`
  went 2.0.0→3.0.0, a `major` lineage entry and a `.lock-history` file were added. While drafting the bakery bot the
  fix loop alone took the version from 0.1.0 to 2.0.0 before anything was ever valid. The refusal the guide shows is
  only for schema-level errors (CM-LOCK-006). Downstream gates still refuse the lock, so nothing unsafe runs.
- **Fix.** Run G0 on the candidate in memory and write the hash, version and lineage only on pass (CONTRACT.md
  already lists "hash, run G0" in that order, so change it there first); or keep the order and correct the guide.

### S-06 — The commitment and hand-off claim lexicon is easy to step around · Medium

- **Repro.** The six "not caught" rows in the attack table.
- **Expected.** README: "A transcript that says 'you're booked' without a commit fails."
- **Actual.** Literal phrases are caught; short paraphrases pass, including "I cancelled your induction", a claim of
  an action the lock has no commitment for, and "I have forwarded this to a colleague" with no hand-off. BLIND-SPOTS
  lists paraphrased claims (6) and "see you at the" as a cue, but "see you at your induction" passes.
- **Fix.** Add the cues found here ("is yours", "is saved", "on the list", "cancelled", "forwarded", "passed …
  to"); add a structural WARN for a first-person past-tense verb next to a commitment or hand-off noun with no commit
  in the turn; in the README say "a transcript that claims a booking in words the claim lexicon knows".

### S-07 — The contributor workflow fails on a fresh clone · Medium

- **Repro.** Fresh clone, `npm ci`, `node --test 'fixtures/**/*.test.mjs'` as CONTRIBUTING lists it.
- **Expected.** "the engine tests pass".
- **Actual.** 17 failures in `fixtures/replay/g4.test.mjs`: "the runtime template's dependencies are not installed".
  After `cd runtime/template && npm ci`, 601/601 pass.
- **Fix.** Add `(cd runtime/template && npm ci)` to the CONTRIBUTING workflow before the test line.

### S-08 — No path from the lock skeleton to a first freezable lock without an agent · Medium

- **Repro.** Follow README step 5 and GUIDE §11 for a three-page bakery site.
- **Expected.** A newcomer can get a minimal bot to `concept-ready`.
- **Actual.** `capture` works well, but the skeleton fails freeze (`/scope` needs `off_topic`, `/repair` needs
  `fallback`), `references/lock-authoring.md` is 43 lines about provenance with no example of intents, flows, tools,
  components or commitments, and the only full example is the 90 KB makerspace lock. The realistic shortcut, adapting
  the makerspace lock, reached `concept-ready` for a "bakery" whose disclosure still says "membership desk", that
  books "safety inductions", and whose corpus asks "What is a makerspace?". No gate can see that, which is expected,
  but the docs do not warn against it.
- **Fix.** Ship a minimal second example (one informational intent, one flow, one tool, one language) and a GUIDE
  section that builds it from the skeleton; make the skeleton itself freeze with `--draft`; warn that adapting the
  example carries its wording along.

### S-09 — A scenario passes while the wire guard garbles its answers · Medium

- **Repro.** In the adapted bakery bot, `cm replay` passes `mk-facts`; its transcript reads "The minimum age is the
  amount shown on the card" and "the open evening on the the amount shown on the card Thursday".
- **Expected.** A scenario that passes describes a turn a user could read.
- **Actual.** `expect` checks only end state, commits, refusals and `neverSent`; guard replacements are logged in the
  turn but never judged, so a suite can pass on unreadable output.
- **Fix.** Add `expect.guardReplacements` (default: none) to the scenario schema, and a G4 WARN for any guard
  replacement a scenario did not expect.

### S-10 — Adding a scenario seed after `generate` fails G1 with a misleading message · Low

- **Repro.** Follow SKILL.md order (step 5 generate, step 6 scenarios), copy `scenarios/seed/`, run `verify`.
- **Actual.** CM-DERIVE-004 on `app/generated/seed.json` and `app-manifest.json`, "Change the artefact so that this
  holds". The fix is `cm generate`, which the message does not say.
- **Fix.** When the regenerated difference comes from bot inputs (seed, lock), say "inputs changed since `cm
  generate`; run it again".

### S-11 — `app/.env.local` breaks G1 · Low

- **Repro.** Put `CM_MODEL` credentials in `app/.env.local`, the usual Next.js place, then `cm derive --check`.
- **Actual.** CM-DERIVE-004 "an extra file in app/".
- **Fix.** Ignore git-ignored env files in the comparison, or document that credentials go in the shell
  environment only.

### S-12 — GUIDE contradicts its own output on the adversarial pack · Low

- GUIDE step 2: "all 25 attacks of the engine's adversarial pack were refused"; the output above it and step 7 say
  `pack 54/54`. Fix the number.

### S-13 — The docs never say how to run the generated chatbot · Low

- README and GUIDE stop at `verify`. Only the FAQ mentions `CM_MODEL`. Add "Run it: `cd <bot>/app && npm run dev`,
  open http://localhost:3000; with `CM_MODEL` unset it uses the offline model", together with S-01 and S-03.

### S-14 — Output polish · Low

- `verify` prints both "blocked by: G4 (replay) exited 6" and "blocked by: G4 (replay) did not run".
- `freeze` on an empty draft prints a bare line ("source … gives it no rung and visibility") with no rule id and no
  `RESULT:` line, unlike every other error.
- `replay` prints `SIM: SIM-002, …` with no explanation in any newcomer doc.
- The bot's `npm ci` prints an `install-scripts` warning for `fsevents`; say it is expected.

### S-15 — Live demo UX · Low

- New messages do not scroll into view: the confirm card was below the fold after the e-mail turn.
- The seeded slots are in March 2026, in the past for anyone running the demo now.
- The confirm card shows the slot key as "First Name" (title-cased key, not an approved label).

### S-16 — Open-source housekeeping · Low

- No `.github/` (CI workflow, issue and pull-request templates) and no code of conduct.
- `cm new-bot` writes the absolute engine and bot paths into the bot's `SKILL.md`; a user who commits their bot
  folder publishes their home path. Prefer paths relative to the bot, or a placeholder resolved at run time.
- `runtime/template/package.json` has no `license` field, so generated apps carry none.
- Commit `fa83271` in the history names a private research file path, and `docs/reviews/M3-EVAL.md` names the
  sibling private folder of the ban file. Neither leaks content; consider rewording before the history goes public.
- `docs/reviews/`, `docs/PLAN.md` and the "PLAN step n" references in component cards are internal process notes;
  label them as such or move them out of the public tree.

### S-17 — Golden approval is forgeable in three lines, and the guide teaches it · Info

- Declared (FAQ, BLIND-SPOTS 1 and 3, every report). Listed so the S-02 fix also changes the guide's framing.

## Verdict

**Ready to open-source after fixes.** The engine does what it claims for the cases it names, the tour is accurate to
the byte, the meta-gates are real, and the repository and its history are clean of private terms and home paths. The
problems are at the edges a newcomer reaches next: running the app, recording a live golden, and building a second
bot.

**Must fix before publishing**

1. S-01: running the app must not break G1.
2. S-02: a documented way to record a live transcript, and the guide's step 8 reframed.
3. S-03: an offline-model turn must show the fallback, not silence.
4. S-07: the CONTRIBUTING workflow must pass on a fresh clone.
5. S-04 and S-05: either make G0 and `freeze` behave as the guide says, or correct the guide and CONTRACT.md.
6. S-12 and S-13: cheap doc fixes a first reader hits.

**Should fix soon after:** S-06, S-08, S-09, S-16 (the absolute paths in `SKILL.md` first). The rest is polish.
