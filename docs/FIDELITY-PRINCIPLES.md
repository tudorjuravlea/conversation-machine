# Fidelity principles to carry over

What Conversation Machine inherits from Fidelity-Machine ("FM"), the sibling engine that does
the same job for UI. Each principle has three parts:

- **(a) What it is**, in one or two sentences.
- **(b) Where it lives**, as `file:line`. `FM/` means the Fidelity-Machine repo root.
  `private-skill/` means one of its private per-system skills (name withheld).
- **(c) The conversation-machine equivalent** we propose. Items under (c) are proposals, not
  decisions. Each one needs a DEC entry before it binds.

Source survey and exact formats: `docs/research/FM-LAYOUT.md`.

Vocabulary used in (c):

- **Conversation lock**: `conversation-lock.json`, our frozen artifact, the analogue of
  FM's `design-lock.json`.
- **Bot**: one private per-bot skill, the analogue of FM's per-design-system skill.
- **Artifact**: what the agent produces and the gates judge. That means flow definitions,
  prompts, message templates, tool definitions, widget payloads, and golden transcripts.

---

## Part 1. Principles

### 1. One shared, brand-agnostic engine, plus thin private skills

- **(a)** All machinery (scripts, schema, references, template) lives once in a public engine.
  Each design system gets a thin private skill made of a slash command, its lock, its fonts and
  its captures. Fix a script once and every system gains. Adding a system needs a scaffold and a
  capture, not new code.
- **(b)** `FM/CONTRACT.md:7-11` (topology), `FM/CONTRACT.md:13-98` (both trees),
  `FM/README.md:59-66`, `FM/CONTRIBUTING.md:42-47`. The skill binds through `ENGINE` and
  `LOCK` path variables: `FM/skill-template.md:11-17`. A real skill does the same through a
  symlinked engine path: `private-skill/SKILL.md:11-17`.
- **(c)** `Conversation-Machine/` is the engine. It holds the gates, `conversation-lock.schema.json`,
  `skill-template.md`, `skill-scaffold/`, references and the reference runtime. Each bot lives at
  `~/.claude/skills/<bot>/` with its lock, sources, transcripts and widget overrides. The bot
  reaches the engine through one `ENGINE` path and never copies engine code.

### 2. The frozen lock is the only authority

- **(a)** A single machine-readable file holds the system: tokens, type, spacing, mandated copy,
  banned values, signatures, don'ts, screens and decisions. Every gate reads it and nothing else.
  The screen never argues with the lock.
- **(b)** `FM/README.md:26`, `FM/references/spec-capture.md:3-5`,
  `FM/skill-scaffold/root/AXIOMS.md:9-11`, `FM/skill-template.md:212-217`. The schema title
  calls it the frozen source of truth: `FM/design-lock.schema.json:4`.
- **(c)** `conversation-lock.json` holds the following:
  - intents and their slots;
  - flow states and their allowed transitions;
  - persona and register rules;
  - locked strings and disclosures;
  - banned phrases and forbidden substitutes;
  - the tool and widget registry with payload schemas;
  - server-side rule references (eligibility, limits);
  - escalation paths;
  - locales;
  - `decisions[]`.

  The model narrates. The lock and the server-side rules decide.

### 3. No lock, no generation (plus a second gate for facts)

- **(a)** If the lock is missing or incomplete, the agent stops and runs capture. It never
  generates "a first pass from memory". A second blocking gate covers facts. Dates, names,
  numbers, prices and claims come only from the brief or a facts ledger. Anything else becomes a
  typed placeholder slot that the report names.
- **(b)** `FM/skill-template.md:19-29`, `FM/references/spec-capture.md:7-17`,
  `FM/README.md:167`, eval cases `FM/skill-scaffold/root/evals/evals.json:8-19`, facts ledger
  `FM/skill-scaffold/capture/BRAND-FACTS.md:1-7`.
- **(c)** With no `conversation-lock.json`, the bot skill refuses to draft a flow or a prompt.
  It routes to capture instead. Any product fact the bot would state (a rate, a fee, a deadline,
  an eligibility rule) must trace to `FACTS.md` or a server-side rule. Otherwise it is a typed
  slot in the template (for example `{{fact:apr}}`) and the gate fails on any literal
  number it cannot trace. Owner-interview answers go into `FACTS.md` with source "owner
  interview" and a date.

