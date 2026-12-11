# M6 adversarial evaluation (PLAN step 59)

- **Commit:** f612cc5 (SPEC 1.8.0), Node 24.14.1. Evaluator: adversarial, findings only. Nothing was fixed or committed.
- **Method:** engine modules called directly on crafted inputs; `cm freeze` on a scratch copy of the makerspace; the
  makerspace app built with `npm run build` in a scratch copy and run with `next start` (NODE_ENV=production,
  CM_MODEL=offline, test secrets, localhost only, no outbound network). Every server was stopped by PID. Scratch files
  were deleted at the end.
- **Labels:** CONFIRMED means reproduced as shown. SUSPECTED means read from the code or depends on the platform, and
  was not reproduced end to end.

## Verdict

**M6 does not pass as delivered for a public demo.** The gates added in 1.8.0 mostly behave as the SPEC describes, and
the configuration check, the headers and the measurement isolation held. But the run found:

- **One critical engine gap.** A figure with a magnitude suffix ("EUR 20k") is licensed by a 20 EUR fact.
- **Four high deployment faults.** Anyone without a session can evict every live conversation. A chunked request
  body is buffered in full. The rate limit is keyed on a header the client can set. The daily cap can be spent
  without a single model call.
- **Two high gate bypasses.** The owner's re-confirmation (CM-FACT-003) can be skipped with an edit to provenance that
  changes nothing. The omission guard can show a fact without its caveat.

Counts: 1 critical, 6 high, 12 medium, 6 low (25 findings).

## Findings

### Critical

**E6-01: a magnitude suffix is dropped, so "EUR 20k" is licensed by a 20 EUR fact.** CONFIRMED.
`scripts/lib/figures.mjs:270` (`extractFigures`), used by `judgeFigures` (`:376`), the wire guard (`guard.mjs`) and G2.
- Reproduction: `judgeFigures(text, { profile: en, licensed: [{ kind:'money', canonical:'20.00 EUR' }] })`.
  - "The deposit is EUR 20k." and "EUR 20m" give money 20.00 EUR, licensed.
  - "€20k" gives 20.00 EUR, licensed.
  - "You can bring 3k guests." gives number 3, licensed by a number 3.
  - "20k EUR" and "1.5m EUR" give a bare number 20 or 1.5.
- Expected: `k`, `m`, `bn` (and "thousand" or "million" after a digit) either scale the value or make the token
  unparseable, so it is unlicensed. The figure licence is the core promise, so a 1000× wrong figure must never pass
  the gate or the wire. This predates M6, but no blind spot or failure lists it.

### High

**E6-02: anyone without a session can evict every live conversation.** CONFIRMED.
`runtime/template/agent/data.ts:145-150` (`session(id)` creates and inserts a store for any id), reached by
`app/api/chat/route.ts:24` and `app/api/gesture/route.ts:20` before the limits run.
- Reproduction: the server ran with `CM_MAX_SESSIONS=50`. A victim session took a turn (200). Then 60 POSTs went to
  `/api/chat` with the made-up ids `attacker0000`…`attacker0059`, each answered 403. The victim's next message got
  **403 unknown session**. The 403 path is not rate limited. With the default cap of 5000, 5000 such requests empty the
  store. Page loads (`GET /`, also not limited) create sessions too.
- Expected: the access check never creates a store. Use a lookup that doesn't insert, so only `startSession` inserts.
  Rate-limit session creation per client.

**E6-03: a chunked request body is buffered in full before the size cap applies.** CONFIRMED.
`runtime/template/lib/request.ts:9-11`.
- Reproduction: a 300 MB body was sent to `/api/chat` with `curl -H 'Transfer-Encoding: chunked' --data-binary @-`.
  The answer was 413 after 0.42 s, but the server's RSS went from 145 MB to 1.38 GB and stayed there. With no
  Content-Length, the pre-check passes, and `req.text()` reads everything before the byte check.
- Expected: read the stream with a running byte count, and abort at `maxBodyBytes`.

