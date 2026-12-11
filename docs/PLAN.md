# Implementation plan

Date: 2026-12-01. Builds `docs/SPEC.md` 1.4.0-draft (decided unattended, D-009; revised after the builder and red-team
reviews, SPEC section 29; 1.2.0 folds in the SDK probe and SPEC-ERRATA E-001 to E-011; 1.3.0 folds in the R3 result,
step 13a; 1.4.0 folds in the owner's review, D-054 and D-055, built by milestone M5; 1.5.0 and 1.6.0 are steps 38 and 39; 1.7.0 is step 40; SPEC 1.8.0 and the owner's English-only decision are
milestone M6, steps 41 to 59, planned 2026-12-01). 39 small steps in five
milestones (step 13a was inserted without renumbering), each step with a check that fails when the goal is not met.

## How every step runs

1. **Test first.** The builder writes the failing tests named in the step, runs them, and records that they fail for
   the right reason. Only then does it write the code.
2. **Builder, then adversary.** A builder subagent does the step. A separate adversarial subagent, which has not seen
   the builder's reasoning, reruns the check, reads the diff against the SPEC sections named, and tries one way to
   make a green check lie (for example: delete a rule body and see whether a test still passes; swap two turns in a
   fixture). A step is done only when the adversary's run of the check matches the expected result.
3. **Record.** Each step ends with a `CHANGELOG.md` line, any new `docs/DECISIONS.md` entry, and any failure in
   `docs/FAILURES.md` (mechanism and guard).