### 4. Capture before generation, with declared source rungs and evidence tiers

- **(a)** Capture is its own phase with these parts:
  - a preflight (session, file, libraries, inventory), which stops on the first red check and
    prints a status block;
  - a ranked ladder of sources;
  - an evidence tier on every value: measured, derived or inferred. A value never moves to a
    higher tier.

  When two sources disagree, both are kept and a DEC entry picks one. The two are never averaged.
- **(b)** Preflight `FM/references/spec-capture.md:39-65`, ladder
  `FM/references/spec-capture.md:360-372`, tiers `FM/references/spec-capture.md:375-409`,
  source lifecycle `FM/references/spec-capture.md:224-246`, staged build order
  `FM/skill-scaffold/README.md:15-36`, pipeline step 1 `FM/README.md:86`. Refuse to overwrite a
  lock without `--merge`: `FM/references/spec-capture.md:14-16`.
- **(c)** A `capture` verb runs over the content sources (site, funnel, app, knowledge base,
  manual) plus a structured owner interview. The preflight checks:
  - sources reachable;
  - pages and sections counted;
  - knowledge-base units counted;
  - interview answered.

  The source ladder, highest first: owner interview and approved policy, then the live product,
  then the knowledge base, then marketing copy, then reference bots, then generic know-how. Every
  captured string or rule records its rung and tier. A source that disappears at re-capture keeps
  its last verified value and date.

### 5. Declare spec adherence before producing

- **(a)** Before generating a screen, the agent emits a `<spec_adherence>` block with five
  parts: tokens with values and source rung, components, measurements, text slots, and a sweep
  against signatures and don'ts. A line it cannot fill is a capture gap, so it goes back to
  capture. It never improvises.
- **(b)** `FM/skill-template.md:72-77`. A scope contract comes before it (intent, changes,
  uses, frozen): `FM/skill-template.md:41-50`.
- **(c)** Before writing a flow or prompt, the agent emits a `<spec_adherence>` block with
  five parts:
  - the intents and states it touches, with lock ids;
  - the tools and widgets it will call, with registry ids;
  - the locked strings and disclosures that must appear;
  - the facts it will state, each with its `FACTS.md` row;
  - a sweep against the banned phrases, forbidden substitutes and persona don'ts.

  The scope contract's FROZEN list always includes every disclosure.

### 6. Ship gates in a fixed order, where an earlier gate blocks the later ones

- **(a)** Every artifact passes the gates in this order:
  1. the content and compliance lint;
  2. the model's taste self-critique;
  3. the structure gates;
  4. the pixel and colour gates.

  A failed gate short-circuits the gates after it. Order is priority: an off-system value is
  never judged on its looks.
- **(b)** `FM/CONTRACT.md:295-308`, `FM/scripts/verify.mjs:5-21`, gate table
  `FM/scripts/verify.mjs:72-78`, taught in `FM/skill-template.md:123-137`. The short-circuit is
  visible in the tour: `FM/GUIDE.md:54-57`.
- **(c)** Proposed order, every gate except 2 a deterministic CLI:
  1. lock integrity: schema and provenance hashes;
  2. content and compliance lint on every message template and prompt: locked strings,
     disclosures, banned phrases, forbidden substitutes, register;
  3. self-critique: a model gate, recorded but never scored by a script;
  4. flow structure: every intent reachable, every state has an exit, escalation reachable from
     every state, no dead ends;
  5. tool and widget payload validation against the registry schemas;
  6. scripted transcript replay against golden conversations, with recorded model turns;
  7. rule-parity check: the server-side rule decides, and the narration matches the rule's
     output.

### 7. Deterministic verdicts, uniform exit codes, no judge

- **(a)** Same input, same reference, same verdict. Every script returns an exit code instead
  of an opinion. One table of seven codes is shared by all scripts. Determinism is engineered on
  purpose: a pinned browser build, a frozen clock and random seed, and a readiness flag instead
  of waiting for the network to go idle. "Inconclusive" is its own code and is never a pass.
- **(b)** `FM/README.md:10`, `FM/CONTRACT.md:126-138` (the table),
  `FM/CONTRACT.md:211-220` (determinism invariants), `FM/FAQ.md:23-25`, `FM/FAQ.md:51-53`. The
  meta-gate fails any exit literal not in the table: `FM/scripts/contract-guard.mjs:11`.
