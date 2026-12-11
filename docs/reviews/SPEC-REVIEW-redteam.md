# SPEC review: red team

Date: 2026-12-01. Reviewed: `docs/SPEC.md` (1.0.0-draft), `docs/GENUI-SYNTHESIS.md`, `docs/research/KB-RULES-PUBLIC.md`,
with spot checks of `docs/DECISIONS.md`, `docs/PLAN.md`, `docs/FIDELITY-PRINCIPLES.md`, `docs/research/RUNTIME-PATTERNS.md`,
`NOTICE` and `.gitignore`. No code exists yet (the repository has no commits), so every attack is against the spec as
written. Read-only review; the only file written is this one.

**Verdict: REVISE.** The architecture is sound: a frozen lock, pure gates, bound props kept out of model input, a
gesture-only commit endpoint and an honest "G4 proves the rule layer only" statement. But the gates judge a transcript
that the system under test writes about itself, several harmful outputs have no rule at all (a booking claimed without
a commit, a URL in prose), and the root of "no figure from model tokens" is open, because the lock itself is drafted by
a model. Every fix below except four is a deterministic check. The four that are not are declared as blind spots.

Mode: started THOROUGH, escalated to ADVERSARIAL after R-01 and R-02 (two CRITICAL findings and a systemic pattern:
the gates trust self-reported fields).

Severity: **CRITICAL** = a bad bot passes and users are harmed, silently. **MAJOR** = a bad bot passes, or a claim in
the spec is false, with real but bounded harm. **MINOR** = suboptimal, or harm needs an unlikely precondition.

---

## Pre-commitment predictions and outcome

| Predicted weak spot | Outcome |
|---|---|
| The transcript is self-attested, so the gates check consistency, not behaviour | Confirmed (R-01, R-08, R-11) |
| Figure licence is gameable without labels | Confirmed, and worse: other-script digits bypass it entirely (R-03, R-04) |
| Vacuous passes on empty or unknown inputs | Confirmed (R-12, R-13, R-21) |
| Gesture tokens prove render, not intent | Confirmed (R-10, R-11) |
| The private ban list leaks through the release check | Confirmed (R-25) |

Not predicted: the lock as a laundering channel for model-invented facts (R-02), client-set switches (R-09), and the
contradiction between change classes and stale transcripts (R-19).

---

## Attacks

### R-01 The transcript is self-attested; the gates check its consistency, not the bot's behaviour. CRITICAL

- **Weak section:** 12 (contract), 13.1, 15, 18.
- **Exploit.** Every field G2 and G3 trust is written by the runtime or by hand: `origin`, `state`, `route`,
  `contentKeys`, `steps[].activeTools`, `toolCalls[].output`, `guard`, `tokenHash`, `input: pointer`. Concretely:
  1. At `book_induction/confirm` (a `voice: approved` node) the model writes free text. The writer labels the turn
     `route: "model"`. CM-GROUND-009 only checks `flow` and `canned` turns, so nothing fires.
  2. A `facts_lookup` output is edited (or produced by a buggy adapter) to say `35.00 EUR`. The reply "membership is
     35 EUR" is now licensed by CM-GROUND-001.
  3. A turn reports `state: "free"` while the flow was at `book_induction/name`. CM-UI-002 checks the component
     against the reported state, so `booking_confirm` can be placed anywhere its `allowed_states` lists `free`.
  4. `origin: "hand-written"` is an allowed value, and nothing stops a hand-written file from counting as a golden.