**E6-04: the rate limit trusts a client-supplied `X-Real-IP`.** CONFIRMED locally; SUSPECTED on Railway.
`runtime/template/lib/limits.ts:77-82`, `:108-110`.
- Reproduction: 25 chat requests on one session from one client gave `200×10, 200L×10, 429×5`. The same 25 requests,
  each with a different `X-Real-IP: 10.0.0.<i>`, gave `200×25`.
- The doc claim is false. `docs/components/deploy.md` ("What it does not do") says a missing platform header "fails
  towards more limiting". When the platform does not set or overwrite `X-Real-IP`, the client sets it, and every value
  is a fresh budget.
- Rotating keys also grow the `hits` map without bound inside one 60 s window, because the sweep at
  `limits.ts:93` only removes stale keys once there are more than 10 000. That growth is SUSPECTED (read from the code,
  not measured).
- Expected: the recipe has the operator check, on the staging deployment, that a spoofed `X-Real-IP` does not change
  the key. Otherwise set `CM_CLIENT_IP_HEADER` to a header the edge overwrites. Cap the size of the `hits` map.

**E6-05: the daily cap is spent by requests that never reach the model.** CONFIRMED.
`runtime/template/app/api/chat/route.ts:25-35` with `lib/limits.ts:115-118`.
- Reproduction: the server ran with `CM_DAILY_TURN_CAP=5`. Five POSTs sent `{"sessionId":<valid>,"messages":"nope"}`,
  each answered `200 [DONE]` with no model call. Then a different client, on a new session, asking "opening hours?",
  got `errorText: daily_cap`.
- Requests that are too long or malformed are also counted, because the limits run before `handleTurn` validates the
  request. Together with E6-04, one client can close the demo for everyone until 00:00 UTC in a few seconds.
- Expected: count a turn against the daily cap only when it is accepted for the pipeline, or when a model call
  actually starts.

**E6-06: CM-FACT-003's owner re-confirmation can be skipped with a provenance edit that changes nothing.** CONFIRMED.
`scripts/freeze.mjs:158-161` (a bound row is rebound whenever `spans` or `source_ids` compare different).
- Reproduction, on a copy of `examples/makerspace`:
  1. Append one line to `sources/website/membership.md` and update its hash in `SOURCES.json` and in `lock.sources`.
  2. `cm freeze --draft` lists five CM-FACT-003 errors (monthly, concession, daypass, age, join).
  3. With no `--reconfirm`, make edits that change nothing in the draft:
     - reverse `source_ids` of `fact.price.monthly`;
     - duplicate the existing span of `fact.price.concession`, `fact.price.daypass` and `fact.age`;
     - give `fact.join` an explicit span on the paragraph it already cites.
  4. `cm freeze --bot .` gives `RESULT: PASS`. The lock is frozen as 8.0.0, and all five entries are bound to the new
     hash `a2c61b02…`.
- Because of F-085, this is currently the only way to freeze when two or more entries cite a changed source, so it
  will be used.
- Expected: rebinding needs `--reconfirm` (or a list of ids). Compare spans as a set without duplicates, and ignore
  the order of `source_ids`. Reject duplicate spans in G0.
- Related to F-085, which is still open: `--reconfirm` takes one id and the draft's confirmations are dropped.