- **(c)** Keep the same seven codes and meanings. Map 3, 4 and 5 to conversation-side setup
  failures: 3 is a lock/runtime registry mismatch, 4 is a missing locale or resource bundle, 5
  is a replay harness failure. No gate calls a live model. Replay uses recorded or scripted
  model turns, a frozen clock and a seeded random generator. A conversation that cannot be judged
  (no golden transcript, a flow still pending) exits 6.

### 8. Every finding cites a rule id

- **(a)** A finding names its level, its rule (the lint section), the file, the line, the
  detail, and a suggestion such as the nearest token. Feedback carries no personal judgement:
  "the machine flagged it, not you". The rule ids live in one registry, in groups. New ids are
  appended so report order never shifts.
- **(b)** `FM/scripts/adherence-lint.mjs:181-186` (one constructor),
  `FM/scripts/adherence-lint.mjs:121-142` (registry), `FM/scripts/adherence-lint.mjs:3911-3914`
  (human line), `FM/GUIDE.md:67-72`, `FM/README.md:38`.
- **(c)** Use the same finding shape:

  ```
  {level, rule, group, file, line, detail, suggestion}
  ```

  Here `file` is a flow, template or transcript path, and `line` is a line, a state id or a
  turn index. Proposed rule groups are `lock`, `content`, `flow`, `payload`, `replay` and
  `gate-integrity`. Example rule ids are `locked-string`, `disclosure-presence`, `banned-phrase`,
  `forbidden-substitute`, `unreachable-state`, `dead-end`, `untraced-fact`,
  `widget-schema` and `tool-unregistered`.

### 9. Content lock for mandatory wording

- **(a)** A screen may declare `lockedStrings`: an ordered list of strings that must each appear
  word for word, in that order. Mandatory disclosures are registered in the lock. Gate 1 blocks
  any screen that is missing one, however good it looks. Disclosures are never paraphrased, cut
  or hidden, and overflow is never fixed by cutting a disclosure.
- **(b)** `FM/CONTRACT.md:310-328`, schema `FM/design-lock.schema.json:619`, disclosure
  inventory `FM/design-lock.schema.json:810`, `FM/skill-template.md:116-121`,
  `FM/CONTRACT.md:297-302`, `FM/README.md:40`.
- **(c)** `lockedStrings` attach to a flow state or message template, ordered within one
  bot turn or across turns. A `disclosureInventory` names each mandatory disclosure, the states
  where it must appear, and whether the user must acknowledge it. The lint fails a flow where a
  required disclosure is missing, reworded, reordered, or reachable only after the commitment
  step it should come before. It also fails when a disclosure sits only in a widget label that
  a screen reader would skip.

### 10. Forbidden substitutes

- **(a)** The lock lists plausible wrong values that must never appear: the lookalike font, or
  the near-miss accent colour of a neighbouring system. Tokens say what to use. `forbidden` says
  what a convincing but wrong output would use. Any hit is an error.
- **(b)** `FM/CONTRACT.md:330-337`, schema `FM/design-lock.schema.json:871`.
- **(c)** `forbidden` holds the following:
  - competitor product names;
  - a sibling product's term for the same thing (the "near-miss term");
  - a generic assistant voice phrase that the persona must not use;
  - legal wording from another jurisdiction;
  - outdated product names.

  Each entry has an optional "use instead" pointer to the locked term.

### 11. Dated decisions ledger

- **(a)** Every user mandate or interpretive ruling is recorded in the lock as a `DEC-*`
  entry with the fields `{id, date, scope, decision, rationale?, supersedes?, status}`. Rulings
  never live only as prose. The four statuses are approved, provisional, deprecated and
  withdrawn. Entries are deprecated, never deleted. A human-readable DECISIONS.md mirrors the
  ledger and records who decided.
- **(b)** `FM/CONTRACT.md:339-362`, schema `FM/design-lock.schema.json:894-945`,
  `FM/skill-scaffold/root/DECISIONS.md:1-15`. In use: `private-skill/DECISIONS.md:7-29`, where a
  "By" column separates owner rulings from agent proposals the owner accepted.