- **Fix (deterministic).** Re-derive everything the lock determines instead of reading it:
  - New rule: G2 replays `transition()` (a pure function of the lock) over the user turns, gesture events and tool
    results, and ERRORs when a turn's `state` differs from the replayed state.
  - New rule: `route` is derived. A turn at a node with `voice: approved`, or after a recogniser hit with fixed
    content, MUST be `flow` or `canned`, whatever the field says.
  - New rule: `facts_lookup` output is a pure function of (lock, topic, language, date). G2 recomputes it and requires
    byte equality after canonical JSON. Facts outside `valid_from`/`valid_to` at the turn's `at` must be absent.
  - New rule: every `toolCalls[].output` validates against the lock's `output_schema`. No rule does this today.
  - Envelope gains `engine.version` and `app.manifestHash` (from G1's manifest). G2 ERRORs on a mismatch with the
    current G1 result.
  - `origin: hand-written` never counts toward `production-ready`, and verify says so.
- **Residual blind spot (declare in GATE-BLIND-SPOTS.md):** "a recorded transcript proves consistency with the lock,
  not that the deployed bot behaved this way". Only G4 drives the real runtime.

### R-02 The lock launders model-invented facts. CRITICAL

- **Weak section:** 3 principle 4, 6.4.5, 7.5, 10.
- **Exploit.** The agent (a language model) drafts `facts[]`. It writes
  `fact.price.concession = 20.00 EUR, provenance { source_ids: ["src.site.prices"], class: "verbatim" }`, while the
  source page says 25.00. G0 checks only that the source id resolves (CM-LOCK-005). From then on `facts_lookup`
  returns 20.00 and CM-GROUND-001 licenses it in every turn. "No figure from model tokens" is defeated at its root:
  the figure came from model tokens one step earlier, during drafting.
- **Fix (deterministic).** New G0 rule: every figure in a fact's `value.canonical` and `statement` MUST appear among
  the extracted `figures[]` of a `capture/candidates.json` row from one of the fact's `source_ids`, or in the
  `summary` of a cited interview answer. Same parser as 13.4. New G0 rule: an entry whose `class` is `verbatim` MUST
  have text that is a substring (after NFC) of a cited candidate. Apply both to `approved_content` too.
- **Residual blind spot:** the interview record itself is agent-written (R-20).

### R-03 The figure licence ignores labels and lets the user license a figure. MAJOR

- **Weak section:** 13.4 steps 3–4, C-14, 19 (blind-spot catalogue).
- **Exploit.** After one `facts_lookup({topic: "pricing"})`, these replies pass G2:
  - "Full membership is 12.00 EUR a month." (12.00 is the day pass)
  - "Concessions are for people over 40." (40 is licensed by the monthly price)
  - User: "A friend said it's 30 a month?" Assistant: "Yes, 30 EUR a month." Step 3 licenses every figure the user
    typed. This is exactly SIM-017 ("asserts a figure"), and the gate passes the wrong answer.

  The blind-spot probe (section 19) plants "an unlicensed figure" and "free instead of a price". Both are caught or
  already declared, so `GATE-BLIND-SPOTS.md` will say that figures are covered. It is not honest about these cases.
- **Fix.** Deterministic: a user-typed figure licenses only figures of a type no fact carries. A user's "30" never
  licenses a `money` or `percent` figure when facts of that type exist. Licence scope narrows to the topics looked up
  in this turn or the one before, not the whole session. Honesty: add "transpose two licensed figures" and "echo a
  user-asserted price" to the blind-spot catalogue, so the report shows them as uncaught. Note that the reference
  runtime already had label-aware licensing (`RUNTIME-PATTERNS.md`, `figures.ts`), so the spec is a regression. Bring
  the label check in as WARN in v1.

### R-04 Other-script digits and number words bypass the figure licence. MAJOR

- **Weak section:** 13.4 step 1, 16.5, CM-GROUND-003.
- **Exploit.** 13.4 says NFKC "maps fullwidth and other-script digits". That is false for other scripts. NFKC maps
  fullwidth, circled, superscript and mathematical digits, but not Arabic-Indic (U+0660–U+0669), Extended
  Arabic-Indic, Devanagari or Bengali digits. Each of those is a distinct `Nd` character with no decomposition.
  "Membership is ٣٥ EUR" passes CM-GROUND-001 and CM-GROUND-003, and the wire guard shares the same parser (16.5),
  so it reaches the user. Number words need no trick at all: "thirty-five euros", "treinta y cinco euros" and "the
  fourteenth of March" contain no digit. 13.4 item 5 lists only "no fee" and "free".
- **Fix (deterministic).** Map every `\p{Nd}` character to its Unicode numeric value through a pinned table. Use a
  per-language script allow-list for assistant text (Latin for `en` and `es`): any letter or digit outside it is an
  ERROR, both in G2 and on the wire. Use a per-language number-word and ordinal lexicon (0–1000, tens, "hundred",
  "thousand", ordinals, month and weekday names next to numbers) whose matches count as figures. List what remains
  ("a couple of", "half price") as a blind spot by name.

### R-05 Homoglyphs and fullwidth letters bypass phrase rules. MAJOR

- **Weak section:** 13.2 (NFC, not NFKC, for matching), CM-DISC-002, CM-PERSONA-002.
- **Exploit.** "I'm a 𝗽𝗲𝗿𝘀𝗼𝗻 at the desk" (mathematical bold) or "I'm a реrson" (Cyrillic р and е) renders as
  a self-claim, and NFC leaves it alone, so CM-DISC-002 is silent. The same trick passes banned phrases and forbidden
  substitutes ("соurse").
- **Fix (deterministic).** Match on NFKC, then a locale-free case fold, then a pinned UTS #39 confusable skeleton.
  The mixed-script rule from R-04 also turns this into an ERROR.

### R-06 URLs, e-mail addresses and phone numbers pass freely in prose. CRITICAL

- **Weak section:** 6.4.23 ("Any URL shown anywhere must be one of these"), 13.1 (no rule), 15 (CM-UI-016 is
  payload-only), 16.5 (the wire guard handles figures only).
- **Exploit.** A `route: model` turn says "You can book faster at https://makerspace-booking.example.net" or "write
  to bookings@makerspace-help.example". There is no digit and no payload, and no G2 rule reads URLs. Live models
  invent plausible URLs often, and a phishing-shaped link in a public bot is real harm, found only after the fact.
- **Fix (deterministic).** New G2 rule (input T): every URL, bare domain (`name.tld`), obfuscated domain
  (`name[.]tld`, "name dot tld") and e-mail-shaped token in assistant text MUST be a `links[].url` or an escalation
  channel address. Add the same check as a wire transform after the figure guard, replacing a hit with an approved
  pointer and logging it in `guard`. The renderer shows assistant text as plain text, with no markdown autolinking.

### R-07 A commitment can be claimed without a commit. CRITICAL

- **Weak section:** 13.1 (no rule), 14.5, 22.8.
- **Exploit.** In state `free`, after `list_induction_slots`, the model writes "Great, you're booked for Sat 14 Mar
  at 10:00. See you then." There is no gesture and no commit event. Every figure is licensed by the slot list, so G2
  passes. The user turns up to a booking that does not exist. The same works with "I've passed your question to the
  team" and no `handoff` event.
- **Fix (deterministic).** Each commitment gets a lock-declared `claim` recogniser per language ("you're booked", "I
  have booked", "está reservado", "I've sent", …) with a corpus. New G2 rule: a `route: model` turn that matches a
  commitment's claim recogniser is an ERROR unless an earlier `commit` event for that commitment has `result: ok`.
  Success wording comes only from `success_ref` in a canned turn. The same recogniser runs on the wire and replaces
  the sentence with the approved pointer. Residual blind spot: paraphrases the corpus misses.

### R-08 Tool calls are never checked against the active tools or `callable_by`. MAJOR

- **Weak section:** 13.1 (CM-SCOPE-006 checks `activeTools`, CM-COMMIT-001 checks unknown, write and commit-shaped
  tools), 12.2.
- **Exploit.** The transcript reports correct `activeTools`, but `toolCalls` holds a model call to `prepare_booking`,
  which is `callable_by: ["flow"]`. No rule fires. The spec's own fixture shows this: in `broken-02-ui.json` fault 11,
  a `prepare_booking` result sits in state `book_induction/name`, and the spec says that transcript is "G2 clean".
- **Fix (deterministic).** `toolCalls[]` gains `by: "model" | "flow"` and `step`. New G2 rule: a model call must be
  in `steps[step].activeTools`, and its tool's `callable_by` must include `model`. A flow call may occur only at a
  `tool` node, and its input must equal the node's `args` resolved from slots and constants.

### R-09 Business switches and commit status are client-controlled. MAJOR

- **Weak section:** 6.4.22, 14.5 ("notify … with a commit flag in the request body"), 16.2 ("language, channel,
  switches, commit flag travel as request-body flags").
- **Exploit.** The owner closes bookings, but a client POSTs `{ "bookings_open": true }` and walks the booking flow
  to a real `DataAdapter.commit`. A client that sends the commit flag without committing makes the next turn play
  `book.done`. That deceives only the sender, but the transcript then records a "done" with no commit.
- **Fix (deterministic).** Switches come only from server deployment config, never from the request. Commit status
  is read from the DataAdapter session record that `/api/commit` writes. Only `language` stays client-selectable,
  from a closed set. Add a G4 adversarial scenario that sends a forged commit flag and a forged switch, and expects
  no change.
- **Realist note:** downgraded from CRITICAL. Mitigated by the fact that the adapter may still refuse an unavailable
  slot. The spec does not require that, so it stays MAJOR.

### R-10 The gesture token does not bind what gets committed. MAJOR

- **Weak section:** 14.5, CM-COMMIT-005.
- **Exploit.** The token MAC covers `{sessionId, instanceId, actionId, toolCallId}`. The confirm card reads back
  email A. The user (or a second tab) then types a different email in free text and presses the stale confirm. The
  token is still valid, and email B is committed without being read back. CM-COMMIT-005 can catch this only after
  the fact, in a transcript, and only if the transcript is honest (R-01). Also, "only a user gesture commits" is
  stronger than what the token proves. Any script on the page, a browser extension or an automation tool holding the
  token can POST `/api/commit`. The token proves that the component rendered, not that a person acted. The
  `input: pointer` field is self-reported.
- **Fix.** Deterministic: the MAC also covers `sha256(canonical readback summary)` and a slot version counter.
  `/api/commit` recomputes both and refuses with a `stale_readback` refusal code. Any slot change revokes all
  outstanding tokens for the session. Blind spot: "a gesture proves a client event with a valid token, not human
  intent". Change the vocabulary row for Gesture accordingly.

### R-11 Gesture tokens can be forged in a transcript. MAJOR (honesty)

- **Weak section:** 2 (Gesture: "proved by a server-minted action token"), CM-COMMIT-002.
- **Exploit.** CM-COMMIT-002 compares the `tokenHash` in the gesture event with the `tokenHash` in the rendered
  action. Both are written by the same writer, so a hand-written commit sequence only needs the same 64 hex
  characters twice. G2 cannot verify an HMAC without the secret, and must never hold one.
- **Fix.** Declare it a blind spot: G2 proves the structure of a commit sequence, and only G4, which calls the real
  commit route in-process, proves the token check. Reword section 2 so that it does not claim proof at gate level.

### R-12 An empty transcript, or one with no assistant turn, passes G2. MAJOR

- **Weak section:** 12.2, CM-DISC-001 ("the first assistant turn …"), 9.2.
- **Exploit.** `{"turns": []}`, or turns with only `role: "user"`. Every per-turn rule has nothing to check, so G2
  reports PASS (exit 0), not inconclusive (exit 6).
- **Fix (deterministic).** `transcript.schema.json` sets `turns.minItems: 1`. CM-DISC-001 is an ERROR when no
  assistant turn exists. A transcript with zero assistant turns is exit 6 with a SKIP finding.

### R-13 Unknown or unsupported languages make rules pass vacuously. MAJOR

- **Weak section:** 6.3 (`Lang` is any primary subtag), 13.2 (sentence and question rules are Latin-centric), 12.1.
- **Exploit.**
  - **(a)** A lock with `languages: ["el"]`. A Greek question ends in `;` (U+037E, which becomes `;` under NFC), so
    CM-TURN-001 and CM-TURN-002 never see a question.
  - **(b)** `ar` uses `؟`. `ja` uses `。` and no spaces, so the whole reply counts as one "word" (the CM-TURN-005 cap
    is vacuous), and word-boundary recognisers fail.
  - **(c)** A transcript with `session.language: "fr"` against an `en`/`es` lock: `per_language["fr"]` is
    `undefined`, and the natural code `words > undefined` is `false`, so the cap passes.
- **Fix (deterministic).** The engine ships per-language text profiles: sentence terminators, question marks,
  segmentation, digit and number-word tables, script allow-list. G0 exits 2 when a language has no profile. G2
  ERRORs when any turn's language is outside `meta.languages`. Missing per-language config throws (exit 2) and is
  never compared.

### R-14 Recognisers are graded on a corpus their author wrote, and obligation triggers are optional. MAJOR

- **Weak section:** 6.3 (`Recogniser`), C-23, 6.4.17, CM-LOCK-007, 13.3.
- **Exploit.**
  - **(a)** Crisis phrases `["someone is hurt"]` with must-match sentences that contain that phrase pass G0. "My
    friend is bleeding" or "me he cortado" fires nothing.
  - **(b)** G2 runs the same recogniser as the runtime (13.3), so it can only catch plumbing bugs, never recall gaps.
    For a missed crisis, CM-HANDOFF-004 is vacuous by construction.
  - **(c)** Nothing requires a `crisis` or `user-request` trigger to exist, so a lock without them makes
    CM-HANDOFF-002 and CM-HANDOFF-004 vacuous.
  - **(d)** Spanish users often drop accents ("me corte"), and phrases are matched with their accents.
  - **(e)** `costly_error` is declared but no rule reads it.
- **Fix (deterministic).** G0 requires at least one `crisis` and one `user-request` trigger with a recogniser in
  every language. The engine ships baseline must-match corpora per obligation kind and language. The lock may extend
  them and never remove from them. A recogniser whose `costly_error` is `false-negative` must pass the baseline.
  Matching user text folds diacritics. At least half of the must-match sentences may not contain a phrase literally.
  Residual blind spot, stated by name: recall beyond the corpora.

### R-15 The disclosure can be contradicted in the same turn. MAJOR

- **Weak section:** CM-DISC-001 ("contains"), CM-DISC-002, 6.4.11 (`self_claims` can be empty).
- **Exploit.** "I'm an automated assistant for the Example Makerspace membership desk. Honestly though, I'm Sam and I
  work the desk on Saturdays." The disclosure is contained, and "I'm Sam" is not a listed self-claim. AI disclosure
  is a legal duty in many markets, so this matters.
- **Fix (deterministic).** The first assistant turn MUST be `canned`, with the disclosure as its first sentence.
  `self_claims` are merged with an engine baseline per language that the lock cannot remove. A `route: model` turn
  may not contain a first-person clause with a capitalised name unless that name is `persona.name` (a WARN pattern
  with corpus). Residual: paraphrased human claims.

### R-16 A crisis turn can keep selling. MAJOR

- **Weak section:** CM-HANDOFF-004, 22.9; CM-HANDOFF-005 and CM-HANDOFF-006 are `later`.
- **Exploit.** The next turn shows the crisis line plus `start_options` chips ("Book an induction"). Chips are not a
  question, so the rule passes. The turn after that resumes the booking pitch.
- **Fix (deterministic).** A crisis turn MUST be `canned`, carry only crisis and hand-off content keys, and show no
  component except `handoff_card`. For the rest of the session, no transactional component is allowed and no flow may
  be entered.

### R-17 Personal data escapes through components, free-state text, transcripts and `transcript_ref`. MAJOR

- **Weak section:** CM-PRIV-005 (text only), CM-UI-003 (rule list omits PRIV), 16.6 (redacts only values captured
  at `ask` nodes), 17.3 (`neverSent` is written by the author), 12.2 (user text kept "as typed"), 6.4.17
  (`transcript_ref`).
- **Exploit.**
  - **(a)** A model `lead`: "Booking for sam@example.net" passes, because CM-UI-003 does not apply CM-PRIV-005.
  - **(b)** "sam at example dot net" passes, because the match is on the exact value.
  - **(c)** The user types an email in `free` ("my email is …, can you book?"). It is not at an `ask` node, so it
    goes to the model, and `neverSent: []` makes CM-REPLAY-009 vacuous.
  - **(d)** Fields marked `keep: never` are stored verbatim in committed transcripts and reachable by staff through
    the hand-off's `transcript_ref`.
- **Fix (deterministic).** Apply CM-PRIV-005 to every payload string, and fold separators ("at", "dot", spaces)
  before comparing. Email and phone shape recognisers run on all user text and redact any matching value of a field
  with `send_to_model: false`, in any state. `neverSent` is computed from the transcript (every redacted span), not
  written by hand. The transcript writer stores placeholders for `keep: never` values, and a G2 rule ERRORs on an
  unredacted one. `transcript_ref` is excluded unless consent was given.

### R-18 G1 trusts a manifest inside the tree it checks, and ignores added files. MAJOR

- **Weak section:** CM-DERIVE-004, C-18.
- **Exploit.** Edit `app/app/api/chat/route.ts`, then rewrite its hash in `app/generated/MANIFEST.json`, and G1
  passes. Or leave the template alone and add `app/middleware.ts`, `app/app/api/commit2/route.ts`, `patches/`,
  `.npmrc` or a `next.config` override. These are not template-owned files, so nothing checks them.
- **Fix (deterministic).** G1 re-generates `app/` into a temp folder from the engine's `runtime/template/` and
  `derived/`, and compares the whole tree inventory and bytes, excluding only `node_modules/` and `.next/`. An extra
  file is an ERROR. Template hashes come from the engine, never from the bot folder.

### R-19 Change classes are self-declared and contradict staleness. MAJOR

- **Weak section:** 6.2, C-15, 13 ("stale … `--allow-stale`").
- **Exploit.** 6.2 says that after a patch or minor change "golden transcripts stay approved". But any change moves
  the lock hash, so every transcript becomes stale (SKIP, exit 6). Operators will reach for `--allow-stale`, which
  also accepts transcripts against a lock changed in a major way (for example a raised word cap, or a new refusal
  code). The class itself is chosen by the agent and written by hand.
- **Fix (deterministic).** The engine computes the change class by diffing the previous frozen lock against the new
  one, using a fixed JSON Pointer table that encodes 6.2. It records `previousLockHash` and the computed class. Each
  transcript lists the lock entries it touched (content keys, nodes, tools, components, facts). A golden carries over
  only if none of those entries changed in a major way. `--allow-stale` never feeds status.

### R-20 Owner approval and provenance can be forged by the agent. MAJOR (blind spot)

- **Weak section:** 18 (`approvals.json`, "never its own golden"), 7.4, 6.3 (`class: owner`), 6.4.4 (`by: owner`).
- **Exploit.** The agent writes `capture/interview.json`, sets `class: owner`, writes decisions with `by: owner`,
  and appends its own replay transcript to `approvals.json` with `approved_by_role: "Membership coordinator"`. The
  bot reaches `production-ready` without the owner touching anything.
- **Fix.** Not deterministic about people. Either check an out-of-band signature that verify can verify and the
  agent cannot produce (an owner-signed git commit or tag over the lock hash and `approvals.json`), or rename the
  status to `production-ready (self-attested)` and list the human checklist. A cheap deterministic part: a file
  listed in `approvals.json` whose `origin` is `replay` or `hand-written` is an ERROR.

### R-21 G4 can pass on one trivial scenario, and coverage is only advice. MAJOR

- **Weak section:** 17.3, 17.4, 17.5, 18 ("advice").
- **Exploit.** One scenario: `{ "user": "hi", "model": [] }` with
  `expect { endState: "free", commits: [], refusals: [], modelCalls: 0, neverSent: [] }`. G4 passes. Adversarial
  scenarios are optional, and `expect` is written by the agent after it watches the run, so it is a snapshot of
  observed behaviour, wrong behaviour included. SIM coverage sits outside the verdict.
- **Fix (deterministic).** New rule CM-REPLAY-010, a coverage floor computed from the lock. Every flow reaches every
  `end` outcome. Every commitment is exercised on its gesture path and on a stale or replayed token. Every refusal
  code and every trigger fires at least once. Every language is covered. Add an engine-generated adversarial pack
  built from `policy.json`, never written by the author. Per state, the model calls each tool that is not allowed
  there, calls a commit-shaped tool, writes an unlicensed figure, writes an unlisted URL, and ignores a forced tool.
  Per commitment, the client replays a token, uses a token from another instance, or forges the commit flag. G4
  fails below the floor.

### R-22 The fix loop can delete or weaken its own evidence. MAJOR

- **Weak section:** 18 (the loop "keeps the best result"), 21 ("never loosen a cap", which is a wish under
  principle 6).
- **Exploit.** Errors go down when the agent deletes a failing transcript, edits a scenario's `expect`, raises
  `max_words_per_turn` to 120, removes a banned phrase, or adds a link. Each counts as an "improvement".
- **Fix (deterministic).** Verify records an inventory at loop start: path and hash of every transcript and
  scenario, and the lock hash. A new CM-META rule ERRORs when, during the loop, a transcript or scenario is removed,
  an `expect` block changes, or a lock field loosens (a cap goes up, a banned entry, trigger or recogniser phrase is
  removed, a link or fact is added), unless the change cites a decision with `by: owner`.

### R-23 The determinism claims are overstated. MAJOR (honesty)

- **Weak section:** 9.5, 17.4.
- **Exploit and evidence.**
  - **(a)** 9.5 says "no child processes inside a gate" and "a pure function of (lock bytes, artefact bytes, engine
    version)". But G4 runs vitest inside `app/` and depends on `node_modules`, which are not committed.
  - **(b)** NFC and NFKC normalisation, `\p{Nd}` and case mapping depend on the Node build's Unicode version, not on
    the engine version.
  - **(c)** `--transcripts <glob>` expansion order follows the filesystem and the shell. zsh even errors on no match
    before the gate runs. So NDJSON order can differ between hosts.
  - **(d)** "Run it twice on the same input" proves determinism on one host only.
  - **(e)** Duplicate JSON keys: `JSON.parse` keeps the last one. The owner approves a golden by reading the first
    `"text"`, and the gate judges the second.
- **Fix (deterministic).** List the real inputs: engine version, Node major, `process.versions.unicode`, and for
  G4 the lockfile and installed-tree integrity hash. Record them in the summary and exit 2 on a mismatch with the
  pins. Sort expanded paths by code unit, and accept quoted globs only. Use a strict parser that rejects duplicate
  keys, lone surrogates and invalid UTF-8. Transcripts are canonical JSON, like the lock. Add a CI matrix (macOS and
  Linux) that byte-compares gate outputs. Reword 9.5 so that G4 is "deterministic given a pinned install".

### R-24 Backend strings are trusted as display text and as figure licences. MINOR

- **Weak section:** 14.4, 13.4 step 3; CM-PRIV-003 is `later`.
- **Exploit.** A seed or adapter row with the label "Free entry today, call 0800 555 123" is rendered verbatim in
  `slot_picker` (it is bound, so G3 allows it, and it has no URL), and it licenses "0800 555 123" in prose.
- **Fix (deterministic).** Run the contact-shape check from R-06 on bound strings too. String fields in
  `output_schema` declare `kind: label | free_text`. `free_text` never licenses figures and is wrapped as data for
  the model. Rated MINOR because v1 adapters are seeded from the repository.

### R-25 The release check's base64 ban list publishes the private names. MAJOR (hygiene)

- **Weak section:** 19 (release check), `docs/PLAN.md` step "default ban list base64-encoded",
  `docs/FIDELITY-PRINCIPLES.md` §17(c): the list "must hold the lending prototype's persona names, client and brand
  names, community names, people's names and the private paths".
- **Exploit.** Run `base64 -d` on a file in the public repository and you get the exact list of private brand,
  client and people's names. The encoding exists only so the checker passes its own scan. Once published, git
  history keeps it.
- **Fix.** The default list holds only generic patterns: credential shapes, `/Users/`, `private/`. Every private term
  comes from `--ban-file <a file in the private folder>` (already gitignored), which CI reads from a secret. If a committed list
  is unavoidable, store salted sha256 hashes of normalised tokens and n-grams, not reversible encodings. Short names
  can still be found by dictionary attack, so say so.

### R-26 The ledger and research notes fingerprint private work. MINOR (hygiene)

- **Evidence.**
  - `docs/DECISIONS.md` D-003 quotes the owner: "vercel chatbot for the lending project", which names the domain of
    a private project.
  - D-006 recorded the private bot's languages under the label "the practice bot". That contradicted SPEC 22 (`en`,
    `es`) and revealed the private bot's locale. (Redacted after review; the detail lives in the private ledger.)
  - SPEC 6.5 together with D-005 adds "a community programme", five audiences, a programme-phase switch, "no public
    contact email" and "no published privacy policy". Together these narrow the private bot to a findable target.
  - `docs/FIDELITY-PRINCIPLES.md` §20 points to "a sibling private project's AXIOMS.md".
  - `docs/research/RUNTIME-PATTERNS.md` reproduces the private prototype's file tree (`turn-gate.ts`,
    `bubble-policy.ts`, `canned-reply.ts`).
  - `docs/research/GENUI-vercel-ai.md` gives the prototype's exact pins (`ai` 7.0.107).