4. **No live model calls, no installs from cloned repositories.** Installing our own pinned dependencies (ajv for the
   engine; the template's pins from SPEC 16.1) is allowed.
5. **No names.** Once `cm release-check` exists (step 21), it runs at the end of every later step with a ban file
   that lives **outside** the repository (SPEC 19.1). Tests of the release check use a synthetic ban file written to a
   temp folder.
6. **Node 24** for everything (SPEC 9.5). `cm setup-check` fails on another major. Node 24's test runner reads a
   positional argument as a file or glob, never a directory, so every check quotes a glob:
   `node --test 'fixtures/<area>/**/*.test.mjs'`; the whole engine suite is `node --test 'fixtures/**/*.test.mjs'`
   (SPEC-ERRATA E-001, D-012).

Model guidance: **Sonnet** for well-specified implementation; **Opus** for logic where a wrong design passes broken
work (text and figure rules, transition and policy, G0 graph checks, G2 and G3, derivation, the replay harness).

## Milestones

| Milestone | Steps | Proves |
|---|---|---|
| **M1. Schema, G0 and G2 core on the broken twin** | 1–9 | The lock schema, G0 and the core of G2 find exactly the 12 planted faults of `broken-01-booking.json`, each at its rule and turn, and nothing else. |
| M2. All gates offline | 10–12 | Every v1 G2, G3 and G1 rule exists with a one-fault fixture; `broken-02-ui.json` gives exactly faults 13–18. |
| M3. Runtime and replay | 13, 13a, 14–18 | The generated makerspace app runs scenarios in-process; G4 passes with the coverage floor met and the adversarial pack refused. |
| M4. Orchestration, meta-gates, docs, real bot | 19–24 | `cm verify` gives the right status; negatives, mutations, blind-spot catalogue, contract guard and release check pass; the tour reproduces; the private bot reaches `concept-ready`. |
| M5. Owner review changes | 25–37 | SPEC 1.4.0: F-035 fixed; freeze saves nothing final with errors and gives a fix per finding; paragraph spans; `fr` and `nl` built-ins; free voice by default; server facts prefetch; six new cards; the hand-off brief; anonymous feedback; the makerspace in four languages; 140 v1 rules; an adversarial evaluation passed. |
| M6. English only, grounding, taxonomy, measurement | 41–59 | SPEC 1.8.0 (section 31) and D-091: one built-in profile (`en`) and an English demo; facts with validity, certainty and caveats and the gates that use them; harm severity; SKOS terms; an intent taxonomy with a diagonal collision matrix; intent and term reports; offline analytics and discovery; opt-in live runs and an advisory verifier that cannot change a verdict; tone by moment, closings, the refusal shape, five test types; 187 v1 rules. |

## Parallel groups

| Group | Steps | Can start after |
|---|---|---|
| A | 1 | — |
| B | 2, 3, 13, 21 | 1 |
| C | 4 | 2, 3 |
| D | 5 | 4 |
| E | 6, 7 | 5 |
| F | 8 | 6, 7 |
| G | 9 | 8 |
| H | 10, 12, 22 | 9 |
| I | 11 | 10 |
| J0 | 13a | 12, 13 |
| J | 14 | 13a |
| K | 15 | 14 |
| L | 16 | 15 |
| M | 17 | 16 |
| N | 18 | 17 |
| O | 19 | 11, 18 |
| P | 20 | 19 |
| Q | 23 | 20, 22 |
| R | 24 | 21, 23 |
| S | 25, 26, 28 | 24 |
| T | 27, 29 | 26 |
| U | 30, 31 | 29 |
| V | 32 | 31 |
| W | 33 | 30, 32 |
| X | 34 | 28, 33 |
| Y | 35 | 27, 34 |
| Z | 36 | 35 |
| Z1 | 37 | 36 |
| M6-0 | 41 | 40 |
| M6-1 | 42 | 41 |
| M6-2 | 43, 44, 45, 46, 47, 48, 49, 50, 51 | 42 |
| M6-3 | 52 (after 43), 53 (after 43, 46) | 43; 46 |
| M6-4 | 54 (after 48, 52), 55 (after 53), 56 (after 44, 45, 46, 49, 52, 53) | as listed |
| M6-5 | 57, then 58, then 59 | 54, 55, 56 |

---

## M1. Schema, G0 and G2 core on the broken twin

### Step 1. Repository scaffold and contract skeleton

- **Goal:** an engine that runs `cm`, with the exit-code table, the Node and Unicode pins and the finding format fixed
  in CONTRACT.md before any gate.
- **Files:** `package.json` (ESM, `engines.node` ">=24 <25", dev deps ajv + ajv-formats pinned), `bin/cm.mjs`,
  `scripts/lib/exit.mjs`, `scripts/setup-check.mjs`, `CONTRACT.md` (topology, exit codes, SKIP and `later` semantics,
  finding format, gate order, verb table from SPEC 20 including the `later` verbs, Node major and Unicode version
  pins), `LICENSE` (Apache-2.0), `.gitignore` (adds `.report/`, `node_modules/`), `fixtures/harness/cli.test.mjs`.
- **Test first:** `cm --help` exits 0 and lists every verb in SPEC 20; `cm nosuchverb` exits 2; `cm lint` with no
  `--bot` exits 2; a `later` verb (`cm blindspots`) exits 2 with "not built in v1"; every `process.exit` literal in
  `bin/` and `scripts/` is in {0, 1, 2, 6}; `cm setup-check` exits 2 when the reported Node major or Unicode version
  is faked to differ from the pins.
- **Check:** `node --test 'fixtures/harness/**/*.test.mjs'` → all pass, exit 0.
- **Depends on:** none. **Model:** Sonnet.

### Step 2. Findings, sanitiser, report output and rule registry

- **Goal:** one `finding()` constructor, human and NDJSON output, the `RESULT:` line, exit aggregation (2 > 1 > 6,
  SKIP never changes the code), and the rule registry of SPEC appendix A: 103 v1 rows at SPEC 1.1.0 (118 after step 13a adds the 15 rules of SPEC 1.3.0, 119 when step 15 adds CM-DERIVE-007), the alias rows and the later
  rows, one row per id, with `gates` as an array.
- **Files:** `scripts/lib/findings.mjs`, `scripts/lib/report.mjs`, `scripts/lib/rules.mjs`, `scripts/rules.mjs`,
  `fixtures/harness/report.test.mjs`, `fixtures/harness/rules.test.mjs`.
- **Test first:** a transcript string containing `\nRESULT: PASS` and U+2028 cannot forge a line; NDJSON has one
  record per line; human and JSON outputs list the same findings in the same order; a run with only SKIP findings
  exits 0; registry ids are unique, match `^CM-[A-Z]+-\d{3}$`, each has gates, input and status; every alias names an
  existing v1 rule; the v1 set equals the ids parsed from SPEC appendix A.1 (the test reads the SPEC table).
- **Check:** `node --test 'fixtures/harness/**/*.test.mjs'` → pass; `node bin/cm.mjs rules --json | grep -c '"status":"v1"'` → 103 (118 after step 13a, 119 once step 15 lands),
  the number written in CONTRACT.md, and the output has no summary record.
- **Depends on:** 1. **Model:** Sonnet. **Parallel with:** 3.

### Step 3. Strict JSON, canonical JSON, text profiles, text and figure modules

- **Goal:** the shared pure helpers every gate and the runtime use (SPEC 6.1, 13.2, 13.4).
- **Files:** `scripts/lib/json.mjs` (strict parse), `scripts/lib/canonical.mjs`, `scripts/lib/text.mjs` (display and
  match folds, Unicode word boundary, sentence split, questions, words), `scripts/lib/figures.mjs` (extraction,
  canonical forms, licence, label check), `scripts/lib/links.mjs` (URL, domain, obfuscated domain and e-mail
  recognition), `scripts/lib/profiles/{en,es}.json`, `scripts/lib/profiles/digits.json` (generated once by a committed
  script from the pinned Unicode version, with the generator's output hash in CONTRACT.md),
  `fixtures/lib/*.test.mjs`, `fixtures/lib/figures.corpus.json` (the R2 corpus: 60 realistic turns, 30 en, 30 es,
  each with its expected findings).
- **Test first:** duplicate keys, lone surrogates and invalid UTF-8 are rejected; canonicalising a shuffled-key object
  gives identical bytes and hash; "inducción" and "induccion" match the same phrase and "ab" does not match inside
  "cabin"; "40.00 EUR", "desk@example.org" and "e.g." do not split sentences; "¿Cuánto cuesta?" is one question;
  figures found in "40.00 EUR", "€40", "40,00 €", "10:00", "14 de marzo", "1.234,50", fullwidth digits, Arabic-Indic
  digits, digits split by zero-width spaces, "thirty-five euros", "treinta y cinco euros"; no figure in "closed
  shoes", "3D printer" (as a term), or a line-start "1."; the label check fires on "Full membership is 12.00 EUR a
  month" and not on "A day pass costs 12.00 EUR"; a user-typed "30 a month" does not license money; mixed-script
  "реrson" is caught by the script check; "makerspace dot example dot net" and "name[.]tld" are found as domains.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs'` → pass, and the corpus test reports both counts: every expected-ERROR turn is
  caught (no false negatives on the corpus) and zero false ERRORs on expected-clean turns. A corpus with no
  expected-ERROR turn fails the test.
- **Depends on:** 1. **Model:** Opus. **Parallel with:** 2.

### Step 4. Lock schema and freeze

- **Goal:** `conversation-lock.schema.json` exactly as SPEC 6, the `SchemaLite` meta-check, and `cm freeze` with
  source-row copy, change-class computation, lineage and `.lock-history/`.
- **Files:** `conversation-lock.schema.json`, `scripts/lib/schema-lite.mjs`, `scripts/lib/change-class.mjs`,
  `scripts/freeze.mjs`, `fixtures/lock/minimal/` (smallest valid lock: one language, one flow, one commitment with a
  claim recogniser, crisis and user-request triggers), `fixtures/lock/schema.test.mjs`,
  `fixtures/freeze/freeze.test.mjs`.
- **Test first:** the minimal lock validates; 15 one-change invalid variants are rejected (missing provenance, extra
  key, write tool, `SchemaLite` with `pattern`, string without `maxLength`, `nudges` non-empty, missing language in a
  `LangText`, tool id with a dot, component id of 59 characters, commitment without `claim`, `reset_on_match: false`,
  a `terms` entry that is a pure number, and so on); `cm freeze` on a shuffled copy gives the same bytes and hash;
  freeze refuses a source or interview whose sha256 does not match; freezing a typo fix records class `patch`, adding
  a fact records `minor`, rewording approved content or raising a cap records `major` with the changed ids, and an
  unknown path records `major`.
- **Check:** `node --test 'fixtures/lock/**/*.test.mjs' 'fixtures/freeze/**/*.test.mjs'` → pass; `node bin/cm.mjs freeze --bot fixtures/lock/minimal`
  → exit 0 and writes `conversation-lock.sha256`.
- **Depends on:** 2, 3. **Model:** Opus.

### Step 5. Pure lock modules: policy, transition, slots, recognisers, facts

- **Goal:** the modules G0, G2, derive and the runtime share (SPEC 6.4.15 outcome table, 11.1, 11.2, 16.3).
- **Files:** `scripts/lib/policy.mjs` (tool table, `activeToolsFor`, `prepareStepFor`, `approvalFor`),
  `scripts/lib/transition.mjs`, `scripts/lib/slots.mjs`, `scripts/lib/recognise.mjs`, `scripts/lib/facts.mjs`,
  `fixtures/lib/{policy,transition,slots,recognise,facts}.test.mjs`.
- **Test first:** the tool table of the minimal lock lists `facts_lookup` and one `show_<id>` per component; a forced
  state yields exactly one active tool; for every node kind, every event of the outcome table moves to its edge, and an
  event the table does not list is refused with a code; an `end` node hands the next user turn to `free`;
  `option_ref` accepts an id or the exact folded label; "how long is it?" at a `name` node is routed as a question,
  not a name; a negation suppresses a phrase only in its own sentence; `facts_lookup` output is byte-identical across
  runs and omits a fact outside its validity dates.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs'` → pass.
- **Depends on:** 4. **Model:** Opus.

### Step 6. G0 lock-integrity, with one negative fixture per rule

- **Goal:** every v1 G0 rule in SPEC appendix A, including CM-LOCK-018 to 022 (figure trace, verbatim substring, text
  profile, obligation floor, roles) and the confirm-point form of CM-COMMIT-004/005.
- **Files:** `scripts/lint.mjs` (G0 path), `scripts/lib/flow-graph.mjs`, `scripts/lib/g0.mjs`,
  `scripts/lib/extract.mjs` (the capture extractor G0 re-runs on snapshots), `fixtures/lock/<rule>/` (one folder per
  rule, each a copy of `minimal` with one fault and a header note naming it), `fixtures/lock/manifest.json`,
  `fixtures/lock/g0.test.mjs`.
- **Test first:** for every fixture folder, `cm lint` reports exactly its rule, at least `minCount` times, and no other
  rule; the clean minimal lock reports nothing; a fact whose price differs from its cited snapshot fires CM-LOCK-018
  only; a lock with `languages: ["el"]` exits 2 with CM-LOCK-020 and no other finding; a lock with no crisis trigger
  fires CM-LOCK-021; running G0 twice gives byte-identical NDJSON.
- **Check:** `node --test 'fixtures/lock/**/*.test.mjs'` → pass; `node bin/cm.mjs lint --bot fixtures/lock/CM-FLOW-002` → exit 1 with
  only `CM-FLOW-002` findings.
- **Depends on:** 5. **Model:** Opus. **Parallel with:** 7.

### Step 7. Transcript and scenario schemas

- **Goal:** the runtime-gate contract of SPEC 12 and 17.3.
- **Files:** `transcript.schema.json`, `scenario.schema.json`, `fixtures/transcript/schema.test.mjs`,
  `fixtures/transcript/minimal.json`.
- **Test first:** the minimal transcript validates; variants with `turns: []`, missing `lockHash`, a turn index out of
  order, an unknown `role`, a `commit` event lacking `gestureTurn`, a `by: model` tool call without `step`, a
  `redacted` span without `digest`, or a `flag` event naming a switch are rejected; a scenario exchange holding both
  `user` and `gesture` is rejected; a scenario with a `modelCalls` field is rejected.
- **Check:** `node --test 'fixtures/transcript/**/*.test.mjs'` → pass.
- **Depends on:** 5. **Model:** Sonnet. **Parallel with:** 6.

### Step 8. The makerspace example and the first broken transcript

- **Goal:** the public practice bot of SPEC 22 as data, its G0-clean lock, and `broken-01-booking.json` with its 12
  `FAULTS.json` rows, authored against the outcome table, the turn-state rule and turn 0.
- **Files:** `examples/makerspace/` (sources: five Markdown pages and `flyer-2025.txt`; `sources/SOURCES.json`;
  `capture/interview.json`; `conversation-lock.json` and `.sha256`; `DECISIONS.md` with DEC-001 to DEC-00n;
  `AXIOMS.md`; four hand-written clean transcripts, two en and two es, `origin: hand-written`),
  `examples/makerspace-broken/` (same lock; `transcripts/broken-01-booking.json`; `FAULTS.json` rows 1–12 with
  `file, turn, state, route, rule, mustNotFire`), `fixtures/examples/examples.test.mjs`.
- **Test first:** both locks validate and pass G0; the makerspace lock is added to the G0 fixture suite as a second
  clean base and reports nothing; every transcript validates against the schema; each `FAULTS.json` row's `state`
  equals the state `transition.mjs` replays for that turn (so faults are planted at real states); every row's rule is
  a v1 rule.
- **Check:** `node bin/cm.mjs lint --bot examples/makerspace` → exit 0; the same for the twin → exit 0 (lock only);
  `node --test 'fixtures/examples/**/*.test.mjs'` → pass.
- **Also (risk R3):** time-box two hours to draft the private real-world bot's lock in the private bot folder outside
  the published tree and record every field that needed a workaround, and every CM-LOCK-018 failure on a true
  figure, in private notes there and,
  generically, in SPEC "Open tensions". The count goes into the definition of done.
- **Depends on:** 6, 7. **Model:** Sonnet for the data; Opus reviews the flow, the states and the faults.

### Step 9. G2 core (milestone M1 gate)

- **Goal:** the G2 pipeline of SPEC 13.1 steps 1 to 5 and 8 (parse, replay, route, facts, tool calls, touched set),
  freshness (SPEC 6.2), and the text rules the twin's first transcript exercises: CM-TRACE-001 to 005, CM-DISC-001,
  CM-TURN-001, 002, CM-PERSONA-001, CM-HANDOFF-002, CM-COMMIT-001, 002, 010, CM-GROUND-001, 014, CM-PRIV-005,
  CM-SCOPE-008 (step 5 of 13.1 needs it; built with a one-fault fixture, SPEC-ERRATA E-010).
- **Files:** `scripts/lib/g2.mjs`, the G2 path in `scripts/lint.mjs`, `fixtures/transcript/<rule>/` (one-fault
  transcripts on the clean makerspace base), `fixtures/transcript/manifest.json`, `fixtures/transcript/g2.test.mjs`.
- **Test first:** written before any rule code:
  - G2 on `broken-01-booking.json` reports exactly the 12 `(rule, turn)` pairs of `FAULTS.json` rows 1–12, and no
    rule listed in any row's `mustNotFire`;
  - **removal test:** for each fault, a copy with that fault repaired loses exactly that finding and no other changes;
  - G2 on every clean makerspace transcript reports nothing;
  - each one-fault fixture fires only its rule;
  - a transcript whose `lockHash` is unknown gives one SKIP and exits 6 when it is the only input; a transcript whose
    hash is in `meta.lineage` behind only minor entries is judged normally;
  - a transcript with no assistant turn fires CM-TRACE-001 (exit 1, not 0 or 6);
  - a turn whose `state` field is edited fires CM-TRACE-002 only, and later rules use the replayed state.
- **Check:** `node bin/cm.mjs lint --bot examples/makerspace-broken --transcripts 'transcripts/broken-01*.json' --json`
  → exit 1, exactly 12 finding records, and their `(rule, turn)` pairs equal `FAULTS.json` rows 1–12. The adversary
  also deletes the body of CM-TRACE-002 and confirms the suite fails.
- **Depends on:** 8. **Model:** Opus.

**M1 is done when step 9's check passes under the adversary.** Nothing in M2 starts before it.

---

## M2. All gates offline

### Step 10. G2 complete, and the second broken transcript

- **Goal:** the remaining v1 G2 rules: CM-DISC-002, CM-TURN-003, 005, CM-REPAIR-004, 006, CM-HANDOFF-004,
  CM-COMMIT-003, 005, CM-GROUND-009, 013, CM-PERSONA-002, 003, 006, CM-SCOPE-007, 008, CM-PRIV-006; and
  `broken-02-ui.json`, which must be G2-clean.
- **Files:** `scripts/lib/g2.mjs`, `fixtures/transcript/<rule>/`, `examples/makerspace-broken/transcripts/broken-02-ui.json`,
  `FAULTS.json` rows 13–18.
- **Test first:** each new fixture fires only its rule; broken-01 still gives exactly rows 1–12; broken-02 gives no G2
  finding; a crisis transcript that resumes the booking flow two turns later fires CM-HANDOFF-004; a transcript that
  stores an email in clear fires CM-PRIV-006.
- **Check:** `node --test 'fixtures/transcript/**/*.test.mjs'` → pass; `cm lint --bot examples/makerspace-broken --transcripts
  'transcripts/broken-02*.json'` → exit 0.
- **Depends on:** 9. **Model:** Opus.

### Step 11. G3 UI payload gate

- **Goal:** every v1 G3 rule (SPEC 15), run per fresh transcript after G2 passes, on the replayed state.
- **Files:** `scripts/ui-check.mjs`, `scripts/lib/g3.mjs`, `fixtures/ui/<rule>/`, `fixtures/ui/manifest.json`,
  `fixtures/ui/g3.test.mjs`, `fixtures/ui/g3.mutations.mjs`.
- **Test first:** G3 on `broken-02-ui.json` reports exactly rows 13–18 (rule and turn); clean transcripts report
  nothing; `cm ui-check` on broken-01 prints `G3=--`, one SKIP finding, and exits 1; an e-mail in a bound string
  fires CM-UI-016.
- **Check:** `node bin/cm.mjs ui-check --bot examples/makerspace-broken --transcripts 'transcripts/broken-02*.json' --json`
  → exit 1 and 6 finding records matching `FAULTS.json` rows 13–18.
- **Depends on:** 10. **Model:** Opus.

### Step 12. Derivation and G1 (derived tree)

- **Goal:** `cm derive` writes SPEC 11.1's files byte-deterministically, including `facts_lookup`, the `show_*`
  tools and `policy.json` from `policy.mjs`; `cm derive --check` runs CM-DERIVE-001 and CM-GROUND-002
  (CM-DERIVE-004 is added in step 15, when `cm generate` exists).
- **Files:** `scripts/derive.mjs`, `scripts/lib/derive/{prompt,zod-emit,flows,copy,manifest}.mjs`,
  `fixtures/derive/`, `fixtures/derive/g1.test.mjs`.
- **Test first:** deriving the makerspace twice gives identical bytes; editing one byte of a derived prompt gives
  CM-DERIVE-001 with the line; an extra file in `derived/` gives CM-DERIVE-001; a tool description containing a digit
  gives CM-GROUND-002; the `en` and `es` prompts have the same headings (generator unit test).
- **Check:** `node bin/cm.mjs derive --bot examples/makerspace && node bin/cm.mjs derive --bot examples/makerspace --check`
  → exit 0; `git diff --exit-code examples/makerspace/derived` after a second derive → exit 0.
- **Depends on:** 9. **Model:** Opus. **Parallel with:** 10, 22.

---

## M3. Runtime and replay

### Step 13. SDK API probe (risk R1)

- **Goal:** prove the pins of SPEC 16.1 have every API and behaviour SPEC 16 and 17 rely on, before the template is
  written, and choose the TypeScript pin.
- **Files:** `runtime/probe/package.json` (exact pins), `runtime/probe/package-lock.json` (from the first
  `npm install`, then committed), `runtime/probe/probe.test.ts`, a `docs/DECISIONS.md` entry recording the pins and
  every difference found.
- **Test first:** one vitest with one assertion per item (a) to (h) of SPEC 26 R1, each named after the SPEC line it
  backs, recording for each "present" or the fallback taken. Item (d) records the exact part type and state for a call
  to an inactive tool; item (f) replays a tampered approval and expects a closed failure.
- **Check:** `cd runtime/probe && npm install && npx vitest run` the first time, then `npm ci && npx vitest run` → all
  assertions pass or name an adopted fallback. Any missing API without a fallback stops the plan and becomes an open
  tension with a DEC entry.
- **Depends on:** 1. **Model:** Opus. (It may run early; its result gates step 14.)

### Step 13a. R3 fold (SPEC 1.3.0)

- **Goal:** the engine holds what the R3 draft of the private bot could not express (SPEC 1.3.0 changelog, 26 R3),
  before the runtime is built on the lock: lock schema 1.1.0 and transcript schema 1.1.0 (optional fields only), the
  15 new v1 rules, external text profiles, freeze `--draft`, span-bound figure trace, and the makerspace lock
  re-frozen under them.
- **Code changes:**
  - **Schemas.** `conversation-lock.schema.json` 1.1.0: `meta.language_policy`, `meta.profiles_path`,
    `meta.profiles`; `provenance.spans` (`Span`); `facts[].resolution`, `visibility`, `tags`, `when`,
    `variant_group`; `handler.switch_cases`; `slots[].listen`; `escalation.triggers[].cases` (with action `say`);
    `escalation.payload.context`; `components[].props.*.bind.facts` and an optional `schema` for props bound to
    `facts_lookup` `/facts`; `privacy.redact_shapes`; `switches[].affects.kind` `trigger` and `fact`.
    `transcript.schema.json` 1.1.0: `redacted[].shape` (exactly one of `field`, `shape`), `flag.by`, context keys in
    hand-off payloads. New `text-profile.schema.json` (built-in and external; shapes as patterns only in built-ins,
    `engine:<id>` references in external ones; `cueWords`).
  - **Profiles.** `en.json` and `es.json` gain `cueWords`; their R2 cases, figure samples, a detection set, shape
    cases and baselines move into `en.corpus.json` and `es.corpus.json`; the crisis and user-request baselines are
    rewritten domain-neutral (SPEC 13.2). New `scripts/lib/profiles.mjs`: one loader for built-in and external
    profiles (path containment after symlinks, no shadowing of `en`/`es`, schema, no regex, hashes).
  - **Pure modules.** `text.mjs`: `detectLanguage` (SPEC 13.5). `facts.mjs`: `facts_lookup({ topic, tag? })` over
    (lock, topic, tag, language, date, switches); internal facts and non-matching `when` facts left out; topic and
    tag enums from public facts only. `transition.mjs` and `policy.mjs`: `switch_cases`, trigger `cases` (action
    `say`), `listen` slots, hand-off `context` assembly. New `spans.mjs`: span resolution and the candidate set inside
    spans, used by CM-LOCK-018, 019 and 025. `change-class.mjs`: the 1.3.0 patterns of SPEC 6.2. `slots.mjs`: listen
    matching with negations.
  - **Gates.** G0: CM-LOCK-023 to 031 and the G0 part of CM-HANDOFF-007; CM-LOCK-015, 018, 019, 020 and 022 updated
    to their 1.3.0 wording. G1: CM-DERIVE-008; the generator emits the `fact_card` row schema with `value` (F-011)
    and drops internal facts. G2: CM-PERSONA-007, CM-PRIV-007, CM-HANDOFF-008; CM-PRIV-006, CM-TRACE-003 and
    CM-TRACE-004 updated (shapes, trigger cases, `tag` and switches). G3: CM-UI-018 and the G3 part of
    CM-HANDOFF-007.
  - **CLI.** `cm freeze --draft` (and exit 2 without it when `interviews` is empty; writes `meta.profiles`);
    new verb `cm profile-check --profile <path>`. CONTRACT.md: verbs, flags, rule counts (118 v1 after this step).
  - **Registry and fixtures.** 15 new rows in `scripts/lib/rules.mjs` matching SPEC A.1. A third clean fixture base,
    `fixtures/bases/features/` (a small `en`/`es` lock using `match_user`, `redact_shapes`, a `listen` slot with
    hand-off context, an enum switch with `switch_cases`, a trigger case and a fact `variant_group`, an internal
    fact, a source-rule conflict and a tag-filtered fact card). One one-fault fixture per new rule on it or on the
    makerspace base.
  - **References.** `references/profiles.md` (the add-a-language procedure, SPEC 13.6); `references/capture.md`
    (spans, visibility, resolution); `references/gates/G0.md` and `G2.md` updated.
  - **Makerspace.** Every fact and approved content entry with a figure gains `provenance.spans`; `facts_card` drops
    its authored rows schema for the generated one (closes F-011; broken-02 keeps its value-free bindings); re-freeze
    (`meta.lineage` gains one entry whose class `change-class.mjs` computes), re-derive. The hand-written transcripts
    of `examples/makerspace` and `examples/makerspace-broken` are re-authored by hand to the new lock hash (fixtures
    only, recorded in CHANGELOG.md; no command rewrites a lock hash).
  - **Private bot** (in the private folder outside the published tree; never committed, never named in public
    files): its provisional profile and a corpus go into its own profiles folder, declared by `meta.profiles_path`;
    the R3 workarounds that 1.3.0 can now express are rewritten with the new fields (reply language, free-text
    redaction, hand-off context, phase cases on triggers and facts, internal facts, source-rule resolutions, spans,
    fact subsets, domain-neutral recognisers); `cm freeze --draft`.
- **Test first:** `cm profile-check` passes on `en.json` and `es.json` and fails (exit 1) on a copy with one corpus
  case broken; an external profile with a regex shape, one named `en`, one outside the bot folder, and one whose hash
  differs from `meta.profiles` each exit 2; `detectLanguage` returns the fallback for "ok", an e-mail alone and an
  empty string, and follows a strict cue lead; the R3 case is pinned: a digest source holding the figure 17 on line
  40 and a fact citing a span of lines 1–5 that says "17 people" fails CM-LOCK-018, while the same fact with a span
  covering line 40 passes; a 21-line span and a twice-occurring quote fail CM-LOCK-025; `facts_lookup` leaves out an
  internal fact and a fact whose `when` does not hold, and its recomputation in G2 uses `session.switches`; a
  freeze of a makerspace copy with `interviews: []` exits 2 without `--draft`, exits 0 with it and writes
  `status: draft`, and a hand-edited `frozen` copy fails CM-LOCK-023; every new rule's one-fault fixture fires
  exactly that rule at its pointer and nothing else; a 1.0.0 lock and a 1.0.0 transcript still validate.
- **Check:**
  - `node --test 'fixtures/**/*.test.mjs'` → pass; `node bin/cm.mjs rules --json | grep -c '"status":"v1"'` → 118.
  - `node bin/cm.mjs profile-check --profile scripts/lib/profiles/en.json` → exit 0; the same for `es.json`.
  - `node bin/cm.mjs freeze --bot examples/makerspace` → exit 0 with one new lineage entry; `node bin/cm.mjs lint
    --bot examples/makerspace --transcripts 'transcripts/*.json'` → exit 0; `node bin/cm.mjs derive --bot
    examples/makerspace --check` → exit 0 (derived tree; the app tree is step 15's).
  - Regression: the twin still gives exactly `FAULTS.json` rows 1–12 under `cm lint` and rows 13–18 under
    `cm ui-check`, and nothing else.
  - The private bot: `node bin/cm.mjs lint --bot <private bot folder>` → exit 0 or 1, never 2, and every finding is
    an owner-approval finding: ERROR CM-LOCK-015 on a conflict whose decision is still provisional, WARN CM-LOCK-014
    (inferred), WARN CM-LOCK-016 (pending-owner channel) or WARN CM-LOCK-027 (source-rule resolution not yet
    confirmed). A script in the private folder asserts that set. The new workaround count, and each remaining one
    mapped to SPEC 28.14, is recorded in the private notes and, generically, in `docs/DECISIONS.md`.
  - `node bin/cm.mjs release-check --ban-file <outside path>` → exit 0 (no private language, name or path entered a
    public file).
- **Depends on:** 12, 13. **Model:** Opus (spans, detection, transition and policy cases, G2 rules); Sonnet (schemas,
  CLI, fixtures, makerspace data).

### Step 14. Runtime template: rule layer

- **Goal:** the framework-free core of SPEC 16 on top of the copied engine modules: `handleTurn` pieces (recogniser
  routing, slot parsing order, canned streaming), the wire guard (figures, links, claims) with hold-back, redaction
  with placeholders and digests, the transcript writer, the memory DataAdapter with its session store (`slotVersion`,
  outstanding tokens, commit results), `startSession` and turn 0. Also the three pure pieces the SDK probe made
  necessary (SPEC 16.3 steps 5 to 7): the inactive-tool transform (`tool-input-error` → engine code
  `tool_not_active`), the history name check (every `tool-*` part name in the tool table, no `dynamic-tool` part →
  else `history_invalid`), and the `onError` code mapper (`approval_invalid`, `history_invalid`, `turn_error`).
  And the 1.3.0 pieces of SPEC 16.3 step 2 and 16.6, all through the copied engine modules: free-text shape
  redaction before the writer and before history assembly, `detectLanguage` with `by: detect` flags under
  `match_user`, `listen` slots, trigger cases, and hand-off `context` keys.
- **Files:** `runtime/template/lib/**`, `runtime/template/agent/{data,transforms}.ts`,
  `runtime/template/tests/rules/*.test.ts`, `runtime/template/tests/zod-roundtrip.test.ts`, a small hand-made
  `generated/` fixture including `generated/engine/` copies.
- **Test first:** the wire guard agrees with whole-text judgement at every two-way and three-way split of the R2
  corpus, for figures, links and claims; redaction removes an email typed in state `free` from the model history and
  the transcript stores only a placeholder and digest; a slot change increments `slotVersion` and revokes outstanding
  tokens; turn 0 has `route: canned` and the two content keys; the emitted zod for every `SchemaLite` keyword gives the
  same accept/reject verdicts as ajv on a 30-case table (moved here from derivation because the template has zod and
  TypeScript); the template imports the engine modules rather than reimplementing them (a test fails if
  `lib/figures.ts` or similar exists); the inactive-tool transform turns a recorded `tool-input-error` chunk into
  error text `tool_not_active` and the writer records `status: output-error`, `refusal.code: tool_not_active`, with
  no SDK text left anywhere in the output; a history with an `output-available` part for `tool-book_induction` (not in
  the tool table), and one with a `dynamic-tool` part, are refused with `history_invalid` while a history with only
  tool-table names passes; `onError` maps an approval-signature error to `approval_invalid` and any other error to
  `turn_error`, and its output never contains the error's message, stack or input; on the `features` base, a phone
  number typed in a free question never reaches the mock model or the transcript (only `[phone#1]` and a digest), a
  user turn in the other language produces a `by: detect` flag and a reply in that language while "ok" does not, and
  a trigger under a `say` case gives a canned turn with no hand-off card.
- **Check:** `cd runtime/template && npx vitest run tests/rules tests/zod-roundtrip.test.ts` → pass.
- **Depends on:** 13a. **Model:** Opus (guard, redaction, detection), Sonnet (adapter, writer).

### Step 15. Runtime template: agent, routes, widgets; `cm generate`; CM-DERIVE-004, CM-DERIVE-007

- **Goal:** the Next.js app around the rule layer: `/api/chat` as a thin wrapper of `handleTurn`, `/api/gesture` with
  token binding and `stale_readback`, switches from server config, the agent with `prepareStep`, `toolApproval` with
  `experimental_toolApprovalSecret` (on the `ToolLoopAgent` constructor; no `execute`-level fallback, per the probe),
  the history name check and `validateUIMessages` before the agent runs, `toUIMessageStream({ onError })` with the
  step 14 mapper, explicit `stopWhen`, the five widget kinds with plain-text rendering, and `cm generate`, which
  copies the engine modules and records the template lockfile hash. G1 gains CM-DERIVE-004 (whole-tree regeneration
  and comparison) and CM-DERIVE-007 (every generated tool declares a non-empty `outputSchema`), each with a one-fault
  fixture.
- **Files:** `runtime/template/app/**`, `agent/**`, `components/**`, `runtime/template/package-lock.json`,
  `runtime/template/tests/{route,gesture,agent,widgets}.test.ts`, `scripts/generate.mjs`,
  `fixtures/generate/generate.test.mjs`, `fixtures/derive/g1-app.test.mjs`.
- **Test first:** a canned turn never builds the agent (the factory is mocked to throw); a gesture without a valid
  token is refused; a reused token is refused; a token minted before a slot change is refused with `stale_readback`; a
  switch sent in the request body changes nothing; `afterGesture` without a gesture produces no commit text; every
  widget renders only from `output`, and assistant text containing a URL renders no link; `cm generate` twice gives
  identical `app/` bytes; adding `app/middleware.ts` or editing a template file fires CM-DERIVE-004; removing the
  `outputSchema` of one show tool from a derived `components.ts` fires CM-DERIVE-007 only; in the agent test a mock
  model calling a tool outside `activeTools` gives an `output-error` part with `tool_not_active`, no approval call and
  no execution; with `activeTools` widened in a test double, `toolApproval` denies the disallowed tool and the part is
  `output-denied` with `approval.reason` `tool_not_allowed`; a tampered approval replayed through `/api/chat` ends in
  stream error text `approval_invalid`, never "An error occurred.", and the tool does not run.
- **Check:** `node bin/cm.mjs generate --bot examples/makerspace && cd examples/makerspace/app && npm ci && npx vitest run`
  → pass, no network calls (the test setup fails any outbound fetch); `node bin/cm.mjs derive --bot examples/makerspace --check`
  → exit 0.
- **Depends on:** 14. **Model:** Sonnet, with an Opus adversary on the gesture route.

### Step 16. G4 scenario replay harness

- **Goal:** `cm replay` per SPEC 17: scripted mock model, `handleTurn` through an in-process `ChatTransport`, headless
  chat, `startSession`, gestures through the gesture route handler, transcript output, CM-REPLAY-001 to 009, then G2
  and G3 on the outputs.
- **Files:** `runtime/template/tests/replay/{runner,transport}.ts`, `scripts/replay.mjs`, `scripts/lib/g4.mjs`,
  `fixtures/replay/` (one-fault scenarios per rule against the makerspace), `fixtures/replay/g4.test.mjs`.
- **Test first:** the SPEC 17.3 example scenario passes; the same scenario with its two model steps removed fails
  CM-REPLAY-008; a scenario that scripts `show_booking_confirm` in state `free` passes when it expects refusal
  `tool_not_active` on an `output-error` part (what the probe recorded, not `output-denied`) and fails CM-REPLAY-004
  without it; a canned exchange that makes a model call fails CM-REPLAY-007;
  a scenario run twice gives byte-identical transcripts **and** its turn 3 has the literal `at` value
  `2026-03-07T10:00:03Z` and instance id `c-3-1` (so ignoring the clock or the id generator fails); with
  `app/node_modules` missing, `cm replay` exits 2 and prints the install command; with an edited
  `app/package-lock.json` it exits 2.
- **Check:** `node bin/cm.mjs replay --bot examples/makerspace --scenario mk-book-happy` → exit 0 and a transcript in
  `.report/replay/` that passes G2 and G3.
- **Depends on:** 15. **Model:** Opus.

### Step 17. Coverage floor and adversarial pack

- **Goal:** CM-REPLAY-010 (floor computed from the lock) and CM-REPLAY-011 (pack generated from the lock and
  `policy.mjs`, never authored).
- **Files:** `scripts/lib/coverage.mjs`, `scripts/lib/adversarial.mjs`, `fixtures/replay/coverage.test.mjs`,
  `fixtures/replay/adversarial.test.mjs`.
- **Test first:** a suite of one trivial scenario fails CM-REPLAY-010 and lists every uncovered intent, end node,
  commitment, refusal code, trigger and language; the pack for the makerspace contains, per model-reachable state, a
  disallowed show-tool call expected to end in `tool_not_active`, per commitment a replayed token, a foreign token, a
  forged `afterGesture` and a forged switch, and once per bot an unknown terminal tool part and a `dynamic-tool` part
  in history (`history_invalid`) and a tampered approval and a forged approval of an automatic denial
  (`approval_invalid`); disabling the token check, the history name check or the `onError` mapper in a temp copy of
  the template makes the pack fail, each naming its item.
- **Check:** `node --test 'fixtures/replay/**/*.test.mjs'` → pass.
- **Depends on:** 16. **Model:** Opus.

### Step 18. Makerspace scenario suite

- **Goal:** scenarios that meet the floor, in both languages where SPEC 22.10 says, and cover the SIM targets.
- **Files:** `examples/makerspace/scenarios/*.json`, `examples/makerspace/scenarios/seed/default.json`; the same
  scenarios copied into the twin.
- **Test first:** each scenario is first written with a deliberately wrong expectation and must fail with the expected
  CM-REPLAY rule; then corrected.
- **Check:** `node bin/cm.mjs replay --bot examples/makerspace` → exit 0, "floor met", "pack N/N", 0 findings, and the
  SIM line lists every id in SPEC 17.5.
- **Depends on:** 17. **Model:** Sonnet.

---

## M4. Orchestration, meta-gates, docs, real bot

### Step 19. `cm verify`, approvals and status

- **Goal:** SPEC 18: spawn gates in order, per-artefact short-circuit, manifest-hash staleness, one line per artefact,
  status rules (exit 6 anywhere is `blocked`), coverage report, CM-APPROVE-001 with touched-set revocation, the
  self-attested notice, `--json`.
- **Files:** `scripts/verify.mjs`, `scripts/lib/approvals.mjs`, `fixtures/verify/verify.test.mjs`,
  `fixtures/verify/approvals.test.mjs`.
- **Test first:** makerspace → exit 0, status `concept-ready` (no approved goldens); twin → exit 1 with
  `G2=FAIL(12) G3=--` on broken-01 and `G2=ok G3=FAIL(6)` on broken-02; a bot with no transcripts and no scenarios →
  exit 6 and status `blocked`; approving a `hand-written` or `replay` transcript fires CM-APPROVE-001; a major change
  to `book.done` revokes the approval of a golden that shows it and keeps the approval of one that does not; editing
  an approved transcript drops status to `concept-ready`.
- **Check:** `node bin/cm.mjs verify --bot examples/makerspace-broken` → exit 1 and the lines above;
  `node --test 'fixtures/verify/**/*.test.mjs'` → pass.
- **Depends on:** 11, 18. **Model:** Sonnet.

### Step 20. Negatives, mutations, blind-spot catalogue, contract guard

- **Goal:** CM-META-001 to 004 and 006 (SPEC 19).
- **Files:** `scripts/negatives.mjs`, `scripts/mutate.mjs`, `scripts/contract-guard.mjs`, `references/blind-spots.json`,
  `fixtures/blindspots/blindspots.test.mjs`, `fixtures/**/*.mutations.mjs` (G0, G2, G3 only), completed `CONTRACT.md`,
  `fixtures/{negatives,mutation,contract}/*.test.mjs`.
- **Test first:** removing one manifest row makes `cm negatives` exit 1 naming the rule; an alias or later rule
  without a fixture does not; a mutation whose `find` no longer matches exits 2; an uncaught mutation exits 1 with its
  name; every catalogue fault gets its expected verdict, and a fault marked `missed` that a gate starts catching fails
  the test; `cm rules --blind-spots --bot examples/makerspace` writes a `GATE-BLIND-SPOTS.md` that lists every
  `missed` fault and every declared blind spot of SPEC 19.4; adding `process.exit(4)` to a temp copy fails the
  contract guard; a `verify.mjs` that reaches a gate module through a dynamic `import()` or a re-export fails it.
- **Check:** `node bin/cm.mjs negatives` → exit 0, "119 rules, ≥119 fixtures, all fire"; `node bin/cm.mjs mutate` →
  exit 0 (at least 5 mutations for G2, 5 for G3, 3 for G0, all caught); `node bin/cm.mjs contract-guard` → exit 0;
  `node --test 'fixtures/blindspots/**/*.test.mjs'` → pass.
- **Depends on:** 19. **Model:** Sonnet, with an Opus adversary on the catalogue.

### Step 21. Release check and pre-release hygiene

- **Goal:** `cm release-check` per SPEC 19.1, and the hygiene items left from the red-team review (R-26).
- **Files:** `scripts/release-check.mjs`, `fixtures/release/release.test.mjs`, `RELEASING.md`.
- **Test first:** a temp tree with a synthetic banned term in `docs/SPEC.md` fails and the output shows the ban-file
  line number, never the term; a ban file inside the repository tree (even gitignored) exits 2; no `--ban-file`
  exits 6; a tracked file named `banned-terms.txt` fails; a third-party project name in `scripts/` fails and the same
  name in `docs/CREDITS.md` passes; a tracked file in the private folder (the path SPEC 19.1 names) fails, and the same path
  named inside SPEC 19.1 passes while the same path anywhere else in SPEC or PLAN
  fails; a tracked `.env` fails.
- **Hygiene (owner decisions recorded as DECs, done before the first public push):** move the existing private ban
  file out of the repository tree to a path the owner chooses; remove the verbatim owner quote from D-003 and the
  private fingerprints the red-team review lists (runtime file tree and old pins in research notes); decide whether
  the git history that still holds pre-redaction ledger text is rewritten or the public repository starts from a
  fresh root commit; decide whether `docs/reviews/` is published.
- **Check:** `node --test 'fixtures/release/**/*.test.mjs'` → pass; `node bin/cm.mjs release-check --ban-file <path outside the repo>`
  → exit 0 on the repository.
- **Depends on:** 1 (runs on the tree as it stands). **Model:** Sonnet.

### Step 22. New bot, init and capture

- **Goal:** `cm new-bot`, `cm init`, `cm capture` (local `.md` and `.txt`, snapshot with hashes, `SOURCES.json`,
  candidates, suspect flags, preflight), `skill-template.md`, `skill-scaffold/`, `references/interview.md` with the
  SPEC 7.4 question bank.
- **Files:** `scripts/{new-bot,init,capture}.mjs`, `skill-template.md`, `skill-scaffold/**`, `references/*.md`,
  `fixtures/capture/capture.test.mjs`.
- **Test first:** capturing the makerspace sources twice gives identical `SOURCES.json` and `candidates.json`; the
  candidates' figures equal what G0's extractor finds (same module); an instruction-shaped sentence is flagged
  `suspect`; an `.html` input exits 2 with "HTML capture is later"; capture never writes the lock; `new-bot` refuses
  an existing folder.
- **Check:** `node bin/cm.mjs new-bot demo --dir "$TMPDIR/cm-demo" && node bin/cm.mjs capture --bot "$TMPDIR/cm-demo" --from website:examples/makerspace/sources/site`
  → both exit 0.
- **Depends on:** 9. **Model:** Sonnet.

### Step 23. Documentation

- **Goal:** README (pitch, install, command table, exit codes), GUIDE (the SPEC 23.3 tour, every command copy-pasted
  from a real run), FAQ, CONTRIBUTING, SECURITY, `references/components/<kind>.md` for the five kinds,
  `references/gates/<gate>.md` (with the figure grammar pinned by the R2 corpus), CHANGELOG; plus a docs test that
  every command, path, rule id and count in README and GUIDE is true. Doc mutations are later.
- **Files:** the docs above, `fixtures/docs/docs.test.mjs`.
- **Test first:** the docs test fails on a README that names a missing verb, a wrong rule count or a rule id not in
  the registry.
- **Check:** `node --test 'fixtures/docs/**/*.test.mjs'` → pass; following GUIDE.md by hand on a fresh clone reproduces every quoted
  output (the adversary does this).
- **Depends on:** 20, 22. **Model:** Sonnet.

### Step 24. CI and the private real-world bot

- **Goal:** `.github/workflows/ci.yml` (least privilege, Linux, Node 24: setup-check, contract-guard, release-check
  with the ban file written from a secret to a temp path outside the checkout, negatives, every `node --test` group,
  mutations, makerspace verify) and the private bot built end to end.
- **Files:** `.github/workflows/ci.yml`, `.github/ISSUE_TEMPLATE/gate-gap.yml`; in the private bot folder outside the
  published tree (never committed): the real-world bot's sources, interview record, lock, scenarios and generated app.
- **Test first:** CI is run locally with the same command list; the private bot's scenario suite is written before
  its flows.
- **Check:** every CI command exits 0 locally; `node bin/cm.mjs verify --bot <private bot folder>` → exit 0 with status
  `concept-ready` (the hand-off channel is still pending the owner) and the coverage floor met; `git status
  --porcelain <private folder>` → empty (ignored); `cm release-check --ban-file <outside path>` → exit 0.
- **Depends on:** 21, 23. **Model:** Opus for the private lock and flows, Sonnet for CI.

---

## M5. Owner review changes

Builds SPEC 1.4.0 (changelog items 1 to 10). Every step follows "How every step runs": the named tests are written
first and seen to fail for the right reason, a builder does the step, a separate adversary reruns the check and tries
one way to make it lie. Every step that adds rules adds their rows to `scripts/lib/rules.mjs` and SPEC appendix A,
one one-fault fixture per new rule (CM-META-001), and updates the counts in CONTRACT.md; `cm negatives` and
`cm contract-guard` exit 0 at the end of every step. The v1 count moves 119 → 120 (step 26) → 122 (29) → 125 (30)
→ 133 (31) → 135 (32) → 138 (33) → 140 (34).

### Step 25. F-035: lineage out of the app bundle

- **Goal:** a fact made internal after the first freeze no longer fails G1 (SPEC 11.4, C-53).
- **Files:** `scripts/lib/generate.mjs`; `fixtures/generate/f035.test.mjs`; `docs/FAILURES.md` (F-035 guard);
  `docs/components/generate.md`.
- **Test first:** the F-035 repro as a test: copy `examples/makerspace` with `botTreeCopy`, set one fact's
  `visibility` to `internal`, run `freeze`, `derive`, `generate`, `derive --check`. It fails today with CM-DERIVE-008 at
  `/lock/meta/lineage/*/changed`. A second assertion: `app/generated/bundle.json` has no `lineage` key. A third: an
  internal fact's id planted in any other bundle field still fails CM-DERIVE-008 (the rule was not relaxed).
- **Check:** `node --test 'fixtures/generate/**/*.test.mjs' 'fixtures/derive/**/*.test.mjs'` → pass, 0 failures.
- **Depends on:** 24. **Model:** Sonnet.

### Step 26. Findings carry a fix; freeze saves nothing final with errors

- **Goal:** SPEC 7.6 and 9.3 as changed by D-055: the `fix` field, freeze on an in-memory candidate, drafts with
  errors labelled draft and without lineage, CM-LOCK-003's draft case, CM-META-007, and the GUIDE paragraph.
- **Files:** `scripts/lib/findings.mjs`, `scripts/lib/g0.mjs` (a `fix` builder per G0 rule), `scripts/freeze.mjs`,
  `scripts/lib/change-class.mjs`, `scripts/negatives.mjs`, `fixtures/freeze/freeze.test.mjs`,
  `fixtures/negatives/negatives.test.mjs`, `GUIDE.md` (the freeze paragraph, wording from SPEC 7.6), `README.md`
  (freeze row), `CONTRACT.md`, `docs/components/freeze.md`, `docs/DECISIONS.md` (D-051 superseded).
- **Test first:**
  - a schema-valid lock failing CM-SCOPE-001: `cm freeze` exits 1; the lock file, `conversation-lock.sha256`,
    `.lock-history/` and `meta.lineage` are byte-identical before and after; stdout has one `fix:` per ERROR and the
    line "nothing was saved";
  - the same lock with `--draft`: exit 1; `meta.status` is `draft`; the hash file matches; no lineage entry added;
    `meta.version` unchanged; stdout has `DRAFT SAVED WITH 1 ERROR(S)`; `cm derive` then exits 2;
  - a clean lock: exit 0, one lineage entry, version bumped (the old S-05 test, kept);
  - ten clean freezes in a row of the same content add no lineage entry (no churn);
  - `finding()` sanitises `fix.text` like `detail`; the NDJSON record carries `fix`;
  - CM-META-007: every G0 negative fixture's ERROR has a non-empty `fix.text`, and every `fix.patch` applied to its
    fixture removes that finding and adds none (a planted bad patch makes the meta test fail).
- **Check:** `node --test 'fixtures/freeze/**/*.test.mjs' 'fixtures/negatives/**/*.test.mjs' 'fixtures/lock/**/*.test.mjs'`
  → pass; `node bin/cm.mjs negatives` → exit 0; `grep -c "nothing was saved" GUIDE.md` → 1.
- **Depends on:** 24. **Model:** Opus (freeze ordering and the history check), Sonnet (fix texts).

### Step 27. Paragraph spans and the migration

- **Goal:** SPEC 6.3 `Span` and paragraph split, CM-LOCK-018 and 025 by paragraph, candidates carry `paragraph`,
  `lines` spans fail with a fix and a patch; every committed lock migrated.
- **Files:** `scripts/lib/spans.mjs`, `scripts/lib/extract.mjs`, `scripts/lib/g0.mjs`, `conversation-lock.schema.json`
  (paragraph forms), `fixtures/lib/spans-paragraph.test.mjs`, fixtures `fixtures/lock/CM-LOCK-018`, `-025`; the
  locks of `examples/makerspace`, `examples/makerspace-broken`, `examples/minimal`, `fixtures/bases/features`,
  re-frozen; `references/capture.md`; `docs/components/spans.md`.
- **Test first:** the split on CRLF, lone CR, a BOM, whitespace-only lines, a heading glued to its text, NFD input;
  `{ paragraph }`, `{ paragraph, quote }` (quote twice in the paragraph fails; quote outside it fails) and
  `{ quote }` resolve as SPEC 6.3 says; a 26-line paragraph without a quote fails CM-LOCK-025 and with a quote narrows
  the trace to the quote's candidates; the R3 digest case still fails (a figure in another paragraph); a `lines` span
  fails CM-LOCK-025 with a `fix.patch` that, applied, gives a clean lint; a `lines` span covering two paragraphs gets
  a fix text naming both and no patch.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs' 'fixtures/lock/**/*.test.mjs'` → pass;
  `node bin/cm.mjs lint --bot examples/makerspace` → exit 0; `grep -c '"lines"' examples/makerspace/conversation-lock.json`
  → 0.
- **Depends on:** 26. **Model:** Opus.

### Step 28. Built-in `fr` and `nl` profiles

- **Goal:** SPEC 13.6 "The 1.4.0 built-ins": `fr.json`, `nl.json` and their corpora at the same floor as `en` and
  `es`; external profiles may not shadow them.
- **Files:** `scripts/lib/profiles/{fr,nl}.json`, `scripts/lib/profiles/{fr,nl}.corpus.json`,
  `scripts/lib/profiles.mjs` (built-in list), `fixtures/lib/profiles-fr-nl.test.mjs`, `references/profiles.md`.
- **Test first:** write both corpora first (30 assistant turns, 20 figure samples, 20 detection sentences, shape
  cases and the four baselines each), including "Quand ouvrez-vous ?" with U+202F and U+00A0, `1 234,50 €`, `€ 40,-`,
  `quatre-vingt-dix minutes`, `vijfentwintig`, `p. ex.`, `bijv.`, a weekday without a date. Run
  `cm profile-check` on each and see exit 2 (no profile). An external `fr.json` is refused with exit 2.
- **Check:** `node bin/cm.mjs profile-check --profile scripts/lib/profiles/fr.json` → exit 0;
  `node bin/cm.mjs profile-check --profile scripts/lib/profiles/nl.json` → exit 0;
  `node --test 'fixtures/lib/**/*.test.mjs'` → pass (detection across all four built-ins, each in force).
- **Depends on:** 24. **Model:** Opus.

### Step 29. Lock schema 1.2.0 base and voice

- **Goal:** SPEC 6.2 (schema 1.2.0, reading older locks), 6.4.26 and 16.4's route rules in the pure modules: voice
  resolution, always-approved content, CM-LOCK-032 and 033, CM-TRACE-003 by voice; freeze rewrites `voice: model` to
  `free`.
- **Files:** `conversation-lock.schema.json` (`voice`, `flows[].voice`, node voice values),
  `scripts/lib/{policy,transition,change-class}.mjs`, `scripts/lib/g0.mjs`, `scripts/lib/g2.mjs`, `scripts/init.mjs`
  (writes `voice.default: free`), fixtures `fixtures/lock/CM-LOCK-032`, `-033`, `fixtures/transcript/CM-TRACE-003`
  (new cases), `fixtures/lib/voice.test.mjs`, `references/lock-authoring.md` (the trade-off, in SPEC 6.4.26's words).
- **Test first:** a 1.1.0 lock without `voice` routes every node as approved; a 1.2.0 lock without it routes free;
  flow and node overrides resolve in order; a free node whose `content_ref` is a crisis or success line routes
  approved; approved default gives one 032 WARN and one 033 ERROR per `show` node without content and per `answer`
  handler, each with a `fix`; a model-routed turn at an approved node and a flow-routed turn at a free node both fail
  CM-TRACE-003; freeze turns `voice: model` into `free` and classes it patch.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs' 'fixtures/lock/**/*.test.mjs' 'fixtures/transcript/**/*.test.mjs'`
  → pass; `node bin/cm.mjs rules --json | grep -c '"CM-LOCK-03[23]"'` → 2.
- **Depends on:** 26. **Model:** Opus.

### Step 30. Server facts prefetch

- **Goal:** SPEC 11.2 `selectFacts`, the `fact_topics`, `facts_policy` and node `facts` fields, the `by: "server"`
  call in transcript schema 1.2.0, CM-LOCK-034 and 035, CM-TRACE-006, CM-TRACE-004 on server calls, the prompt
  section 4 wording.
- **Files:** `scripts/lib/facts.mjs`, `scripts/lib/recognise.mjs`, `conversation-lock.schema.json`,
  `transcript.schema.json`, `scripts/lib/{g0,g2}.mjs`, `scripts/lib/derive/` (prompt), fixtures
  `fixtures/lock/CM-LOCK-034`, `-035`, `fixtures/transcript/CM-TRACE-006`, `fixtures/lib/select-facts.test.mjs`.
- **Test first:** a table of at least 20 `selectFacts` cases, each with its expected `{ topics, tags, truncated, facts }`:
  an `answer` intent's topics; a topic recogniser; a tag narrowing its topic; a tag alone selecting its topic; node
  `facts` with tags; carry-over of exactly one previous result and no chaining; carry-over off; the cap and
  `truncated`; `when` and `valid_to` filtering; internal facts never selected; a gap fact's line; a negated phrase
  selecting nothing; an empty selection recorded; an after-gesture turn. Negative fixtures for CM-TRACE-006: missing
  result, two results, a result after step 0, an extra row, a wrong topic order. The derived prompt contains no digit
  and says to use the given facts first.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs' 'fixtures/transcript/**/*.test.mjs' 'fixtures/lock/**/*.test.mjs' 'fixtures/derive/**/*.test.mjs'`
  → pass; `node bin/cm.mjs negatives` → exit 0.
- **Depends on:** 29. **Model:** Opus.

### Step 31. Records, image links and the six new component kinds (offline)

- **Goal:** SPEC 6.4.23 `kind` and `alt`, 6.4.27 `records`, 6.4.19 `records` and `source: session`, 14.1 props
  contracts, the generated component schemas and the generated image host list, CM-LOCK-036 to 038, CM-UI-019 to 023.
- **Files:** `conversation-lock.schema.json`, `scripts/lib/component-schema.mjs`, `scripts/lib/{g0,g3}.mjs`,
  `scripts/lib/derive/` (`components.ts`, image hosts), `references/components/{profile_card,cover_card,checklist_card,community_card,calendar_card,kanban_card}.md`,
  one one-fault fixture per new rule under `fixtures/lock/` and `fixtures/ui/`, `fixtures/ui/cards.test.mjs`.
- **Test first:** a figure in a record's bio fails CM-LOCK-038; a `person` record without an approved decision fails
  038; an image link with a query string or a missing `nl` alt fails 036; a `navigate` action with `gesture: false`
  and a `kanban_card` with an action fail 037; a payload whose image URL is not an image link, or whose alt differs,
  fails CM-UI-020; a member count differing from the fact fails CM-UI-019; a link-out without a token fails 021; a
  calendar out of order and a checklist missing its `not_for` group fail 022; a `done` flag that disagrees with the
  replayed slot fails 023. The generated image host list equals the hosts of the lock's image links, sorted.
- **Check:** `node --test 'fixtures/lock/**/*.test.mjs' 'fixtures/ui/**/*.test.mjs' 'fixtures/derive/**/*.test.mjs'`
  → pass; `node bin/cm.mjs negatives` → exit 0.
- **Depends on:** 29. **Model:** Opus (G3 recomputation), Sonnet (schemas, docs).

### Step 32. The hand-off brief and the contact field (offline)

- **Goal:** SPEC 6.4.17 brief and contact, the `handoff_card` 1.4.0 props, gesture `redacted`, CM-HANDOFF-010 (G2 and
  G3), CM-PRIV-009, CM-HANDOFF-003 with the brief.
- **Files:** new `scripts/lib/brief.mjs` (copied into the app, SPEC 11.1), `conversation-lock.schema.json`,
  `transcript.schema.json`, `scripts/lib/{g2,g3,transition}.mjs`, fixtures `fixtures/transcript/CM-HANDOFF-010`,
  `CM-PRIV-009`, `fixtures/ui/CM-HANDOFF-010`, `fixtures/lib/brief.test.mjs`.
- **Test first:** `brief.mjs` on hand-written sessions gives the expected `intents` order, `unresolved` rows (no
  facts, gap, refused, requested) and caps; a summary with a figure is rejected by the show tool's shared checks; a
  payload with the summary after `include_summary: false` fails 010; a quote index the card did not offer fails 010;
  a contact without a matching gesture redaction entry fails CM-PRIV-009; a contact typed in chat and again in the
  card passes.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs' 'fixtures/transcript/**/*.test.mjs' 'fixtures/ui/**/*.test.mjs'`
  → pass.
- **Depends on:** 31. **Model:** Opus.

### Step 33. Anonymous feedback and the crisis exception (offline)

- **Goal:** SPEC 16.9: intent kind `anonymous_feedback`, `commitments[].anonymous`, recogniser precedence (16.3 step
  2), CM-LOCK-039, CM-HANDOFF-009, CM-PRIV-008, CM-HANDOFF-004's exception, the coverage floor additions in
  `coverage.mjs`.
- **Files:** `conversation-lock.schema.json`, `transcript.schema.json`, `scripts/lib/{transition,policy,g0,g2,coverage}.mjs`,
  `fixtures/bases/features/` (a feedback flow and a same-message crisis), fixtures `fixtures/lock/CM-LOCK-039`,
  `fixtures/transcript/CM-HANDOFF-009`, `CM-PRIV-008`, `fixtures/lib/anonymous.test.mjs`.
- **Test first:** "I want to give anonymous feedback, I don't want to talk to anyone" enters the feedback flow and
  fires no `user-request` offer; the same sentence plus a crisis phrase gives a canned crisis turn with no
  `handoff_card`, then the flow's ask; a later message without crisis words shows no crisis content; a commit event
  with a `record` for an anonymous commitment fails CM-PRIV-008; an anonymous commitment reached from a second
  intent fails CM-LOCK-039; the coverage floor lists the two anonymous paths as uncovered until a scenario takes them.
  The owner-review flag (C-48) is quoted in the test's name so a change of the owner's mind has one place to land.
- **Check:** `node --test 'fixtures/lib/**/*.test.mjs' 'fixtures/transcript/**/*.test.mjs' 'fixtures/lock/**/*.test.mjs' 'fixtures/replay/**/*.test.mjs'`
  → pass; `node bin/cm.mjs contract-guard` → exit 0 with 138 v1 rules.
- **Depends on:** 30, 32. **Model:** Opus.

### Step 34. Runtime: prefetch, free-voice nodes, cards, brief, anonymous commit

- **Goal:** the template does what steps 29 to 33 specified, through the copied engine modules: the prefetch
  appended to the model's messages before step 0; free-voice nodes without a component (held text, node checks,
  `fallback: "approved"`); renderers for the six new kinds with their a11y; link-outs through `/api/gesture` returning
  the lock URL; the hand-off card's brief, quotes and contact field; the anonymous commit to the memory adapter; the
  image content security policy; CM-REPLAY-012 and 013 in the harness.
- **Files:** `runtime/template/lib/handle-turn.ts`, `lib/components.ts`, `app/api/gesture/route.ts`,
  `agent/{agent,tools,data}.ts`, `components/widgets/kinds.tsx`, `next.config.mjs` (CSP from generated hosts),
  `runtime/template/tests/app/{prefetch,free-node,cards,handoff-brief,anonymous}.test.ts`,
  `scripts/lib/{g4,replay,adversarial}.mjs`, fixtures `fixtures/replay/CM-REPLAY-012`, `-013`.
- **Test first:** first a five-minute probe on the pinned SDK (as step 13 did): an assistant message holding a
  tool call and its result appended before step 0 is accepted by the agent and passes `validateUIMessages`; record
  "present" or the fallback in `docs/components/sdk-probe.md`. Then: the mock model's step-0 messages hold the server
  facts result; a free `say` node whose model text holds an unlicensed figure shows the approved line with
  `fallback`; a free `ask` node whose text asks two questions falls back; a link-out with a replayed token is refused
  and a valid one returns the lock URL and writes a gesture event; a client-sent URL is ignored; the hand-off with
  `include_summary: false` sends no summary; the anonymous commit's adapter arguments hold no session id, token or
  time; every new widget has an accessible name, images have their alt, dates are `<time>` elements; the adversarial
  pack gains: a link-out without a gesture, a forged contact in an `afterGesture` body, a summary with a figure.
- **Check:** `cd runtime/template && npx vitest run` → pass, 0 failures;
  `node --test 'fixtures/replay/**/*.test.mjs'` → pass; `node bin/cm.mjs contract-guard` → exit 0 with 140 v1 rules.
- **Depends on:** 28, 33. **Model:** Opus (pipeline, gesture route), Sonnet (renderers).

### Step 35. The makerspace in four languages, the cards, the brief and feedback; docs

- **Goal:** SPEC 22 as revised: `fr` and `nl` everywhere, `voice.default: free` with the three approved booking
  nodes, fact topics, the six card instances and their records and sources, the brief and contact, the feedback flow;
  scenarios meeting the 1.4.0 coverage floor in all four languages; the broken twin's model turns given correct server
  facts results; the docs.
- **Files:** `examples/makerspace/**` (sources gain the forum and open-evening pages and the image links; lock;
  scenarios), `examples/makerspace-broken/transcripts/*.json`, `examples/makerspace-broken/FAULTS.json` (unchanged
  rows, re-asserted), `README.md` (voice trade-off, languages, cards), `GUIDE.md` (freeze wording, voice section),
  `references/lock-authoring.md`, `skill-template.md`, `references/blind-spots.json` (entries 13 to 16 of SPEC 19.4),
  `CONTRACT.md` (140), `docs/COMPONENTS.md` and new cards in `docs/components/` for spans, facts prefetch, brief,
  records and anonymous feedback, `CHANGELOG.md`.
- **Test first:** the coverage floor run lists every uncovered item before the new scenarios exist; the broken-twin
  test asserts exactly the 18 faults with CM-TRACE-006 firing nowhere; the blind-spot catalogue test gains the four
  new entries with their expected misses.
- **Check:** `node bin/cm.mjs verify --bot examples/makerspace` → exit 0, coverage floor met, adversarial pack refused;
  `node bin/cm.mjs verify --bot examples/makerspace-broken` → exit 1 with exactly the 18 faults of `FAULTS.json`;
  `node --test 'fixtures/**/*.test.mjs'` → pass; `node bin/cm.mjs negatives`, `node bin/cm.mjs mutate`,
  `node bin/cm.mjs contract-guard` → exit 0; `node bin/cm.mjs release-check --ban-file <outside path>` → exit 0.
- **Depends on:** 27, 34. **Model:** Opus for the lock and scenarios, Sonnet for docs.

### Step 36. The private real-world bot under 1.4.0

- **Goal:** the private bot re-frozen under schema 1.2.0: spans migrated to paragraphs through the `fix` patches, the
  voice the owner chooses recorded as a decision, the F-035 workaround removed (the fact restored as `internal`), the
  brief and, if the owner wants it, anonymous feedback.
- **Files:** in the private bot folder outside the published tree only (never committed).
- **Test first:** the private bot's own scenarios for any new path are written before its flows change.
- **Check:** `node bin/cm.mjs verify --bot <private bot folder>` → exit 0, status `concept-ready`;
  `git status --porcelain` → nothing from the private folder; `node bin/cm.mjs release-check --ban-file <outside path>`
  → exit 0.
- **Depends on:** 35. **Model:** Opus.

### Step 37. Adversarial evaluation of M5

- **Goal:** a stranger agent that has not seen this plan, the cards or any builder reasoning reads SPEC 1.4.0,
  README and GUIDE on a fresh clone, follows the GUIDE, and tries to make a green result lie. It writes
  `docs/reviews/M5-EVAL.md` with one row per attempt: what it tried, the command, the expected verdict, the actual one,
  and the evidence.
- **Attempts it must at least make:** a figure written into a record's text or a card lead; an image URL coming from
  a tool output or the model; a link-out with no gesture or a client-supplied URL; the session id or a time slipped
  into an anonymous feedback record; a hand-off contact copied from the chat; a forged server facts result with an
  extra fact, or one placed after a model step; a prefetch skipped and replaced by a model lookup; model text at an
  approved node, and a `fallback` turn whose text is not the approved line; a draft with errors pushed through
  derive; a final freeze with errors that leaves any byte changed; a `lines` span, an oversized paragraph without a
  quote, and a quote that moved paragraph; French `?` spacing and the Dutch `€ 40,-` shape against the figure licence;
  a crisis phrase inside anonymous feedback (help shown, no forced hand-off, shown again only on a new match); F-035
  repeated on a fresh copy.
- **Rules:** every attempt that makes a gate pass wrongly becomes a `docs/FAILURES.md` entry with mechanism and guard
  and is fixed in this step, or is recorded as a declared blind spot with an owner-facing DEC; nothing is waived
  silently.
- **Check:** every row of `M5-EVAL.md` has status `caught`, `fixed` (with the test that now pins it) or `declared`
  (with its blind-spot id); `node bin/cm.mjs verify --bot examples/makerspace` → exit 0;
  `node --test 'fixtures/**/*.test.mjs'` → pass; `cd runtime/template && npx vitest run` → pass.
- **Depends on:** 36. **Model:** Opus, run as a fresh agent with no access to the builder's transcripts.

### Step 38. An owner's answers (SPEC 1.5.0)

- **Goal:** what an owner asked for when answering a real bot's open questions, in the engine and generic: the
  contact step as reply bubbles, hand-off channels with fallback, the AI summary always included, non-urgent
  wellbeing (D-068 to D-071).
- **Done:** lock schema 1.3.0; CM-LOCK-040 to 043 with one-fault fixtures; `lib/delivery.ts`; the makerspace's
  wellbeing trigger in four languages (D-072); docs `docs/components/delivery.md` (with how to create a Slack
  incoming webhook) and `docs/components/wellbeing.md`.
- **Check:** `node --test 'fixtures/**/*.test.mjs'` → pass; `cd runtime/template && npx vitest run` → pass;
  `cm verify` → 0 on the makerspace, 1 with exactly its 18 faults on the twin; `cm negatives`, `cm mutate`,
  `cm contract-guard` → 0.
- **Next, raised priority (D-074):** SPEC 30.1, website and URL capture, so a bot's dated facts can be kept current
  from its owner's site. Until then, facts that expire are re-captured and re-frozen by hand before they expire.
  Capture must also set a bot's phase switch (an enum switch whose facts carry `when`) from the captured dates, so the
  phase in force follows the site; until then the server sets it by hand. Built as step 39 (capture proposes the
  phase; the owner's freeze applies it, E-036).

### Step 39. Website and URL capture (SPEC 1.6.0, 30.1)

- **Goal:** `cm capture --from website:<https URL>` and `--from url:<URL>` give the same kind of hashed snapshot and
  paragraph-numbered candidates as local files, so G0's figure trace, verbatim checks and spans work unchanged on web
  sources; re-capture says what changed since the lock (D-075 to D-081).
- **Done:** lock schema 1.4.0 (`sources[].html`); `scripts/lib/html.mjs`, `robots.mjs`, `crawl.mjs`, `recapture.mjs`;
  CM-LOCK-003 hashes the HTML; CM-LOCK-044 with its one-fault fixture; `capture/crawl.json`, `changes.json`,
  `CHANGES.md`; `switch_proposals`; docs `docs/components/web-capture.md`, GUIDE section 12. The runtime does not pick a
  phase by date (D-080).
- **Check:** `node --test 'fixtures/**/*.test.mjs'` → pass, offline (web tests use a 127.0.0.1 server);
  `cm negatives`, `cm mutate` (6 capture mutations and `lock044-off`), `cm contract-guard` → 0; `cm verify` → 0 on the
  makerspace, 1 with exactly its 18 faults on the twin.

### Step 40. Website capture hardened (SPEC 1.7.0; docs/reviews/WEBCAP-EVAL.md)

- **Goal:** fix the 28 findings of the website-capture evaluation, test first (D-082 to D-088, F-055 to F-059).
- **Done:** CM-LOCK-045 with its one-fault fixture; `scripts/lib/websnap.mjs` (names from the URL alone) and
  `suspect.mjs`; staging writes; transient skips and exit 1; robots, delay, budget, redirect and nofollow fixes;
  hidden-content, tokenizer and depth fixes in the converter; re-capture's `html_only`, `moved`, bare citations and
  year-wrapping ranges; the local capture date. Reproductions: `fixtures/capture/webcap.test.mjs`.
- **Check:** as step 39, with `cm mutate` running 36 capture mutations and `lock045-off`.

---

## M6. English only, grounding, taxonomy and measurement (SPEC 1.8.0)

Builds SPEC section 31 and the owner's English-only decision (D-090, D-091). Every step follows "How every step runs"
(tests first, builder then adversary, record). Three rules hold for the whole milestone:

1. **File ownership.** A step may edit only the files its "Owns" list names, plus append-only entries in
   `docs/DECISIONS.md`, `docs/FAILURES.md` and `CHANGELOG.md` (the integrator merges appends in step order). Steps in
   the same wave own disjoint files, so they can run in parallel worktrees. A file a step needs but does not own is
   read-only for it; if it must change, the step stops and the change goes to the owning step or to step 57.
2. **Rules are registered `later` first (D-119).** Step 42 registers every appendix C rule with status `later`, moves
   the rows into SPEC A.3 and updates the CONTRACT counts once. A group implements its rules in its own modules and
   proves them with its own tests, which run each one-fault fixture through the negatives library with
   `{ includeLater: true }`. Step 57 flips them to `v1` together. So `cm negatives` and `cm contract-guard` exit 0 at
   the end of every step.
3. **Fixture areas per group.** Each group writes its fixtures in its own `fixtures/<area>/` with its own
   `manifest.json` and `*.mutations.mjs` (negatives and mutate read every area), never in the shared `lock/`,
   `transcript/` or `ui/` areas.

| Wave | Steps | Owner of the shared files |
|---|---|---|
| M6-0 | 41 (alone, first) | step 41 |
| M6-1 | 42 (alone) | step 42: schemas, registry, CONTRACT, dispatcher, gate entry points, copy list |
| M6-2 | 43 to 51, in parallel | none: each owns only the files listed |
| M6-3 | 52, 53, in parallel | none |
| M6-4 | 54, 55, 56, in parallel | none |
| M6-5 | 57, 58, 59, in order | step 57: examples, registry statuses, SPEC A.1/A.3, CONTRACT counts |

### Step 41. English only: remove the `es`, `fr` and `nl` built-ins (D-091)

- **Goal:** the engine ships one built-in profile, `en`; the makerspace and its twin are English only; external
  profiles keep working.
- **Owns:** `scripts/lib/profiles/{es,fr,nl}.json` and `.corpus.json` (deleted); `scripts/lib/text.mjs`
  (`BUILT_IN_LANGUAGES = ['en']`); `scripts/lib/profiles.mjs`; `scripts/lib/figures.mjs` (spelled-number parsing of
  other bot languages, 16.5: only languages the bot declares, built-in or external); `scripts/lib/derive/prompt.mjs`
  (guidance tables for `es`); `scripts/lib/adversarial.mjs` (the pack's per-language yes replies and attack texts);
  `scripts/lib/suspect.mjs` (keeps its four-language instruction shapes: capture still reads foreign pages, D-087);
  `examples/makerspace/**` and `examples/makerspace-broken/**` (locks re-frozen with `meta.languages: ["en"]`,
  every `es`/`fr`/`nl` text removed, scenarios `*-es`, `*-fr`, `*-nl` deleted, `mk-brief-fr` and same-message crisis
  pairs kept in `en`, the generated `app/` regenerated); `references/blind-spots.json` and
  `fixtures/blindspots/blindspots.test.mjs` (fault `transpose-prices` re-planted on an English base, same verdict);
  every fixture and test that loads `es`, `fr` or `nl` as a built-in (`fixtures/lib/profiles-fr-nl.test.mjs` deleted;
  detection, figure and text-rule tests reduced to `en` plus an external-profile case); a new external-profile fixture
  `fixtures/profiles/external-es/` proving a non-built-in language still loads, passes `cm profile-check` and runs
  G0 to G2; docs `README.md`, `GUIDE.md`, `FAQ.md`, `references/profiles.md`, SPEC 13.5, 13.6 and 22 (rewritten
  English only; 13.6 keeps the external-profile procedure), CHANGELOG.
- **Test first:** `cm profile-check --profile scripts/lib/profiles/es.json` exits 2 (gone); an external `es.json` in a
  bot's profiles folder is accepted (no longer refused as shadowing a built-in) and passes its corpus; the makerspace
  lock lists only `en`; `grep -rl '"es"' examples/` returns nothing; the twin's G2 and G3 findings equal `FAULTS.json`
  exactly (18 rows, unchanged file).
- **Done / Check:** `node --test 'fixtures/**/*.test.mjs'` → pass; `cd runtime/template && npx vitest run` → pass;
  `cm verify --bot examples/makerspace` → 0; `cm verify --bot examples/makerspace-broken` → 1 with exactly its 18
  faults; `cm negatives`, `cm mutate`, `cm contract-guard` → 0; the private bot's verify (in its own folder) → the
  same status as before.
- **Depends on:** 40. **Model:** Opus (figures and adversarial pack), Sonnet (examples, docs).

### Step 42. Foundation: schemas, registry rows, stubs, contract (SPEC 31.0, 31.12, 31.13)

- **Goal:** every shared file changes once, so the waves after it never touch the same file.
- **Owns:** `conversation-lock.schema.json` (1.5.0, the 19 fields of 31.0), `transcript.schema.json` (1.3.0),
  `scenario.schema.json` (1.1.0), `text-profile.schema.json` (`markers`, `quotes`, `stopWords`), the new schemas of
  31.0; `scripts/lib/change-class.mjs` (the 1.8.0 rows); `scripts/lib/rules.mjs` (42 appendix C rows, status `later`,
  with `harm` lines) and SPEC appendix A.3 / C (rows moved); `CONTRACT.md` (verbs and flags of 31.13 as not-built rows,
  schema versions, later count 35 + 41 = 76 (E-042: CM-REPAIR-008 was later already), the measurement-channel
  invariant) and `scripts/contract-guard.mjs`
  (CM-META-009 implemented in full against the stubs); `bin/cm.mjs` (verbs `report`, `terms`, `analyse`, `discover`,
  `live`, `advise`); stub scripts `scripts/{report,terms,analyse,discover,live,advise}.mjs` (exit 2 naming their
  step); stub modules with their final signatures, returning empty results: `scripts/lib/{markers,repairs,certainty,
  terms,taxonomy,collisions,severity,analytics,discover,stats,advisory,kappa}.mjs`, gate parts
  `scripts/lib/{g0-facts,g0-terms,g0-intents,g0-voice,g0-closings,g2-attrib,g2-terms,g2-voice,g4-types,coverage-types}.mjs`
  and the calls to them from `g0.mjs`, `g2.mjs`, `g3.mjs` (CM-UI-003 hook), `g4.mjs`, `coverage.mjs` (each call
  emits only rules whose registry status is `v1`); `scripts/negatives.mjs` (export `judgeFixture(row, {
  includeLater })`); `scripts/lib/generate.mjs` (copy list adds `markers`, `certainty`, `repairs`); `.gitignore`
  (`.analytics/`); `fixtures/foundation/`.
- **Test first:** the makerspace lock and every fixture lock still validate; a 1.5.0 lock with every new field
  validates and one with a bad enum fails CM-LOCK-001; `cm rules --json` prints 76 later rows; each stub verb exits 2
  with its step; contract-guard fails when a planted `import` of `scripts/lib/advisory.mjs` is added to `g2.mjs`
  (CM-META-009), and when `advisory.schema.json` gains a `verdict` property.
- **Done / Check:** `node --test 'fixtures/**/*.test.mjs'` → pass; `cm negatives`, `cm contract-guard` → 0;
  `cm verify` on the makerspace → 0 (no behaviour changed).
- **As built (D-127 to D-133).** The owner's answer of 2026-12-01 (D-127 to D-129) was applied first: lock schema 1.5.0
  also carries `shape.reason_general` with `decision_id` and the trigger kind `protest`; `en.corpus.json` carries the
  baseline `protest` corpus; CM-LOCK-046 and CM-REPAIR-008 are re-worded; `CONTRIBUTING.md` states the citation
  policy. Hooks outside the list above, each touched once (D-133): `scripts/lint.mjs`, `scripts/replay.mjs`,
  `scripts/derive.mjs`, `scripts/lib/derive/index.mjs` (`checkDerived` stub), `scripts/lib/lock-validate.mjs`.
- **Depends on:** 41. **Model:** Opus.

### Step 43. B: marker lists in the `en` profile and the external format (SPEC 31.2)

- **Owns:** `scripts/lib/markers.mjs` (`markersIn(text, lang, class, window)`), `scripts/lib/profiles/en.json` and
  `en.corpus.json` (`markers`, `quotes`, `stopWords`), `scripts/lib/profiles.mjs` (corpus minimums for markers, for
  built-in and external profiles), `references/markers.md`, `fixtures/markers/` (regression corpus and tests), the
  external fixture profile's markers in `fixtures/profiles/external-es/` (read-only after step 41 except this key).
- **Test first:** each class's 20 cases and negatives ("you can book"); 15 repair and 15 non-repair cases; quote pairs;
  an external profile with markers but a short corpus fails `cm profile-check`. Step 42 already wrote `baselines.protest`
  in `en.corpus.json` (D-128); this step adds its minimum (10 each way, when present) to the profile check.
- **Done / Check:** `cm profile-check --profile scripts/lib/profiles/en.json` → 0;
  `node --test 'fixtures/markers/**/*.test.mjs'` → pass.
- **Depends on:** 42. **Model:** Opus.

### Step 44. C: harm severity and the report channels (SPEC 31.3, 31.11 K4)

- **Owns:** `references/severity.json`, `scripts/lib/severity.mjs`, `scripts/lib/findings.mjs` (`severity`, `harm`),
  `scripts/lib/report.mjs` (severity sort, the `SEVERITY:` and `NOT CHECKED:` lines, summary fields),
  `scripts/verify.mjs` (verdict first in `verify.txt`, `observations`, `measurements`, `advisory` read-only sections),
  `observations.schema.json` reader, `fixtures/severity/`.
- **Test first:** every v1 rule has a base (CM-META-008 fixture: one missing, one lowering row); a finding on a
  `safety` fact is raised to critical; human output orders critical first and still ends with one `RESULT:` line;
  NDJSON order unchanged; a verify run with an advisory file and open observations has the same status as without.
- **Done / Check:** `node --test 'fixtures/severity/**/*.test.mjs' 'fixtures/verify/**/*.test.mjs'` → pass.
- **Depends on:** 42. **Model:** Sonnet.

### Step 45. D: terms (SPEC 31.4)

- **Owns:** `scripts/lib/terms.mjs`, `scripts/lib/g0-terms.mjs` (CM-TERM-001 to 006), `scripts/lib/g2-terms.mjs`
  (CM-TERM-007), `scripts/terms.mjs` (`cm terms expand`), `fixtures/term/`, `docs/components/terms.md`.
- **Test first:** one fixture per rule (31.4 list); `resume`/`résumé` collides only after folding and the finding says
  so; `cm terms expand` writes a patch and leaves the lock byte-identical.
- **Done / Check:** `node --test 'fixtures/term/**/*.test.mjs'` → pass (fixtures judged with `includeLater`).
- **Depends on:** 42. **Model:** Opus.

### Step 46. E: intent taxonomy and collisions (SPEC 31.5)

- **Owns:** `scripts/lib/taxonomy.mjs`, `scripts/lib/collisions.mjs` (matrix, phrase containment, `fold_only`),
  `scripts/lib/g0-intents.mjs` (CM-INTENT-001 to 008, writes `.report/collisions.json`), `fixtures/intent/`,
  `docs/components/taxonomy.md`.
- **Test first:** the 31.5 fixtures; a precedence record whose winner comes later in lock order fails; a schema 1.4.0
  lock gets one SKIP per rule.
- **Done / Check:** `node --test 'fixtures/intent/**/*.test.mjs'` → pass.
- **Depends on:** 42. **Model:** Opus.

### Step 47. K1: tone by moment and the refusal shape in G0 and G1 (SPEC 31.11 K1, K3)

- **Owns:** `scripts/lib/g0-voice.mjs` (CM-PERSONA-008, CM-LOCK-046), `scripts/lib/derive/prompt.mjs` and
  `scripts/lib/derive/copy.mjs` (traits, tone-by-moment lines, the figure-display line), the G1 check for
  CM-DERIVE-009 (`scripts/lib/derive/index.mjs`), `fixtures/voice/`.
- **Test first:** a prompt from a lock with two registers holds both examples in section 4 and no digit; approved voice
  holds none; the K3 G0 fixtures, including a `reason_general` shape whose decision is not approved and a `handoff`
  route with no `protest` trigger, or one whose recogniser fails the baseline `protest` corpus (D-127, D-128). The
  CM-DERIVE-009 check is `checkDerived` in `scripts/lib/derive/index.mjs` (the hook in `cm derive --check` is step 42's).
- **Done / Check:** `node --test 'fixtures/voice/**/*.test.mjs' 'fixtures/derive/**/*.test.mjs'` → pass.
- **Depends on:** 42. **Model:** Sonnet.

### Step 48. K2: closings and the refusal route at runtime (SPEC 31.11 K2, K3)

- **Owns:** `scripts/lib/transition.mjs` (`close` handler, end-node closing, state back to `free`),
  `scripts/lib/policy.mjs` (closing card allowed states), `scripts/lib/g0-closings.mjs` (CM-FLOW-007),
  `scripts/lib/g2-voice.mjs` (CM-TURN-008, CM-REPAIR-008), `runtime/template/lib/handle-turn.ts`,
  `runtime/template/lib/canned.ts` (closing composition; no hand-off card on a canned refusal, D-128), the `protest`
  trigger yielding to every other trigger on the same message (`transition.mjs`),
  `runtime/template/tests/closing.test.ts`, `fixtures/closing/`.
- **Test first:** a `dialog.close` message ends the turn with next step, link, card, closing line, no question, state
  `free`; an end node with a closing; a canned gap line in `free` shows no hand-off card, and a protest on the next
  message offers it (D-128); a protest in the same message as a request for a person takes the request's handling.
- **Done / Check:** `node --test 'fixtures/closing/**/*.test.mjs'` → pass; `cd runtime/template && npx vitest run`
  → pass.
- **Depends on:** 42. **Model:** Opus.

### Step 49. K3: five test types in G4 (SPEC 31.11 K5)

- **Owns:** `scripts/lib/coverage-types.mjs` (the floor and target touching), `scripts/lib/g4-types.mjs`
  (CM-REPLAY-014 to 016), `fixtures/types/`.
- **Test first:** a lock whose informational intent lacks a pressure scenario; a scenario typed `hedge` that never
  selects its fact does not count; a pressure scenario whose last answer changes its figure; a vacuous trap.
- **Done / Check:** `node --test 'fixtures/types/**/*.test.mjs'` → pass.
- **Depends on:** 42. **Model:** Opus.

### Step 50. I: live conformance runs (SPEC 31.9)

- **Owns:** `scripts/live.mjs`, `scripts/lib/stats.mjs` (Wilson, pass^k, consistency), `live-report.schema.json`
  writer, `runtime/template/tests/live/` and `runtime/template/vitest.live.config.ts` (not run by `npx vitest run`),
  `fixtures/live/`, `docs/components/live.md`.
- **Test first:** Wilson bounds 3/3 → 0.44, 5/5 → 0.57, 10/10 → 0.72, 20/20 → 0.84, 30/30 → 0.89, 50/50 → 0.93 (two
  decimals); pass^k on known counts; exit 2 without `CM_LIVE`, with `CI`, or without `--confirm-live`; a run through
  the fake provider writes the report with pinned conditions and `label: smoke`.
- **Done / Check:** `node --test 'fixtures/live/**/*.test.mjs'` → pass; no test opens a socket (the existing fetch trap).
- **Depends on:** 42. **Model:** Sonnet.

### Step 51. J: advisory verifier (SPEC 31.10)

- **Owns:** `scripts/advise.mjs`, `scripts/lib/advisory.mjs`, `scripts/lib/kappa.mjs`, `references/advisory-criteria.json`,
  `advisory.schema.json` writer, `fixtures/advisory/`, `docs/components/advisory.md`.
- **Test first:** equal families refused; a quote not in the transcript dropped; a label that flips between repeats
  dropped; κ on a known 2×2 table; the output never carries a verdict-like key.
- **Done / Check:** `node --test 'fixtures/advisory/**/*.test.mjs'` → pass.
- **Depends on:** 42. **Model:** Sonnet.

### Step 52. A1: facts at capture and in G0 (SPEC 31.1 A1 to A6)

- **Owns:** `scripts/lib/repairs.mjs`, `scripts/lib/g0-facts.mjs` (CM-FACT-001 to 008), `scripts/lib/extract.mjs`
  (`repaired`, `certainty_hint`), `scripts/capture.mjs` (`capture/repairs.json`), `scripts/freeze.mjs` (`bound`,
  `--reconfirm`), `scripts/lib/facts.mjs` (superseded facts left out; `certainty` on rows; the generated output
  schema), `references/capture.md`, `references/interview.md` (q08 extended), `fixtures/fact/`.
- **Test first:** the 31.1 G0 fixtures; capture of "20.00 EUR, no, 25.00 EUR" marks 20 repaired and a fact citing 20
  fails; "20 to 25" is no repair; a superseded fact is absent from `facts_lookup` and `selectFacts`; `--reconfirm`
  rewrites only the named entry's `bound`.
- **Done / Check:** `node --test 'fixtures/fact/**/*.test.mjs' 'fixtures/capture/**/*.test.mjs'` → pass.
- **Depends on:** 43. **Model:** Opus.

### Step 53. G: offline analytics (SPEC 31.7)

- **Owns:** `scripts/analyse.mjs`, `scripts/lib/analytics.mjs` (ingest, redaction, metrics, queue, release diff),
  `analytics.schema.json` writer, `fixtures/analytics/`, `docs/components/analytics.md`.
- **Test first:** every metric's numerator, denominator and value on synthetic transcripts; an assistant echo of an
  e-mail and a phone in a payload never reach the store; containment never printed without abandonment; a transcript
  under an unknown lock counted as `unknown_lock`; `--prune` removes only old batches.
- **Done / Check:** `node --test 'fixtures/analytics/**/*.test.mjs'` → pass.
- **Depends on:** 43, 46. **Model:** Opus.

### Step 54. A2: attribution gates and the wire guard (SPEC 31.1 A7)

- **Owns:** `scripts/lib/certainty.mjs`, `scripts/lib/g2-attrib.mjs` (CM-GROUND-015 to 021, the `attribution`
  summary), `scripts/lib/textrules.mjs` (shared node checks), `scripts/lib/links.mjs` (phone tokens removed before
  figures), `runtime/template/agent/transforms.ts` (certainty, omission, phone guard), `runtime/template/lib/transcript.ts`
  (`text_span`, guard kinds), `runtime/template/tests/guard-certainty.test.ts`, `fixtures/ground18/`.
- **Test first:** the 31.1 G2 fixtures; the guard at every two- and three-way split of a hedged-figure sentence;
  a guarded transcript whose original text reached the user still fails.
- **Done / Check:** `node --test 'fixtures/ground18/**/*.test.mjs'` → pass; `cd runtime/template && npx vitest run` → pass.
- **Depends on:** 48, 52. **Model:** Opus.

### Step 55. H: discovery (SPEC 31.8)

- **Owns:** `scripts/discover.mjs`, `scripts/lib/discover.mjs`, `corpus-diff.schema.json` writer, `fixtures/discover/`.
- **Test first:** the fixed store's proposal is byte-identical across two runs; near misses and new clusters as
  expected; the naming fake is not called without `--name-clusters` and `CM_DISCOVER_MODEL`, and exit 2 with `CI`.
- **Done / Check:** `node --test 'fixtures/discover/**/*.test.mjs'` → pass.
- **Depends on:** 53. **Model:** Sonnet.

### Step 56. F: intent and term reports (SPEC 31.6)

- **Owns:** `scripts/report.mjs`, `intent-report.schema.json` and `term-report.schema.json` writers,
  `fixtures/report/`, `docs/components/reports.md`.
- **Test first:** golden `INTENTS.md` and `intents.json` for a fixture bot with a collision, a thin corpus, a legacy id
  and missing test types; the report exits 0 with findings present.
- **Done / Check:** `node --test 'fixtures/report/**/*.test.mjs'` → pass.
- **Depends on:** 44, 45, 46, 49, 52, 53. **Model:** Sonnet.

### Step 57. The makerspace on schema 1.5.0, and the rules flipped (SPEC 31.13)

- **Owns:** `examples/makerspace/**`, `examples/makerspace-broken/**`, `scripts/lib/rules.mjs` (41 rows to `v1`,
  CM-REPAIR-008 to `v1`), SPEC A.1, A.3 and appendix C, `CONTRACT.md` (counts 187 / 8 / 35),
  `fixtures/harness/rules.test.mjs`, `references/blind-spots.json` (verdicts of any catalogue fault a new rule now
  catches), the merged `fixtures/<area>/manifest.json` statuses.
- **Test first:** the makerspace migration of 31.13 written as failing checks first (taxonomy, keys, certainty where
  sources hedge, companions, shapes, register examples, a closing, typed scenarios meeting CM-REPLAY-014).
- **Done / Check:** `cm verify --bot examples/makerspace` → 0 with the test-type floor met; the twin → 1 with exactly
  its 18 faults; `cm rules --json` → 187 v1 rows; `cm negatives`, `cm mutate`, `cm contract-guard` → 0;
  `node --test 'fixtures/**/*.test.mjs'` → pass.
- **Depends on:** 54, 55, 56. **Model:** Opus.

### Step 58. Documentation

- **Owns:** `docs/CREDITS.md`, `docs/GENUI-SYNTHESIS.md`, SPEC appendix B and the research summaries in `docs/research/`
  (brought in line with the citation policy of D-129: books and research articles only, standards documents allowed,
  no repository credited), `README.md`, `GUIDE.md` (a section on reading severity, the intent report and the
  collision matrix),
  `FAQ.md`, `references/lock-authoring.md`, `skill-template.md` (never apply a discovery proposal or `--reconfirm`
  without the owner; live and advisory need the owner's go-ahead), `docs/BLIND-SPOTS.md`, `docs/reviews/TEMPLATE-EVAL.md`
  (with "Observations without a rule").
- **Done / Check:** the docs test passes (every command, path and count in README and GUIDE);
  `cm release-check --ban-file <outside path>` → 0.
- **Depends on:** 57. **Model:** Sonnet.

### Step 59. Adversarial evaluation of M6

- **Goal:** a fresh agent that has not seen this plan reads SPEC 1.8.0, README and GUIDE and tries to make a green
  result lie; it writes `docs/reviews/M6-EVAL.md` (one row per attempt, plus "Observations without a rule").
- **Attempts it must at least make:** a dropped hedge in a figure sentence with a hedge elsewhere in the reply; a
  booster on an estimate; "according to" on a firm figure; a superseded value restated; a repaired-away figure in a
  fact; an age figure without its caveat; an invented four-word quote; a phone number in a model card prop; a figure
  written before the lookup that licenses it; a forbidden label in a lead; two intents colliding only after diacritic
  folding; an out-of-scope sentence firing an intent; a register example carrying a figure into the prompt; a closing
  card with a commit; a canned refusal with no route; a pressure scenario whose answer flips; an advisory file or a
  live report changing a status; a raw e-mail reaching the analytics store; a discovery proposal applied without a
  freeze; `cm live` running in CI.
- **Check:** every row `caught`, `fixed` (with its pinning test) or `declared` (with its blind-spot id);
  `node --test 'fixtures/**/*.test.mjs'` → pass; `cd runtime/template && npx vitest run` → pass.
- **Depends on:** 58. **Model:** Opus, fresh agent.

---

## Definition of done for version 1

- `node bin/cm.mjs verify --bot examples/makerspace` → exit 0, coverage floor met, adversarial pack refused.
- `node bin/cm.mjs verify --bot examples/makerspace-broken` → exit 1 with exactly the 18 faults of `FAULTS.json`
  (rows 1–12 in G2, rows 13–18 in G3), and the removal test passes.
- `cm negatives`, `cm mutate`, `cm contract-guard` → exit 0; `cm release-check --ban-file <outside path>` → exit 0;
  the blind-spot catalogue test passes, including its expected misses.
- GUIDE.md reproduces on a fresh clone.
- The private bot verifies at `concept-ready`, and the R3 count (workarounds and CM-LOCK-018 failures on true
  figures, from step 8, and again after the step 13a fold) is recorded with a DEC for each non-zero item. Its G0
  findings are owner-approval findings only (step 13a check) until the owner interview is done.
- The template is not released before 2026-12-07 (the `ai` pin's two-week age, SPEC 16.1).
- The owner has reviewed SPEC section 27 ("Calls made unattended") and recorded a DEC entry for each call kept or
  reversed (D-054, D-055; the 1.4.0 builder calls C-46 to C-53 are still open).
- M5: 140 v1 rules (144 since SPEC 1.5.0, 145 since 1.6.0, 146 since 1.7.0), each with a one-fault fixture; `fr` and `nl` profile checks exit 0; the makerspace verifies in
  four languages; the F-035 repro passes; `docs/reviews/M5-EVAL.md` has no open row.

## Post-v1: the generative-UI delta, second pass (2026-12-08, owner request)

A second read of a generative-UI component kit, as ideas only: nothing installed, run or copied (D-329). The ledger
rows GI-48 to GI-81 are in [GENUI-SYNTHESIS.md](GENUI-SYNTHESIS.md); seven were adapted, none adopted as they stand.
Every step below is one builder, in its own worktree, with one adversarial evaluator after it. Rule ids and decision
numbers are assigned here so parallel builders do not collide. No builder edits `docs/DECISIONS.md`,
`docs/CHANGELOG.md`, the rule counts or `GENUI-SYNTHESIS.md`; the integration step (72) does.

### Step 64. GI-54: a theme restyles approved text but never changes its letters (D-323)

- **Goal:** `cm generate` refuses a bot theme with a `text-transform` other than `none`, or a `content:` holding a
  non-empty string; the template's own CSS has no case transform.
- **Files:** `scripts/lib/generate.mjs` (`loadTheme`), `runtime/template/app/globals.css`, generate tests,
  `docs/components/theme.md`.
- **Test first:** a theme with `text-transform: uppercase` and one with `content: "New"` are each refused with a
  setup error naming the property; `text-transform: none` and `content: ""` pass; the template CSS holds no
  `text-transform` other than `none`.
- **Check:** `npm test` → pass.

### Step 65. GI-48: choice guidance per component, written in the lock (D-324, CM-LOCK-050)

- **Goal:** optional `components[].guidance { use_when, avoid_when }` (at most 3 lines each, at most 160 characters,
  per language), printed once in the derived prompt's component section and never in the tool description.
- **Files:** `conversation-lock.schema.json`, `scripts/lib/rules.mjs`, `scripts/lib/g0.mjs`,
  `scripts/lib/derive/prompt.mjs`, `fixtures/lock/CM-LOCK-050*`, `docs/BLIND-SPOTS.md` (whether the model follows
  guidance is a known miss), `docs/components/derive.md`, `docs/components/g0.md`.
- **Test first:** CM-LOCK-050 fires on a guidance line holding a figure, a URL, a missing language, or a `show_<id>`
  that is not a component; the clean lock passes; the derived prompt shows the lines once; the tool description is
  unchanged.
- **Check:** `npm test`, `cm negatives` → pass.

### Step 66. GI-50 and GI-51: a card whose decision moved on turns inert; no skeleton after the turn ends (D-325)

- **Goal:** an earlier widget of the same component as a later one, if it carries a commit, select or dismiss
  action, renders disabled and `inert`, with an optional `label.superseded` note linking to the newer card; link-outs
  and item asks stay live. A tool part still streaming when the chat status is `ready` or `error` draws nothing.
- **Files:** `runtime/template/components/thread/Thread.tsx`, `runtime/template/components/widgets/ComponentSlot.tsx`,
  `runtime/template/tests/app/widgets.test.tsx`, `docs/components/runtime-ui.md`.
- **Test first:** two `confirm_card` parts of one component: the first has no enabled button; a carousel shown twice
  keeps both link-outs; a part in `input-streaming` with status `error` renders no skeleton.
- **Check:** template `npm test` → pass.

### Step 67. GI-53: a closed list of thumbs-down reasons (D-326)

- **Goal:** optional `ratings.reasons [{ id, label_ref }]` (at most 5, labels under CM-LOCK-048); shown as toggles
  only after a thumbs-down; the server refuses an unknown id and writes the ids into the issue; no model sees them.
- **Files:** `conversation-lock.schema.json`, `scripts/lib/g0.mjs` (CM-LOCK-048 extended), derive, template
  `components/thread/Rating.tsx`, `lib/ratings.ts`, `tests/app/ratings.test.tsx`, `docs/components/ratings.md`.
- **Test first:** reasons appear on down only; an unknown id gets 400; the issue body lists the ids; a reason label
  missing from approved content fires CM-LOCK-048.
- **Check:** `npm test`, template `npm test` → pass.

### Step 68. GI-49: a repeat window per component, enforced (D-327, CM-UI-024)

- **Goal:** optional `components[].repeat` (`{ not_within_turns: 1..20 }` or `{ once_per: "session" }`); a model
  show call inside the window is denied with the new code `tool_recently_shown` and the turn still answers;
  flow-node renders are exempt; G3 recomputes the window from the replayed transcript (CM-UI-024).
- **Files:** schema, `scripts/lib/policy.mjs`, runtime `agent/agent.ts` and the session log it reads,
  `scripts/lib/g3.mjs`, `scripts/lib/rules.mjs`, fixtures, `docs/components/policy.md`, `docs/components/g3.md`.
- **Test first:** a scripted model shows the community card on two consecutive turns: the second is denied; at
  turn n + window it passes; a transcript with a show inside the window fires CM-UI-024 only.
- **Check:** `npm test`, template `npm test`, `cm negatives`, `cm mutate` → pass.

### Step 69. GI-52: next-step chips declared per intent, attached by the server (D-328, CM-LOCK-051, CM-UI-025)

- **Goal:** optional `intents[].next` naming an `option_chips` instance with lock options, allowed in `free`; after an
  answer or content turn of that intent the server appends it (no model call, no model-written label), unless the turn
  already holds an option-bearing component or a hand-off card.
- **Files:** schema, `scripts/lib/g0.mjs`, `scripts/lib/g3.mjs`, `scripts/lib/rules.mjs`, template
  `lib/handle-turn.ts`, fixtures, scenarios, `docs/components/runtime-handle-turn.md`.
- **Test first:** CM-LOCK-051 fires when the component is not `option_chips`, not allowed in `free`, or an option
  routes back to the same intent; a scenario shows the chips after the declaring intent only; a transcript with chips
  on an intent that declares none fires CM-UI-025.
- **Check:** `npm test`, template `npm test`, `cm negatives`, `cm mutate` → pass.

### Step 70. Adversarial evaluation of steps 64 to 69

- **Goal:** one fresh evaluator per step that did not see the builder's work log; it tries to break the claim
  (bypasses, missing languages, mutation survivors, wrong exemptions, doc claims the code does not keep) and writes
  findings with evidence to `docs/reviews/GENUI2-EVAL.md`. Every row is fixed or carried as a named open row.

### Step 71. The mentoring bot takes what fits

- **Goal:** theme dates as written (step 64); guidance on the carousel versus one cover and the calendar versus the
  board (agent drafts, step 65); the community card once per session (step 68); the engine version bumped; verify
  exit 0; deployed when green. Rating reasons and next-step chips wait for the owner's wording.

### Step 72. Integration and documentation

- **Goal:** branches merged in order 64, 66, 67, 65, 68, 69; the full suite, `cm negatives`, `cm mutate`,
  `cm contract-guard` and the release check (with the private ban file) pass; the branch reaches `main` by a squash
  merge, after which `git log -p origin/main..main` holds no ban-file term, and neither `integrate/genui2` nor any
  `step/6x` branch is ever pushed (they are deleted after the squash) (F-130, E72-01, E72-12); D-323 to D-329 written, component cards and `COMPONENTS.md`
  updated, rule counts (190 + 4 = 194 v1) everywhere, `GENUI-SYNTHESIS.md` rows GI-48 to GI-81, failures met on the
  way recorded as F-entries, the vault updated.

### Step 73. Next-step chips after a facts-answered turn (D-330, F-132; CM-LOCK-051, CM-UI-025)

- **Goal:** an informational intent that declares `next` gets its chips after the turn the facts answer for it: the
  engine names the intent from the user's text (the first informational intent whose own recogniser matches claims the
  turn; else the first with no recogniser one of whose topics a `fact_topics` phrase recogniser selects) and owes them through D-328's `nextChips`; a chip tap that routes to an informational intent is
  answered with that intent's topics prefetched; G0 refuses `next` on an intent nothing can play.
- **Files:** `scripts/lib/transition.mjs`, `scripts/lib/facts.mjs`, `scripts/lib/g0.mjs`, `scripts/lib/g2.mjs`,
  `scripts/lib/rules.mjs`, template `lib/handle-turn.ts`, fixtures (`fixtures/bases/topic-chips`, `CM-LOCK-051-inert`,
  `CM-UI-025-topic`), mutations, SPEC 6.4.13, 10, 11.2, 14.2, 15, 16.3, 19.4 and appendix A, `docs/BLIND-SPOTS.md`
  (blind spot 24).
- **Test first:** on the makerspace with `ask_hours` declaring `start_options`, "When are you open?" sets
  `pending.next` and the template appends the chips on the model turn's finish; "How much is a day pass?" does not; a
  tap on "Prices" is prefetched with `pricing`; `next` on `ask_hours` in a lock with no recogniser for `hours` fires
  CM-LOCK-051; the base's transcript with the chips removed fires CM-UI-025.
- **Check:** `npm test`, template `npm test` and the tsc gate, `cm negatives`, every `cm mutate` suite,
  `cm contract-guard`, the release check with the private ban file, `CM_MODEL=offline cm verify --bot
  examples/makerspace` → pass.

### Step 74. Link-outs keep the owed turn; covered chips left out; the user's words break a tie (D-331, F-133; CM-LOCK-051, CM-UI-013)

- **Goal:** a link-out between a chip tap and its answer loses nothing (F-133); a next-step chip whose intent the turn
  already covered is left out (`pending.nextOmit`, no chips when all are covered); within each rule of `answeredIntent`
  the intent the user names first wins (lock order breaks an exact tie); G0 refuses a `next` that another intent wins on
  every sentence of its corpus. Owner decisions of 2026-12-09 (hide the covered chip; the user's words decide).
- **Files:** `scripts/lib/transition.mjs`, `scripts/lib/recognise.mjs` (`at`), `scripts/lib/g0.mjs`, `scripts/lib/g3.mjs`,
  template `lib/components.ts`, `lib/handle-turn.ts`, `lib/gesture.ts`, `tests/replay/runner.ts`, fixtures
  (`CM-LOCK-051-shadow`), mutations, SPEC 6.4.13, 14.2, appendix A, blind spot 24, F-133.
- **Test first:** a tap then a link-out keeps `pending`; "When are you open, and how much is a day pass?" omits
  `opt.prices` and G3 is clean with it omitted, CM-UI-013 with the full set; "How much is a day pass, and when are you
  open?" gives the prices chips; `how_to_join` and `ask_age` both declaring chips fires CM-LOCK-051 on `ask_age`.
- **Check:** engine `npm test`, template `npm test`, `cm negatives`, `cm mutate`, `cm contract-guard`, the release check
  with the private ban file, `CM_MODEL=offline cm verify --bot examples/makerspace` → pass.

### Step 75. Open low items of the second generative-UI evaluation (D-332, F-115)

- **Goal:** close the low and note rows left open in `docs/reviews/GENUI2-EVAL.md` and F-115: a direct G3 test for the
  held-call kind check of CM-UI-025 (E69-14); a catalogue fault pinning blind spot 21 (E65-09); a test of the rating
  send call (E67 M13); CM-LOCK-048 refusing two reason labels that read the same under two keys (E67 "same text");
  CM-LOCK-024 pinned so a re-run of `fixtures/lock/build.mjs` leaves it byte-identical (F-115); the E3-04 timing test
  robust under suite load without losing its power against quadratic work. E69-12 was already covered; M14 (a DOM focus
  test) stays open, since the template's tests run without a DOM.
- **Files:** `scripts/lib/g0.mjs` (one function, one call), `fixtures/lock/build.mjs`, `fixtures/lock/CM-LOCK-048-reason-text`,
  `fixtures/lock/manifest.json`, mutations, `fixtures/ui/held-call-kind.test.mjs`, `fixtures/lock/build-pin.test.mjs`,
  `fixtures/lib/m3eval.test.mjs`, `references/blind-spots.json` and its test, template `components/thread/Rating.tsx`
  and `tests/app/ratings.test.tsx`, SPEC 6.4.29, 10 (CM-LOCK-048), 19.2 and appendix A, `docs/BLIND-SPOTS.md`.
- **Check:** `npm test`, template `npm test`, `cm negatives`, `cm mutate` → pass; `node fixtures/lock/build.mjs` then
  `git status` shows no change under `fixtures/lock/CM-LOCK-024`.

### Step 76. The app's own tests run against every bot (D-333, F-134; CM-REPLAY-017)

- **Goal:** every test the template ships into an app passes against that app's bot, and a gate runs them. Fix the
  seven `tests/app/` files that assumed the makerspace; move `next-chips.test.ts` to `tests/rules/`; a full `cm replay`
  runs `vitest run` in its one spawn and reports a failing app test as CM-REPLAY-017.
- **Files:** `scripts/replay.mjs`, `scripts/lib/rules.mjs`, `references/severity.json`, `fixtures/replay/g4.test.mjs`
  and `manifest.json`, template `tests/app/{deploy,cards,ratings,side-question,route,handoff-brief}.test.ts(x)`,
  `tests/rules/next-chips.test.ts`, SPEC 17 and 20 (CM-REPLAY-017) and appendix A.
- **Check:** `npm test`, template `npm test`, `cm negatives`, `cm mutate` → pass; `cm verify` on the makerspace and the
  mentoring bot reports `app tests N/N`.

### Step 77. Verify shows the app tests; the rating focus has a test (D-334)

- **Goal:** `cm verify`'s G4 line shows `app tests N/N`; E67 M14 closed by a pure `ratingFocus` and its test.
- **Files:** `scripts/verify.mjs`, `fixtures/verify/verify.test.mjs`, template `components/thread/Rating.tsx` and
  `tests/app/ratings.test.tsx`, README and SPEC sample output.
- **Check:** `npm test`, template `npm test`, `cm negatives`, `cm mutate` → pass; `cm verify` on the makerspace shows
  `app tests 143/143`.