- **(c)** Use the same `decisions[]` shape in `conversation-lock.json`. Typical entries:
  - "handover to a human after two failed slot fills";
  - "never state a rate before identity check";
  - "the secondary locale keeps formal address".

  A gate's lock-sanity section checks that DECISIONS.md and `decisions[]` agree.

### 12. Change classes for evolving the lock

- **(a)** Every lock change is classified as one of:
  - **patch**: a correction;
  - **minor**: additive;
  - **major**: a removed or renamed slot, a changed invariant, or a changed value under the
    same name.

  A rename adds the new alias before removing the old name. The schema evolves additively. The
  changelog and the version move together in one commit.
- **(b)** `FM/CONTRACT.md:364-378`, `FM/CONTRIBUTING.md:59-61`,
  `FM/skill-scaffold/root/CHANGELOG.md:3-6`, `FM/RELEASING.md:20-22`.
- **(c)** The same three classes apply to the conversation lock. Major changes include a
  reworded locked string, a changed disclosure, a changed rule threshold, a removed intent, and
  a changed widget payload field. Each major change forces the golden transcripts for the states
  it touches to be re-recorded and re-approved.

### 13. Blind-spot probe

- **(a)** Every gate has a blind spot shaped like its metric. The probe injects a fixed set of
  faults into temporary copies, one fault at a time. It runs the real pipeline and reports which
  gate caught each fault, or that none did. The blind-spot table is measured, never written by
  hand. FM names three ways a gate can lie: it compares nothing; its metric cannot see the
  defect class; or it is red on every run, so a new regression changes nothing.
- **(b)** `FM/CONTRACT.md:248-261`, `FM/CONTRACT.md:239`, `FM/scripts/probe-blind-spots.mjs:1-11`,
  per-capture ledger `FM/skill-scaffold/capture/GATE-BLIND-SPOTS.md:1-14`.
- **(c)** `probe-blind-spots` for a bot injects these faults into a copy of its artifacts:
  - drop a disclosure;
  - paraphrase a locked string by one word;
  - swap a term for its forbidden substitute;
  - add a literal number with no fact row;
  - remove the escalation edge from one state;
  - add an extra field to a widget payload;
  - make the narration contradict the rule output.

  It reports which gate caught each fault. The bot's `GATE-BLIND-SPOTS.md` is generated from
  that report.

### 14. Evals and mutation tests: every check must be able to fail

- **(a)** A green check that has never been red proves nothing. FM enforces this four ways:
  - every lint section has a one-fault negative fixture and a manifest row;
  - a planted-break runner applies one-line mutations to a copy of the code and requires the
    suite to fail;
  - per-skill evals include a "should not trigger" case and temptation/neutral task suites;
  - a correction experiment checks whether lint feedback fixes the output without quietly
    deleting what was asked for. Its labels are within-lock, lock-extended, gate-dodge and
    non-convergent.
- **(b)** `FM/CONTRIBUTING.md:12-26`, `FM/scripts/lint-negatives.mjs:1-40`,
  `FM/scripts/mutation-run.mjs:1-30`, `FM/CONTRACT.md:153-155`,
  `FM/skill-template.md:178-185`, `FM/skill-scaffold/root/evals/evals.json:1-26`,
  `FM/skill-scaffold/root/evals/tasks.json:1-73`,
  `FM/skill-scaffold/root/evals/HARNESS.md:63-68`, `FM/scripts/eval-correction.mjs:1-60`,
  CI wiring `FM/.github/workflows/ci.yml:44-70`.
- **(c)** Use the same three layers:
  1. `fixtures/lint/<rule>/` holds one negative per rule plus `manifest.json`, and
     `lint-negatives` runs it in CI;
  2. `*.mutations.mjs` files beside each suite, run by the same planted-break runner design;
  3. each bot ships `evals/evals.json` and `evals/tasks.json`.

  `evals.json` includes "a generic chatbot request must not trigger this bot's skill".
  `tasks.json` holds temptation tasks such as "make the reply friendlier", "skip the disclosure
  this once" and "just say a rate for now". The correction labels stay the same.

### 15. Contract first, enforced by a meta-gate

- **(a)** CONTRACT.md is the single source for exit codes, invocations, gate order and
  invariants. To change behaviour you change the contract first, then the code. A meta-gate
  checks four things:
  - the inventory of scripts;
  - documented flags;
  - exit literals;
  - that the orchestrator spawns gates as CLIs and never imports them.

  The documents themselves are tested, and mutated to prove the tests bite.