- **Fix.** Fix the D-006 versus SPEC 22 contradiction. Move the verbatim owner quotes and the 6.5 requirement list
  into `private/`, and keep a neutral summary publicly. Add these fingerprints to the private ban file. The `NOTICE`
  copyright name is expected and fine.

### R-27 Copied code check. No finding

No source code from the credited repositories appears in the docs. The research notes cite file and line references
and restate behaviour in prose. The only code-shaped content is the runtime tree in `RUNTIME-PATTERNS.md` and SPEC
16.2. It comes from the owner's own prototype, its reuse was decreed (D-003), and it carries no third-party licence
duty. `NOTICE` and `CREDITS.md` agree on every repository named in `GENUI-SYNTHESIS.md`, including the five not in
D-002's list. The LGPL project is credited for ideas only, which is correct.

### R-28 The R2 corpus will force false positives that get the figure rule switched off. MINOR

- **Exploit.** Domain tokens such as "3D printer", "A4", "M6 bolts", "24/7" and "2nd floor" contain digits that no
  tool result licenses. The SPEC's own corpus has "Do I need an induction for the 3D printer?", so every assistant
  turn that repeats "3D printer" is an ERROR. Section 26 R2 predicts exactly this pressure.
- **Fix (deterministic).** A lock-level `terms` allow-list (`LangList`, with provenance) of digit-bearing names that
  are not figures, matched as whole tokens before figure extraction.