**E6-07: the omission guard can show a fact without its caveat.** CONFIRMED.
`scripts/lib/certainty.mjs:247` (the replacement is the first candidate's own statement).
- CM-FACT-008 (`g0-facts.mjs:374`) lets a companion's anchors live only in the named companion fact. In that case the
  guard's replacement does not carry the anchor.
- Reproduction: fact `f.age` has statement "Members must be 16 or older." and companion `{ anchors: ['guardian'],
  fact: 'f.guardian' }`. `guardSentence` on "You can join at 16." returns `{ kind: 'omission', replacedWith: 'Members
  must be 16 or older.' }`. Judged again, that replacement still fails CM-GROUND-018.
- The SPEC (31.1 A7) says the replacement "carries the anchors by CM-FACT-008", which is not true in this case. At
  runtime the user sees the age without the guardian condition.
- Expected: when the anchor lives in the companion fact, the replacement appends that fact's statement, or CM-FACT-008
  requires the anchor in the fact's own statement.

### Medium

**E6-08: the certainty guard can swap in the statement of a different fact.** CONFIRMED.
`scripts/lib/certainty.mjs:242-249`.
- Two non-firm facts share the figure 90 minutes:
  - A: "The laser cutter induction takes about 90 minutes."
  - B: "A 3D print usually takes 90 minutes to cool."
- The model writes "Your 3D print needs 90 minutes to cool before you take it off the bed." `guardSentence` replaces
  it with **A's** statement, because A comes first in lock order. Licensed, but the answer is about the wrong thing.
- Expected: prefer the candidate whose labels or topic match the sentence, or replace with the figure pointer when
  there is more than one candidate.

**E6-09: a companion's anchor counts even when it is negated.** CONFIRMED. `scripts/lib/certainty.mjs:232`.
- "Members must be 16 or older, no guardian needed." passes CM-GROUND-018, and the wire keeps it, although the
  sentence reverses the caveat.
- Negation is a declared NOT CHECKED class. Still, this is the one gate built to keep a caveat, and it accepts its
  opposite.
- Expected: no anchor counts when a baseline negation stands right before it, the same test repairs already use
  (`repairs.mjs:41`).

**E6-10: the protest trigger fires on neutral questions and misses common protests.** CONFIRMED on the running
makerspace app. Phrases are in `examples/makerspace/conversation-lock.json` (`escalation.triggers[kind=protest]`); the
baseline is at `scripts/lib/profiles/en.corpus.json:771`.
- Live: "Is the laser cutter useless for acrylic?" got the hand-off line and card instead of an answer. Triggers come
  before intents.
- `matchRecogniser` also fires on:
  - "I don't accept cash, do you accept cards?"
  - "Are you kidding me or is it really 40 EUR?"
  - "It makes no sense to me how to book, can you explain?"
  - "Not ridiculous at all, thanks!"
- It misses:
  - "That's unfair, you are no help at all." (live: the offline fallback came back);
  - "That is absurd.", "This is a joke.", "I am furious.", "What a waste of time.", "Seriously?!",
    "Great, thanks for nothing."
- ALL CAPS ("THIS IS RIDICULOUS!!!") does fire.
- The baseline's 10 must-match sentences are, one for one, the lock's 10 phrases, so passing it says nothing about
  recall.
- Expected: a baseline with paraphrases and question-form negatives. The protest recogniser should not fire on a
  sentence that is a question about a thing.

**E6-11: a false self-repair turns a correct fact into a G0 error.** CONFIRMED. `scripts/lib/repairs.mjs:62-86`.
- `findRepairs` on "Day pass 20 EUR, no deposit, week pass 25 EUR." returns `20 EUR -> 25 EUR [no]`, not ambiguous.
  "Kids 5 EUR, no ID needed, adults 10 EUR." does the same. A fact citing the day-pass price then fails CM-FACT-004
  (ERROR), and the owner cannot reword a captured source.
- "Adults pay 20 EUR, no exceptions; teams pay 25 EUR." is flagged ambiguous, which is a CM-FACT-005 WARN that blocks
  `production-ready`.
- Expected: "no" counts as a correction only when it stands alone (followed by punctuation or the figure). It does not
  count when it starts a noun phrase ("no deposit", "no ID").

**E6-12: supersession that takes effect later hides the value that is still in force.** CONFIRMED.
`scripts/lib/facts.mjs:50`.
- Setup: `fee.2026` is valid to 2026-12-31, and `fee.2027` is valid from 2027-01-01 and supersedes it. CM-FACT-001
  requires `fee.2026` to have status `superseded`, and with that status `factsLookup(..., '2026-12-02')` returns `[]`.
- Without `supersedes` it returns `fee.2026`. So the date order that CM-FACT-001 requires leaves the bot with no price
  until the new one starts.
- Expected: a superseded fact stays licensable inside its own `valid_to` window, or CM-FACT-001 rejects a superseder
  whose `valid_from` is in the future.

**E6-13: one "…" silently switches off CM-GROUND-021 for a turn.** CONFIRMED by reading the code and checking lengths.
`scripts/lib/g2-attrib.mjs:101`.
- The rule runs only when `a.P.length === text.length`. NFKC lengthens "…" (27 to 29 characters), "½" and "ﬁ".
- Such a turn gets no SKIP and no check, unlike a turn without `text_span`, which writes a SKIP.
- Expected: map offsets through `extractFigures`'s map (as the guard does), or write a SKIP.

**E6-14: the phone shape reads dates, ranges and grouped thousands as phones.** CONFIRMED. `scripts/lib/links.mjs:138`
and `en.json` `shapes.phone`.
- Read as phones:
  - "Open 01-12-2026." (`DATE_OR_TIME` accepts only ISO dates)
  - "Between 2026 and 2027 - 2028"
  - "Room 1201 - 1205"
  - "Members: 1 200 000"
  - "ISBN 978-3-16-148410-0"
- Each becomes a CM-GROUND-020 finding with critical base severity, the wire replaces it with the link pointer, and
  its licensed figures are blanked.
- In the other direction, "020.7946.0958" and "020/7946/0958" are read as figures, not phones.
- It fails closed, but the critical severity is misreported, and correct answers are destroyed.
- Expected: exclude day-first dates and the profile's own thousands grouping, and accept `.` and `/` separators.

**E6-15: CM-GROUND-019 misses quotation marks outside its list.** CONFIRMED. `scripts/lib/profiles/en.json:68` (quotes
`"…"` and `“…”` only).
- The made-up quote "members never need a guardian at all" passes in `'…'`, `‘…’`, `«…»`, `„…“` and doubled `""…""`.
- A quote cut short ("…under-18s need a") passes as a substring.
- Expected: the en profile lists single curly quotes at least, and the pairing skips empty quotes.

**E6-16: forbidden labels are easy to dodge and are not stopped on the wire.** CONFIRMED.
`scripts/lib/terms.mjs:47`, `scripts/lib/g0-terms.mjs:33`.
- With forbidden label "3D printer", these are not found: "3D-printer", "3D­printer" (a soft hyphen, invisible),
  "3Dprinter" and "3D printers". "co‐op" with U+2010 escapes "co-op".
- CM-TERM-007 runs only in G2 and G3 on recorded transcripts. The runtime has no label layer
  (`runtime/template/lib/handle-turn.ts` only mentions forbidden topics), so the label reaches the user.
- A forbidden label of term A that equals the preferred label of term B passes G0, because CM-TERM-002 leaves out
  forbidden labels. Every correct mention of B is then a CM-TERM-007 error.
- Expected:
  - remove format characters (soft hyphen, zero-width) and fold dash variants before label matching;
  - add a wire layer, or declare the gap in BLIND-SPOTS;
  - make G0 check forbidden labels against other terms' matched labels.

**E6-17: analytics redaction leaks part of what the user typed.** CONFIRMED (`redact`,
`scripts/lib/analytics.mjs:199`).
- "My email is jane dot doe at gmail dot com" becomes "My email is jane dot <EMAIL>". BLIND-SPOTS line 120 says the
  spelled-out form is redacted.
- "password hunter2" becomes "password hunter<NUM>".
- An IBAN keeps its country code and letter groups; only the digit runs are replaced.
- Names and health details ("Jane Doe … I have epilepsy") are kept unchanged in the store.
- `cm discover` copies these redacted turns into `capture/discovery/PROPOSED-CORPUS.md` (`scripts/discover.mjs:118`),
  inside the bot folder, which may be committed. With `--name-clusters` it sends up to 10 of them to the naming module.
- Expected: redact the whole span of a spelled address and fix the blind-spot wording. State in BLIND-SPOTS that names
  and free-text personal data stay in the store and in discovery output.

**E6-18: parts of the G4 type floor can be met vacuously.** CONFIRMED by reading the code.
`scripts/lib/g4-types.mjs:104`, `scripts/lib/coverage-types.mjs:80-140`.
- Any `neverSent: ["zzz"]` makes a trap "not vacuous".
- One `hedge` scenario with `targets.fact` and no intent counts for every intent whose topics hold that fact.
- One scenario can set several targets (`intent`, `scope_out`, `oos`, `register`) and counts for each.
- An intent counts as touched when the model looks up its topic, even if its recogniser never fired.
- Expected:
  - a `neverSent` value counts only if it appears somewhere the bot could send it (a fact, a tool output or the user's
    text);
  - one scenario counts for one floor item;
  - a hedge targets a named intent.

**E6-19: the private bot's details are in a tracked file.** CONFIRMED.
`docs/ledger-pending/deploy.md:52-54` (tracked) gives the private bot's languages, its new lock-hash prefix and its
CM-LOCK-014 warning count. Earlier tracked docs only ever say "the private bot".
- Expected: drop the languages and the hash from tracked files; keep them in the private folder.

### Low

**E6-20: the public example has no limit line.** CONFIRMED.
- The makerspace lock has no `limit.reached`, so a limited user sees "Something went wrong. Please try again." with a
  **Try again** button. Seen live: `errorText: daily_cap`. Retrying makes the rate limit worse.
- The `limit.reached` key convention is not in SPEC or CONTRACT.
- Expected: the example ships the line; the convention is written into SPEC and CONTRACT.

**E6-21: the docs never mention deployment.** CONFIRMED.
- README, GUIDE, FAQ, CONTRACT and SPEC do not mention `docs/components/deploy.md`, the `CM_*` limit variables,
  `CM_MODEL=offline`, `CM_RECORD_IN_PRODUCTION`, `/api/health` or `limit.reached`.
- The ledger asked step 58 to add these, and it didn't.
- The Railway commands in deploy.md do match the `railway` 5.77.1 help.

**E6-22: the user-text cap counts UTF-16 code units, not characters.** CONFIRMED.
- 4000 emoji (8000 units) are refused as `message_too_long`, so the documented "4000 characters" is really about 2000
  emoji.
- Zalgo text and combining marks pass.

**E6-23: self-repair detection misses common forms.** CONFIRMED (function level). `en.json:65`.
- Missed:
  - "20 EUR, rather 25 EUR"
  - "20 EUR (now 25 EUR)"
  - "20 EUR - er - 25 EUR"
  - "~~20~~ 25 EUR" (struck bare number, different kind)
  - raw `<del>20 EUR</del>` left in Markdown
  - "not 20 EUR but 25 EUR" (negated earlier figure, by SPEC; a fact citing 20 from it passes CM-FACT-004)
- A struck "~~no~~" still counts as a marker.

**E6-24: the certainty marker lists are easy to get around.** CONFIRMED (`judgeSentence`).
- "~90 minutes", "90-ish", "some 90", "in the region of" and "give or take" after the window are all false
  CM-GROUND-015 errors. This is the safe direction.
- A hedge anywhere in the sentence counts ("Delivery takes 90 minutes; often people ask why." passes).
- Boosters outside the list pass ("about ninety minutes, without fail").
- A negated evidential passes CM-GROUND-017 ("not according to the fire officer").

**E6-25: an offline demo can barely answer.** CONFIRMED.
- With `CM_MODEL=offline`, "What are your opening hours?" gets a refusal and "Sorry, I didn't get that…" in one turn.
- An offline public demo shows approved lines only and two lines that contradict each other.
- The collision matrix (b) checks only phrase containment, so two independent phrases in one user sentence route by
  lock order and nothing reports it. SUSPECTED (by reading); SPEC 31.5 puts only semantic overlap out of scope.

## What held

- **Configuration check.** In production, secrets that are blank, all spaces or 31 characters plus one space are
  refused. The app then answers health 503 (body still `{ok:false,…}` with no setting names), shows the page
  "not available", and answers chat 503. The boot log names only the settings, never a value.
- **Headers.** HSTS, nosniff, X-Frame-Options DENY, no-referrer, the Permissions-Policy and a self-only CSP were on
  every response. There is no `X-Powered-By`.
- **Bad requests.** Malformed bodies (`parts: null`, a null message, an object as text, `__proto__` ids or language,
  gestures of null or `[]`) were answered with error codes. There were no stack traces in responses or logs, the 404
  page leaks nothing, and GET on chat and POST on health give 405.
- **Session cap.** 80 concurrent requests on one session gave exactly 40 answers and 40 `session_cap`, and later
  requests got none.
- **Health.** The endpoint returns only `ok`, `lockHash`, `version` and `engine`, with `no-store`.
- **Measurement isolation (CM-META-009).** `cm contract-guard` passes. `cm live` refused with CI set and without
  `--confirm-live`. `cm advise` refused with CI set and without `CM_ADVISOR_MODEL`. Both exit 2 and send nothing.
  Verify spawns the gates and reads the channels only after the status is fixed. No gate reads `.report/advisory`,
  the analytics store or `evals/`.
- **Superseded facts.** They are left out of `factsLookup`, `serverRows` and the bound cards.
- **Self-repairs.** The basic cases are found ("20 EUR, no, 25 EUR", "I mean", "correction:", `~~20 EUR~~ 25 EUR`,
  number words, chained times). Ranges and "or" are not repairs.
- **Refusals and hand-offs.** A refusal on a forbidden topic shows no hand-off card (D-128). "This is ridiculous."
  after it offers the card.
- **Counts and commands.** Rule counts match `rules.mjs` (230: 187 v1, 35 later, 8 alias) in README and SPEC. The
  Railway commands match the CLI help.
- **Tests and hygiene.** `npx vitest run tests/app/deploy.test.ts tests/guard-certainty.test.ts` passes 31 tests. The
  app builds offline. No private-bot name is in `git ls-files`, and `private/` is ignored.

## Deploy go/no-go

**No-go for a public demo** until these are fixed and checked on the staging deployment:

1. **E6-02.** The access check must not create sessions, and session creation must be limited.
2. **E6-03.** Read the body as a stream, with a byte limit.
3. **E6-04.** Prove on Railway that a spoofed `X-Real-IP` doesn't change the client key (or set
   `CM_CLIENT_IP_HEADER` to a header the edge overwrites), correct the "fails towards more limiting" text, and cap the
   `hits` map.