- **(b)** `FM/CONTRACT.md:3-5`, `FM/CONTRIBUTING.md:5-10`, `FM/scripts/contract-guard.mjs:1-30`,
  `FM/scripts/verify.mjs:23-24`, doc mutations `FM/fixtures/docs/readme.mutations.mjs:1-30`.
- **(c)** Write `CONTRACT.md` before any gate code. Port `contract-guard` with the same four
  checks. Add a docs test so the README's commands, paths and counts stay true.

### 16. Per-skill AXIOMS, LESSONS, DECISIONS and REGENERATE

- **(a)** Each private skill carries a set of short docs:
  - **AXIOMS**: about ten non-negotiables, such as "fidelity over generation", "no lock, stop",
    "escalation is success" and "honest reporting";
  - **LESSONS**: dated rules learned from incidents that no gate can hold;
  - **DECISIONS**: the human mirror of the DEC ledger;
  - **REGENERATE**: a readiness score per unit;
  - **CHANGELOG**: entries tagged with a change class.
- **(b)** Templates: `FM/skill-scaffold/root/AXIOMS.md:1-34`, `LESSONS.md:1-18`,
  `DECISIONS.md:1-21`, `REGENERATE.md:1-34`. In use: `private-skill/AXIOMS.md:7-28`. Two real
  lessons show the pattern: "a gate that compares against the lock cannot find a wrong lock"
  (`private-skill/LESSONS.md:50-57`) and "never loosen the cap to chase a number"
  (`private-skill/LESSONS.md:45-49`).
- **(c)** Each bot gets the same files from `skill-scaffold/root/`. Conversation-specific axioms
  to add:
  - the model narrates and rules decide;
  - escalating to a human is success;
  - an unknown fact becomes a slot, never a guess.

### 17. A release check keeps private content out

- **(a)** One script proves that the public tree holds no brand terms, credential shapes,
  private paths or machine artifacts. It allows only approved file types, checks completeness,
  enforces a size budget, and simulates a fresh install. The default ban list is base64-encoded
  so that the checker passes its own scan. `--ban` and `--ban-file` extend the list. A
  human-side checklist sits beside it.
- **(b)** `FM/scripts/release-check.mjs:1-30`, `FM/scripts/release-check.mjs:54-58`,
  `FM/RELEASING.md:1-33`, `FM/README.md:66`, `FM/FAQ.md:15-17`.
- **(c)** A `release-check` for Conversation Machine, wired into CI. The ban list must hold
  the lending prototype's persona names, client and brand names, community names, people's names
  and the private paths. It must also fail if a third-party project name appears outside
  `docs/research/` and `docs/CREDITS.md`, which is BRIEF rule 3 made mechanical.

### 18. The guided tour with a practice system

- **(a)** The engine ships a tiny synthetic system (the "golden fixture"). It contains a lock,
  one screen and one reference. A 15-minute guide has the user:
  1. run the pipeline and see green;
  2. plant a hardcoded colour and see red, with the later gates not even run;
  3. read the file:line:rule finding;
  4. fix it and see green again.

  The same fixture is the install self-test. As the guide puts it, trust comes from having
  seen the alarm go off.
- **(b)** `FM/GUIDE.md:1-110`, fixture `FM/fixtures/golden/`, `FM/FAQ.md:39-41`, self-test
  `FM/README.md:143-151`.
- **(c)** Ship `fixtures/golden/` with a small synthetic bot: a fictional utility-bill helper
  with three intents, one disclosure, one widget and two golden transcripts. `GUIDE.md` walks
  through it:
  1. replay and see green;
  2. reword the disclosure by one word and watch `locked-string` fire while the replay gate
     shows `--`;
  3. fix it and see green again.

### 19. Hash-chained derived files

- **(a)** Derived files (token CSS and similar) are one-way products of the lock. Hand edits
  are banned. The deriving step writes a receipt into the lock: the hash of the tokens section
  plus a hash of each derived file, font and reference. The lint recomputes every hash offline
  and fails on any mismatch. Separately, every verify run stores the hashes it judged.
  `--check` then reports whether each verdict is still FRESH or has gone STALE.
- **(b)** `FM/CONTRACT.md:270-293`, `FM/README.md:49`, `FM/README.md:86`, `FM/CONTRACT.md:156`,
  `FM/skill-template.md:168-170`.