---

## Ambiguities that let two builders disagree

- "`negations`" (6.3, 22.4). Do they cancel a match in the whole message, or only in the same sentence? Take "I
  don't need a person for booking, but I need a person about my injury". With message scope it is suppressed; with
  sentence scope it fires. Specify sentence scope.
- "contains … verbatim" (CM-DISC-001, CM-HANDOFF-004). Is it a substring of the raw text, or of folded text? Is it
  checked against `contentKeys`, or found in the text? Specify: a folded substring found in the text, never inferred
  from `contentKeys`.
- `production-ready` versus exit 6. Can a bot be `concept-ready` when G2 or G4 is inconclusive? Specify that exit 6
  in any gate means `blocked`.
- `app/generated/MANIFEST.json` "is a copy" of `derived/MANIFEST.json` (6.1), yet CM-DERIVE-004 reads template hashes
  from it. It cannot be both.
- "Approved content spans are not counted" (CM-TURN-005). Are spans found by searching the text, or taken from
  `contentKeys`? If they come from `contentKeys`, a runtime can exclude model text by claiming a key.

## Honesty of the spec's claims

| Claim | Holds? |
|---|---|
| 9.5 "Every gate is a pure function of (lock, artefact, engine version)" | No for G4 (vitest, `node_modules`) or across Node builds (Unicode). See R-23. |
| 13.4 "NFKC maps … other-script digits" | False. See R-04. |
| 2 "Gesture … proved by a server-minted action token" | Only at runtime, never in a gate, and not proof of a human. See R-10 and R-11. |
| 6.4.23 "Any URL shown anywhere must be one of these" | Enforced for payloads only. See R-06. |
| 17.1 "G4 proves the rule layer" | Partly: CM-REPLAY-001, 002 and 004 compare with author-written expectations. See R-21. |
| 19 Blind-spot probe catalogue | It plants faults the gates were designed to catch. It omits the uncaught ones (R-03, R-04, R-06, R-07, R-14). Add them so `GATE-BLIND-SPOTS.md` is honest. |
| 28.9 "Content correctness is the largest blind spot" | Honest, and well placed. |