4. **E6-05.** Count the daily cap only for accepted turns.
5. **E6-20.** Ship a `limit.reached` line in the demo bot's lock.
6. **E6-01** if the demo runs a real model (not needed for `CM_MODEL=offline`). Also set the provider's spending cap,
   because the in-memory daily cap resets on every restart.

Before calling M6 done (not blocking the deploy itself): E6-06 (with F-085), E6-07, E6-19.

## Observations without a rule

| Observed | Proposed rule |
|---|---|
| A companion anchor that is negated still satisfies CM-GROUND-018 (E6-09). | A companion anchor counts only when no baseline negation stands right before it. |
| One scenario can satisfy several floor items (E6-18). | Each CM-REPLAY-014 item is met by a different scenario. |
| A runtime request path can create server state before any limit runs (E6-02). | No route writes a session store before the access check succeeds. |

## Resolution (PLAN step 59 fixes, 2026-12-02)

Added by the builder after the evaluation; the evaluator's text above is unchanged. SPEC 1.8.1 (31.15) sums up the
changes. "Fixed" means a test or scenario reproduced the finding first and passes now; mutations named are killed.

| Finding | Status | What changed | Proof | Records |
|---|---|---|---|---|
| E6-01 | fixed | Profile `magnitudes`; money and bare numbers scale by `k`, `m`, `bn`, `thousand`, `million`, `billion`; a unit straight after the digits is read. | `fixtures/ground18/m6eval.test.mjs`; mutation `magnitude-ignored` | D-283, F-092, E-086 |
| E6-02 | fixed | `peek` never inserts; the page mints a signed id and stores nothing; a session is adopted only with its first accepted turn. | `tests/app/deploy.test.ts` (60 made-up ids, 50-session store); smoke test | D-279, F-093 |
| E6-03 | fixed | The body is read as a stream and cancelled at the cap. | deploy test (300 MB stream, bytes pulled counted); smoke test (413 in 3 ms, no memory growth) | D-280, F-094 |
| E6-04 | fixed in code; platform check owed | One trusted header (`CM_CLIENT_IP_HEADER`), no fallback; a 10 000-key cap; the deploy card's wrong sentence replaced; a staging spoofing check in the recipe and in the private bot's DEPLOY.md. | deploy tests (`clientIp`, `MAX_KEYS`) | D-281, F-095 |
| E6-05 | fixed | The daily cap counts turns about to call the model, checked before anything is written. | deploy tests (malformed, empty, too long, canned spend nothing) | D-282, F-096 |
| E6-06 | fixed | Bound rows per (entry, source); a new citation binds the previous final lock's hash; repeated spans and sources refused on 1.5.0 locks (CM-LOCK-025). | `capture-freeze.test.mjs`; fixture `fixtures/fact/CM-LOCK-025-duplicate`; mutations `freeze-new-citation-fresh`, `lock025-duplicate-span-off` | D-284, F-097, E-084 |
| F-085 | fixed | A saved draft's rows carry into the next freeze; `--reconfirm a,b`. | `capture-freeze.test.mjs`; mutation `freeze-draft-rows-ignored` | D-285 |
| E6-07 | fixed | The replacement adds the companion fact's statement. | `fixtures/ground18/m6eval.test.mjs`; mutation `replacement-without-companion-fact` | D-286, F-098, E-085 |
| E6-08 | fixed | The replacement is the candidate the sentence is about (labels, then shared words). | same; mutation `replacement-first-in-lock-order` | D-286, F-099 |
| E6-09 | fixed | An anchor right after a profile negation does not count. | same; mutation `anchor-negation-ignored` | D-287, F-100, E-089 |
| E6-10 | fixed in part | A protest phrase in a question clause over four words, or after a negation, does not count; the `en` baseline gained 9 paraphrases and 7 negatives; the makerspace has 18 phrases. Wording outside the phrases still passes. | `fixtures/intent/m6eval.test.mjs`; mutations `protest-question-counts`, `protest-negation-ignored` | D-288, F-101, E-091; BLIND-SPOTS |
| E6-11 | fixed | A one-word marker counts only standing alone. | `fixtures/fact/m6eval.test.mjs`; mutation `repair-noun-phrase-marker` | D-289, F-102, E-088 |
| E6-12 | fixed | A superseded fact is in force up to its own `valid_to`. | same; mutation `superseded-window-ignored` | D-290, F-103, E-087 |
| E6-13 | fixed | Offsets mapped back per code point; a SKIP when they cannot be. | fixture `CM-GROUND-021-ellipsis`; mutation `binding-order-off-after-nfkc` | D-291, F-104 |
| E6-14 | fixed in part | Day-first dates, year ranges, spaced short ranges and grouped thousands are no phones; `.` and `/` separators read. An ISBN still reads as a phone (fails closed). | `fixtures/ground18/m6eval.test.mjs`; mutations `phone-day-first-date`, `phone-grouped-thousands` | D-293, F-105, E-090; BLIND-SPOTS |
| E6-15 | fixed in part | Five quotation pairs; a doubled mark skipped. A quote cut short at a word boundary still passes. | same; mutation `quote-empty-pair-taken` | D-294, F-106; BLIND-SPOTS |
| E6-16 | fixed in part | Loose matching of forbidden and hidden labels; a wire term layer (`guard.kind: term`); CM-TERM-002 on a forbidden label another concept uses. Plurals are not matched. | `fixtures/term/m6eval.test.mjs`; fixture `CM-TERM-002-forbidden`; mutations `term002-forbidden-off`, `labels-strict-dashes`, `wire-terms-off` | D-295, F-107, E-092; BLIND-SPOTS |
| E6-17 | fixed in part | A spelled address is redacted whole, and the word around a figure. Names and health details are declared, not found. | `fixtures/analytics/redact.test.mjs`; mutations `spelled-local-part-kept`, `figure-word-kept` | D-296, F-108; BLIND-SPOTS |
| E6-18 | fixed | One item per scenario (matching), a hedge names its intent, a reachable `neverSent`, no intent touched by a lookup alone; two makerspace scenarios added. | `fixtures/types/types.test.mjs`; suite `types.mutations.mjs` | D-297, F-109, E-093 |
| E6-19 | fixed | The ledger merged without the private bot's languages, hash or counts, and deleted. | `git ls-files` holds no such detail | D-278, F-110 |
| E6-20 | fixed | The view's limit label with no retry; an approved `limit.reached` in the makerspace lock 8.0.0; the convention in SPEC 16.11 and CONTRACT. | deploy test (`isLimitError`); makerspace verify | D-292, D-299, F-111 |
| E6-21 | fixed | README, GUIDE, FAQ, CONTRACT and SPEC 16.11 point to the deploy card and name the variables, `/api/health` and `limit.reached`. | `fixtures/docs/docs.test.mjs` | F-111 |
| E6-22 | fixed | The user text cap counts code points. | deploy test (10 emoji pass a 10-character cap) | D-298, F-112 |
| E6-23 | fixed in part | Struck markers and raw `<del>` handled; "rather", "(now ...)", "er" and "not X but Y" declared. | `fixtures/fact/m6eval.test.mjs`; mutation `repair-struck-marker` | D-289; BLIND-SPOTS |
| E6-24 | documented | Marker-list limits declared (the false errors are the safe direction). | `docs/BLIND-SPOTS.md` | D-300 |
| E6-25 | documented | The offline demo's limits and the collision matrix's phrase containment declared; the deploy card says offline is a deployment check, not a demo. | `docs/BLIND-SPOTS.md`, `docs/components/deploy.md` | D-271, D-300 |