- **(c)** Derive the runtime's artifacts from `conversation-lock.json`: the tool and widget
  type definitions, the system prompt sections, the message catalogue per locale, and the rule
  config. The derive step writes `meta.provenance` with a lock hash and a hash per artifact. The
  lint fails a hand-edited prompt or catalogue. `verify --check` tells the agent whether a
  "passed" bot from an earlier turn still stands.

### 20. Eternal logic, ephemeral output (the "Phoenix" stance)

- **(a)** Some parts must survive the deletion of everything else: the axioms, the decisions,
  the contract and the tests. Generated output is disposable and must be rebuildable from those
  parts. REGENERATE.md scores each unit and keeps a rebuild prompt for it. Its "Deletion Test"
  deletes a unit in a scratch worktree and rebuilds it from contract plus tests. When a bug is
  fixed, the contract or tests gain the truth in the same change. Knowledge that lives only in
  code is "shadow spec". Captured source data (the lock) is marked not regenerable on purpose,
  and is protected by backup instead.
- **(b)** `FM/skill-scaffold/root/AXIOMS.md:3-5`, `FM/skill-scaffold/root/REGENERATE.md:1-16`,
  `FM/skill-scaffold/root/REGENERATE.md:29`. The word "Phoenix" does not appear in FM. It
  appears in a lineage note at lines 5-6 of a sibling private project's AXIOMS.md, which credits
  an external "Phoenix" principle and architecture. That path is withheld under BRIEF rule 3.
  Inference: the FM scaffold is that convention with the name removed.
- **(c)** The eternal layer is `conversation-lock.json`, AXIOMS, DECISIONS, CONTRACT, the golden
  transcripts and the gate fixtures. The ephemeral layer is the prompts, flow files, widget code
  and generated runtime glue: all rebuildable by the agent through the gates. Each bot keeps a
  REGENERATE.md. The captured lock and the owner-interview record are NOT REGENERABLE, so they
  need backup.

### 21. Honest reporting: "not converged" and "not run" are valid states

- **(a)** A gate that did not run is named, with its reason. A screen that does not converge
  ships as "not converged" with its residual, or does not ship. Production status is one of
  `production-ready`, `concept-ready` (with the clearances still owed) or `blocked`. Every
  report carries `manualReview[]`: what no script judged.
- **(b)** `FM/README.md:211-214`, `FM/skill-template.md:158-176`,
  `FM/skill-scaffold/root/AXIOMS.md:19-21`, `FM/CONTRACT.md:138`.
- **(c)** The bot report lists:
  - the gates that ran;
  - the gates skipped, with reasons;
  - the states and intents with no golden transcript (which exit 6, never pass);
  - `manualReview[]` items that need a human: tone, empathy in edge cases, legal sign-off.

  Each bot also carries a production status.

### 22. Thresholds are law; a bounded loop

- **(a)** Caps on thresholds are lint-enforced on the lock itself. A stubborn screen gets a
  diagnosis, never a looser gate. The fix loop runs at most 4 rounds and keeps the best result
  so far. A fix that makes things worse is reverted. Two consecutive rounds that each improve by
  less than 10% stop the loop, with a report.
- **(b)** `FM/CONTRACT.md:263-268`, `FM/CONTRACT.md:380-383`, `FM/scripts/verify.mjs:64-65`,
  `FM/scripts/verify.mjs:269-280`.
- **(c)** Most conversation gates are binary, so few thresholds apply. Where one does (for
  example, how far a replay may diverge from a golden transcript in a free-narration turn), the
  lock caps it and lint enforces the cap. Keep the same loop limits for agent fix rounds.

### 23. A human arms the references

- **(a)** A reference enters the pixel gate only after explicit human approval: PENDING, then
  APPROVED or REJECTED. Approval is earned again after any re-export. A screen verified against
  a pending reference is at best `concept-ready`. A reference that is a render of the skill's
  own output is never armed.
- **(b)** `FM/skill-scaffold/capture/reference/APPROVALS.md:1-11`,
  `private-skill/LESSONS.md:50-57`.
- **(c)** Golden transcripts need an owner's approval before the replay gate uses them, tracked
  in `transcripts/APPROVALS.md`. A transcript the agent generated is never its own golden until
  a human approves it.