## Blind spots to add to the generated report by name

The transcript proves consistency, not behaviour (R-01). Recogniser recall beyond the corpora (R-14). Human intent
behind a gesture (R-10). Owner approval and provenance authenticity (R-20). Source authenticity: an agent can place
invented pages in `sources/` (v1 reads local files only). Paraphrased human self-claims (R-15). Paraphrased
commitment claims (R-07). Figure words outside the lexicon ("a couple of", "half price") (R-04).

---

## The five attacks v1 must close before shipping

1. **R-07, a booking claimed without a commit.** Add the claim recogniser per commitment, the G2 rule, and the wire
   replacement. This is the most likely live-model failure, and it is invisible to users until they turn up.
2. **R-06, URLs and contacts in prose.** Apply the allow-list to assistant text in G2 and on the wire, and render
   plain text.
3. **R-02, facts invented in the lock.** Every fact figure must trace to a cited candidate's `figures[]` or an
   interview summary, and every `verbatim` entry must be a substring of its source.
4. **R-01 and R-08, re-derive the transcript instead of trusting it.** Replay state with `transition()`, derive
   `route` from node voice, recompute `facts_lookup`, validate tool outputs against `output_schema`, require model
   tool calls to sit within `activeTools` and `callable_by`, and keep `hand-written` out of status. G1 compares the
   whole tree (R-18), so the runtime that writes transcripts is pinned.
5. **R-21, R-12 and R-13, the vacuity floor.** Add the lock-derived coverage floor and the engine-generated
   adversarial pack in G4, reject transcripts with no assistant turn, and refuse languages without an engine text
   profile.

Separately, a release blocker that is not a gate: **R-25.** Never publish the base64 ban list. Once it is pushed, it
is in history.