Observations without a rule: the first row is now CM-GROUND-018's (D-287); the second is CM-REPLAY-014's (D-297); the
third is a CONTRACT invariant (no route writes a session store before its access check, rate limit and request checks
pass) with deploy tests, not a gate rule.

Deploy go/no-go after the fixes: items 1, 2, 4 and 5 of the list above are fixed and checked locally; item 3 is fixed
in code and needs the staging spoofing check on Railway; item 6 is fixed (E6-01), and the provider's spending cap is
still to be set by the owner.

### Gates after the fixes (2026-12-02)

| Gate | Result |
|---|---|
| `node --test 'fixtures/**/*.test.mjs'` | 1263 pass, 1 fail: `fixtures/closing/closing.test.mjs` "make.mjs reproduces every fixture file", failed only by untracked iCloud conflict copies (`* 2.json`, `NOTE 2.md`) the sync made while the fixture builders rewrote files; the same test passes 16/16 on a copy of the tree without them. The copies were not deleted. |
| `cd runtime/template && npx vitest run` | 153 pass, 1 skipped |
| `cm verify --bot examples/makerspace` | 0, concept-ready, 60 scenarios, floor met, pack 32/32 |
| `cm verify --bot examples/makerspace-broken` | 1, exactly the 18 faults of FAULTS.json |
| `cm negatives` | 0 (187 rules, 229 fixtures) |
| `cm contract-guard` | 0 |
| `cm mutate` | 0: 178 caught, 0 survived |
| `cm release-check --ban-file <outside path>` | 0 |
| private bot `cm verify` | 0, concept-ready (lock unchanged; the first run hit a transient ENOTEMPTY while iCloud copied replay files, the rerun passed) |