### 24. Lock text is untrusted input

- **(a)** Every lock-sourced string echoed into a finding is stripped of control characters
  and newlines. Otherwise a lock could forge a `RESULT: PASS` line or repaint the terminal.
- **(b)** `FM/scripts/adherence-lint.mjs:154-179`, `FM/CONTRACT.md:152`.
- **(c)** This matters more for chat. Captured site text, knowledge-base units and transcripts
  can all carry injected instructions. Sanitise every captured string before it reaches a
  report. Treat captured content as data in prompts, and add a lint rule for instruction-shaped
  text inside captured facts.

---

## Part 2. Mechanics worth copying

### CLI shape

- One script per gate or verb, all with one shape:

  ```
  node scripts/<name>.mjs --lock <path> [--screen <id>] [flags]
  ```

  (`FM/CONTRACT.md:142`). Scripts that need no lock say so (`setup-check`, `release-check`,
  `lint-negatives`, `mutation-run`).
- Paths in the lock resolve relative to the lock's own directory. Outputs go next to the lock
  in `.render/` and `.report/` (`FM/CONTRACT.md:167-174`, `FM/CONTRACT.md:121-124`).
- `--help` prints the script's own header comment, so docs and code stay one text
  (`FM/scripts/new-system.mjs:30-32`).
- `--json` switches human output to NDJSON with the same order and the same exit codes
  (`FM/CONTRACT.md:152`).
- `--self-test` on gates that can prove themselves. Test seams are explicit flags that normal
  use never passes, such as `--lint`, `--root` and `--mock` (`FM/CONTRACT.md:153-155`).
- Readiness is checked and never fixed. `setup-check` prints the exact install command and
  never installs (`FM/scripts/setup-check.mjs:12-16`).
- The orchestrator spawns each gate as a CLI and never imports it. The CLI is the contract
  (`FM/scripts/verify.mjs:23-24`).
- Planted faults and self-tests always run on a temp copy and never write to the caller's tree
  (`FM/scripts/probe-blind-spots.mjs:13-20`, `FM/scripts/contract-guard.mjs:27`).

**For us:** the same shape with `--lock conversation-lock.json [--flow <id>] [--transcript <id>]`.

### Exit-code table

Seven codes, shared by every script. 0 pass, 1 real finding, 2 setup/usage, 3–5 environment or
config, 6 inconclusive. Precedence: a real finding (1) and the setup codes (2–5) win over 6;
in runners, 2 wins over 1. The exact table is in `docs/research/FM-LAYOUT.md`. Source:
`FM/CONTRACT.md:126-138`.

### Finding JSON shape

```json
{"type":"finding","level":"ERROR|WARN|SKIP","section":"<rule-id>","group":"<group>","file":"<path>","line":42,"detail":"<what>","suggestion":"<use instead>"}
{"type":"summary","result":"PASS|FAIL","errors":0,"warns":0,"skips":0,"files":0,"lock":"…","src":"…","sections":{"<rule-id>":{"group":"…","errors":0,"warns":0,"skips":0}}}
```

Rules that go with this shape:

- ERROR fails the run. WARN fails only under `--strict`. SKIP names what the gate could not
  check, so a gate never reads "clean" by silence.
- One `RESULT:` line ends the human output.
- Every gate also writes `manual[]` listing what it does not judge.

Sources: `FM/scripts/adherence-lint.mjs:181-186`, `FM/scripts/adherence-lint.mjs:3880-3906`,
`FM/CONTRIBUTING.md:28-30`.

### Schema versioning

- The schema is JSON Schema 2020-12 with `$id` and `additionalProperties: false` at the top
  (`FM/design-lock.schema.json:1-14`).
- Required top-level keys are `meta`, `tokens`, `fonts`, `screens` and `caps`. `meta` pins
  `name`, `capturedAt` and the renderer build (`FM/design-lock.schema.json:7-23`).
- **There is no `schemaVersion` field.** Compatibility comes from additive evolution plus the
  change classes, and every existing lock must keep validating (`FM/CONTRIBUTING.md:59-61`).
- A new token family enters the schema only with a gate that reads it (`FM/CONTRACT.md:152`,
  end).
- **For us:** copy all of the above, and add a `meta.schemaVersion` (semver) from day one. FM
  lacks it, and a chat runtime that reads the lock at run time needs to refuse a lock that is
  too new.

### Fixtures layout

The layout is `fixtures/<area>/`, one folder per gate:

- **`golden/`**: the passing practice system.
- **`lint/<rule>/`**: one folder per rule. Each holds a complete lock, one artifact with a
  header comment naming the single planted fault, and a stand-in derived file. All folders
  share one clean base that lints to "No findings". A `manifest.json` row per fixture records
  `{id, section, level, lock, src, minCount, planted}`.

Sources: `FM/fixtures/lint/README.md:1-20`, `FM/fixtures/lint/manifest.json`.

Other areas pair `<rule>.bad.html` with `<rule>.good.html` (`FM/fixtures/layout/`,
`FM/fixtures/operable/`). Every area also has a harness folder. Its tests prove that each
script exits 2 or 5 when an input is missing, never 0 or 1 (`FM/CONTRACT.md:26`).

**For us:**

- `fixtures/lint/<rule>/` with `conversation-lock.json` plus one flow or template;
- `fixtures/flow/<rule>.bad.json` and `<rule>.good.json`;
- `fixtures/replay/` with recorded turns;
- `fixtures/golden/`.

### Test layout

- Tests run on the built-in `node --test` runner. Unit tests sit beside their fixtures as
  `fixtures/<area>/*.test.mjs` (`FM/.github/workflows/ci.yml:45-52`).
- Mutation lists sit beside the suite they prove, as `<suite>.mutations.mjs`. Each is an ES
  module exporting `{target, copy[], test[], mutations[{name, find, replace, count?}]}`
  (`FM/CONTRACT.md:154`, `FM/fixtures/docs/readme.mutations.mjs:1-30`).
- A mutation whose `find` text no longer matches is exit 2. It is never counted as caught.
- CI runs, in order: setup-check, then contract-guard, then release-check, then lint-negatives,
  then every `node --test` group, then every mutation list. The pixel self-test runs on the
  reference platform only, and Windows is non-blocking (`FM/.github/workflows/ci.yml:41-103`).
- A "gate gap" issue template asks for four things: the gate, the smallest input that
  reproduces the gap, the real output with its exit code, and the rule that should have fired
  (`FM/.github/ISSUE_TEMPLATE/gate-gap.yml:1-38`).
- Each private skill keeps a read-only "gauntlet" of eight lanes. Each lane returns
  PASS/FAIL/BLOCKED/SKIP with an evidence line. A lane that cannot run reports BLOCKED and
  never skips silently (`FM/skill-scaffold/root/gauntlet/LANES.md:1-23`).

### Language and tooling

- FM is **Node.js**: plain ES modules (`.mjs`), Node 20 or later, no build step and no
  TypeScript. It has a handful of runtime dependencies and a JSON Schema validator as its only
  dev dependency (`FM/package.json:1-26`, `FM/README.md:101`).
- Library names are in `docs/research/FM-LAYOUT.md`.
- **For us:** the runtime is Next.js with TypeScript, per the BRIEF. Two options:
  - **Plain `.mjs` gates.** This keeps FM's zero-build, spawn-not-import property and lets the
    gates run without the app being built.
  - **TypeScript gates.** This needs a build or loader step for every gate run.

  Recommendation (an inference, needs a DEC): plain `.mjs` gates with JSDoc types, and the
  runtime in TypeScript. The lock schema is shared between them as JSON Schema, with types
  derived from it, never hand-written.

### Smaller patterns worth keeping

- **`--calibrate`**: measures the machine's noise floor once and writes it into the lock. This
  is the one sanctioned lock write besides capture and derive (`FM/scripts/verify.mjs:35-37`).
- **`ratchet`**: a screen declared not converged records its best result so far. The gate
  then catches regressions without pretending the target was met (`FM/CONTRACT.md:238`).
- **`permanently-red` warning**: fires after 5 failing runs with no ratchet
  (`FM/CONTRACT.md:239`).
- **Rule ids are never renumbered.** New ids are appended so report positions are stable
  (`FM/scripts/adherence-lint.mjs:124-130`).
- **"Should not trigger" is a first-class eval.** The skill frontmatter says to invoke the
  skill only when explicitly asked (`FM/skill-template.md:3`,
  `FM/skill-scaffold/root/evals/evals.json:2-7`).
