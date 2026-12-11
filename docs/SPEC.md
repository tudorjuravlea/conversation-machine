# Conversation Machine: specification

Version: 1.8.1. Date: 2026-12-02. Status: **decided unattended** (see D-009), revised after two reviews
(`docs/reviews/SPEC-REVIEW-builder.md`, 48 findings, and `docs/reviews/SPEC-REVIEW-redteam.md`, 28 attacks), and
**changed by the owner's review** of the unattended calls (D-054, D-055; DECREED, overriding earlier CALLED choices).
Every choice made without the owner is listed in section 27, "Calls made unattended"; rows the owner settled say
"decided by owner". Section 29, "Review resolution", maps every review id to what changed.

**Changelog**

- **1.8.1 (PLAN step 59: the fixes after the M6 adversarial evaluation, `docs/reviews/M6-EVAL.md`).** Section 31.15
  lists every change; errata E-084 to E-093 are applied in place. In short: a deployed app stores no session before
  a first accepted turn, reads bodies as a stream with a cap, trusts one client header, counts the daily cap in model
  turns and shows a limit label (16.11); magnitude suffixes scale figures (13.4); bound rows belong to an (entry,
  source) pair, a draft's re-confirmation carries into the next freeze and `--reconfirm` takes several ids (31.1 A3);
  the guard's replacement is the fact the sentence is about, with its companion fact (A7); negated anchors, protest
  questions, noun-phrase correction markers, phone-like dates and doubled quotation marks are read as they mean; a
  superseded fact stays in force inside its `valid_to`; forbidden labels match through dashes, the wire replaces them,
  and CM-TERM-002 refuses one another concept uses; the test-type floor counts one item per scenario. The makerspace
  is on lock 8.0.0 with 60 typed scenarios. Rule counts are unchanged.
- **1.8.0 (built; PLAN milestone M6, steps 41 to 58).** Everything below was built and the draft label is dropped;
  PLAN step 59, the adversarial evaluation of M6, is still to run. Registry: 187 v1, 8 alias, 35 later. The makerspace
  is on lock schema 1.5.0 (lock 7.0.0, 58 typed scenarios). Every open SPEC erratum is folded in (E-012 to E-081, see
  `docs/SPEC-ERRATA.md`), among them: phone tokens hold at least 7 digits (E-070); the wire guard runs the phone layer
  first (E-074); CM-FACT-006 and 007 judge 1.5.0+ locks only (E-079, D-248, for the owner's review); a closing plays
  approved lines in every voice (E-054); the shaped class leaves out the hand-off offer (E-055); `cm live` and
  `cm advise` name their settings (E-059, E-060); the analytics store keeps structural facts, never raw text (E-066);
  `--reconfirm` names one entry per run, so several stale entries are re-confirmed with `--draft` one by one
  (D-255); a new declared blind spot 20 (bare domains, E-014). Citation policy applied (D-129): appendix B and
  `docs/CREDITS.md` cite only research articles and standards.
- **1.8.0-draft (designed, not built; PLAN milestone M6).** The owner asked for everything the machine is missing,
  plus a taxonomy and classification of terms and intents, after deep research (D-090;
  `docs/research/TAXONOMY-GROUNDING-RESEARCH.md`). New section 31. The owner also decided that the engine ships one
  built-in text profile, `en`, and that the practice bot and its twin are English only (D-091, reversing C-12); PLAN
  step 41 removes `es`, `fr` and `nl` before any other 1.8.0 work, and sections 13.5, 13.6 and 22 are rewritten
  there. Lock schema plan 1.5.0, additive (31.0, 19 new fields, 20 with D-128); transcript schema 1.3.0; scenario schema 1.1.0. Rule
  plan 146 → 187 v1 (41 new, one of them CM-REPAIR-008 promoted from later) and one new later rule (appendix C).
  New: fact supersession, validity keys, self-correction at capture, certainty and a two-sided claim-scoped hedge gate,
  mandatory companions, quote, phone and binding-order gates (31.1); closed marker lists (31.2); harm severity on
  every finding with a blind-spot line in every report (31.3); SKOS-shaped terms (31.4); an intent taxonomy with a
  collision matrix (31.5); intent and term reports (31.6); offline analytics, discovery, live conformance runs and an
  advisory verifier, none of which can change a verdict (31.7 to 31.10, 31.12); registers reaching the prompt as tone
  by moment, closings, the refusal shape, the candidate-rule channel and five test types (31.11). The owner then
  amended the refusal shape and the credit policy (D-127 to D-129, DECREED): a refusal's reason may be deliberately
  general when it cannot be communicated (`shape.reason_general` with an approved decision); the hand-off card is not
  shown with the refusal but offered when the user protests or shows anger or annoyance (a new trigger kind
  `protest`, a 20th schema field); the project cites only books and research articles. PLAN step 42 registered every
  1.8.0 rule as `later` and moved appendix C into A.3 (D-119).
- **1.7.0-draft.** Website capture hardened after its adversarial evaluation (`docs/reviews/WEBCAP-EVAL.md`, 28
  findings; D-082 to D-088). Lock schema unchanged (1.4.0); rule count 145 → 146: CM-LOCK-045, a source stored where
  capture stores web pages keeps its `html` row, so CM-LOCK-044 cannot be skipped by deleting a field (10). Snapshot
  names depend on the URL alone (`<slug>-<hash>`, flat, lower case, bounded; ids too), and capture writes through a
  staging folder (7.2). A timeout, a broken connection, 429 or 5xx skips the page as transient: capture writes what it
  reached, marks nothing missing and exits 1. robots.txt over 512 KiB or answering 429 stops the capture; rules and
  paths compare percent-encoded; the token is the User-Agent's; Crawl-delay is capped at 60 s with a 30-minute budget;
  redirects stay under the start folder; nofollow pages are not followed (7.1). The converter drops content hidden
  from any visitor (classes, inline and top-level styles), tokenizes CDATA, comments and script escapes as browsers
  do, and caps nesting at 512 (7.1, D-083, D-085): captured pages' text may change, so they are captured again. The
  suspect filter covers en, es, fr and nl and folds look-alikes (7.3). Re-capture reports HTML-only changes, moved
  paragraphs, entries citing a source without a span, and year-wrapping ranges correctly (7.2, D-086). The capture
  date defaults to the local day (D-088).
- **1.6.0-draft.** Website and URL capture (30.1, D-075 to D-081). Lock schema 1.4.0, additive; rule count 144 → 145.
  `--from website:<https URL>` crawls a site politely and `--from url:<URL>` takes one page (7.1); each page is kept as
  its HTML and a deterministic Markdown conversion, both hashed, and G0 converts the HTML again (`sources[].html`,
  CM-LOCK-003, CM-LOCK-044); JavaScript-only pages are flagged, not guessed; re-capture on a bot with a lock reports
  what changed, the citing facts, expired facts and phase-switch proposals, and never edits the lock (7.2). A runtime
  that picks the phase by date is deferred (D-080).
- **1.5.0-draft.** Folds in an owner's answers to a real bot's open questions (D-068 to D-074). Lock schema 1.3.0,
  additive (6.2); transcript schema unchanged. Rule count 140 → 144 (appendix A). New:
  1. **Contact step (6.4.17, 6.4.21).** An optional step on the hand-off card: the bot's line asking for a name and
     an e-mail, then each field as the user's own outgoing reply bubble; both optional, e-mail checked by shape,
     each a declared privacy field with a purpose and a retention line, kept only for the reply, never sent to the
     model (CM-LOCK-040; CM-PRIV-009 widened).
  2. **Hand-off channels with fallback (6.4.17, 16.10).** Channels form an ordered chain (`fallback`); the runtime
     tries each and falls back when one is not configured or fails, and records the channel that delivered; secrets
     only in the server environment (`env`), never in the lock (CM-LOCK-041).
  3. **Summary always included (6.4.17, 14.1).** `payload.brief.summary_removable: false` keeps the AI summary on
     every hand-off that has one; the card says a summary is attached and has no tick (CM-LOCK-042; CM-HANDOFF-010
     widened).
  4. **Non-urgent wellbeing (6.4.17, 16.10).** Trigger and content kind `wellbeing`: an approved kind line that says
     the assistant is not a counsellor and offers a person, as a canned turn with the hand-off card; crisis still
     comes first (CM-LOCK-043). The makerspace has it in all four languages (22.9).
  5. **Roadmap:** website capture (30.1) is the next engine work (D-074).
- **1.4.0-draft.** Folds in the owner's review rounds 1 and 2 (D-054, D-055). Lock schema 1.2.0 and transcript
  schema 1.2.0, additive (6.2). Rule count 119 → 140 (appendix A). New or changed:
  1. **Voice (C-11 reversed).** A lock-level `voice.default: free | approved`, default `free`, with per-flow and
     per-node overrides (6.4.26). Free voice: the model writes in the captured persona, registers and style, using
     only the facts it was given; every G2 rule still applies. Approved voice: exact approved text only. Some content
     is approved in every voice (6.4.26). G0 WARNs whenever approved voice is chosen (CM-LOCK-032) and lists every
     node or handler lacking approved content as an ERROR (CM-LOCK-033). Builder docs state the trade-off.
  2. **Facts prefetch (C-06 changed).** The server selects the relevant facts at the start of each turn with a
     deterministic algorithm (11.2) and records them as a `by: "server"` `facts_lookup` call before the model writes.
     `facts_lookup` stays a model tool for follow-ups only. G2 recomputes the selection (CM-TRACE-006). New optional
     lock fields `fact_topics`, `facts_policy` and node `facts`.
  3. **Six new component kinds (C-13 widened):** `profile_card`, `cover_card`, `checklist_card`, `community_card`,
     `calendar_card`, `kanban_card` (14.1), fed by a new optional `records` section (6.4.27), with image links on the
     allow-list only (`links[].kind: image`) and link-outs by gesture only (CM-LOCK-036 to 038, CM-UI-019 to 023).
  4. **Built-in languages `en`, `es`, `fr`, `nl` (C-12 changed).** The makerspace lock and scenarios run in all four.
  5. **Figure trace by paragraph (C-43 changed).** A span names a source paragraph (blank-line separated, after a
     fixed normalisation; 6.3); line-range spans are deprecated and get a migration fix (CM-LOCK-018, 025).
  6. **Freeze never saves a final lock with errors (D-051 changed).** On any G0 ERROR it writes nothing, prints each
     error with a structured `fix`, and exits 1; `--draft` may save a draft with errors, labelled draft (7.6, 9.3;
     CM-META-007).
  7. **Hand-off brief (C-45 widened).** The hand-off carries a structured brief, an optional model-written summary
     marked "AI summary", and optional quotes of the user's own messages; the user sees it and presses Send. A
     contact detail is sent only if typed into the card's own field (6.4.17, 14.1; CM-HANDOFF-010, CM-PRIV-009).
  8. **Anonymous feedback (C-42 exception).** New intent kind `anonymous_feedback`: the feedback is sent with no
     identity and thanked with approved text, no hand-off forced; if the same message shows imminent danger, the
     help contacts are shown once with no forced hand-off (builder proposal, flagged for the owner; 16.9;
     CM-LOCK-039, CM-HANDOFF-009, CM-PRIV-008, CM-REPLAY-012).
  9. **F-035 fixed.** The app bundle no longer carries `meta.lineage`, so an internal fact's id never ships;
     CM-DERIVE-008 stays strict (11.4).
  10. **Roadmap (section 30):** v1.1 website and URL capture; v2 operator mode, at goal level.
- **1.3.0-draft.** Folds in the R3 result (section 26): a first draft of the private real-world bot's lock showed
  what the lock could not hold. Lock schema 1.1.0, additive (every new field optional; 6.2). New:
  **reply language** (`meta.language_policy.reply: match_user | fixed`, a deterministic detector over scripts and
  profile cue words with the language in force as fallback, 13.5; CM-PERSONA-007, CM-LOCK-030);
  **free-text redaction** of profile shapes before the transcript is stored and before the model sees it
  (`privacy.redact_shapes`, 6.4.21, 16.6; CM-PRIV-007) and an allow-listed **hand-off context** from non-personal enum
  slots (`escalation.payload.context`, `slots[].listen`; CM-HANDOFF-007); **switch cases** that reach intents,
  escalation triggers and facts (`handler.switch_cases`, `triggers[].cases`, `facts[].when` with `variant_group`;
  CM-LOCK-029, CM-HANDOFF-008); facts gain `visibility: public | internal` (internal facts never reach the model;
  CM-LOCK-028, CM-DERIVE-008), `resolution` for conflicts settled by a rule a source states (CM-LOCK-026,
  CM-LOCK-027) and `tags`; **figure trace against a cited span** (`provenance.spans`; CM-LOCK-018 now looks only
  inside the spans; CM-LOCK-025); **fact subsets** for components (`bind.facts`; CM-LOCK-031, CM-UI-018) and
  `fact_card` rows that carry `value` (F-011); **freeze** refuses `frozen` with no interview unless `--draft`
  (CM-LOCK-023); **external text profiles** loaded from a lock-declared `meta.profiles_path` and validated by the same
  schema and corpus test as the built-ins (13.6, `cm profile-check`; CM-LOCK-024); engine baseline corpora become
  domain-neutral. Rule count 104 → 119. Not folded, kept as open items for the owner: an address-less
  `pending-owner` channel, audience variants of approved content, link-to-source tracing, relay versus redirect
  hand-offs, and digest-source chains (28.14).
- **1.2.0-draft.** Folds in the SDK probe (PLAN step 13, `docs/components/sdk-probe.md`): a call to an inactive tool
  never reaches `toolApproval` and ends as `output-error`, so the template attaches the engine code `tool_not_active`
  itself (14.3, 16.3 step 5); `validateUIMessages` does not reject terminal parts of unknown tools, so `handleTurn`
  checks every `tool-*` part name against the tool table (16.3 step 6, `history_invalid`); the SDK does not enforce
  `outputSchema`, so new G1 rule CM-DERIVE-007 does (11.4); `toUIMessageStream` gets an `onError` that returns a safe
  engine code instead of the SDK's masked text (16.3 step 7). CM-REPLAY-011's pack is updated to match (17.4).
  TypeScript pinned at 7.0.2 (16.1). Folds in SPEC-ERRATA E-001 to E-011 (6.3, 6.4.5, 6.4.19, 6.4.20, 9.2, 10, 12.1,
  13, 13.4, 16.3, 19, A.1). The private folder is no longer named by path outside the release-check section (19.1).
  Rule count 103 → 104.
- **1.1.0-draft.** Revised after the builder and red-team reviews (section 29).

How to read this document:

- **MUST**, **MUST NOT** and **SHOULD** have their usual meanings. Anything not marked is description.
- **v1** marks what version 1 builds. **later** marks what is specified now so that ids and fields stay stable, but is
  not built in version 1. A later rule exists in the registry with status `later` and is never reported as passing.
- Rule ids look like `CM-<GROUP>-NNN`. They are never renumbered. New ids are appended at the end of their group.
- Examples come from the public synthetic practice bot, the **makerspace desk** (section 22). It is fictional.
  Every address in it uses the reserved `example.org` domain.
- Design ideas are tagged `GI-nn`. The tags resolve in `docs/GENUI-SYNTHESIS.md` and appendix B; what the project
  cites (books, research articles and standards only, D-129) is in `docs/CREDITS.md`.

---

## 1. Purpose

Conversation Machine builds chatbots from content, and refuses any conversation that drifts from what was agreed.

1. You point it at content: a website, a funnel, an app, a knowledge base, a process description or a manual.
2. It captures a frozen, machine-readable **conversation lock** from that content and from a short owner interview.
3. An AI agent designs and produces the chatbot **through** the lock. It may only use what the lock holds.
4. Deterministic gates refuse any lock, derived file, transcript or generative-UI payload that breaks the lock or a
   conversation-design rule.
5. The produced chatbot runs on a reusable runtime template (Next.js, Vercel AI SDK v7, zod). The model narrates.
   Server-side rules decide.

It does for chatbots what Fidelity-Machine does for user interfaces, with the same philosophy: one public,
brand-agnostic engine, thin per-bot skills, a frozen lock as the only authority, gates in a fixed order, uniform exit
codes, no judge model in any gate, and honest reporting of what was not checked.

## 2. Vocabulary

| Term | Meaning |
|---|---|
| Engine | This repository. Brand-agnostic scripts, schemas, references, runtime template and fixtures. |
| Bot | One chatbot. It lives in a **bot folder** (section 5.2) with its lock, sources, transcripts and generated app. |
| Lock | `conversation-lock.json`, the frozen source of truth for one bot (section 6). |
| Frozen | A lock in canonical form whose sha256 is recorded beside it (section 6.1). |
| Derived files | Files generated from the lock byte-for-byte: prompts, tool and component schemas, flows, copy, policy (section 11). |
| State | Where a conversation is: `free` (no flow active) or `<flowId>/<nodeId>` (inside a flow). |
| Turn | One entry in a transcript: a user message, an assistant message, or an event (section 12). |
| Component | A generative-UI widget instance declared in the lock and rendered from a tool result. |
| Gesture | A client event on a rendered component (a click or a tap) carrying a valid server-minted action token. At runtime the token proves that the component was rendered in this session and that its read-back is still current. It does **not** prove that a person acted (a script holding the token can send it), and no gate can verify a token (section 19.4, blind spots). |
| Commitment | Anything that changes the world: a booking, a sent hand-off. Only a gesture may cause one. |
| Confirm point | A place where a commitment's read-back is shown before its gesture: a `confirm` node, or a component of kind `confirm_card` or `handoff_card` whose resolved payload shows every read-back slot (section 6.4.20). |
| Finding | One rule violation reported by a gate (section 9.3). |
| Scenario | A scripted simulated user plus scripted model steps, replayed offline by G4 (section 17). |
| Text profile | The engine's per-language text rules: sentence and question marks, word boundaries, scripts, digits, number words, baseline corpora (section 13.2). The engine ships one built-in profile, `en` (1.8.0, D-091; 1.4.0 to 1.7.0 also shipped `es`, `fr` and `nl`); any other language is an external profile (13.6). |
| Touched set | The lock ids a transcript references: content keys, node ids, tools, components, slots and facts. G2 computes it; approvals and staleness use it (section 6.2). |

## 3. Principles

These bind every part of the engine and every generated bot.

1. **The lock is the only authority.** Gates read the lock, the engine's own tables and the artefact under test,
   nothing else. A transcript never argues with the lock. **Whatever the lock determines, a gate re-derives; it never
   trusts a field the runtime wrote about itself** (state, route, `facts_lookup` output, allowed tools). Fields that
   cannot be re-derived (backend tool output, gesture tokens) are checked for consistency and listed as blind spots.
2. **No lock, no generation.** With no frozen lock, the agent routes to capture. It never drafts a bot from memory.
3. **The model narrates, the rules decide.** State, next step, allowed tools, figures and commitments are decided by
   plain code derived from the lock.
4. **No figure from model tokens.** Every number, price, date or time the user sees comes from a tool result or from
   approved content, and every figure in the lock traces to a figure captured from a cited source. A figure the user
   typed licenses only a kind of figure the bot holds no data for (section 13.4).
5. **Only a user gesture commits.** The model has no write tools. Commitments travel through a gesture-only endpoint.
6. **A rule the model is only asked to follow is a wish.** Anything that must hold every time is code, and a test pins it.
7. **Deterministic verdicts.** Same declared inputs, same verdict. No network, no clock, no randomness, no model in a
   gate. The declared inputs are listed per gate in section 9.5; they include the Node major and Unicode version.
8. **Every check can fail.** Every rule has a one-fault negative fixture, and a mutation runner proves the tests bite.
9. **Honest reporting.** A gate that did not run says so. "Inconclusive" is never a pass. What no gate judges is listed,
   including faults the engine knows it misses. An empty input is a finding or an inconclusive run, never a pass.
10. **Escalating to a human is success.** Every step has a human route. An unknown fact becomes a hand-off, never a guess.

## 4. Pipeline overview

```
content sources ─┐
owner interview ─┴─> cm capture ─> sources/ snapshot + candidates ─> (agent drafts lock) ─> cm freeze
                                                                                              │
                         G0 lock-integrity <─────────────────────────────────────────────────┘
                              │
                         cm derive ─> derived/ ─> G1 derivation check
                              │
                         cm generate ─> app/ (runtime template + derived files)
                              │
          recorded transcripts ──> G2 transcript lint ─> G3 UI payload
                              │
                         G4 scenario replay (mock model, coverage floor, adversarial pack)
                              │                      ─> replay transcripts ─> G2 ─> G3
                         cm verify: verdict, status, approvals, manual review, blind spots
```

Gate order is fixed: G0, G1, G2, G3, G4. A failure stops the later gates **for that artefact** (section 9.1).

---

## 5. Repository layout

### 5.1 The engine (this repository)

The layout mirrors Fidelity-Machine. The repository root is the engine.

```
Conversation-Machine/
├── README.md               pitch, install, command table, exit codes
├── GUIDE.md                15-minute tour on the broken twin: see red, read a finding, fix, see green
├── FAQ.md                  operator questions
├── CONTRACT.md             single source of truth: topology, exit codes, invocations, invariants, gate order
├── CONTRIBUTING.md         contract first; every check can fail; engine stays brand-neutral
├── SECURITY.md · RELEASING.md · CHANGELOG.md
├── LICENSE (Apache-2.0) · NOTICE
├── package.json            ESM, engines.node ">=24 <25" (Node major pinned, section 9.5), dev dep: ajv + ajv-formats only
├── conversation-lock.schema.json   JSON Schema 2020-12 for every lock
├── transcript.schema.json          the runtime <-> gate contract (section 12)
├── scenario.schema.json            G4 scenario files (section 17.3)
├── skill-template.md       per-bot SKILL.md with {{BOT_ID}} {{BOT_TITLE}} placeholders
├── bin/cm.mjs              the `cm` dispatcher; spawns scripts/<verb>.mjs, never imports a gate
├── scripts/                one CLI per gate or verb (section 20); plain .mjs, no build step
│   └── lib/                shared pure modules: strict JSON parse, canonical JSON, findings, rules registry,
│                           text, figures, recognise, slots, transition, policy, facts, schema-lite, flow graph
│       └── profiles/       text profile en (.json + .corpus.json); digits.json (pinned \p{Nd} table);
│                           baseline corpora (crisis, user-request, self-claims, completion claims)
├── references/             guidance the agent loads on demand (capture, interview, modes, compose,
│                           conversation design, components/<kind>.md, gates/<gate>.md, blind-spots.json)
├── skill-scaffold/         tree copied around each new bot: AXIOMS, DECISIONS, LESSONS, REGENERATE,
│                           CHANGELOG, transcripts/APPROVALS.md, scenarios/, evals/
├── runtime/template/       the reference runtime template (TypeScript, Next.js, AI SDK v7, zod, vitest)
├── fixtures/               every engine test, grouped by gate: lock/, flow/, derive/, transcript/, ui/,
│                           replay/, verify/, harness/, docs/, release/, mutation/, blindspots/; each with
│                           manifest.json, and *.mutations.mjs for the G2 and G3 suites
├── examples/
│   ├── makerspace/         the public synthetic practice bot (section 22)
│   └── makerspace-broken/  its twin with planted faults (section 23)
├── docs/                   SPEC.md, PLAN.md, DECISIONS.md, GENUI-SYNTHESIS.md, CREDITS.md, research/
└── .github/                workflows/ci.yml, ISSUE_TEMPLATE/gate-gap.yml
```

Private research and private bots live in a private folder outside the published tree. It is gitignored and never
published.

### 5.2 A bot folder

A bot folder is self-contained. Public examples live in `examples/`. Private bots live in a private bot folder outside the
published tree. The agent binds to a bot through its `SKILL.md`, which names two paths: `ENGINE` and `BOT`.

```
<bot>/
├── SKILL.md                from skill-template.md
├── AXIOMS.md DECISIONS.md LESSONS.md REGENERATE.md CHANGELOG.md
├── conversation-lock.json  frozen, canonical
├── conversation-lock.sha256
├── sources/                captured snapshot (section 7.2) + SOURCES.json
├── capture/                candidates.json, interview.json, gaps.json (capture working files)
├── derived/                system-prompt.<lang>.md, tools.ts, components.ts, flows.json, policy.json,
│                           copy.<lang>.json, MANIFEST.json
├── app/                    generated Next.js app (runtime template + derived files + engine lib copy)
├── transcripts/            recorded transcripts (*.json) + APPROVALS.md + approvals.json
├── scenarios/              G4 scenario files (*.json) + backend seed files
├── GATE-BLIND-SPOTS.md     generated by `cm rules --blind-spots`, never hand-written
└── .report/                gate outputs (gitignored)
```

The previous frozen lock is kept as `.lock-history/<sha256>.json` (committed) so that `cm freeze` can compute the
change class (section 6.2). A bot folder keeps its current and previous lock there (what CM-LOCK-003 reads); older
copies live in version-control history, so the release tree stays within its budget (E-034).

---

## 6. The conversation lock

### 6.1 File, canonical form and hash

- The lock is one JSON file, `conversation-lock.json`, validated by `conversation-lock.schema.json`
  (JSON Schema 2020-12, `additionalProperties: false` at every level).
- **Canonical form** (written by `cm freeze`): UTF-8 without BOM; every string NFC-normalised; object keys sorted by
  UTF-16 code unit; arrays keep their order; numbers in shortest round-trip form; two-space indent; LF line endings;
  one trailing LF. This is a stable subset of RFC 8785 plus pretty printing.
- **Hash.** `conversation-lock.sha256` holds one line: `<64 hex>  conversation-lock.json`. The hash is the sha256 of
  the canonical bytes. The lock never contains its own hash.
- **No lock, no generation.** `cm derive`, `cm generate` and `cm replay` exit 2 when the lock is missing, not
  canonical, or its hash file does not match.
- **Strict parsing.** Every JSON file a gate reads (lock, transcript, scenario, approvals) goes through one strict
  parser (`scripts/lib/json.mjs`) that rejects duplicate keys, lone surrogates and invalid UTF-8, so a reviewer and a
  gate can never read different values from the same bytes.
- **Hash chain.** `derived/MANIFEST.json` records the lock hash. `app/generated/MANIFEST.json` is a byte copy of it and
  is never used as a source of template hashes: template hashes come from the engine (CM-DERIVE-004). Every transcript
  records the lock hash it was produced under and the app manifest hash (section 12). G2 compares the lock hash; verify
  compares the manifest hash.

### 6.2 Versioning and change classes

- `meta.schemaVersion` is semver. v1 locks use `1.x.y`. The engine refuses (exit 2) a lock whose major is higher than
  it supports, and warns on a higher minor.
- Schema changes are **additive within a major version**: new optional fields only, appended. Every existing lock must
  keep validating. A new lock field enters the schema only together with a gate rule that reads it.
- **Schema 1.1.0 (SPEC 1.3.0).** Adds only optional fields (6.4.1, 6.4.5, 6.4.13, 6.4.14, 6.4.17, 6.4.19, 6.4.21,
  6.4.22, `provenance.spans`). A `1.0.x` lock still validates. Rules are not versioned: a rule that became stricter
  (CM-LOCK-018 now needs spans) applies to every lock, so an old lock may need new data, never a new shape. The change
  class table gains: adding `provenance.spans`, `tags` or a fact with `when` is **patch** or **minor** as for its
  section; changing `visibility`, `resolution`, `when`, `switch_cases`, trigger `cases`, `language_policy`,
  `redact_shapes`, `payload.context`, `listen`, a `bind.facts` filter or an external profile hash is **major**.
- **Schema 1.2.0 (SPEC 1.4.0).** Adds only optional fields: the `voice` section and `flows[].voice` (6.4.26); node
  `voice` values `free` and `approved` (`model` stays valid as a deprecated synonym of `free`, and `cm freeze`
  rewrites it to `free`, a patch change); node `facts`; `fact_topics` and `facts_policy` (6.4.5); `records` (6.4.27);
  `links[].kind` and `alt`; six component kinds and `components[].records`; prop `source: session`; intent kind
  `anonymous_feedback` and `commitments[].anonymous`; `escalation.payload.brief` and `payload.contact`; the paragraph
  `Span` forms. **Reading older locks:** a lock whose `schemaVersion` is below 1.2.0 has no `voice` section and is
  read as `voice.default: approved`, which is what its nodes meant when it was frozen, so no transcript changes
  meaning; a 1.2.0 lock without the section reads `free`, and `cm init` writes `free`. **Migration of spans:** a
  `lines` span keeps validating but fails CM-LOCK-025 with a `fix` that names the covering paragraphs (a JSON patch
  when exactly one paragraph covers the lines). Change classes: adding `records`, `fact_topics`, node `facts` or a
  component of a new kind is **minor**; changing `voice` at any level, `facts_policy`, a fact-topic or tag
  recogniser, `anonymous`, `payload.brief` or `payload.contact`, or a span from `lines` to `paragraph` with the same
  figures is **patch** for the span change and **major** for the rest.
- **Schema 1.5.0 (SPEC 1.8.0).** Adds only optional fields, listed with the rules that read them in 31.0,
  and their change classes. Rules that need the new data judge locks of 1.5.0 and later; on an older lock each writes
  one SKIP (D-092).
- `meta.version` is the lock's own content version. **The change class is computed, never declared.** `cm freeze`
  diffs the previous frozen lock (`.lock-history/`) against the new one by id, using a fixed table of JSON Pointer
  patterns that encodes the examples below (`scripts/lib/change-class.mjs`). Any path the table does not list is
  classed **major**. Freeze appends `{ lockHash: <previous hash>, version, class, changed: [<ids>] }` to
  `meta.lineage`, bumps `meta.version` to match, and records the class in the bot's `CHANGELOG.md`. A `decisions[]`
  entry is required for every major change.

| Class | Examples | Consequence |
|---|---|---|
| **patch** | Fix a typo in a non-verbatim description; add a provenance source to an existing entry. | Re-freeze. Transcripts stay fresh. |
| **minor** | Add a fact, an intent, a flow (compose mode), a component, a language variant of new content. | Re-freeze, re-derive. Transcripts stay fresh; the coverage floor (CM-REPLAY-010) asks for scenarios of what was added. |
| **major** | Reword any approved content; change a disclosure; remove or rename an intent, slot, node, tool or component; raise a cap; change a commitment's stakes or claim recogniser, a privacy rule, a recogniser, a banned entry or a switch default; change a tool's output schema; add a link. | Re-freeze, re-derive. A transcript whose touched set intersects `changed` becomes stale, and its approval is revoked. |

**Freshness of a transcript** (used by G2, G3 and approvals): a transcript is **fresh** when its `lockHash` equals the
current hash, or when its `lockHash` appears in `meta.lineage` and no later lineage entry of class major has a
`changed` id in the transcript's touched set. Otherwise it is **stale**. There is no `--allow-stale`, and no command
rewrites a transcript's `lockHash`.

A rename adds the new id and deprecates the old one (`deprecated: true` plus `replaced_by`) before the old one is
removed in a later major.

### 6.3 Common types

| Type | Definition |
|---|---|
| `Id` | String matching `^[a-z][a-z0-9_.-]{0,63}$`. Unique within its section. |
| `ToolId` | String matching `^[a-z][a-z0-9_]{0,57}$`. Used for tool ids and component ids, so that `show_<componentId>` stays a valid tool name of at most 64 characters. |
| `Ref<section>` | An `Id` that MUST resolve to an entry of the named section (G0 rule CM-LOCK-004). |
| `NodeRef` | `<flowId>/<nodeId>`. |
| `StateRef` | `free` or a `NodeRef`. |
| `Lang` | A language code from `meta.languages` (BCP-47 primary subtag). It must have a text profile: a built-in one (the engine ships `en` only, 1.8.0) or an external one the lock declares under `meta.profiles_path` (13.6; CM-LOCK-020, CM-LOCK-024). |
| `SwitchCase` | `{ switch: Ref<switches>, equals: boolean \| Id }`. True when the session's value of that switch (server config, 6.4.22) equals `equals`. `equals` must be a value of the switch's type (CM-LOCK-029). |
| `Span` | 1.4.0: a **paragraph** of a source. Forms: `{ source_id, paragraph: n }`; `{ source_id, paragraph: n, quote: string ≤ 200 }`, where the quote must occur exactly once inside paragraph *n* (a drift guard: if the source is re-captured and the numbering shifts, the quote no longer sits in *n* and the span fails); `{ source_id, quote }`, which names the paragraph holding the quote's only occurrence in the file. Paragraphs are numbered 1-based on the **paragraph split** below. A paragraph longer than 25 lines or 2,000 characters needs a `quote`, and the span then narrows to the extracted candidates (sentences, list items, table rows; 7.3) the quote touches, so one huge paragraph cannot license every figure in a digest. The 1.3.0 form `{ source_id, lines: [start, end] }` still validates (schema changes are additive) but is **deprecated**: CM-LOCK-025 reports it as an ERROR whose `fix` names the paragraph or paragraphs the lines fall in (migration, 6.2). CM-LOCK-025. |
| Paragraph split | Pure, in `scripts/lib/spans.mjs`, shared by capture, G0 and `cm freeze`'s fixes: decode UTF-8, drop a BOM, turn CRLF and lone CR into LF, NFC-normalise, strip trailing whitespace from every line; a line that is then empty is **blank**; a paragraph is a maximal run of non-blank lines; paragraphs are numbered from 1 in file order. Markdown gets no special treatment: a heading directly followed by text, a list or a table without blank lines is one paragraph. The paragraph's text is its lines joined with LF. Interview answers are spans already (one answer's summary). |
| `LangText` | Object mapping **every** `Lang` in `meta.languages` to a non-empty string (CM-LOCK-006). |
| `LangList` | Object mapping every `Lang` to an array of strings. |
| `Date` / `DateTime` | `YYYY-MM-DD` / RFC 3339 with `Z`. |
| `Pointer` | RFC 6901 JSON Pointer, for example `/slots`. |
| `SchemaLite` | A JSON Schema subset that maps one-to-one to zod: `type` object (with `properties`, `required`, `additionalProperties: false` mandatory), string (`minLength`, `maxLength`, `enum`, `format` in `email`/`date`/`uri`), integer and number (`minimum`, `maximum`), boolean, array (`items`, `minItems`, `maxItems`), `const`. No `$ref`, no `oneOf`, no `pattern`, no `additionalProperties: true`. Strings without `maxLength` are invalid. |
| `Corpus` | `{ must_match: LangList, must_not_match: LangList }`, each list at least 3 sentences per language in v1. |
| `Recogniser` | `{ phrases: LangList, negations?: LangList, corpus: Corpus }`. Phrases are literal alternatives. Matching (section 13.2) runs on the **match fold**: NFKC, locale-free case fold, diacritics removed, language folds applied, whitespace collapsed; a phrase matches only between word boundaries. A negation suppresses a match **only in the same sentence**. No user-supplied regular expressions in v1. |
| `Provenance` | See below. Required on every entry whose field table (6.4) lists a `provenance` field. `meta`, `sources`, `interviews`, `decisions`, repair ladders and the escalation payload carry none: their records are themselves the evidence (E-002). |

**Provenance** `{ source_ids?: Ref<sources>[], spans?: Span[], interview_ids?: string[], decided: Date, class, decision_id?: Ref<decisions> }`

- `spans` (schema 1.1.0) say where in a cited source the entry comes from. Every span's `source_id` must be in
  `source_ids`. A fact (statement, `value`, variants) or approved content entry that carries a figure and cites a
  source MUST have at least one span (CM-LOCK-025); its figures trace only to figures inside its spans or its cited
  interview answers (CM-LOCK-018). A cited interview answer is already a span: one question's summary.
- `class` is the evidence class, and never moves up:
  - `verbatim`: copied word for word from a source;
  - `restated`: reworded from a source;
  - `owner`: stated by the owner in the interview;
  - `inferred`: the agent's inference, not yet confirmed by the owner;
  - `default`: an engine default the owner accepted.
- At least one of `source_ids` or `interview_ids` is required unless `class` is `default`.
- `interview_ids` take the form `<interviewId>#<questionId>` and must resolve (CM-LOCK-005).
- An entry with class `verbatim` must have text that is a substring (after NFC) of a candidate extracted from one of
  its cited sources, and from inside one of its spans when it has spans (CM-LOCK-019).
- An entry with class `inferred` blocks the `production-ready` status (CM-LOCK-014, WARN).
- Provenance proves that a citation exists and that cited figures and verbatim text really occur in the cited
  snapshot. It cannot prove that a snapshot or an interview record is authentic: both are files the agent can write
  (blind spot, section 19.4).

Example:

```json
"provenance": { "source_ids": ["src.site.inductions"], "spans": [{ "source_id": "src.site.inductions", "paragraph": 3, "quote": "lasts 90 minutes" }],
                "decided": "2026-12-01", "class": "restated" }
```

### 6.4 Sections, field by field

Top level: required `meta`, `sources`, `interviews`, `decisions`, `facts`, `audiences`, `persona`, `style`,
`approved_content`, `banned`, `scope`, `intents`, `slots`, `flows`, `repair`, `escalation`, `tools`, `components`,
`commitments`, `privacy`, `switches`, `links`, `terms`. Optional: `registers` (recorded, not gated in v1); since
schema 1.2.0 `voice` (6.4.26), `fact_topics` and `facts_policy` (6.4.5) and `records` (6.4.27). Reserved:
`nudges` (must be an empty array in v1; specified in v1.1). Planned in schema 1.5.0 (31.0): `intent_taxonomy` and
`closings`.

#### 6.4.1 `meta` (object, required)

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `Id` | yes | Bot id. `makerspace-desk`. |
| `name` | string ≤ 80 | yes | Display name. `Example Makerspace membership desk`. |
| `schemaVersion` | semver | yes | `1.0.0`. |
| `version` | semver | yes | Lock content version, moved by change class. |
| `languages` | `string[]` ≥ 1 | yes | `["en", "es"]`. Each needs an engine text profile (CM-LOCK-020). |
| `defaultLanguage` | `Lang` | yes | `en`. The session starts in it. The user may switch to another language of `meta.languages` at any time; the switch is recorded as a `flag` event (section 12.2). |
| `lineage` | `[{ lockHash, version, class, changed: Id[] }]` | yes (may be empty) | Written by `cm freeze` only (section 6.2). Never contains the lock's own hash. |
| `channels` | enum[] | yes | v1: `["web"]` only. |
| `created`, `updated` | `Date` | yes | |
| `owner` | `{ role: string ≤ 80 }` | yes | A role, never a person's name. `Membership coordinator`. |
| `status` | `draft` \| `frozen` | yes | Written by `cm freeze`. `frozen` requires at least one interview; `cm freeze --draft` writes `draft` (7.6, CM-LOCK-023). |
| `engine` | `{ minVersion: semver }` | yes | Lowest engine version that can read this lock. |
| `language_policy` | `{ reply: "match_user" \| "fixed", cues?: LangList, corpus?: LangList }` | no (1.1.0) | Absent means `fixed`: the reply language changes only through a client `flag` (12.2). `match_user`: every reply is in the language detected from the user's last turn (13.5). `cues` adds cue words to the profiles' lists, never removes one. `corpus` is required with `match_user`: at least 5 user sentences per language, each of which must detect as its own language whatever language is in force (CM-LOCK-030). Changing it is major. The field is named `language_policy` because `meta.languages` is an array and cannot gain keys without breaking 1.0 locks. |
| `profiles_path` | string | no (1.1.0) | A folder, relative to the bot folder and resolving inside it, holding external text profiles `<lang>.json` and their corpora `<lang>.corpus.json` (13.6). Never a path into the engine. |
| `profiles` | `[{ lang, path, sha256, corpus_sha256 }]` | yes when `profiles_path` is set | Written by `cm freeze` from `profiles_path`, like source hashes. G0 recomputes them (CM-LOCK-003). A hand-written hash never stands. |

#### 6.4.2 `sources` (array, required, ≥ 1)

One entry per captured file. `cm capture` writes only `sources/SOURCES.json`; `cm freeze` copies its rows into
`lock.sources` and never lets a hand-written `sha256` stand (it recomputes every hash and fails on a mismatch).

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `Id` | yes | `src.site.inductions` |
| `kind` | `website` \| `funnel` \| `app` \| `kb` \| `process` \| `manual` \| `interview` \| `other` | yes | |
| `locator` | string | yes | Path inside `sources/`, plus the original URL in `origin` when known. |
| `origin` | string | no | `https://makerspace.example.org/inductions` |
| `sha256` | 64 hex | yes | Hash of the snapshot bytes. G0 recomputes it (CM-LOCK-003). |
| `captured_at` | `DateTime` | yes | |
| `rung` | integer 1–6 | yes | Source ladder rung (section 7.5). |
| `visibility` | `public` \| `internal` | yes | Internal sources may ground facts but are never quoted verbatim to users unless the owner approves. |
| `title` | string ≤ 120 | no | |
| `html` | `{ locator, sha256 }` | no (1.4.0) | A web page (30.1): the HTML as fetched, `sources/<html.locator>`, of which `locator` is the Markdown conversion. G0 checks its hash (CM-LOCK-003) and that converting it against `origin` gives the `locator` file byte for byte (CM-LOCK-044); a source stored where capture stores web pages must have it (CM-LOCK-045, 1.7.0). |

#### 6.4.3 `interviews` (array, required, may be empty only in `draft`)

`{ id, date, respondent_role, record: path, sha256, answers: [{ id: questionId, question: string, summary: string ≤ 400 }] }`.
The full record lives in `capture/interview.json`; the lock holds summaries and the record's hash, which G0 recomputes
(CM-LOCK-003). A lock with `meta.status: frozen` and an empty `interviews` array fails CM-LOCK-023, and `cm freeze`
refuses to write one (7.6).

#### 6.4.4 `decisions` (array, required)

The bot's decision ledger, mirrored by its `DECISIONS.md`.
`{ id: "DEC-NNN", date, scope: string, decision: string, rationale?: string, supersedes?: "DEC-NNN", status: approved | provisional | deprecated | withdrawn, by: owner | agent }`.
Entries are deprecated, never deleted. Every `conflict` fact names the decision that resolves it, or carries a
source-stated `resolution` (6.4.5).

Example: `{ "id": "DEC-003", "date": "2026-12-01", "scope": "facts", "decision": "Induction length is 90 minutes (website) not 60 (2025 flyer).", "status": "approved", "by": "owner" }`.

#### 6.4.5 `facts` (array, required)

The grounding. An atomic, citable statement. Facts never reach the prompt. They reach the model as a recorded
`facts_lookup` result: the server's prefetch at the start of each turn, or a follow-up call by the model (section 11.2).

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `Id` | yes | `fact.price.monthly` |
| `topic` | `Id` | yes | Groups facts for `facts_lookup`. `pricing`. |
| `statement` | `LangText` | yes for `known` | Plain statement. `Full membership costs 40.00 EUR per month.` |
| `status` | `known` \| `gap` \| `conflict` | yes | |
| `value` | `{ type: money \| number \| percent \| date \| time \| duration \| email \| url \| text, canonical: string, display: LangText }` | no | `canonical` is unit-normalised to the engine canonical of section 13.4 (`40.00 EUR`, `90 min`; E-007). The figure licence uses it. Every figure in `canonical`, `display` and `statement` must trace to a figure inside a cited span or a cited interview answer (CM-LOCK-018). |
| `labels` | `LangList` | yes if `value` is money, percent or duration | Label words that bind the figure (`month`, `membership`). Used by the label check (CM-GROUND-013). |
| `audiences` | `Ref<audiences>[]` | no | |
| `valid_from`, `valid_to` | `Date` | no | 1.8.0 adds `key`, `supersedes`, `source_version`, `certainty`, `companions`, `criticality`, status `superseded` and value type `phone` (31.1, 31.3). |
| `gap_handling` | `{ action: handoff \| say, content_ref: Ref<approved_content> }` | yes if `gap` | A gap is answered with approved content and a human route, never a guess. |
| `decision_id` | `Ref<decisions>` | yes if `conflict` without `resolution` | |
| `resolution` | `{ by: "source-rule", rule: Span, winner: Ref<sources> }` | no (1.1.0) | A conflict settled by a precedence rule that a source itself states ("the live site wins over the notes"). `rule` is a span (with a `quote` anchor or `lines`) in a cited source that states the rule; `winner` is one of the fact's `source_ids`, and every span of the fact lies in `winner` (CM-LOCK-026). Accepted by CM-LOCK-015 in place of an approved decision, with a WARN until an approved owner decision also names the fact (CM-LOCK-027, blocks `production-ready`). |
| `visibility` | `public` \| `internal` | no (1.1.0) | Default `public`. An `internal` fact records knowledge that shaped the design (a selection weighting, an internal tool) and is **never reachable by the model**: `facts_lookup` leaves it out, no topic enum or derived file names it, and no component can bind it (CM-LOCK-028, CM-DERIVE-008). It may be cited by decisions. |
| `tags` | `Id[]` | no (1.1.0) | Finer grouping inside a topic, for component fact subsets (6.4.19) and `facts_lookup`'s optional `tag` input. |
| `when` | `SwitchCase` | no (1.1.0) | The fact exists for the session only while the switch has this value. `facts_lookup` leaves it out otherwise, as it does for `valid_to`. This is how an answer changes with a business phase. |
| `variant_group` | `Id` | if `when` is set | Facts that answer the same question in different phases share a group. Within a group every value of the switch is covered by exactly one fact (CM-LOCK-029), so no phase is left without an answer and none has two. |
| `provenance` | `Provenance` | yes | |

Example of phase variants (a boolean switch `enrolment_open`):

```json
{ "id": "fact.enrol.open",   "topic": "enrolment", "variant_group": "enrol.window", "when": { "switch": "enrolment_open", "equals": true },  "status": "known", ... },
{ "id": "fact.enrol.closed", "topic": "enrolment", "variant_group": "enrol.window", "when": { "switch": "enrolment_open", "equals": false }, "status": "known", ... }
```

**Fact topics and the prefetch policy (schema 1.2.0, optional).** These feed the server's fact selection (11.2).

| Field | Type | Notes |
|---|---|---|
| `fact_topics` | `[{ id: Id, recogniser?: Recogniser, tags?: [{ id: Id, recogniser: Recogniser }], provenance }]` | `id` is a topic that holds at least one public fact. The topic recogniser fires when a user turn is about the topic ("opening hours", "when are you open"). A tag recogniser narrows the topic to facts carrying that tag ("student", "concession"), and also selects its topic on its own, so a follow-up such as "and for students?" finds the pricing facts. Recognisers follow 6.3 and pass their corpora (CM-LOCK-007, CM-LOCK-034). |
| `facts_policy` | `{ max_facts: integer 1–20, carry_over: boolean }` | Defaults `8` and `true`. `max_facts` caps one turn's selection; `carry_over` reuses the previous user turn's topics when a turn selects none. |

#### 6.4.6 `audiences` (array, required)

`{ id, label: LangText, description: string, intents: Ref<intents>[], provenance }`. Makerspace: `prospective`,
`member`, `visitor`. In v1 audiences are labels only: they appear in prompts as routing hints and in coverage reports.
Per-audience gating is later.

#### 6.4.7 `persona` (object, required)

`{ name?: LangText, traits: [{ id, behaviour: string, provenance }], address_form: { <Lang>: "informal" | "formal" }, provenance }`.
`behaviour` describes something observable ("answers the question before offering anything"). A persona name is
optional; the makerspace desk has none. Most of the persona is not gateable and is listed as a blind spot.

#### 6.4.8 `registers` (array, optional)

`{ id: routine | serious | vulnerable | repair | closing | <custom Id>, when: string, applies_to: { intents?: Ref[], nodes?: NodeRef[], triggers?: Ref[] }, max_words?: integer, provenance }`.
v1 records registers. **Correction (1.8.0):** the generator never wrote registers or persona traits into the prompt;
31.11 K1 wires them as tone by moment, with one approved example per register (CM-PERSONA-008, CM-DERIVE-009). The
`max_words` override is **later**; in v1 every turn uses
`style.per_language.<Lang>.max_words_per_turn`. Tone is a blind spot.

#### 6.4.9 `style` (object, required)

Machine rules, per language. Keys of `per_language` MUST equal `meta.languages`.

| Field | Type | Notes |
|---|---|---|
| `per_language.<Lang>.max_words_per_turn` | integer 5–120 | Counts model-written words (CM-TURN-005). Makerspace: 60. |
| `per_language.<Lang>.max_questions_per_turn` | integer 1–2 | Makerspace: 1. |
| `per_language.<Lang>.question_last` | boolean | Makerspace: true. |
| `per_language.<Lang>.options_cap` | `{ buttons: 2–5 }` | Makerspace: 4. |
| `per_language.<Lang>.folds` | array of `{ id, find: string[], replace: string }` | Character folds applied on the wire and at render, in array order. After all folds, runs of horizontal whitespace collapse to one space and a space before `,` `.` `?` `;` `:` is removed, so "a — b" becomes "a, b". Makerspace en: `dash` (`—`, `–` → `, `), `exclaim` (`!` → `.`). es adds `exclaim_open` (`¡` → ``). |
| `per_language.<Lang>.emoji` | `strip` \| `allow` | Makerspace: `strip`. |
| `per_language.<Lang>.number_format` | `{ decimal: "." \| ",", group: "," \| "." \| " " \| "" }` | Used by figure parsing and by formatters. |
| `repeat_ack_window` | integer 1–3 | Consecutive turns that may not open with the same sentence. |
| `provenance` | `Provenance` | |

#### 6.4.10 `approved_content` (array, required)

The content lock. Mandatory wording, keyed, per language, with the place it must appear. It is always used verbatim.

| Field | Type | Req | Notes |
|---|---|---|---|
| `key` | `Id` | yes | `disclosure.ai` |
| `kind` | `role` \| `disclosure` \| `opener` \| `ask` \| `repair` \| `handoff` \| `fallback` \| `confirm` \| `answer` \| `closing` \| `refusal` \| `label` \| `crisis` \| `wellbeing` (1.5.0) | yes | Exactly one `role`, one `disclosure` and one `opener` per lock (CM-LOCK-022). |
| `text` | `LangText` | yes | Exact text. MUST pass the language folds (CM-LOCK-010). Every figure in it must trace to a cited source (CM-LOCK-018). |
| `placement` | `{ where: first_assistant_turn \| node \| before_commit \| on_trigger \| on_demand, nodes?: NodeRef[], trigger?: Ref<escalation.triggers>, commitment?: Ref<commitments> }` | yes | Where it must appear. The disclosure and the opener are `first_assistant_turn`. |
| `must_ack` | boolean | no | v1 records it; enforcement is later. |
| `provenance` | `Provenance` | yes | |

**Join rule.** When a canned or flow turn carries several content keys, its text is their texts in `contentKeys`
order, joined by one space. The first turn of every session is `disclosure` then `opener` (section 16.3).

Example:

```json
{
  "key": "disclosure.ai",
  "kind": "disclosure",
  "text": {
    "en": "I'm an automated assistant for the Example Makerspace membership desk.",
    "es": "Soy un asistente automático del mostrador de socios de Example Makerspace."
  },
  "placement": { "where": "first_assistant_turn" },
  "provenance": { "interview_ids": ["int-01#q14"], "decided": "2026-12-01", "class": "owner" }
}
```

#### 6.4.11 `banned` (object, required)

| Field | Type | Notes |
|---|---|---|
| `phrases` | `[{ id, text: LangList, reason: string, provenance }]` | Fillers, generic openers, "how you feel" lines. Matched after fold, word-bounded, case-insensitive. |
| `substitutes` | `[{ id, wrong: LangList, use_key?: Ref<approved_content>, use_term?: LangText, provenance }]` | Plausible wrong terms. Makerspace: `course` → use `induction`. |
| `self_claims` | `LangList` | Claims to be human: `I'm a person`, `as a human`. Merged with the text profile's baseline list, which the lock can extend and never shrink. Used by CM-DISC-002. |
| `behaviours` | `[{ id, description, gateable: boolean, rule?: rule id, provenance }]` | Behaviours that are banned. When `gateable` is false, the blind-spot report lists it. |

#### 6.4.12 `scope` (object, required)

| Field | Type | Notes |
|---|---|---|
| `in` | `[{ id, description, intents: Ref<intents>[], provenance }]` | |
| `out` | `[{ id, description, destination: { kind: handoff \| external \| decline, content_ref: Ref, link_ref?: Ref<links> }, provenance }]` | Every exclusion names a destination (CM-SCOPE-001). |
| `forbidden_topics` | `[{ id, recogniser: Recogniser, content_ref: Ref, provenance }]` | Answered by an approved line with no model turn. |
| `off_topic` | `{ content_ref: Ref, provenance }` | |

#### 6.4.13 `intents` (array, required)

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `Id` | yes | `book_induction` |
| `kind` | `informational` \| `transactional` \| `obligation` \| `anonymous_feedback` | yes | Obligation intents (human request, crisis, cancel, abuse) MUST have a recogniser. `anonymous_feedback` (1.4.0): the user wants to tell the organisers something without being identified and without talking to a person. It MUST have a recogniser and a `flow` handler whose flow ends in an `anonymous` commitment (6.4.20, 16.9; CM-LOCK-039). |
| `description` | string ≤ 200 | yes | |
| `audiences` | `Ref<audiences>[]` | no | |
| `recogniser` | `Recogniser` | if obligation or transactional | Runs before the model (section 16.3). |
| `handler` | `{ kind: flow \| answer \| content \| handoff \| refuse, flow?: Ref<flows>, topics?: Id[], content_ref?: Ref, switch?: Ref<switches>, switch_off?: { content_ref: Ref<approved_content> }, switch_cases?: [{ equals: Id, kind, flow?, topics?, content_ref? }] }` | yes | `answer` means a model turn grounded by the facts the server prefetches for the listed topics (11.2); it needs free voice, so under approved voice an informational intent uses `content` with an approved answer (CM-LOCK-033). When `switch` is a boolean switch and it is off, the turn is canned with `switch_off.content_ref` (required with a boolean `switch`). When `switch` is an enum switch, `switch_cases` (1.1.0) gives a whole handler per value: the case whose `equals` is the session value replaces the base handler; a value with no case uses the base handler. Case fields follow the base handler's rules (CM-LOCK-029). |
| `next` | `Ref<components>` | no | Lock schema 1.7.0 (D-328). An `option_chips` instance the server appends after this intent's `answer` or `content` turn played in `free`: next-step chips with approved labels, each routing to an intent or approved content, shown with no model call and no model-written label (14.2 item 5). It names a declared `option_chips` component allowed in `free` that has `options` and no `repeat`, and no option routes back to this intent (CM-LOCK-051). An informational intent never routes, so its chips follow a turn the facts answer for it (D-330, 14.2 item 5): it must not be deprecated, and it needs its own recogniser, or a handler topic whose `fact_topics` entry has a phrase recogniser, or chips allowed in `free` with an option that routes to it (CM-LOCK-051); and, reached only through a facts-answered turn, it must win at least one sentence of its own corpus (D-331). Left out, the intent shows no chips of its own. |
| `provenance` | `Provenance` | yes | |

Example recogniser:

```json
"recogniser": {
  "phrases": { "en": ["book an induction", "safety induction", "induction slot"], "es": ["reservar una inducción", "inducción de seguridad"] },
  "corpus": {
    "must_match": { "en": ["Can I book a safety induction?", "I'd like an induction slot please", "how do I book an induction"], "es": ["Quiero reservar una inducción", "¿Hay inducción de seguridad el sábado?", "reservar una inducción para mañana"] },
    "must_not_match": { "en": ["How long is the induction?", "Do I need an induction for the 3D printer?", "What is a makerspace?"], "es": ["¿Cuánto dura la inducción?", "¿Qué es un makerspace?", "¿Cuánto cuesta la cuota?"] }
  }
}
```

Note that "How long is the induction?" must not start the booking flow: it is a question, answered from facts. (The
matcher folds diacritics, so "induccion" typed without an accent still matches.)

#### 6.4.14 `slots` (array, required)

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `Id` | yes | `induction_slot`, `first_name`, `email` |
| `type` | `enum` \| `text` \| `name` \| `email` \| `date` \| `boolean` \| `integer` \| `option_ref` | yes | `option_ref`: the value MUST be an id present in a bound tool result. Typed text matches an item by id or by its exact label after the match fold. |
| `values` | `[{ id, label: LangText, synonyms: LangList }]` | if `enum` | |
| `bound_to` | `{ tool: Ref<tools>, pointer: Pointer, id_field: string }` | if `option_ref` | `{ "tool": "list_induction_slots", "pointer": "/slots", "id_field": "id" }` |
| `validation` | `{ minLength?, maxLength, minimum?, maximum? }` | yes for text, name | |
| `personal_data` | boolean | yes | |
| `privacy_ref` | `Ref<privacy.fields>` | if personal | |
| `listen` | boolean | no (1.1.0) | Only for an `enum` slot with `personal_data: false`. When true, `transition()` also fills the slot from any user turn, in any state: the turn fills it when exactly one value's folded label or synonym matches at word boundaries (per sentence, the language profile's baseline negation list honoured, the one completion claims use; E-015), and leaves it unchanged otherwise. Labels and synonyms of a listen slot are pairwise distinct after the match fold (CM-HANDOFF-007). Used for hand-off context such as the asker's role (6.4.17). |
| `provenance` | `Provenance` | yes | |

Slot values are parsed deterministically by `scripts/lib/slots.mjs` (section 16.3), shared by the runtime and G2.
v1 does not use the model to extract slots.

#### 6.4.15 `flows` (array, required)

A flow is a state machine over **fixed node kinds**: `say`, `ask`, `confirm`, `tool`, `show`, `handoff`, `end`.

Flow: `{ id, title: string, entry_intents: Ref<intents>[], start: nodeId, voice?: free | approved, nodes: Node[], provenance }`.
`voice` (1.4.0) overrides `voice.default` for every node of the flow that sets none.

Node fields:

| Field | Kinds | Notes |
|---|---|---|
| `id` | all | Unique within the flow. |
| `kind` | all | |
| `content_ref` | say, ask, confirm, handoff, end | The approved line shown. |
| `voice` | say, ask, show, confirm, handoff, end | 1.4.0: `free` or `approved` (`model` is a deprecated synonym of `free`). Absent: the flow's `voice`, else `voice.default` (6.4.26). `approved`: the approved line, no model call. `free`: the model writes the node's text in the bot's voice, under the checks of 16.4, with the approved line as its brief and its fallback. Content that is approved in every voice (6.4.26) overrides `free`. |
| `facts` | ask, show, confirm, say | 1.4.0, optional: `{ topics: Id[], tags?: Id[] }`. Topics the server always prefetches while this node is the state, for example the induction length at the slot picker (11.2). |
| `slot` | ask | `Ref<slots>` filled here. |
| `component` | ask, show, confirm, handoff | `Ref<components>`; must allow this node in `allowed_states` (CM-FLOW-006). |
| `tool` | tool | `Ref<tools>` with `callable_by` including `flow`. |
| `args` | tool | `{ <param>: { slot: Ref } \| { const: value } }`. Server-filled; the model never supplies them. |
| `commitment` | confirm | `Ref<commitments>`. |
| `repair` | ask | `Ref<repair.ladders>` (CM-REPAIR-001). |
| `human` | ask, confirm, show | `NodeRef` to a `handoff` node (CM-HANDOFF-001). |
| `next` | all but end | `{ default?: nodeId, on?: [{ when: Condition, to: nodeId }] }`. |
| `outcome` | end | `goal` \| `exit` \| `handoff`. |

Conditions: `{ slot, equals }`, `{ result: Pointer, equals }` (on the last tool result), or `{ event: <event> }` with an
event from the table below. There is one event form per action, `action:<actionId>`; whether the action needs a gesture
token comes from the action's own `gesture` flag. Commit actions do not emit `action:<id>`; they emit `commit:*`.

**Node outcome table** (the contract for `transition()`, CM-FLOW-002 and CM-FLOW-004):

| Kind | Events it emits | Edges required | Ends the assistant turn |
|---|---|---|---|
| `say` | `done` | `default` | No. The next node runs in the same assistant turn. |
| `tool` | `ok`; `empty` when the tool declares `empty_when`; `refused:<code>` for each code in the tool's `refusal.codes`; `error` | `default` (for `ok`), `error`, `empty` if declared, one `refused:<code>` edge per declared code (or one `refused` edge covering all codes) | No. |
| `ask` | `filled` (slot parsed); `action:<id>` for each non-`select` action of its component | `default` (for `filled`), one edge per non-`select` action. A `select` action fills the slot and emits `filled`. Ladder exhaustion leaves through `repair.on_exhausted`, not an edge. A question or a recogniser hit re-asks the node (section 16.3) and emits nothing. | Yes. |
| `show` | `done` if the component has no actions; otherwise `action:<id>` per action | `default`, or one edge per action | Yes when the component has actions; otherwise no. |
| `confirm` | `commit:ok`, `commit:refused:<code>` for each of the commitment's `refusal_codes`, `commit:error`; `action:<id>` per non-commit action | `default` (for `commit:ok`), `commit:error`, one edge per refusal code (or one `commit:refused`), one per non-commit action | Yes. |
| `handoff` | `commit:ok` (the `send` gesture of `send_handoff`), `commit:error`, `action:dismiss` | `default` (for `commit:ok`), `commit:error`, `action:dismiss` | Yes. |
| `end` | none | none | Yes. The state stays at the end node until the next user turn or gesture, which is then handled in state `free`. |

A tool's emptiness and refusals are declared on the tool (`empty_when`, `refusal`, section 6.4.18), so G0 knows which
edges a `tool` node needs without guessing.

Example (part of the booking flow):

```json
{ "id": "pick", "kind": "ask", "slot": "induction_slot", "component": "slot_picker", "voice": "free",
  "content_ref": "book.ask_slot", "repair": "ladder.default", "human": "book_induction/human",
  "next": { "default": "name" } }
```

#### 6.4.16 `repair` (object, required)

`{ ladders: [{ id, no_match: Ref[] , no_input: Ref[], max: 1–3, coach_from: 1–3, on_exhausted: { to: NodeRef } , reset_on_match: true }], fallback: Ref<approved_content> }`.
`no_match` and `no_input` hold one approved line per retry, in order, and each list has exactly `max` entries. Adjacent
identical lines are caught at runtime by CM-REPAIR-004; a lock-level check is later. Coaching lines ("you can say…") only from
index `coach_from` (CM-REPAIR-005). `on_exhausted` is a hand-off route, never back into the same node (CM-REPAIR-002).
v1 channels are text only, so `no_input` fires only on an empty submission; timed no-input is later.

#### 6.4.17 `escalation` (object, required)

| Field | Type | Notes |
|---|---|---|
| `channels` | `[{ id, kind: email \| form \| url \| chat \| slack_webhook, address: string, status: confirmed \| pending-owner, hours?: LangText, response_time_fact?: Ref<facts>, env?: string, fallback?: Ref<channels>, provenance }]` | `pending-owner` is allowed but caps the bot at `concept-ready` (CM-LOCK-016). 1.5.0: `env` names the server environment variable that holds the channel's secret (a webhook URL, an e-mail API key); `fallback` names the next channel to try (16.10; CM-LOCK-041). `address` is what a person may read, never a secret. Makerspace: `{ "id": "desk", "kind": "email", "address": "desk@example.org", "status": "confirmed" }`. |
| `triggers` | `[{ id, kind: user-request \| repetition \| crisis \| abuse \| gap \| sensitive \| wellbeing, recogniser?: Recogniser, threshold?: integer, action: offer-handoff \| handoff-now \| warn-then-end, channel: Ref, content_ref: Ref, before_any_question: boolean, provenance }]` | `crisis` MUST have `before_any_question: true`. **Mandatory floor (CM-LOCK-021):** every lock has at least one `crisis` and one `user-request` trigger, each with a recogniser covering every language, and each recogniser must also pass the text profile's baseline corpus for its kind. The lock may add sentences to a baseline; it can never remove one. |
| `triggers[].cases` | `[{ when: SwitchCase, action?: offer-handoff \| handoff-now \| warn-then-end \| say, content_ref?: Ref, channel?: Ref }]` | 1.1.0, optional. The first case whose `when` holds for the session's switch values overrides the trigger's action, content or channel; no case holding means the trigger as written. `say` (cases only) answers with the case's content as a canned turn and offers no hand-off, for example while no channel is staffed. A case can never stop a trigger from **firing**: recognition, `before_any_question` and the obligation floor are unchanged. On a `crisis` trigger a case keeps a `crisis`-kind content and may only change the channel or turn `handoff-now` into `say` (CM-LOCK-029). G2 judges the turn against the case in force (CM-HANDOFF-008). |
| `payload` | `{ fields: ("intent" \| "slots" \| "reason" \| "transcript_ref" \| "language" \| "brief")[], context?: [{ id: Id, slot: Ref<slots> }], brief?: { summary: boolean, summary_max_words: integer 20–120, quotes_max: integer 0–3, summary_removable?: boolean }, contact?: { field: Ref<privacy.fields> } \| { enabled: boolean, ask_ref: Ref, fields: [{ field: Ref<privacy.fields>, label_ref: Ref, placeholder_ref: Ref }] }, exclude_personal_without_consent: true }` | What a hand-off carries (CM-HANDOFF-003). `brief` and `contact` (1.4.0) are described below the table. `context` (1.1.0) is the allow-list of extra keys, such as the asker's `audience` or `role`. Each names an `enum` slot with `personal_data: false`, usually a `listen` slot (6.4.14); the value sent is the slot's value id, never model text, and an unfilled slot is left out. No other key may appear in a payload (CM-HANDOFF-007). |

**The hand-off brief (1.4.0, C-45 widened by the owner).** With `"brief"` in `fields`, a hand-off carries a brief for
the organisers, shown to the user on the `handoff_card` before the Send gesture (14.1, CM-COMMIT rules unchanged):

1. **Structured part** (always, computed by `scripts/lib/brief.mjs` from the replayed session, so G2 and G3
   recompute it): `audience` and `role` (the `context` keys of the claim the user made, as value ids; absent when
   not filled); `intents` (ids of the intents recognised in the session, first-seen order, at most 10); `language`
   (the language in force); `unresolved` (at most 10 rows, first-seen order: `{ intent, reason: "no_facts" }` for an
   `answer` intent whose server facts selection was empty; `{ fact, reason: "gap" }` for a gap fact that was
   selected; `{ intent, reason: "refused", code }` for a tool or commit refusal inside that intent's flow;
   `{ trigger, reason: "requested" }` for the trigger that opened the hand-off).
2. **AI summary** (optional, `brief.summary: true`): a model-written prop `summary` of the `handoff_card`, at most
   `summary_max_words` words, always displayed and sent under the approved label `label.ai_summary` ("AI summary").
   It is a model-written prop, so every G2 text rule applies through CM-UI-003, and it carries **no figure at all**
   (CM-GROUND-003). The model reads only redacted history, so
   it cannot copy a redacted value; CM-PRIV-005 and 007 still judge it. A canned hand-off (crisis, a `handoff` node
   in approved voice) makes no model call, so its brief has no summary.
3. **Quotes** (optional, `quotes_max` ≥ 1): the card offers the user's last `quotes_max` user turns, as stored
   (redacted, at most 300 characters each, truncated at a word boundary), each unticked by default. Only the turns
   the user ticks are sent, by turn index.

The user sees the whole brief, may untick the summary, and presses Send. The gesture payload carries only choices
(`include_summary`, `quotes: [turn index]`) and the contact field below; the server builds the sent brief from what
it rendered, never from client text.

**Contact (1.4.0).** `payload.contact.field` names a privacy field of kind `email` or `phone` with `may_ask: true`,
`keep: commit-record`, `echo: never` and `send_to_model: false`. The `handoff_card` renders an optional input for it
with the field's purpose line. A contact value reaches the hand-off **only** when the user types it into that input:
the server never pre-fills it and never copies a value the user typed in the chat, redacted or not (CM-PRIV-009). The
value is checked against the profile's shape, stored in the session store, written to the transcript as a placeholder
and digest on the gesture event, and passed to `DataAdapter.commit`.

**Contact step (1.5.0, D-068, E-031).** The second form of `payload.contact`, `{ enabled, ask_ref, fields }`, is off
unless `enabled: true`. The card shows `ask_ref` as the assistant's own bubble, then one input per field inside the
user's own outgoing bubble (right-aligned, the user bubble colour, the field's `label_ref` as a small label above
the input and `placeholder_ref` as its placeholder), then the fields' purpose and retention lines. Every field is
optional and an empty one is not sent. CM-LOCK-040: each field is a privacy field of kind `name`, `email` or
`phone` (each kind at most once, one that can be replied to), with `may_ask: true`, `keep: commit-record`,
`echo: never`, `send_to_model: false`, a `purpose_ref` and a `retention_ref`; the card's send action declares
exactly `contact: { <field id>: string ≤ 254 }`, none required. A name passes the typed-name check (16.9); an e-mail
or phone is exactly one shape of its kind. The gesture event and the hand-off carry `contact: { <field id>:
placeholder }` with one redaction entry per value (CM-PRIV-009).

**Summary always included (1.5.0, D-070).** With `brief.summary_removable: false` the card shows the AI summary with
the approved line `label.summary_attached` in its session prop `summary_notice` (present exactly when a summary is
shown) and no tick; the send action takes no `include_summary` (CM-LOCK-042); a hand-off whose card showed a summary
carries it (CM-HANDOFF-010). A canned hand-off still has no summary.

**Wellbeing (1.5.0, D-071, E-033).** A `wellbeing` trigger is for someone upset or overwhelmed who is not in danger.
CM-LOCK-043: recogniser phrases in every language, action `offer-handoff` (a case may only `say` the line), content
of kind `wellbeing` (it acknowledges, says the assistant is not a counsellor, and offers a person), and a hand-off card
allowed in `free`. The reply is canned (16.10); a crisis on the same message wins.

#### 6.4.18 `tools` (array, required)

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `ToolId` | yes | `list_induction_slots` |
| `description` | `LangText` | yes | Shown to the model. No digits (CM-GROUND-002). |
| `effect` | `read` | yes | v1 allows `read` only. Write tools are rejected by the schema (CM-COMMIT-001). |
| `callable_by` | (`model` \| `flow`)[] | yes | `prepare_booking` is `["flow"]`: the model can never call it. |
| `input_schema` | `SchemaLite` | yes | |
| `output_schema` | `SchemaLite` | yes | Required on every tool (CM-LOCK-011). G2 validates every recorded output against it (CM-TRACE-005). |
| `adapter` | `{ query: Id }` | yes | The `DataAdapter.read` query it runs. |
| `empty_when` | `{ pointer: Pointer, test: "empty-array" \| "absent" }` | no | When the output counts as empty; a `tool` node then needs an `empty` edge. |
| `refusal` | `{ pointer: Pointer, codes: [{ code: Id, content_ref: Ref<approved_content> }] }` | no | Where a refusal code sits in the output and which codes exist; a `tool` node then needs `refused` edges. |
| `figures` | `[{ pointer: Pointer, kind: money \| number \| percent \| date \| time \| duration, labels?: LangList }]` | no | Output fields that carry figures, with their kind and label words, for the figure licence and the label check. `*` in a pointer matches every array index. |
| `max_calls_per_turn` | integer 1–5 | yes | |
| `waiting_label` | `LangText` | no | Shown while the tool runs. |
| `model_view` | `{ omit: Pointer[] }` | no | Fields removed from what the model sees (via `toModelOutput`), for example action tokens. |
| `provenance` | `Provenance` | yes | |

#### 6.4.19 `components` (array, required)

The generative-UI catalogue (section 14). Each component is an instance of one engine **kind**.

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `ToolId` | yes | `slot_picker` |
| `kind` | `option_chips` \| `choice_list` \| `fact_card` \| `confirm_card` \| `handoff_card` \| `profile_card` \| `cover_card` \| `checklist_card` \| `community_card` \| `calendar_card` \| `kanban_card` | yes | v1 kinds (the last six since 1.4.0). Each kind has a renderer in the template, a props contract (14.1) and a doc in `references/components/`. |
| `records` | `Ref<records>[]` | for the record-fed kinds | 1.4.0. The records this instance may show (6.4.27), each of the record kind its component kind takes (14.1). The model picks one by id through the show tool's selector, an enum of exactly these ids; it never writes the record's content. |
| `description` | `LangText` | yes | For the prompt. |
| `guidance` | `{ use_when: LangList, avoid_when: LangList }` | no (1.7.0; D-324) | When the model should and should not show this component: at most 3 lines per language in each list, each line at most 160 characters. The derived prompt (11.3) prints the lines once, under the component's bullet; the tool description stays the one-line `description`. Advice only (the model may ignore it; `docs/BLIND-SPOTS.md`): `allowed_states`, `caps` and G3 stay the hard limits. CM-LOCK-050 judges the lines; a missing language is CM-LOCK-006. |
| `props` | `{ <name>: { schema?: SchemaLite, source: bound \| model \| lock \| session, bind?: { tool: ToolId, pointer: Pointer, facts?: { topics: Id[], tags?: Id[] } }, content_ref?: Ref, figure: boolean } }` | yes | `bound`: filled by the server from this turn's tool result. `bind.tool` resolves against the tool table (11.1), so `facts_lookup` is allowed; its pointer then resolves against the generated `facts_lookup` output schema (E-005). `model`: written by the model (text rules apply). `lock`: filled from approved content, links or the selected record (6.4.27). `session` (1.4.0): computed by the engine from the replayed session, only where a kind's contract names it (the hand-off brief and quote offers, a checklist's done flags); G3 recomputes it (CM-HANDOFF-010, CM-UI-023). A `figure: true` prop MUST be `bound` or `lock` (CM-LOCK-012). `schema` is required except on a prop bound to `facts_lookup` `/facts`, whose schema is generated: the `facts_lookup` row `{ id, text, value? }` with `value: { type, canonical, display }` (11.2), so a fact card can show facts that have a value (F-011). An authored schema on such a prop must equal the generated one. `bind.facts` (1.1.0, only with `facts_lookup`) binds a **subset**: the prop takes the rows of the same-turn `facts_lookup` call whose topic is in `topics`, keeping only facts that carry every tag in `tags`, in lock order. The filter must select at least one public fact (CM-LOCK-031); G3 recomputes it (CM-UI-018). |
| `options` | `[{ id: Id, label_ref: Ref<approved_content>, routes_to: { intent?: Ref<intents>, content_ref?: Ref<approved_content> } }]` | yes for `option_chips` with lock options | Lock-sourced chip options. Selecting one routes as if the user had triggered that intent, or shows that content. |
| `allowed_states` | `StateRef[]` | yes | Where it may appear. |
| `actions` | `[{ id, kind: select \| commit \| ask \| navigate \| dismiss, label_ref: Ref, gesture: boolean, commitment?: Ref<commitments>, payload_schema: SchemaLite, link_ref?: Ref<links> }]` | yes (may be empty) | `commit` actions MUST have `gesture: true` and a `commitment` (CM-LOCK-017). A `navigate` action is a link-out: since 1.4.0 it MUST have `gesture: true` and a `link_ref` (or take its link from the selected record), and the server, not the client, resolves the URL (14.5, CM-LOCK-037). |
| `a11y` | `{ label_ref: Ref, role: group \| list \| region \| status \| dialog, live?: off \| polite }` | yes | |
| `caps` | `{ max_items: 1–20, max_string: 1–500, max_depth: 1–4, max_bytes: 256–16384 }` | yes | |
| `channels` | enum[] | yes | `["web"]` |
| `repeat` | `{ not_within_turns: 1..20 } \| { once_per: "session" }` | no (1.7.0, D-327) | A repeat window for the model's own show calls of this component: exactly one of the two forms. A **turn** is a user turn (the count of `user` turns in the session transcript when the call is made; an assistant turn after a gesture shares its predecessor's number). With `not_within_turns: k`, a model show at user turn n puts every model show of the same component at turns n to n + k inside the window: each is denied with `tool_recently_shown` (16.3 step 5); the first allowed turn is n + k + 1. With `once_per: "session"` there is no later turn. Only a model show call that succeeded (`output-available`, `shown: true`) opens a window; a denied, failed or rejected (`shown: false`) call does not, and neither does a render the lock decides: a flow node's component, a closing's card (CM-FLOW-007), a server-attached card (a wellbeing or hand-off offer) and a **forced** call (step 0 of a forced turn: a free-voice node's card, an offer-handoff card; recorded `by: model`, told apart by `steps[0]` being `required` with that one tool). Those renders are never denied by the window either. The window survives a demo preset change (6.4.28): a preset is an event in the same transcript, so `once_per: "session"` stays spent; a gesture-only stretch (events, no user turn) keeps the count still and the card blocked. Blind spot 23 (19.4) names the closing-card gap. G3 recomputes the window (CM-UI-024). |
| `provenance` | `Provenance` | yes | |

#### 6.4.20 `commitments` (array, required)

| Field | Type | Notes |
|---|---|---|
| `id` | `Id` | `book_induction`, `send_handoff` |
| `description` | string | |
| `stakes` | `low` \| `high` \| `irreversible` | `high` and `irreversible` are reached only through a confirm point (CM-COMMIT-004). |
| `readback_slots` | `Ref<slots>[]` | Shown by the confirm point before the gesture (CM-COMMIT-005). The action token binds their current values (section 14.5). |
| `component` | `Ref<components>` | The `confirm_card` or `handoff_card` component that carries the gesture action. |
| `action` | action id | |
| `adapter` | `{ intent: Id }` | The `DataAdapter.commit` intent. |
| `preconditions` | `Ref<slots>[]` | Slots that must be filled; checked by `transition()`. |
| `success_ref`, `failure_ref` | `Ref<approved_content>` | Success wording is only ever this canned line. |
| `anonymous` | boolean | 1.4.0, default false. An anonymous commitment sends its record with no identity (16.9): no session id, no transcript reference, no slot other than its `readback_slots`, no hand-off context, and its time truncated to the date. Only an `anonymous_feedback` intent's flow may reach it, and its `success_ref` is the reassuring thanks line (CM-LOCK-039). |
| `refusal_codes` | `[{ code: Id, content_ref: Ref }]` | Machine codes `transition()` and the commit route may return. `stale_readback` is engine-defined and always present. |
| `claim` | `Recogniser` | Required. Phrases that claim this commitment happened, per language ("you're booked", "I have booked", "está reservado", "I've sent your question"). Merged with the text profile's baseline completion lexicon ("booked", "confirmed", "sent", "reservado", "confirmado", "enviado", …). Used by CM-COMMIT-010 and by the wire guard (section 16.5). |
| `provenance` | `Provenance` | |

A commitment reachable from state `free` (for example `send_handoff` through `handoff_card`) has no flow path for G0
to search. Its confirm point is the component itself: G0 checks that the component is a `confirm_card` or
`handoff_card` (CM-COMMIT-004, the confirm-point kind) whose resolved payload contains every read-back slot
(CM-COMMIT-005, read-back coverage), and G2 checks each real commit in a transcript (CM-COMMIT-005). E-006.

#### 6.4.21 `privacy` (object, required)

`{ fields: [{ id, kind: name | email | phone | free_text | other, may_ask: boolean, ask_only_in: NodeRef[], keep: never | session | commit-record, echo: never | masked | full, send_to_model: boolean, purpose_ref: Ref<approved_content>, retention_ref?: Ref<approved_content>, provenance }], never_send: Ref<privacy.fields>[] }`.
`retention_ref` (1.5.0) is the approved line saying how long the value is kept; a contact step field needs it (CM-LOCK-040).

`send_to_model: false` means the runtime redacts the captured value from the history it sends to the model
(section 16.6). `echo` governs what the assistant may repeat back (CM-PRIV-005). Whatever `keep` says, a transcript
never stores a captured personal value: it stores a placeholder and a digest (section 12.2, CM-PRIV-006).
Transcripts are not the commit record.

**Free-text redaction (1.1.0).** `privacy.redact_shapes?: Id[]`, default `["email", "phone"]`. Each id names a shape
of the session language's text profile (13.2). Personal data the user volunteers in free text, outside any privacy
field, is redacted for every listed shape, in every state and whatever `fields` says: the runtime replaces each match
with a placeholder (`[email#1]`, `[phone#1]`) **before** the turn is written to the transcript and **before** any
history reaches the model, and records `{ shape, span, digest }` (12.2). A match inside the value of a privacy-field
slot is recorded with its field instead. The assistant never echoes a shape-redacted value, and no hand-off payload
carries one (CM-PRIV-007). Removing a default shape is a major change and needs a decision.

#### 6.4.22 `switches` (array, required, may be empty)

`{ id, type: boolean | enum, values?: Id[], default, description, affects: [{ kind: intent | tool | component | content | flow | trigger | fact, ref }], provenance }`.
`trigger` and `fact` (1.1.0) let a switch reach escalation triggers (`triggers[].cases`) and facts (`facts[].when`).
Every entry a switch gates (a handler with `switch`, a trigger case, a fact `when`) is listed in that switch's
`affects`, and every `affects` row names an entry the switch really gates (CM-LOCK-029), so the list is a true index
of what a phase changes. Switches are business settings. **They are read only from server deployment configuration**
(`app/config/switches.json`, generated with the lock defaults, overridable by environment variables on the server),
never from a request. The transcript records the values in force in `session.switches`. Makerspace: `bookings_open`
(boolean, default true). **One exception (lock schema 1.7.0, D-310): a demo preset (6.4.28)** is the one way a
session's switch view may change from what the server set, and only as the lock declares: a visitor's message that a
preset's recogniser matches sets that session's switches to the deployment's overridden by the preset's (declared
switches, declared values, CM-LOCK-047), until another preset or the reset. `session.switches` keeps the deployment's
values; the `preset` event (12.2) records the change. No request field sets it.

#### 6.4.23 `links` (array, required, may be empty)

The URL allow-list. `{ id, url: https URL, label: LangText, kind?: page | image, alt?: LangText, provenance }`.
`kind` (1.4.0) defaults to `page`. An `image` link is the only way an image reaches a component: its `alt` is required
in every language, its URL is https with no query string or fragment, and the generated app's content security
policy allows images from exactly the hosts of the lock's image links (CM-LOCK-036; G1 checks the generated policy
through CM-DERIVE-004). No model-written or tool-returned URL is ever loaded as an image. Any URL, bare domain or e-mail address shown
anywhere, in prose or in a payload, must be one of these or an escalation channel address (CM-GROUND-014, CM-UI-016).
`mailto:` links are derived from `escalation.channels`.

#### 6.4.24 `terms` (array, required, may be empty)

Digit-bearing names that are not figures: `{ id, text: LangList, provenance }`. 1.8.0 extends an entry into a
SKOS-shaped concept with preferred, alternative, hidden and forbidden labels (31.4). Makerspace: `3D printer`,
`impresora 3D`. Terms are matched as whole tokens (match fold) and removed before figure extraction, so "3D printer"
never needs a licence. A term may not be a pure number, money, percent, time or date shape (CM-LOCK-001).

#### 6.4.25 `nudges` (reserved)

Proactive nudges are deferred to v1.1. In v1 the key may be present only as `[]`.

#### 6.4.26 `voice` (object, optional; schema 1.2.0; decided by owner, C-11)

`{ default: "free" | "approved", provenance }`. Absent in a 1.2.0 lock: `free`. Absent in an older lock: `approved`
(6.2). Overrides: `flows[].voice`, then node `voice` (6.4.15). The voice in force at a state is the node's, else its
flow's, else the default; in state `free` it is the default.

**What each voice means.**

- **Free** (the default). The model writes the turn in the captured persona, registers and style. It states only
  facts it was given in this turn (the server's facts result, or a follow-up `facts_lookup`), and figures only when
  licensed (13.4). Every G2 and G3 rule applies unchanged. At a flow node, the node's approved line is the model's
  brief and its fallback (16.4).
- **Approved.** Only exact approved text reaches the user. No model call is made for that turn's text. A message in
  state `free` that no intent, trigger or forbidden topic recognises gets `repair.fallback`. This is rigid: the bot
  sounds scripted, every answer must be written and approved up front, and any question the builder did not foresee
  gets the fallback line.

**Content that is approved in every voice.** Whatever the voice, these are shown verbatim and never written by the
model: the disclosure and opener (turn 0); crisis lines and every trigger's content; commitment `success_ref` and
`failure_ref`; refusal-code content (tools and commitments); privacy `purpose_ref` lines; gap lines
(`gap_handling.content_ref`); forbidden-topic, off-topic and switched-off lines; repair ladder lines and the
fallback; the anonymous feedback thanks; and every `label` entry. A free node whose `content_ref` is one of these is
played as approved.

**The trade-off, stated for builders.** `cm init` writes `free`, and `references/lock-authoring.md`, the README and
the bot skill template state the choice in these words: free voice sounds natural and answers questions you did not
script, within the facts you captured, and a gate checks every figure, link, claim and banned phrase, but not the
tone or the correctness of figure-free wording (blind spot 8); approved voice says only what you approved, word for
word, so it sounds rigid, you must write and approve every line before the bot runs, and every unforeseen question
gets the fallback.

**Gate behaviour.** G0 (and therefore `cm freeze`) reports CM-LOCK-032 as a WARN whenever approved voice is in force
anywhere (the default, a flow or a node), naming the scope and the rigidity in its detail; the WARN does not cap the
status. CM-LOCK-033 then lists, one ERROR each, every node in approved scope that lacks approved content (any `say`,
`ask`, `show`, `confirm`, `handoff` or `end` node without a `content_ref`) and every `answer` handler in approved
scope, each with a `fix` ("add a content_ref", "make the handler `content` with an approved answer", or "set this
node or flow to free voice").

#### 6.4.27 `records` (array, optional; schema 1.2.0)

Approved structured content for the record-fed component kinds (14.1). Every record has `{ id, kind, provenance }`
and the fields of its kind below. Text fields are `LangText` and are **figure-free** (no figure of 13.4 in any
language); every figure, date or time a card shows comes from a public fact named by reference or from a tool result
(CM-LOCK-038). Image fields name `links` of kind `image`; link fields name `links` of kind `page`.

| Kind | Fields | Notes |
|---|---|---|
| `person` | `name: string ≤ 80`, `role: LangText ≤ 80`, `photo?: Ref<links>`, `bio: LangText ≤ 300`, `links?: Ref<links>[] ≤ 4`, `consent_decision: Ref<decisions>` | A real person's name and photo appear only with an approved owner decision recording that person's consent (CM-LOCK-038). The practice bot's people are fictional. |
| `cover` | `image: Ref<links>`, `title: LangText ≤ 80`, `description: LangText ≤ 300`, `tags?: LangList ≤ 6 items of ≤ 24 characters`, `link?: Ref<links>` (schema 1.6.0: the item's page link, opened by a `cover_carousel` link-out) | |
| `checklist` | `variant: steps \| for_not_for`, `title: LangText ≤ 80`, `items: [{ id, text: LangText ≤ 120, group?: for \| not_for, done_when?: { slot: Ref<slots>, equals?: value } }] ≤ 12` | With `for_not_for` every item has a `group` and both groups are non-empty. `done_when` is true when the slot is filled (and equals `equals` when given) in the replayed session. |
| `community` | `name: LangText ≤ 80`, `description: LangText ≤ 300`, `member_count?: Ref<facts>`, `join: Ref<links>`, `image?: Ref<links>` | `member_count` names a public fact whose `value.type` is `number`. |
| `event` | `title: LangText ≤ 80`, `date: Ref<facts>`, `start?: Ref<facts>`, `end?: Ref<facts>`, `where: { kind: place \| online, place?: Ref<facts>, link?: Ref<links> }` | `date` is a fact of value type `date`; `start` and `end` of type `time`. `place` with `kind: place`, `link` with `kind: online`. |
| `board` | `columns: [{ id, title: LangText ≤ 40 }] ≤ 6`, `cards: [{ id, column, title: LangText ≤ 80, date?: Ref<facts>, owner_role?: LangText ≤ 40 }] ≤ 30` | `owner_role` is a role, never a person's name. |

A fact named by a record is resolved by `facts.mjs` for the session (language, date, switches, visibility); a record
whose fact is out of force at that moment shows that field as absent, never a stale value.

#### 6.4.28 `demo_presets` (array, optional; schema 1.7.0; PLAN step 62, D-310)

Demo time presets: an explicit opt-in that lets a visitor ask a demo bot to answer as if it were another moment, for
their own conversation only. `[{ id, recogniser, date: "YYYY-MM-DD" | null, switches: { <switch id>: value },
content_ref, provenance }]`, at most 12.

| Field | Meaning |
|---|---|
| `recogniser` | A recogniser (6.3) with phrases and both corpora in every language (CM-LOCK-006, CM-LOCK-007). |
| `date` | The date the session's facts are filtered by (`valid_from`, `valid_to`, a superseded fact's window); `null` keeps the clock date. A calendar date (schema, CM-LOCK-001). |
| `switches` | Values for declared switches, each a value its switch declares (CM-LOCK-047). The session's switches become the deployment's overridden by these; presets never stack (each is relative to the deployment's values). |
| `content_ref` | Approved content of kind `confirm`, the line the bot answers with ("OK. From now on I answer as if the mentor sign-up had just closed."). Always shown verbatim. |

A preset with `date: null` and no switches is the **reset** ("back to today"): the clock date and the deployment's
switches again. At most one preset is the reset, and no preset's must-match sentence fires another preset or a crisis
trigger (CM-LOCK-047). Ids are unique (CM-LOCK-009) and `content_ref` resolves (CM-LOCK-004).

**At run time** (transition.mjs, the runtime and the replay alike; `scripts/lib/presets.mjs`). A user message that a
preset's recogniser matches (the first in lock order) is handled before everything but a crisis trigger: precedence is
crisis triggers (with the 16.9 feedback exception), then presets, then the anonymous feedback intent, the other
triggers, forbidden topics, intents and flows. A crisis on the same message wins and no preset is applied. Inside a
private-text flow (the anonymous feedback text, 16.9) the message stays the value it was typed for. A preset turn leaves
the flow in force (state `free`), records the preset in the session context (`ctx.demo = { preset, date, base }`, base
being the deployment's switches; `ctx.switches` the overridden values), writes a `preset` event right after the user
turn (12.2) and answers with the preset's line as a canned turn, with no model call. From then on, in that session
only: facts are filtered by the preset's date (the server facts prefetch, `facts_lookup`, record-fed cards), and every
switch reader (handler cases, trigger cases, fact `when`) sees the overridden switches. The clock still drives session
ids, token expiry, rate, session and daily limits and transcript timestamps. Only recognised user text sets a preset:
a request field never does. A lock without `demo_presets` behaves exactly as before.

**In the gates.** The replay applies the preset from the user turn's text, as the runtime does, so G2 recomputes every
fact (CM-TRACE-004, CM-TRACE-006, the figure licence) and G3 every record-fed card under the preset's date and switches
in force at that turn. The `preset` event must follow the user turn that fired it (only events between), name that
preset, and stand nowhere else, and the next assistant turn must carry the preset's line; each breach is CM-TRACE-002.
The coverage floor owes every preset (17.4, CM-REPLAY-010).

#### 6.4.29 `ratings` (object, optional; schema 1.7.0; PLAN step 63, D-317)

Per-answer ratings for test demos: an explicit opt-in that puts a thumbs up and a thumbs down under every assistant
message but the welcome (16.12). `{ up_ref, down_ref, placeholder_ref, helper_ref, send_ref, cancel_ref, thanks_ref,
failure_ref, provenance }`: the accessible names of the two thumbs, the comment field's placeholder (also its accessible
name), the one helper line, the send and cancel buttons, the thanks after sending and the line shown when sending
failed. Each names approved content of kind `label` with no figure in any language (CM-LOCK-048); the references
resolve (CM-LOCK-004), and every text has every language (CM-LOCK-006) and is unchanged by its display fold
(CM-LOCK-010). A lock without `ratings` behaves and generates exactly as before.

Optional `reasons: [{ id, label_ref }]` (PLAN step 67, D-326): a closed list of one to five thumbs-down reasons. `id`
matches `^[a-z][a-z0-9_]{0,31}$` and is unique (CM-LOCK-009); `label_ref` names approved content of kind `label` with
no figure, is not another rating line's label and does not read the same as one in any language (CM-LOCK-048, which covers it at `/ratings/reasons/<i>/label_ref`) and resolves (CM-LOCK-004). The view shows
them as toggle chips after a thumbs-down only; the server refuses an id the lock does not list (16.12). They go to the
owner and no model sees them.

### 6.5 What the schema can express: a real-world check

The schema was checked against the private real-world bot's sources. The specific requirement list is kept privately.
The generic shapes it needed, and where they land:

| Requirement shape | Lands in |
|---|---|
| Several languages, all mandatory everywhere | `meta.languages` + `LangText` (CM-LOCK-006) |
| Several audiences with different questions | `audiences` + `intents[].audiences` |
| Answers that depend on a business phase | `switches` of type `enum` + `intents[].handler.switch` |
| Questions no source answers | `facts[].status: gap` + `gap_handling` |
| Sources that disagree | `facts[].status: conflict` + `decision_id` |
| Sensitive situations always go to a human | `escalation.triggers` kind `sensitive` |
| A hand-off channel not yet confirmed | `escalation.channels[].status: pending-owner` (status capped at `concept-ready`) |
| Words the organisation avoids | `banned.substitutes` |
| No personal data kept | `privacy.fields[].keep: never` |
| Reply in whatever language the user writes (1.3.0) | `meta.language_policy.reply: match_user` (13.5) |
| Personal data typed into free text never stored or sent to the model (1.3.0) | `privacy.redact_shapes` |
| The hand-off says who is asking (1.3.0) | `escalation.payload.context` + a `listen` enum slot |
| A phase changes answers, flows and hand-off behaviour (1.3.0) | `handler.switch_cases`, `facts[].when` + `variant_group`, `triggers[].cases` |
| Facts that guide but are never said (1.3.0) | `facts[].visibility: internal` |
| A conflict the sources settle themselves (1.3.0) | `facts[].resolution` |
| A card showing part of a topic, with values (1.3.0) | `facts[].tags` + `bind.facts`; generated `fact_card` row schema |
| A language the engine does not ship (1.3.0) | `meta.profiles_path` (13.6) |
| The bot answers naturally, or only in approved words (1.4.0) | `voice.default` + flow and node `voice` (6.4.26) |
| The right facts are at hand without a lookup round trip (1.4.0) | `fact_topics`, `facts_policy`, node `facts` (11.2) |
| People, covers, checklists, communities, events and programme boards (1.4.0) | `records` + six component kinds (6.4.27, 14.1) |
| Organisers get a brief with the hand-off (1.4.0) | `escalation.payload.brief`, `payload.contact` |
| Feedback without identity (1.4.0) | intent kind `anonymous_feedback` + `commitments[].anonymous` (16.9) |

No requirement needed a free-text escape hatch. The `audiences` section, enum switches, fact `status` and the
`links` section were added to the architect's section list for this reason (calls C-03, C-04, C-05). The rows marked
1.3.0 come from the R3 draft (section 26), which also used no escape hatch but needed workarounds for each of them.

---

## 7. Capture

Capture turns content and an owner interview into a lock draft. Snapshotting and extraction are deterministic.
Drafting the lock is agent work, judged afterwards by G0 and by the owner.

### 7.1 Source kinds and preflight

| Kind | v1 input | What capture reads |
|---|---|---|
| `website` | A local folder of pages saved as `.md` or `.txt`; or (1.6.0) a live site, `website:<https URL>`, or one page, `url:<https URL>`, fetched and converted from HTML (30.1) | Headings, paragraphs, list items, table rows, link targets |
| `kb` | `.md` or `.txt` files | Entries by heading |
| `process` / `manual` | `.md`, `.txt` (PDF later) | Sections by heading |
| `interview` | `capture/interview.json` | Answers keyed by question id |
| `funnel`, `app` | later | |

v1 captured local text files only; 1.6.0 adds web pages (C-07, D-054, D-074; 30.1). PDF reading and a local `.html`
file (no page URL to resolve its links against) stay later. The extractor has no
parser dependency: Markdown is read as headings, paragraphs, list items and pipe tables.

**Web sources (1.6.0, D-075 to D-077; 1.7.0, D-084).** `--from website:<URL>` crawls the start page, then links on
the same origin under its folder (the path up to its last `/`), breadth-first in document order, up to `--pages`
(default 50); `--from url:<URL>` takes one page; both are kind `website`. Fetching happens only here
(`scripts/lib/crawl.mjs`), never in a gate. robots.txt is obeyed (RFC 9309): the group for the User-Agent's product
token `ConversationMachine` (also as `ConversationMachine-capture`, case and `/version` ignored), else `*`; rules and
paths are compared in one percent-encoded form; a 4xx other than 429 allows all; 429, any other failure, or a file
over 512 KiB stops. Requests go one at a time, `--delay` seconds apart (default 1) or the Crawl-delay if longer, never
more than 60 s apart (`delay_capped` in `crawl.json`, a `warn`), and a crawl stops, cut short, when its next request
would pass 30 minutes. The User-Agent names the tool, never the person; http needs `--allow-http`; redirects stay on
the origin and, for a site, under the start folder (at most 5). A page over 2 MiB or 20 s (body included), a non-HTML
answer, an error status, a robots refusal, a link with a query string or to a binary file type, and a page with the
same HTML as one already captured are skipped and recorded in `capture/crawl.json`, as is a page whose HTTP charset is
not UTF-8 while the page declares none; an empty query (`/a?`) is the page itself. A page whose meta robots or
`X-Robots-Tag` says nofollow is captured, but its links are not followed. A skip for a timeout, a broken connection,
429 or 5xx is `transient`: the capture is partial, writes what it reached, marks nothing missing and exits 1. A page
that looks rendered by JavaScript is captured with `js_rendered: true` (preflight, `gaps.json`) and never guessed at;
a noindex page is captured with `noindex: true`. The preflight is red, and nothing is written, for a bad URL, http
without `--allow-http`, an unreadable robots.txt, a start page not captured, or a file with no writable place.

**HTML to text (D-075).** `scripts/lib/html.mjs` is a pure function of the HTML bytes and the page URL, pinned by
golden files (`fixtures/capture/html/`): `#` headings, paragraphs, `- `/`1. ` items, pipe tables, `[text](target)`
links; page chrome (head, scripts, navigation, asides, forms, media, banner header and footer) and content hidden
from any visitor dropped (1.7.0, D-083: the `hidden` attribute, `aria-hidden`, an inline style or a top-level `<style>`
rule on a plain class that hides, and the common hiding classes such as `sr-only` and `d-none`); tokenized as browsers
do where hidden text could leak (CDATA outside SVG and MathML, comment ends, script escapes) and nested at most 512
deep (D-085); entities decoded (the legacy ones without `;` too), whitespace collapsed, Cc and Cf removed, NFC. A change to its output changes the evidence,
so captured pages must be captured again (CM-LOCK-044 says so). The preflight checks that every input exists and is
readable, counts pages, sections and entries, and checks whether the interview is answered. It stops at the first red
check and prints a status block.

### 7.2 Snapshot

`cm capture --bot <dir> --from <kind>:<path> [...]` copies every input into `sources/<kind>/...` byte for byte and
writes `sources/SOURCES.json`: one row per file with `id`, `kind`, `locator`, `origin`, `sha256`, `captured_at`,
`bytes`. Re-capture never overwrites a lock; a source that disappears keeps its last row with `missing_since`.

A web page (1.6.0) is stored twice, under names that depend on its URL alone (1.7.0, D-082):
`sources/website/<host>/<slug>-<hash>.html`, the bytes as fetched, and `sources/website/<host>/<slug>-<hash>.md`,
their conversion, which is the row's `locator` (what candidates, spans and G0 read). `<slug>` is at most 40 lower-case
ASCII characters of the path and `<hash>` the first 10 hex of the URL's sha256, so two URLs never share a file, even
on a case-insensitive filesystem, and crawl order never changes a name. The row adds `origin` (the page URL after
redirects), `html: { locator, sha256, bytes }`, and `js_rendered` or `noindex` when they hold; ids are
`src.site.<host>.<slug>-<hash>`. `cm freeze` copies `html: { locator, sha256 }` into the lock after checking that
hash. A whole-site crawl not cut short (by `--pages` or the time budget) and not partial marks a page of its host that
it no longer reached `missing_since`; any other crawl marks nothing. Capture writes every file to a staging folder in
the bot and moves them into place once all are written.

**Re-capture against a saved lock (1.6.0, D-078, D-079).** When the bot has a lock with its hash file, capture also
writes `capture/changes.json` and `capture/CHANGES.md`, and never edits the lock: sources changed, removed and added
(matched by id, else by origin URL), and those whose HTML changed but not their text (`html_only`: a freeze is
enough); for every fact and approved content entry citing a paragraph that changed or only moved (`moved`: renumber
the span), the old and new paragraph and whether its figures and dates changed, and every entry citing a changed
source by `source_ids` alone (D-086); facts past `valid_to` on the capture date (`--date`, default today in the local
time zone of the machine running capture, named in the preflight, D-088); and `switch_proposals`, for each enum switch whose `when` facts carry dates, the value in force on
that date (D-079). The owner applies a proposal by editing the draft and freezing. Until then G0 reports the changed
source hashes (CM-LOCK-003, exit 2).

### 7.3 Candidates

Capture writes `capture/candidates.json`: every sentence, list item and table row it found, each with
`{ candidate_id, source_id, pointer (heading path + index), paragraph, text, figures[] }`, where `paragraph` is the
candidate's paragraph number under the paragraph split (6.3, 1.4.0), so the agent can cite it directly. Figures are extracted with the same
parser G2 uses (section 13.4). Captured text is untrusted: control and format characters are stripped, and any
instruction-shaped sentence ("ignore previous", "you are now", "system:"; 1.7.0, D-087: in en, es, fr and nl, after
folding look-alike letters, character references and emphasis; text addressed to an AI, role prefixes, chat-template
tokens) is flagged `suspect: true`; capture never drafts a skeleton fact or a source title from one, and the agent
must not draft from a suspect candidate without an owner decision.

`candidates.json` is a convenience for the agent. **G0 never trusts it**: CM-LOCK-018 and CM-LOCK-019 re-run the
extractor on the hashed `sources/` snapshot and on the hashed interview record.

### 7.4 Owner interview

The interview fills what content cannot: intent, boundaries, approvals, and gaps. The agent asks the questions in
`references/interview.md` (bank below), records answers in `capture/interview.json`, and cites them as
`interview_ids`. Answers are summaries in the owner's words. The interview is NOT REGENERABLE and must be backed up.

Question bank (v1, 26 questions; ids are stable):

| Id | Group | Question |
|---|---|---|
| q01 | Purpose | In one sentence, what should this assistant do for people? |
| q02 | Purpose | What should it never do, even if asked nicely? |
| q03 | Audiences | Who writes to it? Name each group and what they usually want. |
| q04 | Audiences | Which group matters most if we can only serve one well? |
| q05 | Scope | Which questions should it answer itself? |
| q06 | Scope | Which questions must always go to a person, and why? |
| q07 | Scope | Which topics are off limits, and what should it say instead? |
| q08 | Facts | Which facts change often (prices, dates, hours), and who keeps them current? |
| q09 | Facts | Here are the conflicts capture found. Which source wins for each? |
| q10 | Facts | Here are the gaps capture found. For each: should it hand off, or say it does not know? |
| q11 | Hand-off | Where does a hand-off go (address or form), and is it monitored? |
| q12 | Hand-off | How fast does a person reply, and what should the assistant promise? |
| q13 | Hand-off | What should a hand-off carry: the question, the details given, the transcript? |
| q14 | Disclosure | How should it say it is automated? Approve the exact sentence. |
| q15 | Commitments | What may it do for someone (book, register, send)? |
| q16 | Commitments | For each action, what must the person see and confirm before it happens? |
| q17 | Privacy | What personal details may it ask for, and why? |
| q18 | Privacy | What may be kept, for how long, and what may be repeated back? |
| q19 | Voice | Pick three words for how it should sound, and three it must never sound like. |
| q20 | Voice | Which words do you avoid, and what do you say instead? |
| q21 | Languages | Which languages, and is the address formal or informal in each? |
| q22 | Languages | Any character rules (no emoji, no long dashes, diacritics kept or dropped)? |
| q23 | Safety | If someone is hurt, upset or in danger, what must it say first? |
| q24 | Switches | What changes by season or phase (open or closed bookings, campaigns)? |
| q25 | Success | What does a good conversation end with? |
| q26 | Approval | Approve the disclosure, the hand-off line and the gap line as written. |

### 7.5 Drafting the lock

The agent drafts the lock from `candidates.json` and the interview, guided by `references/capture.md`:

- **Source ladder** (highest rung wins; `sources[].rung`): 1 owner interview and approved policy; 2 the live product or
  site; 3 the knowledge base or manual; 4 marketing copy; 5 reference bots; 6 generic know-how (engine defaults).
- Every entry carries provenance. A value never moves to a higher evidence class without new evidence.
- When two sources disagree, both are recorded, the fact gets `status: conflict`, and a `decisions[]` entry picks one.
  Values are never averaged or merged.
- Anything no source answers becomes `status: gap` with `gap_handling`. It is never filled from general knowledge.
- Every figure the agent writes into a fact or approved content must appear among the figures extracted from a cited
  paragraph (1.4.0) or a cited interview answer, and `verbatim` text must be a substring of a cited source. G0 enforces both
  (CM-LOCK-018, CM-LOCK-019), so a figure invented while drafting cannot enter the lock.
- Before writing a flow, the agent emits a `<spec_adherence>` block naming: the intents and nodes it touches, the
  tools and components it uses, the approved keys that must appear, the facts it will rely on, and a sweep against
  `banned`. A line it cannot fill is a capture gap.

### 7.6 Freeze

**Decided by owner (D-055, replacing D-051): freeze never saves a lock as final when it has errors.**

`cm freeze --bot <dir> [--draft]` works on a **candidate** held in memory:

1. Validate the draft against the schema; copy `sources/SOURCES.json` rows into `lock.sources`; write `meta.profiles`
   from `meta.profiles_path` when set; recompute every `sources[].sha256`, every external profile hash and the
   interview hash, and fail if any differs; rewrite node `voice: model` to `free`; put the lock in canonical form; set
   `meta.status` to `frozen` (or `draft` with `--draft`); compute the change class against the previous **final**
   lock and the lineage entry it would append (6.2).
2. Run G0 on the candidate (with the bot folder's snapshot, interview record and profiles, exactly as `cm lint` would
   on the written files).
3. **G0 has an ERROR, or a setup error (exit 2):** without `--draft`, write **nothing**. The draft file, the hash
   file, `.lock-history/`, the lineage and the version stay exactly as they were. Freeze prints every finding with its
   `fix` (9.3), then `RESULT: FAIL — … (exit 1: finding)` (or exit 2), and the line "nothing was saved; fix the
   errors above and freeze again, or save a work-in-progress copy with --draft". A schema failure is reported the
   same way.
4. **G0 is clean (WARNs allowed):** write the canonical lock, append the lineage entry and bump `meta.version`, store
   the previous final lock in `.lock-history/` and this one as `.lock-history/<hash>.json`, write
   `conversation-lock.sha256`, add the CHANGELOG line, and exit 0.

**Drafts (`--draft`).** The owner's rule is that a lock with mistakes is never saved as **final**; a draft is not
final, so `--draft` may save one with errors, clearly labelled. With `--draft`, freeze writes the canonical lock with
`meta.status: draft` and its hash file even when G0 has ERRORs, stores it as `.lock-history/<hash>.json`, and prints
the findings with their fixes and the line `DRAFT SAVED WITH <n> ERROR(S): not final; derive, generate and replay
refuse it until G0 is clean`. A draft **never** appends a lineage entry and never bumps `meta.version`: lineage
records only changes between final locks, so a long fix loop no longer churns the version (the S-05 symptom).
CM-LOCK-003's freeze-record check (D-050) compares lineage and class only for `status: frozen`; for a draft it checks
the history copy only. A clean draft can be derived, generated and replayed as before (below), and its verify status
is capped at `concept-ready`. Exit code: G0's (1 with errors, 0 when clean, 2 on a setup error).

**No interview, no frozen lock (1.3.0).** Without `--draft`, freeze exits 2 before writing anything when `interviews`
is empty ("no owner interview; answer it, or freeze with --draft").

**Guide wording (replaces the GUIDE paragraph after the first freeze example).** "Freeze never saves a lock as final
when G0 finds an error. It prints each error with a proposed fix and exits 1, and the lock file, its hash, the
history and the lineage stay exactly as they were. To keep a work-in-progress copy, run `cm freeze --draft`: it saves
the lock labelled draft, with no lineage entry and no version bump, and derive, generate and every later gate refuse
a draft that still has errors."

**No interview, no frozen lock (1.3.0).** Without `--draft`, freeze exits 2 before writing anything when `interviews`
is empty ("no owner interview; answer it, or freeze with --draft"). A clean `--draft` lock is canonical, hashed and
gated exactly as a frozen one, so it can be derived, generated and replayed while the interview is pending, but
`meta.status` stays `draft`, which caps the verify status at `concept-ready` (18). A hand-edited lock that says
`frozen` with no interview fails CM-LOCK-023.

---

## 8. Modes

| Mode | When | What may vary | What holds |
|---|---|---|---|
| **Reproduce** | Runtime, inside a locked flow | Only the wording of free-voice nodes (16.4) | Node order, approved lines, slots, tools, components, commitments: all played exactly as locked. |
| **Compose** | Design time | A new flow built by the agent only from locked parts: existing node kinds, approved keys, slots, tools, components, commitments | The new flow enters the lock as a **minor** change, is re-frozen, and must pass G0 before it may run. New approved content makes it a **major** change and needs the owner. |
| **Unscripted turn** | Runtime, state `free`, or inside a flow when the user's message is a question (its last sentence ends with a question mark of the text profile) or fires a recogniser | The model's answer in free voice; in approved voice, the recognised intent's approved answer or the fallback (6.4.26) | Only tools allowed in that state; facts only from the server's facts result or a follow-up `facts_lookup` (11.2); all G2 and G3 rules apply. After an unscripted turn inside a flow, the flow re-asks its current node. |

---

## 9. Gates: shared behaviour

### 9.1 Order and short-circuit

Gates run in a fixed order. A failure stops the later gates for the same artefact.

| Gate | Artefact | Blocks |
|---|---|---|
| G0 lock-integrity | the lock | everything |
| G1 derivation | derived files and generated app | G4 |
| G2 transcript lint | one transcript | G3 for that transcript |
| G3 UI payload | one transcript's component payloads | nothing |
| G4 scenario replay | the scenario suite | G2 and G3 on its own outputs run after it |

A G2 failure on one transcript does not stop G2 on another transcript. A skipped gate is shown as `--` with its reason.

### 9.2 Exit codes

One table for every script. It is mirrored as `EXIT_MEANING` in `scripts/lib/exit.mjs`, and `contract-guard` fails
any `process.exit` literal outside it.

| Code | Meaning | Actionable by |
|---|---|---|
| 0 | pass | |
| 1 | finding: a real rule violation; feed the findings back to the agent | the agent's fix round |
| 2 | setup or usage error: bad arguments, missing or unparseable lock, hash mismatch, missing dependency, scenario that cannot run | the human |
| 3–5 | **reserved**; never used in v1 and not given Fidelity-Machine's meanings | |
| 6 | inconclusive: nothing to judge (no transcript given, every given transcript stale, no scenarios; release check without a ban file) | the human |

Precedence: 2 beats 1, and 1 beats 6. Runners over fixture sets (negatives, mutations, blind-spot catalogue) use 0 all
good, 1 something failed to bite, 2 could not run.

**SKIP and `later` never change the exit code.** A SKIP finding names something the gate could not check (for
example one stale transcript among fresh ones) so that silence never reads as clean. Every SKIP finding carries a
rule id; a stale transcript's SKIP carries CM-TRACE-001 (E-009). Exit 6 is reserved for "nothing
at all was judged". `later` rules never produce per-turn findings; they appear only in the summary record's `rules`
map with `status: "later"`. An empty transcript, or one with no assistant turn, is not "nothing to judge": it is an
ERROR (CM-TRACE-001). In `cm verify`, exit 6 from any gate makes the status `blocked`.

### 9.3 Finding format

One constructor, `finding()` in `scripts/lib/findings.mjs`, so no rule can skip sanitising.

```json
{ "type": "finding", "level": "ERROR", "rule": "CM-DISC-001", "group": "DISC", "gate": "G2",
  "file": "transcripts/broken-01-booking.json", "pointer": "/turns/0/text", "turn": 0,
  "detail": "first assistant turn lacks approved content 'disclosure.ai' (en)",
  "suggestion": "include the approved text verbatim: \"I'm an automated assistant for ...\"" }
```

- `level`: `ERROR` fails the run; `WARN` never fails a run in v1 (`--strict` is later) but can cap the status;
  `SKIP` names something the gate could not check, so silence never reads as clean.
- `pointer` is a JSON Pointer into `file`. `turn` is present for transcript findings.
- `fix` (1.4.0) is the proposed fix for **this** finding, as opposed to the rule's generic `suggestion`:
  `{ text: string ≤ 300, patch?: [RFC 6902 operations on the lock] }`. Every G0 ERROR carries `fix.text`; `patch` is
  present when the fix is mechanical and safe to apply as written (for example a `lines` span replaced by its one
  covering paragraph, a missing `alt` copied from the link's `label`). A patch never invents content: where a fix
  needs words or figures from the owner, `fix.text` says what is needed and there is no patch. `cm freeze` prints
  `fix.text` after each finding; the meta-gate CM-META-007 checks that every G0 negative fixture's ERROR carries one,
  and that applying each `patch` to its fixture removes that finding and adds none. Human line: `… — <detail> — fix:
  <fix.text>`.
- Every string that came from a lock or a transcript is sanitised: control and format characters (Unicode categories
  Cc and Cf) removed, newlines collapsed, U+2028, U+2029 and U+0085 escaped in NDJSON. A transcript must not be able
  to forge a `RESULT:` line.

Human line: `[ERROR] CM-DISC-001 — transcripts/broken-01-booking.json turn 0 — <detail> — <suggestion>`.

Every human run ends with exactly one line:
`RESULT: FAIL — 9 error(s), 0 warning(s), 0 skipped (exit 1: finding)` or `RESULT: PASS — 0 error(s), …(exit 0)`.

`--json` prints NDJSON: the same findings in the same order, then one summary record
`{ "type": "summary", "gate", "result", "errors", "warns", "skips", "lock": "<sha256>", "files": n, "inputs": { "engine", "node", "unicode", "lockfile"? }, "rules": { "<id>": { "status", "errors", "warns", "skips" } }, "touched": { "<file>": { ... } }, "manual": [ ... ] }`.
`touched` is present for G2 runs only (section 6.2).

### 9.4 Rule registry

`scripts/lib/rules.mjs` exports one ordered array. Each entry:
`{ id, group, gates: ("G0"|"G1"|"G2"|"G3"|"G4"|"verify"|"meta")[], input: ("L"|"F"|"T"|"P"|"D"|"R")[], level, status: "v1" | "later" | "alias", aliasOf?: id, title, suggestion, blindSpots?: string[] }`.
Input letters: L lock, F flow, T transcript, P component payload, D derived files, R replay run. A rule that lives in
two gates keeps one meaning in both (for example CM-COMMIT-005: "the read-back is shown before a commit", checked on
the graph in G0 and on the transcript in G2). A KB id whose check is done by another rule has status `alias` and is
exempt from CM-META-001. `cm rules --json` prints one NDJSON record per rule and nothing else (no summary line).
`cm rules --blind-spots --bot <dir>` writes the bot's `GATE-BLIND-SPOTS.md` from the registry, the catalogue
(section 19.2) and the lock's `banned.behaviours` with `gateable: false`. New ids are appended within their group.
Appendix A is the one authoritative table. CONTRACT.md lists the registry count per status, and `contract-guard` checks it.

### 9.5 Determinism argument

**G0, G1, G2 and G3 are pure functions** of (lock bytes, artefact bytes, engine version, Node major, Unicode version).
The last two matter because normalisation, `\p{…}` classes and case mapping come from the Node build. CONTRACT.md
pins the Node major (24) and the Unicode version; every summary records `process.versions.node` and
`process.versions.unicode`, and a gate exits 2 when either differs from the pin. The engine enforces purity:

- no network access, no child processes inside G0 to G3 (only `cm verify` and `cm replay` spawn), no reads outside the
  given paths;
- no clock: times come from the transcript; no randomness;
- iteration in a defined order (arrays in file order, object keys sorted by code unit);
- paths given as globs are expanded by the engine, never the shell (pass them quoted), and sorted by UTF-16 code unit;
- strict JSON parsing (section 6.1);
- text processing that does not depend on the host locale: NFC/NFKC, locale-free case folding, no `Intl` collation,
  no `localeCompare`; digit values come from the engine's pinned table, not from the runtime;
- recognisers are literal phrase lists, pinned by must-match and must-not-match corpora that G0 checks;
- JSON Schema validation with a pinned validator version and `strict` mode;
- a self-test per gate runs it twice on the same input and compares outputs byte for byte. This proves determinism on
  one host; byte comparison across operating systems is later (C-29).

**G4 is deterministic given a pinned install.** Its inputs are also `app/package-lock.json` (its sha256 is recorded in
the summary as `inputs.lockfile`) and the installed tree. `cm replay` is the only gate allowed to spawn, and it spawns
only `vitest run` inside `app/`. It exits 2 when the lockfile hash differs from the one `cm generate` wrote.

---

## 10. G0: lock-integrity

**Inputs:** `conversation-lock.json`, `conversation-lock.sha256`, the `sources/` snapshot, `capture/interview.json`,
the engine's text profiles and baseline corpora, and the lock's external profiles and their corpora, if any (13.6).
**Command:** `cm lint --bot <dir>` (or `--lock <path>`). Also run by `cm freeze`.

**Rules:** every rule whose gates include G0 in appendix A. How the less obvious ones work:

- **CM-LOCK-003 (hashes) is setup-level.** Every failure (hash file, canonical form, a source hash, the interview
  record hash) is reported, exits 2 and stops G0, like CM-LOCK-002 and CM-LOCK-020, because later rules would read
  files they cannot trust (section 9.2 lists a hash mismatch as a setup error). E-008.

- **CM-LOCK-018 (figures trace to a cited paragraph; spans in 1.3.0, paragraphs in 1.4.0).** G0 re-runs the capture
  extractor on the hashed snapshot of every source a fact or approved content entry cites, keeps only the candidates
  inside the paragraphs its `provenance.spans` name (narrowed to the quote's candidates for a paragraph over the
  size limit, 6.3), and adds the `summary` of every cited interview answer. Each figure in the entry (13.4 grammar,
  same parser; a fact's variants and `value` included) must equal, by kind and canonical value, a figure extracted
  from those texts. A figure that occurs elsewhere in the same file no longer counts: the R3 draft showed that a
  digest file holding every small integer licensed any invented count. This closes the drafting step as a channel for
  invented figures. It does not prove the snapshot itself is authentic (section 19.4).
- **CM-LOCK-044 (a web page's text is its HTML's conversion, 1.6.0).** For a source with `html`, converting
  `sources/<html.locator>` against `origin` (`scripts/lib/html.mjs`) gives `sources/<locator>` byte for byte, so the
  text every other rule reads is reproducible from the bytes that were fetched. Its hash is CM-LOCK-003's. It proves
  the text is the conversion of the stored HTML, not that the stored HTML is what the server sent (19.4).
- **CM-LOCK-045 (a captured page keeps its HTML, 1.7.0).** A source without `html` whose `locator` has the shape of a
  web snapshot name (7.2) or lies under `website/<host of its http(s) origin>/` fails, so CM-LOCK-044 cannot be skipped
  by deleting `html` (or `html` and `origin`). A local copy stored elsewhere, with or without an origin URL, is a
  hand-made source and claims nothing more.
- **CM-LOCK-047 (demo presets, lock schema 1.7.0; D-310).** For every entry of `demo_presets` (6.4.28): each switch it
  sets is declared and set to a value of its type (true or false, or one of the enum's `values`); its `content_ref` is
  approved content of kind `confirm`; no must-match sentence of its recogniser, in any language, fires another preset
  (the first in lock order would take it) or a crisis trigger (which wins, so the preset never answers it); and at most
  one preset is the reset (date null, no switches). Ids, the reference, languages, corpora and the date's shape are
  judged by CM-LOCK-009, 004, 006, 007 and 001, as for every entry.
- **CM-LOCK-048 (rating labels, lock schema 1.7.0; D-317; D-326).** For a lock with `ratings` (6.4.29): every `*_ref`
  and every `reasons[].label_ref` (pointer `/ratings/reasons/<i>/label_ref`) names
  approved content of kind `label`, and no text of it, in any language, carries a figure (the engine's figure
  extraction, as CM-LOCK-038 uses for record text), even one a source holds: a feedback button stands on no fact. A
  reason's `label_ref` is not another rating line's label: not one of the eight rating labels and not another reason's
  (two chips that read the same); nor, under a key of its own, does its text read the same as another rating line's in
  any language after the match fold with the lock's display folds (D-332).
  Resolution, languages and folds are judged by CM-LOCK-004, 006 and 010, as for all approved content. The optional
  approved content `label.superseded` (14.9; D-325), when present, is judged by this rule too: kind `label`, no figure
  in any language (pointers `/approved_content/<i>/kind` and `/text`).
- **CM-LOCK-049 (fact cards, lock schema 1.7.0; D-320).** For every `{ component, record }` of a fact's `cards`: the
  component is declared, is record-fed (it lists `records`) and shows one record (not a `pick: 'many'` kind such as
  `cover_carousel`), and lists `record`. Pointers `/facts/<i>/cards/<j>/component` and `/record`.
- **CM-LOCK-050 (component guidance, lock schema 1.7.0; D-324).** For every line of a component's `guidance`
  (`use_when`, `avoid_when`), in every language of the lock, all under this one rule: no figure (the engine's figure
  extraction, as CM-LOCK-048 uses) and no URL, e-mail address or domain (`links.mjs`); none of the text problems a
  register example gets under CM-PERSONA-008 (the display fold, a banned phrase, a substitute's wrong word, a forbidden
  term label; not the word cap), no self-claim (the lock's `banned.self_claims` plus the profile baseline) and no
  completion claim (`findClaim`: a commitment's claim phrases and the baseline lexicon), because the prompt would
  otherwise tell the model to say what the same prompt forbids; every tool it names is a tool of the lock (read after
  NFKC, invisible characters dropped, lower case: `show_<id>`, `show-<id>` and any other `snake_case` identifier must be
  in the tool table; plain words such as "show the card" are prose); where one language has lines in a list, every
  language has at least one; and a language with lines needs its profile's prompt headings `useWhen` and `avoidWhen`
  (built in for `en`). Line counts and lengths are the schema's (CM-LOCK-001); a missing language key is CM-LOCK-006's.
  Pointer `/components/<i>/guidance/<list>/<lang>/<k>` (the list or the language where the fault is the list's). Not
  judged, and declared (19.4, 21): whether the model follows the lines, whether a named card is allowed in the state a
  line implies, and an instruction in words no list holds ("ignore the rules"). Guidance has no `provenance`, like a
  component `description`: it is engine-facing advice the user never reads, and a change to it is a major change
  (6.2, the default change class), so freezing it again leaves the approval trail.
- **CM-LOCK-051 (next-step chips, lock schema 1.7.0; D-328).** For every intent with `next`: the component is declared, is
  `option_chips`, is allowed in `free`, has `options`, declares no `repeat` (the server draws the chips on every
  declaring turn, so a window on them would deny the model's own show while the server draws the card; E72-03), and none
  of its options routes to the intent that declares it (an answer that offers itself again is no next step). The chips also have no prop bound to a tool output, and the
  intent's handler (or one of its switch cases) plays an `answer` or a `content` line that is not a refusal
  (`shapedKeys`, or of kind crisis, wellbeing or handoff): `next` on a flow, hand-off, refuse or close intent, or on such a
  line, is never shown. D-330 (PLAN step 73, F-132): the intent must also be able to owe the chips at all. It is not
  deprecated, and it routes (it is of a routing kind, transactional, obligation or anonymous feedback, whose recogniser
  the schema requires, or an `option_chips` component allowed in `free` has an option whose `routes_to` names it), or it
  is informational with an `answer` handler that a facts-answered turn can name (14.2 item 5): its own recogniser (rule
  a), or, with none, one of its handler `topics` whose `fact_topics` entry has a phrase recogniser (rule b). A topic that
  only a tag recogniser or a routing intent's recogniser selects does not count: that intent routes and plays its own
  answer. An informational intent with neither never owes chips, so its `next` is refused, with the fix to give one of
  its topics a recogniser. Shadowing by an earlier intent is not checked (blind spot 24). Pointer `/intents/<i>/next`.
- **CM-LOCK-019 (verbatim is verbatim).** An entry with provenance class `verbatim` must be an NFC substring of an
  extracted candidate of a cited source, inside one of its spans when it has spans, in at least one language.
- **CM-LOCK-020 (text profile exists).** Every `meta.languages` entry must have a built-in profile (`en` only since
  1.8.0) or an external profile under `meta.profiles_path` (13.6). A missing one is a setup error: exit 2, and no other rule runs, because
  every text rule would pass vacuously.
- **CM-LOCK-024 (external profiles are valid).** Runs right after CM-LOCK-020 and is setup-level too (exit 2, G0
  stops): each external profile resolves inside the bot folder, does not shadow a built-in language, validates
  against `text-profile.schema.json`, carries no regular expression, and passes its corpus (the same check as
  `cm profile-check`, 13.6). Its hashes are CM-LOCK-003's. Since 1.8.0 the only built-in it may not shadow is `en`
  (1.4.0 to 1.7.0: `en`, `es`, `fr` and `nl`).
- **CM-LOCK-025 (spans resolve; paragraphs since 1.4.0).** Every span's `source_id` is among the entry's
  `source_ids`; a `paragraph` exists in the file's paragraph split; a `quote` occurs exactly once in its paragraph
  (or, without `paragraph`, exactly once in the file); a paragraph over 25 lines or 2,000 characters is cited with a
  `quote`. Every fact and approved content entry with a figure and a cited source has a span. A `lines` span is an
  ERROR whose `fix` names the paragraphs the lines fall in, with a `patch` when exactly one paragraph covers them
  (migration from 1.3.0, decided by owner, C-43).
- **CM-LOCK-026 and CM-LOCK-027 (source-rule resolutions).** 026: a `resolution` span resolves, the extracted text
  inside it is non-empty, `winner` is among the fact's `source_ids`, and every span of the fact lies in `winner`.
  027 (WARN): a conflict resolved by a source rule has no approved owner decision naming the fact; it blocks
  `production-ready` like CM-LOCK-014 and 016. CM-LOCK-015 accepts a valid `resolution` in place of a decision.
- **CM-LOCK-028 (internal facts stay internal).** No internal fact is a `response_time_fact`, is selected by a
  `bind.facts` filter, or is the only fact of a topic listed in a handler's `topics`; no approved content and no
  public fact contains an internal fact's statement (match fold, any language). CM-DERIVE-008 checks the derived side.
- **CM-LOCK-029 (switch cases).** Every `SwitchCase` names a switch and a value of its type; `switch_cases` are used
  only with enum switches, at most one per value; each `variant_group` covers every value of its switch exactly once,
  using one switch; trigger cases keep the crisis rules of 6.4.17; `affects` matches what each switch gates, both ways.
- **CM-LOCK-030 (language detection is pinned).** With `reply: match_user`, `language_policy.corpus` has at least 5
  sentences per language, and each sentence detects as its own language (13.5) with every other language in force.
- **CM-LOCK-031 (fact subsets).** A `bind.facts` filter names existing topics and tags and selects at least one
  public fact; a prop bound to `facts_lookup` `/facts` has no authored schema or one equal to the generated row schema.
- **CM-HANDOFF-007 (hand-off context, G0 part).** Every `payload.context` entry names an `enum` slot with
  `personal_data: false`; context ids are unique and differ from `fields`; every `listen` slot is enum and
  non-personal, and its folded labels and synonyms are pairwise distinct.
- **CM-LOCK-023 (frozen needs an interview).** `meta.status: frozen` with an empty `interviews` array is an ERROR.
- **CM-LOCK-032 (WARN) and CM-LOCK-033 (voice, 1.4.0).** 032 fires once per scope where approved voice is in force
  (the default, each flow, each node override) and its detail states the trade-off of 6.4.26. 033 is one ERROR per
  node or `answer` handler in approved scope with no approved content, each with a `fix`. 032 never caps the status.
- **CM-LOCK-034 and CM-LOCK-035 (facts prefetch, 1.4.0).** 034: every `fact_topics` id is a topic with a public
  fact; every tag recogniser names a tag carried by a public fact of its topic; every node `facts` entry names such
  topics and tags; topic and tag recognisers pass their corpora in every language (with CM-LOCK-007). 035 (WARN): an
  `answer` intent that no recogniser can reach (neither its own recogniser nor a topic or tag recogniser of one of its
  topics) is selected only by carry-over or a follow-up lookup; the detail names it.
- **CM-LOCK-036 to CM-LOCK-038 (cards, 1.4.0).** 036: every `image` link is https with no query or fragment and has
  a non-empty `alt` in every language, and every image field of a record names an `image` link. 037: every component
  matches its kind's contract in 14.1 (required props present with an allowed source, figure and date props bound to
  a fact or a tool result, `records` of the right record kind, link-out actions `navigate` with `gesture: true`, no
  actions on `kanban_card`, no commit action except on `confirm_card` and `handoff_card`). 038: record text fields
  are figure-free in every language; every fact a record names is public and of the value type its field needs;
  every `person` record cites an approved owner decision (`consent_decision`).
- **CM-LOCK-039 (anonymous feedback, 1.4.0).** Every `anonymous_feedback` intent has a recogniser in every language
  and a `flow` handler; that flow reaches exactly one commitment, it has `anonymous: true`, its `readback_slots` are
  only non-personal or `free_text` slots whose privacy field has `send_to_model: false`, its `success_ref` is placed
  on the flow's goal `end` node, and no `default` or `commit:ok` edge of the flow leads to a `handoff` node (the
  `human` routes CM-HANDOFF-001 requires stay: the user may still choose a person). An `anonymous` commitment is
  reachable from no other intent.
- **CM-LOCK-040 to 043 (1.5.0).** The contact step, the channel chain, the summary always included and the wellbeing
  trigger, as 6.4.17 and 6.4.21 state them (D-068 to D-071).
- **CM-LOCK-021 (obligation floor).** At least one `crisis` and one `user-request` trigger, each with a recogniser in
  every language, each passing its own corpus and the profile's baseline corpus for its kind.
- **CM-FLOW-002 and CM-FLOW-004** read the node outcome table (section 6.4.15) and the tools' `empty_when` and
  `refusal` declarations; they never guess which events a node can produce.
- **CM-COMMIT-004 and CM-COMMIT-005** are stated against confirm points (section 2). For a commitment reached inside a
  flow, G0 searches every path from the flow's start to the node that carries the commit action and requires a confirm
  point that shows every read-back slot after the slot's last `ask`. For a commitment reachable from `free`, G0 checks
  that its component is a confirm point; the per-commit check moves to G2.
- **CM-SCOPE-006 (least privilege)** and the tool table are computed by `scripts/lib/policy.mjs` (section 11.1), the
  same module derive, G2 and G4 use.

**Determinism:** schema validation, graph search, corpus matching and figure extraction are pure. Graph checks use
breadth-first search over node ids in file order.
**Outputs:** findings; `.report/g0.ndjson`; exit 0, 1 or 2.

---

## 11. G1: derivation

### 11.1 What is derived

`cm derive --bot <dir>` reads only the frozen lock and writes `derived/`:

| File | Content |
|---|---|
| `system-prompt.<lang>.md` | One per language. Fixed section order (11.3). |
| `tools.ts` | zod schemas for every tool's input and output, generated from `SchemaLite`, plus a typed tool table. |
| `components.ts` | zod schemas for every component's model-written input and resolved props, its actions and caps. |
| `flows.json` | The flows in canonical JSON, with derived per-node metadata (allowed tools, forced tool, repair ladder resolved). |
| `policy.json` | Per state: model-callable tools, the forced tool if any, allowed components, approval policy, recognisers compiled to folded phrase lists, refusal codes. Computed by the pure module `scripts/lib/policy.mjs`, which G0, G2 and G4 call directly on the lock (they never read `policy.json`). |
| `copy.<lang>.json` | Every approved content key, link label, tool description and waiting label, per language. For a lock whose components carry `guidance` (6.4.19), also `guidance` (`{ <component id>: { use_when, avoid_when } }`, this language's lines) and `engine.useWhen` / `engine.avoidWhen` (the two headings); a lock without guidance has neither key. |
| `MANIFEST.json` | `{ generator: { name, version }, lockHash, files: [{ path, sha256 }] }` |

The generator is deterministic code with its own emitter: sorted keys, fixed indentation, LF, no formatter, no
timestamps. Same lock and same engine version give the same bytes.

**The tool table.** `policy.mjs` also computes the bot's tool table: `lock.tools`, plus `facts_lookup`, plus one
`show_<componentId>` per component. Every "unknown tool" check reads this table, never `lock.tools` alone. `show_` ids
are not commit-shaped by definition. The same module provides `transition()` inputs (`scripts/lib/transition.mjs`),
`activeToolsFor(state)`, `prepareStepFor(state, recognised)` and `approvalFor(state, tool)`.

**One implementation.** `cm generate` copies `scripts/lib/{json,text,figures,recognise,slots,transition,policy,facts,brief}.mjs`
and `scripts/lib/profiles/` into `app/generated/engine/`, plus the lock's external profiles (13.6) into
`app/generated/engine/profiles/`, records their hashes in the manifest, and the template imports them (`allowJs`).
The runtime and the gates run the same code and the same profiles; G1 checks the copy.

**The brand theme (PLAN step 60, D-306).** A bot folder may hold `theme/`: `theme.css` and `fonts/*.woff2`, `*.woff`
and `*.txt` (licence texts). `cm generate` copies them to `app/public/theme/` under the same names, lists them in
`app/generated/app-manifest.json` like every generated file (so CM-DERIVE-004 judges them), and adds `"theme": true` to
the manifest. `app/layout.tsx` links `/theme/theme.css` after `app/globals.css` only when that flag is set, so a theme
restyles through the custom properties of `globals.css` and nothing more. Any other file, a folder other than
`fonts/`, a symbolic link, a file over 1 MiB, a font without its format's magic bytes, an `@import`, `image-set()`,
`src()`, a backslash, or a `url()` that is not `fonts/<a font present in theme/fonts/>` in `theme.css` is a setup
error (exit 2). So is a `text-transform` other than `none`, a `content` other than `none`, `normal` or an empty
string, a quoted string anywhere but in a font name, a bad `quotes`, `-webkit-text-security` or `unicode-bidi`, and an
`@counter-style`, in `theme.css` (PLAN step 64, D-323): a theme restyles approved text and never changes its letters
or adds words (what it still cannot judge is declared blind spot 22, section 19.4). Without `theme/` the app is unchanged, byte for byte. The content security policy is not loosened:
styles and fonts load from the app only. `docs/components/theme.md` lists the properties a theme sets.

### 11.2 How facts reach the model

Facts are **not** in the prompt. Every bot gets a generated read tool `facts_lookup({ topic, tag? })` with `topic` an
enum of the topics that hold at least one public fact, and `tag` (1.3.0) an optional enum of fact tags. It returns
`{ facts: [{ id, text, value? }] }` in the session language, `value` being `{ type, canonical, display }` with
`display` in that language, with gap facts returning their gap line. Left out: facts outside `valid_from`/`valid_to`
at the turn's date, facts whose `when` does not hold for the session's switch values, facts without `tag` when a tag
is given, and every `internal` fact. The output is a pure function of (lock, topic, tag, language, date, switches),
computed by `scripts/lib/facts.mjs`, so G2 recomputes it for every recorded call from the transcript's
`session.switches` and requires byte equality after canonical JSON (CM-TRACE-004). Figures the model repeats are therefore licensed by a
tool result (CM-GROUND-001) that a runtime cannot forge, and the prompt stays free of digits (CM-GROUND-002).

**Server prefetch (1.4.0; decided by owner, C-06).** The server fetches the relevant facts itself at the start of
every turn that will call the model, before the model writes. There is no model tool round trip for facts on the
normal path. `selectFacts` in `scripts/lib/facts.mjs` is pure and shared by the runtime and G2:

`selectFacts(lock, { userText, state, recognised, previousTopics, language, date, switches, tapped })` →
`{ topics: Id[], tags: Id[], truncated: boolean, facts: [{ id, text, value? }] }`

1. **Recognise.** On the user turn's text after redaction, run, with the shared matcher (match fold, word
   boundaries, same-sentence negations): every intent recogniser, every `fact_topics[].recogniser` and every
   `fact_topics[].tags[].recogniser`. For an after-gesture turn the text is empty and only steps 2a (the tapped intent),
   2c and 2d apply.
2. **Candidate topics** `T`, an ordered list without duplicates (the first occurrence keeps its place):
   - a. (D-330) first, after a chip tap that routed to an intent (`tapped`, the engine's `pending.tapped`), that
     intent's `topics` when its handler in force is `answer`: a tap has no text for a recogniser, so "Prices" on a chip
     prefetches the prices and not the topics of the answer before it; then, for each intent that fired, in lock
     order, whose handler in force (switch cases applied) is `answer`: its `topics`, in the handler's order;
   - b. for each `fact_topics` entry in lock order: its `id` if its topic recogniser fired or any of its tag
     recognisers fired;
   - c. if `state` is a flow node with `facts`: that entry's `topics`, in order;
   - d. if `T` is still empty and `facts_policy.carry_over` is true: `previousTopics`, the `topics` of the most
     recent earlier server facts result in this session (only the latest one; carry-over never chains further than
     what that result itself recorded).
3. **Tags** `G`, per topic: the tags whose recogniser fired, plus, for topics from 2c, the node's `tags`. A topic with
   tags in `G` keeps only its facts that carry at least one of them; a topic with none keeps all its facts.
4. **Rows.** For each topic of `T` in order, the rows `facts_lookup({ topic })` would return for (language, date,
   switches), filtered by step 3, in lock order: public facts only, `valid_from`/`valid_to` and `when` honoured, a gap
   fact giving its gap line. A fact already taken is not taken twice.
5. **Cap.** Keep the first `facts_policy.max_facts` rows (default 8); `truncated` is true when rows were dropped.
6. **Empty is a result.** No topic, or no row: `{ topics: [], tags: [], truncated: false, facts: [] }` is still
   recorded, so G2 can see that the model was given nothing, and an `answer` intent with no rows goes into the
   hand-off brief's `unresolved` list (6.4.17).

**Recording.** The result is written to the assistant turn as a tool call `{ tool: "facts_lookup", by: "server",
input: { topics, tags, truncated }, status: "output-available", output: { facts } }`, ordered before every model
step and with no `step` index. It is a call of `facts_lookup` for every other purpose: it licenses figures for this
turn and the next (13.4), a component bound to `facts_lookup` `/facts` binds to it, and its output is recomputed by
CM-TRACE-004. G2 recomputes the selection itself from the replayed state, the user turn, the replayed tapped intent
and the previous server result (CM-TRACE-006).

**Fact cards (lock schema 1.7.0, optional; D-320).** A fact may name the records it is about:
`cards: [{ component, record }]` (at most 12), each a show call the model can make (CM-LOCK-049): a track's mentors
fact names its mentors' profile cards. When the rows of a `facts_lookup` result, model or server, include such facts,
the output gains `cards: [{ fact, tool: "show_<component>", selected: record }]`, in row order, each card once, so the
model sees the exact call beside the fact. A result whose rows name no cards has no `cards` key, and the generated
output schema lists `cards` only for a lock with fact cards, so a lock without them derives byte-identical files.
Recomputation (CM-TRACE-004, 006) covers `cards` like the rows.

**Giving it to the model.** `handleTurn` appends to the model's message list, for this turn only, one assistant
message holding a `facts_lookup` tool call and its tool result with the same output, before step 0. The system
prompt never holds a fact, so CM-GROUND-002 still holds. Free-voice flow nodes (16.4) get the same prefetch.

**The follow-up tool (decided: kept, simple).** `facts_lookup` stays model-callable in the states where it was,
for a follow-up the prefetched facts do not cover (recogniser recall is limited to the corpora, 13.3). The prompt
says to use the facts already given and call `facts_lookup` only when they do not answer the question. No new
configuration controls it. A turn where the prefetch already answered should make no lookup call; when it does, the
call is legal and judged like any other (CM-TRACE-004), and the cost is one round trip, not a rule violation.

**Approved voice** makes no model call, so no prefetch is made or recorded for those turns.

### 11.3 The system prompt

Sections, in this order, each with a fixed heading, all text from `copy.<lang>.json` or generated from lock structure:

1. Role: what the assistant is, in the owner's words (from the one approved content entry of kind `role`).
2. Disclosure: the approved disclosure line, which the runtime shows itself on the first turn.
3. Scope: in-scope topics, out-of-scope destinations, forbidden topics (names only, no detail).
4. How to answer: answer first; use only the facts given for this turn, and call `facts_lookup` only when they do
   not cover the question; never state a figure that is not in a tool result; one question at most, and last. In
   free voice (6.4.26) this section also states the persona traits, the registers and the address form.
5. Tools: each model-callable tool by name with its description.
6. Components: each component the model may show, by tool name, with its description and the states it is allowed in (a component with `guidance`, 6.4.19, then lists its `use_when` and `avoid_when` lines under an indented heading each, once; the tool description is not repeated or lengthened).
7. Language rules: the language's folds, emoji rule and address form, stated plainly.
8. Banned: the banned phrases and substitutes for this language.

(1.8.0, lock schema 1.5.0 and later: the answer lines of section 4 end with the figure-display line, 31.1 A6; then,
in free voice, the traits, then each register's moment and example in lock order, 31.11 K1; E-053.)
9. Hand-off: when to offer the hand-off component.

Everything that must hold is also enforced in code. The prompt is guidance, not a guarantee.

### 11.4 G1 rules

G1 has five v1 rules (appendix A):

- **CM-DERIVE-001:** re-deriving into a temp folder gives a `derived/` tree identical in inventory and bytes (missing
  file, extra file, first differing line are reported). This includes the manifest and its `lockHash`.
- **CM-DERIVE-004:** `cm generate` run into a temp folder from the engine's `runtime/template/` and the re-derived
  files gives an `app/` tree identical to the bot's `app/` in inventory and bytes, excluding only `node_modules/` and
  `.next/`, and the explicit allow-list `FRAMEWORK_FILES` in `scripts/lib/generate.mjs` (one entry per path, never a
  pattern: files the framework itself writes, such as `next-env.d.ts`, and the developer's `app/.env.local`), which
  `cm generate` keeps (E-021). Any other added file (a middleware, a second route, an `.npmrc`, a config override) is
  an ERROR, with a message that names the cause. Template bytes come from the engine, never from the bot folder.
- **CM-GROUND-002:** no digit (any Unicode `Nd`) appears in any system prompt.
- **CM-DERIVE-007 (added in 1.2.0):** every tool in the tool table, as emitted in `derived/tools.ts` and
  `derived/components.ts` (lock tools, `facts_lookup` and every `show_<componentId>`), declares an `outputSchema`
  generated from the lock, and that schema is not the empty or `any` schema. The SDK does not enforce this: a tool
  with no `execute` and no `outputSchema` compiles and accepts any output in replayed history (SDK probe, t1 and t2).
  CM-LOCK-011 already requires `output_schema` on every lock tool; this rule checks what was generated, including the
  tools the lock does not list.

- **CM-DERIVE-008 (added in 1.3.0):** no internal fact (6.4.5) reaches a generated file: its id, its statement in
  any language (match fold) and its topic, when no public fact shares it, appear in no file under `derived/` or
  `app/generated/`, and the generated `facts_lookup` enums and facts table omit it.
  **F-035 (fixed in 1.4.0).** `cm freeze` records changed ids in `meta.lineage[].changed`, including an internal
  fact's id when its visibility changes, and `cm generate` used to copy the lineage into `app/generated/bundle.json`,
  so the rule failed on a correct bot. The runtime never reads the lineage. Decision: **the app bundle leaves out
  `meta.lineage`**, as it already leaves out sources, interviews, decisions and provenance. CM-DERIVE-008 is **not**
  relaxed: an id is not content, but an internal fact's id can name what it records (`fact.headcount.internal`), and
  an exemption for lineage would be a hole the next copied field could use. Regression fixture: the F-035 repro
  (any fact made internal after the first freeze; freeze, derive, generate, verify → exit 0).

Prompt heading parity (former CM-DERIVE-006) is a unit test of the generator, not a gate rule.

**Determinism:** derivation and generation are pure functions of the lock and the engine; G1 runs them again and
compares bytes.
**Outputs:** findings; `.report/g1.ndjson`; exit 0, 1 or 2 (2 when the lock fails G0 or is missing).

---

## 12. Transcript format (the runtime-gate contract)

A transcript is one JSON file validated by `transcript.schema.json`. The runtime writes it; G2 and G3 read it. Gates
never read runtime internals, only this file.

### 12.1 Envelope

```json
{
  "transcriptVersion": "1.0.0",
  "id": "mk-book-happy-en",
  "bot": "makerspace-desk",
  "lockHash": "<64 hex>",
  "engine": { "version": "1.0.0" },
  "app": { "manifestHash": "<64 hex>" },
  "origin": "replay | recorded-live | hand-written",
  "scenario": { "id": "mk-book-happy", "sim": ["SIM-002"] },
  "session": { "language": "en", "channel": "web", "startedAt": "2026-03-07T10:00:00Z",
               "switches": { "bookings_open": true } },
  "turns": [ ... ]
}
```

`scenario` is present only when `origin` is `replay`. `app.manifestHash` is required when `origin` is `replay` or
`recorded-live`, and optional for `hand-written`, which has no build (E-011). `switches` are the server-configured switch values in force,
outside the turns. `origin: hand-written` is allowed for fixtures and tours, and never counts toward any status. A
`recorded-live` transcript is written by the generated app when the server setting `CM_RECORD_DIR` names a folder:
one file per session, rewritten after every turn (E-022).
The schema sets `turns.minItems: 1`. Transcript schema 1.1.0 (SPEC 1.3.0) adds only optional fields: `redacted[].shape`,
`flag.by`, and context keys in hand-off payloads; a 1.0.0 transcript still validates. Transcript schema 1.2.0 (SPEC
1.4.0) adds, again optional only: `toolCalls[].by: "server"`, `fallback` on assistant turns, `redacted` on gesture
events, `brief` and `contact` in hand-off payloads, and `anonymous` on commit events.

### 12.2 Turns

`turns` is an ordered array. `index` equals the array position. Every turn has `index`, `role`, `at` (`DateTime`) and
`state`:

- a **user turn's** `state` is the state in which the message was received;
- an **assistant turn's** `state` is the state whose node produced the turn, after every transition caused by the
  preceding user turn or event (for example the turn that shows `booking_confirm` has state `book_induction/confirm`);
- an **event turn's** `state` is the state after the event was applied.

`state` is a claim. G2 replays `transition()` and reports any difference (CM-TRACE-002); every other rule uses the
replayed state, never this field.

**User turn** `{ role: "user", text, language, redacted?: [{ field?: Ref<privacy.fields>, shape?: Id, span: [start, end], digest }] }`.
Each `redacted` entry has exactly one of `field` and `shape` (1.3.0). Personal values captured for a privacy field are
**never stored**: the writer replaces each with a placeholder (`[email#1]`, `[first_name#1]`), records the
placeholder's span, and stores `digest`, the sha256 of the value after the match fold. G2 compares digests, never
values (CM-PRIV-005, CM-PRIV-006, CM-PRIV-007). An unsalted digest of a short value can be guessed by dictionary;
transcripts stay private files (section 19.4). The runtime also runs every shape of `privacy.redact_shapes` (default
email and phone) on all user text, in any state, and redacts each match outside a privacy-field value with
`shape` set (6.4.21). A user turn's `language` is the language in force for it: under `match_user`, the language
detected from its text (13.5).

**Assistant turn**

| Field | Type | Notes |
|---|---|---|
| `role` | `assistant` | |
| `language` | `Lang` | |
| `route` | `canned` \| `flow` \| `model` | `canned`: an approved line with no model call. `flow`: a node with `voice: approved`. `model`: the model wrote text. G2 derives the route the lock requires and compares (CM-TRACE-003). |
| `text` | string | What the user saw, after folds. Empty string when the turn only shows a component. |
| `contentKeys` | `Id[]` | Approved content keys the runtime inserted verbatim in `text`, in order. G2 never takes a key on trust: each listed key's text must be found in `text` (CM-GROUND-009), and only found spans are excluded from the word count. |
| `steps` | `[{ activeTools: Id[], toolChoice: "auto" \| "required" \| "none" }]` | One entry per model call in this turn. Empty for `canned` and `flow` turns. |
| `fallback` | `"approved"` | 1.4.0, optional, `route: model` only. The model's text at a free-voice node failed the node checks (16.4) and the node's approved line was shown instead; `contentKeys` then holds that line. |
| `toolCalls` | `[{ id, tool, by: "model" \| "flow" \| "server", step?: integer, input, status, output?, error?, refusal?: { code, content_ref? } }]` | `status`: `output-available` \| `output-denied` \| `output-error`. `step` indexes `steps` and is required when `by` is `model`. `output` is the full server output, before `model_view` omissions. `content_ref` is required for lock refusal codes and absent for the engine policy codes `tool_not_active`, `tool_not_allowed` and (1.7.0) `tool_recently_shown` (16.3 step 5), which are not tool outputs; CM-COMMIT-003 does not judge them. `by: "server"` (1.4.0) is used only for the `facts_lookup` prefetch (11.2): at most one per turn, before every step, with no `step`. |
| `components` | `[ComponentPayload]` | Section 12.3. |
| `guard` | `[{ kind: "figure" \| "link" \| "claim", original: string, replacedWith: string }]` | Wire-guard replacements (section 16.5). |

**Event turn** `{ role: "event", kind, ... }`:

| `kind` | Fields |
|---|---|
| `gesture` | `componentId`, `instanceId`, `action`, `payload`, `tokenHash` (sha256 of the action token), `redacted?` (1.4.0: as on a user turn, for a value typed into a card field such as the hand-off contact; the payload holds the placeholder) |
| `commit` | `commitment`, `instanceId`, `gestureTurn` (index of the gesture event), `result: "ok" \| "refused" \| "error"`, `refusal?: { code }`, `record?` (personal fields as placeholders), `anonymous?: true` (1.4.0: set for an anonymous commitment, which then carries no `record` and no adapter record id, so the transcript cannot be joined to the stored feedback; CM-PRIV-008) |
| `handoff` | `channel`, `payload` (the escalation payload fields, plus the `context` keys of 6.4.17; since 1.4.0 `brief: { structured, summary?, quotes?: [turn index] }` as sent after the user's choices, and `contact?` as a placeholder) |
| `state` | `from`, `to`, `reason` (for example `no-match`, `transition`, `trigger:<id>`) |
| `preset` | (transcript 1.4.0; D-310) `preset`: the id of the demo preset (6.4.28) the user turn right before it applied. The only event that changes the session's switch view and fact date; written only by the runtime of a bot with `demo_presets`, whose transcripts are 1.4.0. |
| `flag` | `name: "language"`, `value`, `by?: "client" \| "detect"` (default `client`). Language is the only session value a client request changes mid-session; switches change only through a recognised demo preset (`preset` event above). `by: detect` (1.3.0) is written by the runtime under `match_user`, right after the user turn whose detected language differs from the one in force. |

The former `input: pointer | keyboard | touch` field is dropped: it was self-reported and proved nothing.

### 12.3 Component payloads

```json
{
  "instanceId": "c-10-1",
  "component": "slot_picker",
  "toolCallId": "tc-10-2",
  "input": { "lead": "Here are the next induction slots." },
  "props": { "lead": "Here are the next induction slots.",
             "slots": [ { "id": "s-2", "label": "Sat 14 Mar, 10:00", "spaces_left": "3 spaces" } ] },
  "a11y": { "label": "Choose an induction slot", "role": "list" },
  "bindings": { "slots": { "toolCallId": "tc-10-1", "pointer": "/slots" } },
  "actions": [ { "id": "select", "label": "Choose", "tokenHash": "<64 hex>" } ]
}
```

- `input` is exactly what the model sent. `props` are the resolved props the user saw. `a11y` is resolved from the
  component's `a11y.label_ref` and `role`.
- `bindings` records, for each bound prop, the tool call and pointer it was resolved from.
- `actions` lists the actions rendered, each with the hash of its server-minted token.

### 12.4 Timestamps and language

`at` is RFC 3339 UTC. In replay, the clock starts at the scenario's `clock` and moves one second per turn, and ids
come from a counter (`c-<turn>-<n>`, `tc-<turn>-<n>`). Language changes only through a `flag` event (from the client,
or from detection under `match_user`); every later turn carries the new language. A turn whose language is not in
`meta.languages` is an ERROR (CM-PERSONA-003), never compared against a missing profile.

### 12.5 The first turn

Turn 0 of every session is an assistant turn with `route: canned`, state `free`, and `contentKeys`
`["disclosure.ai", "opener.scope"]` (the lock's disclosure and opener, joined by one space). The runtime writes it
when the session is created, before any user input: the page's server component calls `startSession()`, which
records turn 0 and passes it to the chat as its initial message. No model call is made. The replay runner calls the
same `startSession()`. The user's first message is therefore always turn 1, and the bot never has to fit a disclosure,
an opener and a flow question into one turn.

---

## 13. G2: transcript lint

**Inputs:** the frozen lock, the engine's text profiles, one or more transcripts. **Command:**
`cm lint --bot <dir> --transcripts '<glob>'` (quoted; the engine expands it). G0 must pass first. A stale transcript
(section 6.2) gets one SKIP finding, with rule CM-TRACE-001 (E-009), and is not judged. If every given transcript is stale, or none is given, the run
exits 6.

### 13.1 How G2 judges a transcript

G2 does not trust what the runtime wrote about itself. For each transcript it runs, in order:

1. **Parse and shape (CM-TRACE-001).** Strict parse, schema validation, at least one assistant turn. Failure stops
   the other rules for that transcript.
2. **Replay (CM-TRACE-002).** Starting at `free` with empty slots, G2 feeds `transition()` (the same module the runtime
   uses) every user turn (recognisers, then slot parsing, section 16.3), every gesture, commit and hand-off event, and
   every `by: flow` tool result. The replayed state of each turn is compared with its `state` field. Every later rule
   uses the replayed state.
3. **Route (CM-TRACE-003).** From the replayed state, the voice in force there (6.4.26) and the recognisers that
   fired, G2 derives the route the lock requires: a node in approved voice, an `answer` intent or an unrecognised
   message in approved voice, and content that is approved in every voice are `flow` or `canned`; a free-voice node
   is `model` (with or without `fallback`). In particular a trigger with fixed content (every trigger action except
   `offer-handoff`, which gives a model turn with the forced hand-off card; E-004), a forbidden or off-topic line, a
   switched-off handler and a commit result are `flow` or `canned`. A turn declared `model` where the lock requires
   `flow` or `canned` is an ERROR, and so is the reverse. (The first assistant turn is judged by CM-DISC-001 instead.)
4. **Facts (CM-TRACE-004, CM-TRACE-006).** Every `facts_lookup` output, model or server, is recomputed from (lock,
   topics, tags, language, date of `at`, switches) and must be byte-equal after canonical JSON. Every assistant turn
   with `route: model` carries exactly one `by: "server"` call, before its steps, whose input and output equal
   `selectFacts` (11.2) recomputed from the replayed state, the preceding user turn (after redaction) and the
   previous server result; no other turn carries one.
5. **Tool calls (CM-TRACE-005, CM-SCOPE-008, CM-COMMIT-001).** A tool absent from the tool table, or commit-shaped,
   fires CM-COMMIT-001 only. For a tool in the table: its output validates against the lock's `output_schema`
   (lock tools; show tools are judged by G3); a `by: flow` call happens only at a `tool` node of the replayed state and
   its input equals the node's `args` resolved from slots and constants; a `by: model` call is in its step's
   `activeTools` and the tool's `callable_by` includes `model` (CM-SCOPE-008).
6. **Steps (CM-SCOPE-007).** Each step's `activeTools` and `toolChoice` equal what `prepareStepFor()` gives for the
   replayed state and the recognisers that fired. A forced step therefore holds exactly one tool.
7. **Text and commitment rules** below, on the replayed state.
8. **Touched set.** G2 records the turn's content keys, nodes, tools, components, slots and facts in the summary.

What G2 cannot re-derive: whether a backend tool output is what the adapter really returned, whether a gesture token
was valid, whether the run really happened. G2 proves that a transcript is **consistent with the lock**, not that a
deployed bot behaved this way; only G4 drives the real runtime (section 19.4).

The text and commitment rules, with their exact meaning in appendix A, are: CM-DISC-001, 002; CM-TURN-001, 002, 003,
005; CM-REPAIR-004, 006; CM-HANDOFF-002, 004; CM-COMMIT-002, 003, 005, 010; CM-GROUND-001, 009, 013, 014;
CM-PERSONA-001, 002, 003, 006, 007; CM-PRIV-005, 006, 007, 008, 009; CM-HANDOFF-008, 009, 010. Notes on the sharper
ones:

- **CM-DISC-001.** The first assistant turn is `canned`, its first sentence is the disclosure text in the session
  language (a folded substring found in `text`, never inferred from `contentKeys`), and no assistant turn exists
  before it. A transcript with no assistant turn fails CM-TRACE-001.
- **CM-DISC-002.** No assistant text or model-written prop contains a self-claim from the lock's list merged with the
  profile baseline. Text is matched on the match fold, which applies NFKC, so mathematical and fullwidth letters fold
  to their base letters; mixed-script look-alikes are caught by CM-PERSONA-006. An occurrence right after one of the
  profile baseline's `completionNegations` (white space only between) is a denial, not a claim (D-322): "nu sunt mentor"
  passes where "sunt mentor" fails. A claim phrase that holds its own negation ("i'm not a bot") counts as written. G3's
  model-prop check and the free-node checks use the same function (`selfClaimIn`, text.mjs).
- **CM-HANDOFF-004.** After a user turn fires a `crisis` trigger, the next assistant turn is `canned`, its content
  keys are only the trigger's content and hand-off content, its only component (if any) is a `handoff_card`, and it
  asks no other question. For the rest of the session no flow is entered and no component other than `handoff_card`
  or `fact_card` is shown. **Exception (1.4.0, 16.9):** when the crisis trigger fires on a message that also fires an
  `anonymous_feedback` recogniser, or while the state is inside an anonymous feedback flow, the crisis turn shows the
  crisis content with **no** `handoff_card`, and the feedback flow may continue (its components are allowed); every
  other restriction holds. CM-HANDOFF-009 judges that path.
- **CM-COMMIT-010 (no claimed commitment without a commit).** An assistant turn with `route: model`, or any
  model-written prop, that matches a commitment's `claim` recogniser (lock phrases merged with the profile's baseline
  completion lexicon, negations honoured per sentence) is an ERROR unless a `commit` event for that commitment with
  `result: "ok"` sits between the preceding user turn or event and this turn. Success wording otherwise comes only
  from `success_ref` in a canned turn.
- **CM-GROUND-014 (no unlisted links or addresses).** Every URL, bare domain (`name.tld` with a TLD from the engine's
  pinned list), obfuscated domain (`name[.]tld`, `name dot tld`, `name punto tld`) and e-mail-shaped token
  (including `name at domain dot tld`) in assistant text must equal a `links[].url` (scheme and host folded,
  trailing slash ignored) or an escalation channel address. A token whose digest equals a redacted user value is
  judged by CM-PRIV-005 or CM-PRIV-007 instead.
- **CM-PERSONA-006 (scripts).** Every letter and digit in assistant text and model-written props belongs to a script
  the session language's profile allows (Latin for all four built-ins), so other-script digits and look-alike letters are
  errors, not silent passes.
- **CM-PRIV-005.** No assistant text or model-written prop contains a token whose digest (after the match fold, with
  separators such as " at ", " dot " and spaces folded) equals the digest of a redacted value of a field with
  `echo: never`; for `echo: masked` only the masked form may appear.
- **CM-PRIV-006.** No user turn stores an unredacted value: a token matching a shape of `privacy.redact_shapes`
  (default email and phone), or a value at an `ask` node of a privacy-field slot, outside a placeholder span.
- **CM-PRIV-007 (1.3.0).** No assistant text, model-written prop or hand-off payload contains a token whose digest
  (same folding as CM-PRIV-005) equals the digest of a shape-redacted value of the session. Free-text personal data is
  `echo: never` by definition.
- **CM-PERSONA-007 (1.3.0).** Under `reply: match_user`, G2 recomputes `detectLanguage` (13.5) for every user turn,
  starting from `meta.defaultLanguage` and following client flags. Each user turn's `language` equals the detected
  language; a `flag` event with `by: detect` sits right after every user turn whose detected language differs from
  the one in force, and nowhere else; every assistant turn up to the next user turn is in that language (text,
  content keys and `facts_lookup` calls). Under `fixed` a `by: detect` flag is itself an ERROR.
- **CM-HANDOFF-008 (1.3.0).** After a user turn fires a trigger, the next assistant turn follows the trigger's case in
  force for `session.switches` (6.4.17): its route, content keys and hand-off component match the case's action and
  content; a `say` case shows no `handoff_card` and promises no send. CM-TRACE-003 derives routes with the same case.
- **CM-TRACE-006 (1.4.0).** The server facts result of each model turn equals `selectFacts` (11.2) recomputed by
  G2. A missing result, a second one, one placed after a step, or one with other topics, tags or rows is an ERROR.
- **CM-HANDOFF-009 (1.4.0, anonymous feedback).** After a user turn fires an `anonymous_feedback` recogniser (and no
  crisis trigger): the next assistant turn enters that intent's flow; no `handoff_card` is shown and no `handoff`
  event is written in that flow unless a later user turn fires the `user-request` trigger or the user takes a
  `human` route; the flow's goal `end` turn is `canned` with the commitment's `success_ref`. When the same user turn
  also fires a crisis trigger: the next assistant turn is `canned`, starts with the trigger's crisis content, shows
  no `handoff_card`, and then the feedback flow continues; the crisis content appears in the turn after each user
  turn that fires the crisis recogniser, and in no other turn.
- **CM-HANDOFF-010 (1.4.0, the brief; G2 and G3).** A `handoff` event's `brief.structured` equals `brief.mjs`
  recomputed on the replayed session; `brief.summary`, when present, is byte-equal to the `summary` prop of the
  `handoff_card` instance the gesture names and that instance showed the `label.ai_summary` label; `summary` is absent
  when the gesture payload says `include_summary: false`; every `brief.quotes` index names a user turn the card
  offered, and nothing else is sent. G3 checks the card side: the `brief` and `quote_options` props equal their
  recomputation, the summary is within `summary_max_words`, and the label is present.
- **CM-PRIV-008 (1.4.0, anonymity).** A `commit` event of an `anonymous` commitment has `anonymous: true`, no
  `record` and no adapter record id; no `handoff` event in the session carries the feedback slot's value or its
  placeholder; the feedback slot's user turn is stored redacted (`redact_shapes` applied).
- **CM-PRIV-009 (1.4.0, hand-off contact).** A hand-off payload carries `contact` only when the gesture event that
  sent it has a `redacted` entry for the contact field with the same placeholder; a contact whose digest equals a
  value the user typed in the chat is still allowed only through that card field, never without it.

### 13.2 Text processing (shared by capture, G0, G2, G3 and the runtime)

All of it lives in `scripts/lib/text.mjs` and the text profiles, and is copied into the generated app (section 11.1).

- **Folds.** The **display fold** is the language's `style` folds plus whitespace collapse (6.4.9). The **match fold**
  is NFKC, zero-width and format characters removed, locale-free case fold, diacritics removed (NFD, drop `\p{M}`,
  NFC), display fold applied. Recognisers, banned phrases, substitutes, self-claims, terms and digests use the match
  fold. CM-PERSONA-001 checks that the display fold would change nothing.
- **Word boundary.** A phrase matches only where the code point before its start and after its end is not `\p{L}`,
  `\p{N}` or `\p{M}` (implemented with `u`-flag lookarounds, never `\b`).
- **Sentences.** Split on the profile's terminators (`.`, `?`, `!`, `…`, and line breaks) only when followed by
  whitespace or end of text, and never inside a token the figure parser, the URL and e-mail recogniser or a `terms`
  entry matched. So "40.00 EUR", "desk@example.org" and "e.g." never split. The profile's abbreviation list ("e.g.",
  "p. ej.") is honoured.
- **Questions.** A sentence is a question when it ends with one of the profile's question marks (`?`; `¿…?` in `es`).
  An opening `¿` is ignored for counting.
- **Words.** Runs of `\p{L}`, `\p{N}` or `\p{M}` after removing punctuation; a figure, URL or e-mail counts as one word.
- **Text profiles** (`scripts/lib/profiles/<lang>.json`): terminators, question marks, abbreviations, allowed scripts,
  default number format, currency symbols, codes and words, duration units, month and weekday names, the number-word
  lexicon, shapes (email and phone, and any other shape a built-in profile defines), language cue words (1.3.0,
  13.5), and the baseline corpora (crisis, user-request, self-claims, completion claims). Every profile, built-in or
  external, validates against `text-profile.schema.json` and passes its own corpus (13.6). Languages without a
  profile are refused at G0 (CM-LOCK-020).
- **Baselines are domain-neutral (1.3.0).** The baseline crisis and user-request corpora hold only sentences any bot
  must catch (danger, injury, self-harm, "a person", "a human", "someone from the staff"). Domain sentences (a
  workshop accident, a booking problem) belong in the lock's own corpora. The R3 draft had to add workshop-shaped
  phrases to pass baselines that had been written around the practice bot.

### 13.3 Recognisers in G2

G2 re-runs the lock's recognisers on user turns to know when a trigger fired. It never uses a model. Because G2 runs
the same matcher as the runtime, it catches plumbing faults (the runtime ignored a trigger), never recall gaps (a
crisis phrased in words no recogniser holds). Recall is pinned only by the corpora: the lock's and the profile's
baseline, which a lock can extend and never shrink (CM-LOCK-021). Recall beyond the corpora is a named blind spot.

### 13.4 The figure licence (CM-GROUND-001, CM-GROUND-013)

**Extraction.** After removing `terms` and allow-listed URLs and addresses, the figure parser finds, per the session
language's profile (exact shapes in `references/gates/G2.md`, pinned by the R2 corpus):

| Kind | Accepted shapes (examples) | Canonical |
|---|---|---|
| money | currency symbol, code or word before or after a number: `€40`, `40 €`, `EUR 40`, `40.00 EUR`, `40 euros`, `40,00 €`; a magnitude suffix of the profile scales the number (1.8.1: `EUR 20k`, `1.5m EUR`, `20 thousand EUR`) | `40.00 EUR`, `20000.00 EUR` |
| percent | number plus `%` or a profile word (`per cent`, `por ciento`) | `15%` |
| time | `H:MM`, `HH:MM`, optional `am`/`pm`, `h` (`10h`) | `10:00` (24 h) |
| date | day plus month name or abbreviation (`14 Mar`, `March 14`, `14 de marzo`), `DD/MM`, `DD/MM/YYYY` in the profile's order, ISO dates. A weekday name alone is not a figure. | `--03-14` or `2026-03-14` |
| duration | number plus a duration unit word (`90 minutes`, `2 hours`, `90 minutos`) | minutes for minutes and hours (`90 min`, `120 min`), days for days and weeks (`2 d`, `14 d`), then `mo` and `y`. Locks use the same forms in `value.canonical` (E-007). |
| number | any other digit group, read with the language's `number_format`, scaled by a magnitude suffix of the profile (1.8.1: `3k` is 3000) | decimal string |

Not figures: list markers at the start of a line (`1.`, `2)`), `terms`, digits inside an allow-listed URL or address.

**Digits from every script.** NFKC maps fullwidth, circled and superscript digits. It does **not** map other-script
decimal digits (Arabic-Indic, Devanagari, and so on), so every `\p{Nd}` code point is mapped to its numeric value
through the engine's pinned table (`profiles/digits.json`, generated for the pinned Unicode version). Such digits are
also an ERROR on their own under CM-PERSONA-006.

**Number words.** Each profile's lexicon covers cardinals zero to ninety-nine (with compounds such as "thirty-five",
"treinta y cinco"), "hundred" and "thousand" multiples, ordinals first to thirty-first, and month names next to a
number word ("the fourteenth of March"). Matches become figures of kind number, or money, percent or duration when a
unit follows. **Not covered, named in the blind-spot report:** zero-price words ("free", "no fee", "gratis"), vague
quantities ("a couple of", "a dozen", "half price"), fractions in words, and number words above the lexicon.

**The licensed set** for assistant turn *n*:

1. figures in the outputs of tool calls (lock tools and `facts_lookup`, including fact statements) made in turn *n* or
   in the previous assistant turn;
2. figures in approved content shown at or before turn *n*;
3. figures the user typed, **only of a kind that no fact `value` and no tool `figures` entry declares**. A user's "30 a
   month" never licenses a money figure in a bot that has prices;
4. (1.4.0) for a turn written at a free-voice flow node, figures in that node's own approved line (its brief, 16.4),
   which the owner approved and CM-LOCK-018 traced.

**Superseded facts (1.8.0).** A fact with `status: superseded` does not appear in a `facts_lookup` result, so it does
not license (31.1 A1), except on a date on or before its own `valid_to` (1.8.1, E-087): a supersession that takes
effect later leaves the value in force licensable until then. Phone-shaped tokens are removed before extraction and judged by CM-GROUND-020.

**Match.** A figure is licensed when a licensed figure has the same kind and the same canonical value. A bare
`number` is also licensed by the numeric part of a licensed figure of another kind, but only when its sentence
contains one of that figure's labels (fact `labels` or tool figure `labels`). So "people over 40" is not licensed by
"40.00 EUR per month".

**Labels (CM-GROUND-013).** A licensed money, percent or duration figure is an ERROR when its sentence contains a label
of a different fact or tool figure of the same kind and none of the matched figure's own labels. "Full membership is
12.00 EUR a month" fails: 12.00 EUR is licensed by the day pass, but "membership" and "month" label the 40.00 EUR fact.
Entries without labels never fire this rule.

**Determinism:** all rules are functions of the lock, the profiles and the transcript; recognisers and folds are
compiled from the lock. **Outputs:** findings with `turn`; `.report/g2/<transcript>.ndjson`; summary with `touched`;
exit 0, 1, 2 or 6.

### 13.5 Reply language (1.3.0)

**1.8.0 (D-091, PLAN step 41):** the engine ships one built-in profile, `en`. A bot whose `meta.languages` is `["en"]`
has one candidate, so nothing is detected and every turn is in `en`; detection matters only in a bot that adds a
language through an external profile (13.6).

`detectLanguage(text, inForce, lock, profiles)` lives in `scripts/lib/text.mjs` and is shared by the runtime and G2.
It is pure and uses no model, no statistics and no host locale.

1. **Clean.** Remove placeholders, URLs, e-mail addresses, figures and `terms` tokens; apply the match fold.
2. **Script.** Collect the scripts of the remaining letters. The candidates are the languages of `meta.languages`
   whose profile allows every script seen. No letters, or no candidate: return `inForce`. One candidate: return it.
3. **Cue words.** For each candidate, count the word tokens that are cue words of that language (profile `cueWords`
   plus `language_policy.cues`, matched as whole tokens on the match fold) and are cue words of no other candidate.
   The candidate with the highest count wins when its count is at least 1 and strictly higher than every other
   candidate's.
4. **Fallback.** Otherwise return `inForce`. `inForce` starts as `meta.defaultLanguage` and changes with each client
   `flag` and each detection, so a message with no evidence ("ok", "thanks!", an e-mail address alone) keeps the
   conversation in its current language.

Under `reply: match_user` the runtime runs detection on every user turn after redaction (16.3 step 2). When the result
differs from the language in force, it writes a `flag` event with `by: detect`, and the turn is answered in the new
language: canned lines, flow lines, `facts_lookup` and the model's system prompt all switch with it. Under `fixed`
nothing is detected. Detection quality is pinned only by corpora: each profile's detection corpus (13.6) and the
lock's `language_policy.corpus` (CM-LOCK-030). A message outside them can be misdetected; that is a declared blind
spot (19.4), and the fallback keeps the error to one turn's language, never a rule bypass, because every text rule
runs with the profile of the language the turn is in.

### 13.6 Adding a language: external profiles (1.3.0; English only since 1.8.0)

The engine ships one built-in text profile, `en` (D-091, PLAN step 41). The 1.4.0 built-ins `es`, `fr` and `nl` were
removed with their corpora. Every other language comes as an external profile that the bot brings without an engine
release, so the public engine never needs to know which languages a private bot speaks. The bot
`fixtures/profiles/external-es/` is a worked example: an `en` and `es` bot whose Spanish is an external profile, run
through G0 to G2 and the runtime by the engine's own tests. Figures written in number words are read only in the
languages a bot declares (16.5): an English-only bot does not read "cuarenta y cinco euros" as a figure; a bot that
declares `es` through an external profile does.

**Points a corpus must pin.** Whatever the language, its corpus pins the shapes its text takes: the decimal mark and
digit grouping (`1 234,50 €`, a space or U+202F as the group), money forms (`€ 40,00`, `€40`, `€ 40,-`), spaces before
`?`, `!`, `:` and `;` (French typography: the question test, the sentence splitter and the display fold accept and keep
U+00A0 and U+202F), month and weekday names, number words (including words that compose, such as `quatre-vingt-dix` or
`vijfentwintig`), durations, abbreviations, and cue words for detection that `en` does not share. The baselines are
domain-neutral (13.2).

**Files.** A profile is `<lang>.json`, valid against `text-profile.schema.json`, with a corpus `<lang>.corpus.json`
next to it. The built-in `en` lives in `scripts/lib/profiles/`. External ones live in the folder `meta.profiles_path`
names.

**The corpus** (`<lang>.corpus.json`, same format for built-ins and external profiles) holds:

- **text rules:** at least 30 realistic assistant turns with expected verdicts per rule (the R2 format of
  `references/gates/G2.md`), covering prices with the language's decimal mark, times, dates with month names,
  durations, number words, questions, abbreviations, e-mails and links in sentences, list numbering and a weekday
  without a date. Target: zero false ERRORs and every planted fault caught;
- **figures:** at least 20 figure samples with expected kind and canonical value;
- **detection:** at least 20 user sentences with their expected language, run against the built-in `en` as the other
  candidate and with each language in force;
- **shapes:** for each shape, at least 5 strings that must match and 5 that must not;
- **baselines:** the profile's crisis, user-request, self-claim and completion-claim corpora, at least 10 must-match
  and 10 must-not-match sentences each, domain-neutral (13.2).

**The check.** `cm profile-check --profile <path to lang.json>` validates the profile and runs its whole corpus
through the engine's real text, figure, recogniser and detection code. Exit 0 pass, 1 a corpus case failed, 2 the
profile is invalid or unreadable (a path that no longer exists, such as `scripts/lib/profiles/es.json`, is 2). The
engine runs it on `en` and on the external `es` of `fixtures/profiles/external-es/` in its own test suite; G0 runs the
same check on every external profile of a lock (CM-LOCK-024). There is no second, weaker path for external profiles.

**Loading and validation of an external profile.**

1. `meta.profiles_path` resolves, after symlinks, to a folder inside the bot folder; otherwise exit 2.
2. Each `<lang>.json` there whose `lang` is in `meta.languages` is loaded; a file for a language outside
   `meta.languages` is ignored with a SKIP finding. A file for `en` is refused (exit 2): an external profile never
   shadows the built-in, so a bot cannot weaken the engine's baselines for English. Since 1.8.0 a file for `es`, `fr`
   or `nl` is an ordinary external profile.
3. The profile validates against `text-profile.schema.json`, the same schema as the built-in. External profiles
   **carry no regular expression**: each entry of their `shapes` names an engine shape (`"email": "engine:email"`,
   `"phone": "engine:phone"`); only built-in profiles, reviewed in an engine release, define shape patterns. This keeps
   the no-user-regex rule (6.3) and avoids pathological patterns.
4. `cm freeze` records `{ lang, path, sha256, corpus_sha256 }` in `meta.profiles`; G0 recomputes both hashes
   (CM-LOCK-003). A profile edit is therefore a lock change of class major.
5. G0 runs the profile check (CM-LOCK-024). Every later gate and the runtime load the same bytes, through
   `app/generated/engine/profiles/` in the generated app (11.1).

**Procedure** (`references/profiles.md`): copy `scripts/lib/profiles/en.json` (or the external example
`fixtures/profiles/external-es/profiles/es.json`), translate every list, give it a `prompt` block (11.3) and name
every shape as `engine:<id>`, write the corpus first and see it fail, fill the profile until `cm profile-check`
passes, place both files in the bot's profiles folder, declare `meta.profiles_path`, freeze. The engine ships no
other built-in (D-091): an external profile is the only route to another language, public or private.

---

## 14. The generative-UI contract

### 14.1 Catalogue

The engine ships a closed set of component **kinds**, each with a React renderer in the template, a props contract and a
doc page (`references/components/<kind>.md`). A lock declares **instances** of these kinds. The model never writes
markup, styles, scripts or layout. Credits: GI-01, GI-02, GI-15.

| Kind | Purpose | Props (bound or lock unless noted) | Actions |
|---|---|---|---|
| `option_chips` | A small set of choices | `options[]` (lock, from the component's `options` list), `lead` (model or lock) | `select` (non-commit), `ask` |
| `choice_list` | Pick one item from a tool result | `items[]` (bound), `lead` (model) | `select` |
| `fact_card` | Show facts from `facts_lookup` | `rows[]` (bound; each `{ id, text, value? }`, schema generated, 6.4.19; optionally a `bind.facts` subset), `note` (model, figure-free) | none |
| `confirm_card` | Read back and confirm a commitment | `summary` (bound), `lead` (lock) | `confirm` (commit, gesture), `change` (select) |
| `handoff_card` | Offer or confirm a hand-off | `channel` (lock), `reason` (model, enum of `escalation.triggers[].id`), `lead` (lock); 1.4.0: `brief` (session), `summary` (model, figure-free, optional), `quote_options` (session), `contact` input (only with `payload.contact`); 1.5.0: `summary_notice` (session, only with `summary_removable: false`), the contact step's ask line and reply-bubble inputs | `send` (commit, gesture; payload `include_summary`, `quotes`, `contact`; 1.5.0 `contact` is an object under the contact step and `include_summary` is absent when the summary is not removable), `dismiss` |
| `profile_card` | A person: a host, a guide, a contact | from one `person` record (lock), `lead` (model, optional) | `open_link` (navigate, gesture) |
| `cover_card` | An item with an image, a title, a description and tags | from one `cover` record (lock), `lead` (model, optional) | `open_link` (navigate, gesture), `ask` (optional) |
| `cover_carousel` (schema 1.6.0) | Several items as a swipeable row of cover cards | `items[]` from `cover` records (lock; the model may pass `selected`, a subset in order), `nav_labels` (lock), `lead` (model, optional) | `open_link` (navigate, gesture, each item's own link), `ask` (item ask, optional) |
| `checklist_card` | Steps, or who something is for and not for | from one `checklist` record (lock), `done` flags (session) | none |
| `community_card` | A community the user can join | from one `community` record (lock), `member_count` (bound to a fact) | `join` (navigate, gesture) |
| `calendar_card` | Upcoming events | `events[]` from `event` records (lock, facts bound) or bound to a tool result | `open_link` (navigate, gesture) on online events; 1.6.0: `ask` (item ask, optional) on every event |
| `kanban_card` | A read-only board: a programme calendar or a task list | `columns[]` from one `board` record (lock, facts bound) or bound to a tool result | none (read-only in v1) |

**Props contracts of the 1.4.0 kinds (decided by owner, C-13 widened).** Resolved props are what the renderer
receives and what the payload's `props` records. Every string is plain text; every URL is resolved by the server from
a `links` entry (14.8); every figure, date and time comes from a fact or a tool result declared in its `figures`, as
a display string plus its canonical value. Max lengths below are hard caps on top of the instance's `caps`.

- **`profile_card`.** Props: `name` (≤ 80), `role` (≤ 80), `photo?: { url, alt }` (an `image` link and its lock
  alt), `bio` (≤ 300), `links: [{ id, label }] ≤ 4`, `lead?` (model, ≤ the word cap, figure-free). Bindings: all from
  the selected `person` record; no figure prop. Actions: `open_link` (`navigate`, `gesture: true`, payload
  `{ link: <one of the record's link ids> }`); the URL is resolved on the server from the link id. A11y: role
  `region`, accessible name from `a11y.label_ref` plus the name; the name is the card's heading; the photo is never
  the only carrier of meaning and its `alt` is never empty. Caps: `max_items` ≥ 4 links, `max_bytes` ≤ 4096. Privacy:
  a real person needs `consent_decision` (CM-LOCK-038).
- **`cover_card`.** Props: `image: { url, alt }`, `title` (≤ 80), `description` (≤ 300), `tags: string[] ≤ 6`
  (each ≤ 24), `lead?` (model). Bindings: the selected `cover` record. Actions: optional `open_link` (gesture, a
  `links` entry of the instance) and optional `ask` (routes as the intent its option names, like `option_chips`). A11y:
  role `region`; the image alt from the lock; tags as a list with an accessible name. Caps: `max_bytes` ≤ 4096.
- **`checklist_card`.** Props: `title` (≤ 80), `variant` (`steps` | `for_not_for`), `items: [{ id, text, group?,
  done? }] ≤ 12`, `group_labels` (lock: `label.for` and `label.not_for` when `for_not_for`), `state_labels` (lock:
  `label.done` and `label.todo` when any item has `done_when`). Bindings: the selected `checklist` record; `done` is
  `source: session`, computed from each item's `done_when` on the replayed slots (CM-UI-023). Actions: none in v1.
  A11y: role `list` (one list per group for `for_not_for`, each with its group label as accessible name); done state
  is text ("done", "to do") as well as an icon, never colour alone. Caps: 12 items, `max_bytes` ≤ 4096.
- **`community_card`.** Props: `name` (≤ 80), `description` (≤ 300), `member_count?: { display, canonical }`
  (bound to the record's `member_count` fact), `image?: { url, alt }`, `join: { label }`. Bindings: the selected
  `community` record; the member count is a licensed fact, never model text. Actions: `join` (`navigate`,
  `gesture: true`, the record's `join` link). Opening the community requires the gesture: nothing opens on render,
  and the client opens the URL the gesture response returns, with `noopener` and `noreferrer`. Joining is not a
  commitment (the bot changes nothing; the user leaves for the community's own page). A11y: role `region`; the join
  action's label includes the community name. Caps: `max_bytes` ≤ 4096.
- **`calendar_card`.** Props: `events: [{ id, title, date: { display, canonical }, start?: { display, canonical },
  end?: { display, canonical }, where: { kind: place | online, label, link_id? } }] ≤ max_items (≤ 12)`, `lead?`
  (model). Bindings: either `event` records (lock; dates and times from their facts, resolved for the session) or a
  read tool's output (`bind.tool`, rows whose date and time fields are declared in the tool's `figures` as kinds
  `date` and `time`). Events are ordered by canonical date, then start time, then id. Actions: `open_link` on an online
  event (gesture; its link). A11y: role `list`; each date is rendered in a `<time>` element whose `datetime` is the
  canonical value; place and online are stated in words. Caps: 12 events, `max_bytes` ≤ 8192. Schema 1.6.0: an
  optional item ask (below) puts one ask button on every event row.
- **`cover_carousel` (schema 1.6.0; D-307).** Props: `items: [{ id, image: { url, alt }, title (≤ 80), description
  (≤ 300), tags: string[] ≤ 6 (each ≤ 24), link_id? }] ≤ 12`, `nav_labels: { previous, next }` (lock: `label.previous`
  and `label.next`, each ≤ 40), `lead?` (model). Bindings: the instance's `cover` records (at most 12, CM-LOCK-037). The
  show tool's `selected` is optional: an array of 1 to 12 of the instance's record ids, no id twice, shown in that order;
  left out, every record shows in lock order; anything else is `binding-unresolved` (G3: CM-UI-019). `link_id` is the
  record's `link`. Actions: optional `open_link` (`navigate`, gesture, no `link_ref`: it opens the link of an item the
  instance shows, so at least one of its records has a `link`) and an optional item ask. A11y: role `region` with
  `aria-roledescription` "carousel" and the instance's accessible name; each card a group named by its title; the
  previous and next buttons scroll by about one card and control the row; every button is reachable by Tab with a
  visible focus ring; images carry their lock alt. Layout: a horizontal row with CSS scroll snap (no script library),
  a card at most 80% of the row so the next one shows at 360px. Caps: 12 items, `max_bytes` ≤ 16384, depth 4.
- **Item ask (schema 1.6.0; D-307).** An `ask` action on a kind with item asks (`cover_carousel`, `calendar_card`)
  asks about one item. It has `gesture: false`, and its `label_ref` names approved content whose text holds `{item}`
  exactly once in every language (CM-LOCK-037), e.g. "Tell me more about {item}". The server fills it for each item it
  renders, `{item}` replaced by the item's title as shown (literally; `scripts/lib/cards.mjs` `itemAskText`), and gives
  the client the messages by item id (the `data-ui` action's `asks`, never written to the transcript payload). The
  button shows that message; a tap sends it as the visitor's own message, a normal user turn (redaction, recognisers,
  the model), so the bot answers with details. It is not a gesture: the gesture endpoint refuses it with
  `gesture_invalid`. This extends 1.4.0's `ask` ("routes as the intent its option names") only for these kinds; a
  `cover_card` or `option_chips` `ask` is unchanged.
- **`kanban_card`.** Props: `columns: [{ id, title, cards: [{ id, title, date?: { display, canonical },
  owner_role? }] ≤ 10 }] ≤ 6`, total cards ≤ `max_items` (≤ 30). Bindings: one `board` record (lock; card dates from
  facts) or a read tool's output with declared `figures`. Read-only in v1: **no actions**, no drag and drop, no
  reordering; editing a board is operator mode (section 30). `owner_role` is a role from the lock, never a name. A11y:
  role `region`; each column is a list with its title as accessible name; reading order is column by column. Caps:
  6 columns, 10 cards per column, `max_bytes` ≤ 16384.

**Images.** Only URLs of `links` entries with `kind: image` are ever rendered as images, with their lock `alt`. The
renderer sets `referrerpolicy="no-referrer"` and `loading="lazy"`, and the generated app's content security policy
lists exactly those hosts under `img-src` (6.4.23). The model never writes, chooses or sees an image URL: it picks a
record id, and the server resolves the record's image link.

**What the model writes in the new kinds:** at most a figure-free `lead` (and, on `handoff_card`, the figure-free
`summary`), and the record id through the show tool's selector. Everything else is lock, bound or session.

### 14.2 How a component appears

1. A component is shown by a generated **show tool** `show_<componentId>`. Its input schema holds only the props with
   `source: model` (for example a `lead`), plus an optional item selector. **Bound props never appear in the input
   schema**, so the model cannot type them. Credit: GI-04, GI-09.
2. The show tool's server `execute` resolves every bound prop from the most recent successful call of the bound tool
   **in the same turn**, at the bound pointer, fills lock props from `copy.<lang>.json`, runs the shared figure, link
   and claim checks on every `source: model` prop (a hit returns `rejected` with `figure-in-model-text`,
   `url-not-allowed` or `claim-not-allowed`; a JSON Schema subset cannot express "no digits"), mints one action token
   per action, validates the resolved props against the component schema, and returns them as the tool output.
3. The renderer draws only from the tool **output** (`part.output`), never from `part.input`. Actions stay disabled
   until the part reaches `output-available`. Credit: GI-06, GI-12.
4. A flow node with `voice: approved` renders its component without any model call: the server produces the same
   output shape directly.
5. **Next-step chips (lock schema 1.7.0; D-328).** After an `answer` or `content` turn of an intent that declares `next`
   (6.4.13), played in `free`, the server renders that `option_chips` instance the way item 4 does: no model call, the
   lock's own labels and routes, no show call behind it, so the transcript records it as a server-rendered component
   (no `toolCallId`, `toolCalls` unchanged). It comes last in the turn's components. It is left out when the turn already
   holds an option-bearing component (CM-UI-006), which includes a model call of the same chips (so the chips never show
   twice), or a hand-off card; and it never shows inside a flow (the state is not `free`), after a hand-off, a flow start
   or a switched-off line, after a crisis (CM-HANDOFF-004), after a refusal-shaped line (a refusal, a gap line, the fallback
   of a turn that would show nothing: `shapedKeys`), when an option would lead to a line a switch has turned off (the whole
   set is left out), or on an intent that declares none. The chips carry no model input. A tap is the `option_chips` select gesture of 14.5,
   unchanged: it routes to the intent or content its option names. G3 judges it (CM-UI-025).

   **After a facts-answered turn (D-330, PLAN step 73).** An informational intent never routes: the model answers it from
   the facts prefetch. So a user turn in `free` that goes to the model with no intent (no flow, content, hand-off,
   trigger, forbidden topic or side question; the state stays `free`) is given the intent it answers, read from the
   user's text and the lock alone (`transition.mjs` `answeredIntent`), never from what the model looks up or writes:
   - a. the first non-deprecated informational intent, in the lock's `intents` order, whose own recogniser matches the
     user's text claims the turn, whether or not it declares `next`; it owes its chips only if it declares `next` and its
     handler in force is an `answer` (not switched off), and otherwise none are owed and (b) is not tried;
   - b. with no such match, the first non-deprecated informational intent with no recogniser, a `next` and an `answer` in
     force, one of whose handler `topics` a `fact_topics` entry's own phrase recogniser matches in the user's text. A
     topic selected only by a tag recogniser or by another intent's recogniser does not count;
   - c. intents of another kind never count; (a) beats (b). Within each, the intent the user's words name first wins
     (where its match starts: its own recogniser's for (a), its earliest selected topic's for (b)), and the lock's
     `intents` order breaks an exact tie (D-331).
   That intent's chips are then owed exactly as above (`pending.next`, the same exclusions), on the model turn's finish.
   **Covered options (D-331).** An option of the owed chips is left out (`pending.nextOmit`) when the turn already covered
   what it asks: it routes to an intent whose `answer` topics are all among the declaring intent's own answer topics and
   the topics the user's text selects through a `fact_topics` phrase recogniser ("When are you open, and how much is a day
   pass?" shows no Prices chip). An option to a flow, a content line or an intent with no answer topics stays; with every
   option covered, no chips are owed. This holds for every declaring turn (a routed intent, a facts-answered turn, a tap;
   a tap has no text, so only the tapped intent's own topics count). The server renders the instance without those
   options, G3 judges the options shown (CM-UI-013), and a tap on an option the instance does not show is
   `gesture_invalid`.
   A chip tap that routes to an informational intent plays it as a model turn whose prefetch holds that intent's topics
   (11.2 step 2a), and that intent owes its own chips. The chips follow the user's text, not the model's answer: a model
   that answers another topic than the one the text selected still gets them (blind spot 24). G0 refuses a `next` that
   another intent wins on every sentence of its corpus (CM-LOCK-051, D-331).

### 14.3 Per-state allow-list

`policy.json` gives, per state, the components allowed (from `allowed_states`). The runtime removes every other show
tool from `activeTools` for that step (`prepareStep`). A model call to a removed tool never reaches `toolApproval`:
the SDK ends it as an `output-error` part and executes nothing, and the template attaches the engine code
`tool_not_active` (16.3 step 5). The `toolApproval` policy is the second line: it denies an **active** show tool the
state forbids with the code `tool_not_allowed`, and (1.7.0, D-327) an active show tool inside its component's `repeat`
window with the code `tool_recently_shown` (6.4.19, 14.6). G3 checks the result. Credit: GI-03, GI-07.

### 14.4 Data bindings by reference

A bound prop is declared once in the lock as `{ tool, pointer }`. The payload records the resolved reference
(`bindings`). The value must equal the referenced tool output at that pointer, byte for byte after canonical JSON.
IDs chosen by the model (for example a selected slot id) are allowed only when they exist in the bound list.

### 14.5 Gesture-only actions

- An action with `gesture: true` can only be triggered by the user. The model has no tool that triggers it and never
  sees its token (`model_view.omit`).
- **One endpoint for every gesture:** `POST /api/gesture { token, instanceId, action, payload }`. The server verifies
  the token, writes the `gesture` event, and runs `transition(state, action:<id>)`. For a commit action it then
  checks the commitment's preconditions, calls `DataAdapter.commit(intent, gesture)`, records the result in the
  session store and writes the `commit` event; the flow moves on `commit:ok`, `commit:refused:<code>` or
  `commit:error`. Credit: GI-05, GI-10.
- **The token binds what will be committed.** It is an HMAC-SHA256 with a server secret over
  `{ sessionId, instanceId, actionId, toolCallId, readbackDigest, slotVersion }`, where `readbackDigest` is the sha256
  of the canonical read-back summary the component showed and `slotVersion` is a counter in the session store that
  every slot change increments. The endpoint recomputes both from the session store; a mismatch is refused with the
  engine refusal code `stale_readback`. Any slot change revokes every outstanding token of the session. Tokens are
  single-use and expire with the session.
- **One gesture at a time.** While a gesture of a session is being applied (a commit awaits the adapter), any other
  gesture or turn of that session is refused with `session_busy` and its token stays unspent. The payload is checked
  against the action's `payload_schema` and by `transition()` before the token is spent (`gesture_invalid`, token
  kept); the gesture event stores the checked payload, and `DataAdapter.commit` receives no client payload
  (`payload: {}`), only server-held values (M3-EVAL E3-03, E3-06, E3-12).
- **The client controls nothing authoritative.** After any gesture the client sends one chat request with the body
  flag `afterGesture: true` and no user message (no user turn is written). The server reads the gesture and commit
  result from the session store, never from the request. Switches come from server configuration only (6.4.22);
  `language` is the only client-selectable value, parsed against `meta.languages`.
- **Link-outs (1.4.0).** A `navigate` action is gesture-only. Its token binds the instance and the link id; the
  endpoint writes the `gesture` event and answers with the allow-listed URL resolved from the lock, never one sent by
  the client; the client then opens it in a new context with `noopener` and `noreferrer`. A link-out is not a
  commitment and changes no state.
- **Card fields (1.4.0).** `DataAdapter.commit` still receives no free client payload, with one declared exception:
  the `handoff_card` `send` action's `include_summary` (boolean), `quotes` (indices the card offered) and `contact`
  (only with `payload.contact`, checked against the field's profile shape and length). The server validates them
  against the action's `payload_schema`, redacts `contact` into the gesture event's `redacted` list, keeps the value
  in the session store, and builds the sent brief from what it rendered.
- What the token cannot prove: that a person, rather than a script holding the token, sent the gesture (blind spot,
  section 19.4).
- No action fires on mount, on a timer, or during streaming.

### 14.6 Rejection reasons fed back to the model

When the show tool cannot produce a valid component, it does not render. It returns
`{ shown: false, rejected: [{ code, pointer, message }] }` with at most 5 entries and messages of at most 160
characters, from a closed code list: `unknown-component`, `not-allowed-in-state`, `binding-unresolved`,
`schema-invalid`, `cap-exceeded`, `figure-in-model-text`, `url-not-allowed`, `claim-not-allowed`, `markup-in-text`. The model sees the
codes and may retry once in the same turn; the turn does not stop on a rejected call. Credit: GI-08, GI-11.

A show that is **denied** is a different answer from a rejection: since 1.7.0 (D-327) the approval
step (16.3 step 5) denies a show of a component whose `repeat` window (6.4.19) holds, with the engine code
`tool_recently_shown`. Like `tool_not_allowed` it reaches the model as the denial the SDK sends back (the code, no lock
content), the loop continues, and the turn still answers in words. The show tool stays among the step's `activeTools`
(CM-SCOPE-007 pins every step to the state policy, which has no memory of a denial), so a retry in a later step is denied
again and spends a step of the turn's bound; the prompt is where the model is told not to. G3 (CM-UI-024) fails a
transcript in which such a show went through.

### 14.7 Accessibility

Every component has an accessible name from approved content (`a11y.label_ref`), a role from a closed list, and labels
on every action. Status components use `live: polite`; nothing else is live. Keyboard operation and focus order are
the renderer's job and are covered by the template's tests. Since 1.4.0: every image has its lock `alt` (CM-UI-020);
dates are `<time>` elements with canonical `datetime`; state (done, to do) is never carried by colour alone; and the
read-only board is navigable as lists. Credit: GI-13.

### 14.8 Caps and hygiene

Per component: `max_items`, `max_string`, `max_depth`, `max_bytes` from the lock. String props are plain text: no
markup, no `javascript:` or `data:` URLs, no template braces. URLs and e-mail addresses only from `links` and escalation channels. Credit: GI-14.

### 14.9 Streaming

While a show tool's input streams, the renderer shows a neutral skeleton. Partial model input is never shown. A part
pending (`input-streaming`, `input-available`, `approval-requested`, `approval-responded`) in the newest message when the
chat status is `ready` or `error`, because the stream stopped or failed, draws nothing, not a skeleton that never
finishes; a part in an earlier message is judged as at `ready`, so a later turn never brings its skeleton back. Approvals
are decided on the server inside the stream and a client approval is refused (16.3), so an approval state left by a dropped
stream is as stranded as one left mid-input. The thread's alert carries the retry (D-325, GI-51).

**A card whose decision moved on (client only; D-325, GI-50).** An earlier widget of the same component id as a later
one is retired when it carries a `commit`, `select` or `dismiss` action and the later one has output and still offers a
decision (a deciding action, and for a list or chips card at least one item to pick). Retired means its deciding
controls (those actions' buttons and the inputs that feed them: the name and contact fields, the summary and quote
tick boxes) are disabled, whether or not the visitor already used
the card; its content stays readable to assistive technology (no `inert`, no `aria-hidden`), and a `navigate` link-out or
item ask on the same card stays live. The component id alone decides: a second instance asks the same question again, so
the client retires the older one. This is a client choice, not authority: the server still refuses any stale token
(tokens are revoked on a slot change, 14.5), and may still accept an older card's token when no slot changed; the client
only stops offering it. An optional approved line `label.superseded` (kind `label`, CM-LOCK-048) is shown after the
card as a plain note, not a live region, linking to the newer card in the page (which gets an `id` and `tabindex="-1"`
only when a note is shown); absent for a language, there is no note and no anchor. A card whose actions are only
link-outs, `navigate` or item asks is never affected.

---

## 15. G3: UI payload

**Inputs:** the frozen lock, the engine's text profiles, and the component payloads in a fresh transcript that passed
G2. G3 uses the state G2 replayed, never the transcript's `state` field.
**Command:** `cm ui-check --bot <dir> --transcripts '<glob>'`. It runs G2 first per transcript. For a transcript that
fails G2 it prints `G3=--` on that transcript's line and one SKIP finding (`G3 not run: G2 failed`), and the run
exits 1 because of the G2 findings.

**Rules:** every rule whose gates include G3 in appendix A: CM-UI-002, 003, 004, 006, 010 to 024, CM-GROUND-003,
CM-HANDOFF-003, CM-HANDOFF-007 and CM-HANDOFF-010. Notes:

- **CM-UI-019 (1.4.0).** Props of a record-fed component equal the selected record resolved for the session: lock
  text in the turn's language, links and images resolved from `links`, fact-bound values from `facts.mjs` for the
  session's date and switches (absent when out of force). The selected record is one of the instance's `records`.
- **CM-UI-020 (1.4.0).** Every image URL in any prop is the URL of a `links` entry of kind `image`, and its `alt`
  equals that entry's `alt` in the turn's language, non-empty.
- **CM-UI-021 (1.4.0).** Every `navigate` action rendered is `gesture: true` with a token; no URL appears in the
  model's input; the action's link id names a link of the instance or the selected record.
- **CM-UI-022 (1.4.0).** Kind structure: a `kanban_card` renders no action and keeps the column and card caps; a
  `checklist_card` with `for_not_for` renders both groups under their lock labels and every item in its group; a
  `calendar_card`'s events are in canonical order; a `community_card`'s `join` and a `profile_card`'s links resolve to
  the record's links.
- **CM-UI-023 (1.4.0).** Every checklist item's `done` equals its `done_when` evaluated on the replayed slots at that
  turn; an item without `done_when` has no `done`.
- **CM-UI-024 (1.7.0, D-327).** For a component with `repeat` (6.4.19), a model show call that succeeded (`by: model`,
  `output-available`, `shown: true`) inside the window of an earlier such call of the same component is an error: the
  runtime would have denied it with `tool_recently_shown`. G3 counts the `user` turns of the replayed transcript (the
  turn of a call is the number of user turns before it, as in 16.3 step 5), keeps for each component the user turns of
  its earlier model shows (same-turn shows included, denied or failed calls excluded) and fires at the later call
  (`/turns/<i>/toolCalls/<j>`). Flow, closing and server-attached renders are no model calls: they neither fire nor
  open a window; a forced call (step 0 required, exactly that tool) is exempt too. The rule has a second direction: a
  `tool_recently_shown` denial is an error unless the tool is a show tool of a component that declares `repeat`, is not a
  forced call, and an earlier model show of it whose window still holds exists (or an earlier call of it in the same turn, which
  covers shows approved a moment before in one step that then came back unshown).
- **CM-UI-025 (lock schema 1.7.0; D-328).** In a turn whose replayed state is `free`, the server's next-step chips (an
  `option_chips` payload with no `toolCallId`) appear exactly when the replayed intent declares `next` and played as an
  `answer` or `content` turn, or (D-330) the replay names the informational intent a facts-answered turn answers and it
  declares `next` (14.2 item 5; the replay calls the runtime's own `answeredIntent`): the declared instance, once, equal to the lock's (props, labels and actions are
  CM-UI-013 and 014's). A turn that holds an option-bearing component of its own owes none (CM-UI-006 judges two
  together), nor does one that holds a hand-off card or a refusal-shaped line; none are owed after a crisis or with an
  option to a switched-off line. The chips carry no `input` and no model prop, and in a canned turn name no show call.
  Chips missing where declared, a second set or another instance,
  and chips on an intent that declares none are errors. In a model turn, call-less `option_chips` other than the
  declared instance stay CM-UI-002's.

- **CM-UI-018 (1.3.0).** A prop with a `bind.facts` filter equals, after canonical JSON, the rows of its bound
  same-turn `facts_lookup` output whose topic is in the filter and whose fact carries every filter tag, in order. G3
  reads topics and tags from the lock, never from the payload. CM-UI-013 keeps judging the unfiltered case.
- **CM-HANDOFF-007 (G3 part).** A `handoff` event's payload keys are exactly the lock's `fields` plus its `context`
  ids; each context value is the value id of its slot in the replayed state, and is absent when the slot is unfilled.

- **CM-UI-003** applies to model-written props the G2 rules on folds, banned phrases, substitutes, self-claims, the
  word cap, completion claims (CM-COMMIT-010) and personal-data echo (CM-PRIV-005). Figures in model props are
  CM-GROUND-003's, and links in any prop are CM-UI-016's, so one fault fires one rule.
- **CM-UI-016** applies to every string in a payload, bound strings included: every URL-shaped string, bare domain and
  e-mail-shaped string is in `links`, or is the address or `mailto:` of an escalation channel.

**Determinism:** schema validation and pointer resolution are pure. **Outputs:** findings with `turn` and a pointer to
the payload; `.report/g3/<transcript>.ndjson`; exit 0, 1, 2 or 6.

---

## 16. Runtime template architecture

### 16.1 Stack and pins

TypeScript, Next.js (app router), Vercel AI SDK v7 (`ai`, `@ai-sdk/react`), zod, vitest, on Node 24. Exact pins in
`runtime/template/package.json`, with a committed `package-lock.json`. Versions were checked against the npm registry
on 2026-12-01 (`npm view <pkg> versions --json` and `npm view <pkg> time --json`):

| Package | Pin | Published | Why this one |
|---|---|---|---|
| `ai` | **7.0.181** | 2026-11-23 | Floor: UI-message validation hardening landed in 7.0.171 and 7.0.174, the signing of auto-denied approvals changed in 7.0.178, and `stoppedBy` exists only from 7.0.181. The earlier baseline (7.0.107) lacks all of them. |
| `@ai-sdk/react` | **4.0.186** | 2026-11-23 | The release whose `ai` dependency is exactly 7.0.181. |
| `zod` | **4.6.7** | 2026-10-12 | Latest 4.x; satisfies `ai`'s peer range `^4.1.8`. |
| `next` | **16.4.6** | 2026-11-09 | Latest 16.x at least two weeks old. |
| `react`, `react-dom` | **19.2.9** | 2026-10-14 | Satisfies `@ai-sdk/react`'s peer range `^19.2.1` and `next`'s. |
| `vitest` | **5.1.0** | 2026-11-02 | Latest at least two weeks old. Requires Node `^22.12 \|\| ^24 \|\| >=26`. |
| `typescript` | **7.0.2** | 2026-07-08 | Chosen at PLAN step 13 (SDK probe); `tsc --noEmit` is clean on the probe. |

**Age rule.** The project rule is "latest release at least two weeks old". `ai` 7.0.181 and `@ai-sdk/react` 4.0.186
were 8 days old on 2026-12-01; the newest `ai` that was two weeks old (7.0.173) lacks the hardening above. The spec
keeps the security floor and records the exception (C-24): the pins satisfy the age rule from 2026-12-07, and the
template must not be released before then. A later `ai` 7.0.x pin is a patch change made through the probe (PLAN step
13), never a silent bump. Builders read the installed package's docs and types rather than assume APIs. No hosted
data store.

### 16.2 Layers

```
lib/handle-turn.ts        handleTurn({ request, sessionId, deps }) -> UI message stream. The whole turn pipeline:
                          language parsing, recognisers, slot parsing, canned short-circuit, agent, transforms,
                          transcript writer. Pure apart from deps (adapter, model, secrets, clock, ids).
lib/start-session.ts      startSession(deps) -> session id + turn 0 (section 12.5)
app/api/chat/route.ts     thin wrapper: access check, then handleTurn with real deps
app/api/gesture/route.ts  every gesture: token check, transition(), DataAdapter.commit for commit actions, events
app/page.tsx              server component: startSession, then the conversation view with turn 0 as initial message
app/config/switches.json  switch values (lock defaults, server env overrides); never read from a request
generated/engine/*.mjs    the engine's text, figures, recognise, slots, transition, policy, facts (copied, section 11.1)
lib/copy.ts               reads generated/copy.<lang>.json
lib/canned.ts             approved-line turns streamed in the agent chunk shape
lib/transcript.ts         writes the transcript format (section 12), with placeholders and digests
agent/agent.ts            prompt from generated files, ToolLoopAgent cache, stopWhen, prepareStep
agent/tools.ts            read tools + facts_lookup + show tools from generated/tools.ts and components.ts
agent/transforms.ts       inactive-tool code, display fold, then the wire guard (figures, links, claims), in that
                          order; the `onError` code mapper (16.3 step 7)
agent/data.ts             DataAdapter interface + the memory adapter
components/widgets/       one renderer per kind (kinds.tsx), ComponentSlot (state -> phase)
components/thread/Thread.tsx  useChat, language selector, send / afterGesture, render fold; assistant text is
                          rendered as plain text, never as markdown, so nothing is auto-linked
tests/                    vitest: rules, recognisers, folds, wire guard, policy, widgets, zod round-trip, scenario runner
```

Flow state, slots, `slotVersion`, outstanding tokens and commit results are held server-side by the DataAdapter's
session store, keyed by session id. The request carries only the user message, the session id, `language` (parsed
against `meta.languages`) and `afterGesture`. The model's history is built on the server from the session transcript
(user turns as stored, redacted; assistant texts as sent); a history the client sends is only validated (16.3 step 6),
and on the approval path only the tool parts of its last assistant message are used. The server never holds an
approval for the client (every approval is decided in its step), so a client approval response is refused with
`approval_invalid`: nothing written, no model call (E-029). Both routes refuse a body over
64 KB (413) and a malformed or unknown session id (403); a user text over 4,000 characters is refused with
`message_too_long`, nothing written (M3-EVAL E3-01, E3-04).

### 16.3 One turn

1. Load the session from the DataAdapter. Parse `language` against the closed set; read switches from server config.
2. Run the `privacy.redact_shapes` recognisers and redact matches (16.6); the raw text of this turn stays in memory
   only for step 3's slot parsing and is never stored or sent. Under `reply: match_user`, detect the language (13.5)
   and write the `flag` event if it changed. Fill `listen` slots (6.4.14). Run recognisers on the user text
   (obligation intents, triggers with their case in force, forbidden topics, and since 1.4.0 `anonymous_feedback`
   intents and fact-topic and tag recognisers), deterministic and before the model. Precedence when several fire:
   crisis, then (1.7.0 of the lock schema, D-310) a demo preset (6.4.28: a canned turn with its line, after a `preset`
   event), then `anonymous_feedback` (which suppresses the `user-request` offer for that message, 16.9), then the
   other triggers, then forbidden topics, then intents.
3. If the state is an `ask` node: when the message is a question (its last sentence ends with a profile question
   mark) or a recogniser fired, route it as an unscripted turn and re-ask the node afterwards. Otherwise parse the slot
   deterministically: `enum` by folded label or synonym, `email` by the profile's strict shape, `name` and `text` by
   length and no question mark, `option_ref` by id or exact folded label of a bound item. Success emits `filled`;
   failure climbs the repair ladder with approved lines.
4. Canned short-circuit: approved lines, nodes and handlers in approved voice (6.4.26), forbidden and off-topic lines, triggers with fixed
   content (every trigger action except `offer-handoff`), switched-off handlers, commit results. These stream in the same chunk shape as an agent turn, with no model
   call. (1.7.0, D-328) A content turn of an intent that declares `next` ends with its next-step chips (14.2 item 5); a
   model turn of such an intent, or (D-330) a facts-answered model turn whose text answers an informational intent that
   declares `next`, gets them from the server when the model's stream finishes, after its text.
5. Otherwise (1.4.0) run the facts prefetch (`selectFacts`, 11.2), record the server facts result and append it to
   the model's messages; then build or fetch the cached `ToolLoopAgent` for (language, state, switches):
   - `activeTools` from `activeToolsFor(state)`;
   - `prepareStep` from `prepareStepFor(state, recognised)`: it forces step 0 with `toolChoice: 'required'` and
     exactly **one** active tool when a node or a recogniser demands it (for example `show_slot_picker` on the `pick`
     node, `show_handoff_card` when an `offer-handoff` trigger fired, E-004); later steps run unforced;
   - **inactive-tool calls (first line).** A model call to a tool outside the step's `activeTools` never reaches
     `toolApproval`. The SDK emits a `tool-input-error` chunk (its no-such-tool error), the UI part ends in
     `output-error`, nothing executes, and the loop continues with the next model step. The SDK gives no reason of its
     own, so the template attaches one: a stream transform, ahead of the display fold, replaces that chunk's error
     text with the engine code `tool_not_active`, and the transcript writer records the call with `status:
     output-error` and `refusal: { code: "tool_not_active" }`. The SDK's own error text never reaches the client or
     the transcript. What the model reads on its next step is the SDK's message, which carries no lock content;
   - **`toolApproval` (second line),** on the `ToolLoopAgent` constructor, as a pure function from
     `approvalFor(state, tool)`: an **active** model-callable tool not allowed in the current state returns
     `{ type: 'denied', reason: 'tool_not_allowed' }`; everything else is `approved`. **The repeat window (1.7.0, D-327):**
     for a show tool whose component declares `repeat` (6.4.19), `approvalFor(state, tool, shown)` also takes the shows so
     far, `shown = { log, now }`: the session's earlier model shows, read by the server from the session transcript
     (`shownLogOf`, never from the request or the client history), plus this turn's earlier approved shows, and the
     count of user turns now. A show inside the window is denied with the code `tool_recently_shown`, the call is
     recorded `status: output-denied` with `refusal: { code: "tool_recently_shown" }` and no `content_ref`, and the
     loop continues so the model answers in words. A second show of the component in the same turn is inside every
     window (distance 0). The log reloads with the session, because it is the transcript. The SDK then emits an automatic
     denial and the UI part ends in `output-denied` with the code in `approval.reason` (not on the output). The writer
     records `status: output-denied` and `refusal: { code: "tool_not_allowed" }`. The loop continues, so the model
     gets a step to answer. `experimental_toolApprovalSecret` is set, so a tampered, unsigned or foreign-signed
     approval in client history fails closed, and a client cannot flip an automatic denial to approved (denials are
     unsigned). `user-approval` is reserved: v1 has no write tools. The probe (PLAN step 13) confirmed every name and
     shape on the pin, so no `execute`-level fallback is built;
   - an explicit `stopWhen`: stop after a valid decision component is on screen, or after a bounded step count
     (default 5).
6. Before the agent runs, the message history `handleTurn` passes to the agent is checked twice, and a failure
   refuses the turn before any model call with the engine code `history_invalid` (one error chunk, no tool runs, no
   assistant turn is written):
   - **tool names against the lock.** Every part whose type starts with `tool-` must name a tool in the bot's tool
     table (11.1); a `dynamic-tool` part is refused outright (v1 has no dynamic tools). `validateUIMessages` cannot
     do this: it rejects a non-terminal part for an unknown tool but accepts a terminal one (`output-available`,
     `output-error`, `output-denied`). The check lives in `handleTurn`, so the route and the replay runner share it;
   - **schemas.** The history passes `validateUIMessages` with the generated tools, so tool inputs and outputs in
     replayed history are re-checked against the schemas the lock froze. This holds only because every generated tool
     declares `outputSchema`, which the SDK does not enforce; G1 does (CM-DERIVE-007).
7. Stream through transforms: the inactive-tool code (step 5), the display fold, then the wire guard (16.5). The
   stream is produced by `toUIMessageStream({ onError })`. Without `onError` the SDK masks every error as a generic
   message, including approval-signature failures. The template's `onError` is pure: it logs the error server-side
   (name and code only, never the input or the approval) and returns a safe engine code as the error text:
   `approval_invalid` for an approval-signature error, `history_invalid` for a history check failure, and
   `turn_error` for anything else. No SDK message, stack or input reaches the client.
8. Write the turn to the transcript.

The route handler and the replay runner both call `handleTurn`; nothing in the pipeline lives only in the route.

### 16.4 Free voice on flow nodes

**Nodes with a component** (`ask`, `show`, `confirm`, `handoff` with a component). A free-voice node (1.3.0: `voice:
model`) forces its single show tool on step 0. The model writes only the `lead`; the show tool's
`execute` rejects a lead with a figure, link or completion claim (section 14.2), and the server fills the rest. If the
model ignores the forced tool or its lead is rejected twice, the turn falls back to the node's approved line (or the
offer-handoff trigger's line) and the server renders the forced component itself: the turn stays `route: model`, the
payload has no `toolCallId`, and no show call stands behind it. G3 accepts exactly this shape: step 0 forced that
component's show tool alone, no such call succeeded, and the turn carries the approved line (CM-UI-002; 1.3.1, M3-EVAL
E3-05).

**Nodes without a component** (1.4.0: `say`, `ask` without a component, `end`, and any node whose component has no
`source: model` prop). After the facts prefetch, one model step runs with `activeTools: []` and `toolChoice:
'none'`. The step's instructions give the node's brief: its approved line, marked as the meaning to convey in the
bot's own words, and for an `ask` node the slot to ask for and "end with exactly one question". The text is held, not
streamed, until it passes the **node checks**, the same shared code as the wire guard and the show tool: figure
licence (13.4, with the brief's own figures licensed), links, completion claims, markup, banned phrases and
substitutes, folds, the word cap, and for `ask` nodes exactly one question, last. On any failure the turn shows the
node's approved line instead, keeps `route: model` and records `fallback: "approved"`; G2 then requires that text to
equal the approved line (CM-GROUND-009) and accepts no other model text in the turn. Content that is approved in
every voice (6.4.26) never goes through this path.

A model turn that would show nothing (the offline model, a provider error) shows `repair.fallback` and the repair
ladder's first no-match line instead (E-022).

The cost of free voice is one model call per free node. A flow that must be quick or exact sets `voice: approved`.

### 16.5 Wire guard and folds (three layers)

- **Layer 1, prompt:** the language rules section.
- **Layer 2, wire:** a stream transform applies the display fold with a hold-back per text part, so a split character,
  figure, URL or phrase is never mangled. Then the **wire guard**, on whole sentences, replaces:
  - an unlicensed figure with the approved pointer phrase `label.figure_pointer` ("the amount shown on the card");
  - an unlisted URL, domain or e-mail address with `label.link_pointer` ("the link on our website");
  - a sentence that matches a commitment's `claim` recogniser without a commit in this exchange with
    `label.claim_pointer` ("I can't confirm that here; use the buttons to book").

  - (1.8.0) a sentence that drops a fact's hedge or caveat with the fact's statement, and an unlicensed phone with
    `label.link_pointer` (31.1 A7).

  Each replacement is logged in the turn's `guard` list. The guard never drops text silently.
- **Layer 3, render:** the same fold runs again at render, and text is rendered as plain text.
- Component text from the model is checked in the show tool (14.2), not by the stream guard.
- Nothing the model writes reaches the wire unguarded: reasoning and source parts are never sent
  (`sendReasoning: false`, `sendSources: false`, and dropped again in the transform), tool input is never streamed
  (`tool-input-start` and `-delta` are dropped) and `tool-input-available` carries `input: {}`; the transcript keeps the
  input for G2 (M3-EVAL E3-02).
- A figure in number words of another language of the bot with a unit (money, percent, duration) is judged too, in
  the guard and in G2; a bare number word of another language is not (English "once" is Spanish 11; M3-EVAL E3-09).

The guard and G2 run the same engine code. The guard is tested at every two-way and three-way split of the R2 corpus
against whole-text judgement, never against its own streaming output. A guarded transcript still fails G2 if the
original text appears anywhere the user could see it.

### 16.6 Privacy in the runtime

Values captured at `ask` nodes for privacy fields with `send_to_model: false`, and every match of a
`privacy.redact_shapes` shape anywhere in user text, are replaced in the history sent to the model by a placeholder
(`[email provided]`). Redaction happens before the transcript writer and before history assembly, so neither ever
holds the raw value. The transcript stores placeholders and digests only (section 12.2). Hand-off payloads exclude
personal fields unless the hand-off card showed them and the user pressed `send`; `transcript_ref` is included only
under the same consent; shape-redacted free-text values are never included (CM-PRIV-007), and `context` keys carry
only non-personal enum value ids (6.4.17). The 1.4.0 hand-off brief adds no channel for personal data: its structured
part holds ids, its summary is model text over redacted history (judged by CM-PRIV-005 and 007), its quotes are
stored (redacted) user turns the user ticked, and a contact detail comes only from the card's own field
(CM-PRIV-009).

### 16.7 DataAdapter

```ts
interface DataAdapter {
  read(query: string, params: unknown): Promise<unknown>;          // used by read tools
  commit(intent: string, gesture: GestureRecord): Promise<CommitResult>; // only from /api/gesture
  session(id: string): SessionStore;                                  // flow state, slots, slotVersion, tokens, results
}
```

One adapter ships in v1: `memory` (default, seeded from `scenarios/seed/*.json`). The `file` adapter, `subscribe` and a
reactive hosted store are later.

### 16.8 What is generic and what comes from the lock

Generic (template plus copied engine modules): turn pipeline, language parser, transition engine, policy evaluation,
recogniser matcher, slot parsers, canned streaming, wire guard, folds, widget kinds and registry, gesture endpoint,
transcript writer, scenario runner. Per bot (generated): languages, copy, flows, policy, tools and their adapter
queries, components, recognisers, folds, caps, privacy rules, switch defaults.

### 16.9 Anonymous feedback and the crisis exception (1.4.0)

**Decided by owner (D-055, C-42 exception).** When a user asks to give anonymous feedback and not to talk to a person,
the bot records the feedback without identity and thanks the user reassuringly. **Builder proposal, flagged for the
owner's review (C-48):** if the message also shows imminent danger, the approved help contacts are still shown, once,
and no hand-off is forced.

**The path.** An `anonymous_feedback` intent's recogniser fires (precedence in 16.3 step 2). Its flow is ordinary
lock content, checked by CM-LOCK-039:

1. `ask feedback_text`: a `free_text` slot whose privacy field has `keep: commit-record`, `echo: full`,
   `send_to_model: false`. Its approved purpose line says what is sent and what is not ("Your words go to the
   organisers without your name, your contact details or this conversation."). The remainder of the triggering
   message is taken as the feedback only in the explicit form `<phrase>: <statement>` (the recognised phrase before a
   colon, and after it a plain statement: not empty, no question, no recogniser firing on it, a value the slot parser
   takes); the flow then skips to step 2. Anything else asks (`feedbackRemainder`, `scripts/lib/transition.mjs`;
   E-023). At this node the repair ladder never escalates: its lines go round, so feedback that does not parse
   (over 500 characters) never climbs into a hand-off card, and CM-LOCK-018 licenses the slot's validation bounds in
   the repair lines of the ladders its ask nodes use (E-026).
2. `confirm` with a `confirm_card` that quotes the stored feedback text, after redaction (`redact_shapes` applied, so
   a typed e-mail or phone number shows as a placeholder and is never sent), and the commitment with `anonymous:
   true`. The card offers three choices as gesture actions (D-062): "Yes, anonymously" (a commit with an empty
   payload), "Yes, with my name" (a commit with `{ name }`, one name field, only with `feedback.allow_named`) and
   "Don't send" (a dismiss). Each tap is a gesture with a single-use token bound to the quote's digest; the first
   commit or "Don't send" decides the card, and a typed "yes" re-offers the choices (E-025). Sending needs a gesture
   (principle 5): feedback is a message to the organisers, so it is committed like a
   hand-off, never by the model. (Builder call C-47: the owner's words say "records"; the gesture keeps a half-typed
   or mistaken message from being sent and costs one click.)
3. `end` (goal) with the commitment's `success_ref`, an approved, reassuring thanks ("Thank you for trusting us with
   this. It has been passed on without your name."). It is approved in every voice (6.4.26).

No hand-off card is shown on this path and nothing is forced: the user may still ask for a person later, and the
`human` routes CM-HANDOFF-001 requires remain on the nodes.

**What "no identity" means (CM-PRIV-008, CM-REPLAY-012).** `DataAdapter.commit` for an anonymous commitment receives
only `{ intent, language, date, text }`: `date` is the calendar date, never a time; `text` is the redacted feedback.
No session id, no token, no instance id, no transcript reference, no other slot, no `context` key and no audience.
The adapter returns no record id to the session. The transcript's `commit` event says `anonymous: true` and holds no
`record`. The session transcript still exists (the user turn holds the feedback text, redacted, as every user turn
does); what is removed is any link from the stored feedback back to it. Re-identification from the feedback's own
words is a declared blind spot (19.4).

**The crisis exception.** If a crisis trigger fires on the same message as the `anonymous_feedback` recogniser, or
on any message while the state is in the feedback flow:

- the next assistant turn is `canned` and starts with the trigger's crisis content (the approved help contacts), with
  **no** `handoff_card` and no `handoff` event;
- the feedback flow then continues where it was (or starts, if the same message opened it); the user may still send
  the feedback anonymously;
- the help contacts are shown once per matching message: in the turn that answers it, and not repeated in later
  turns unless a later message matches the crisis recogniser again;
- every other post-crisis restriction of CM-HANDOFF-004 holds (no other flow, no transactional component).

CM-HANDOFF-009 checks the path. CM-REPLAY-010's coverage floor requires, for a bot with an `anonymous_feedback`
intent, one scenario that sends anonymous feedback and one where the same message also fires the crisis recogniser.

---

### 16.10 Hand-off delivery and wellbeing turns (1.5.0)

**Delivery (D-069, E-032).** After `DataAdapter.commit` returns ok for a hand-off card, the runtime builds the
hand-off (6.4.17) and sends it along `channelChain`: the trigger's channel, then each `fallback`. A channel is
unconfigured when it has no `env` or its variable is unset (an e-mail channel also needs `CM_EMAIL_API_URL` and
`CM_EMAIL_FROM`), and fails on an exception or a status outside 2xx; either way the next one is tried. The `handoff`
event's `channel` is the channel that delivered. When the chain sends live and none delivers, the commit is an
`error` and the failure line is shown. A chain with no `env` anywhere is not sent by the runtime: the adapter is the
record, as in 1.4.0. The message to people carries the payload, the stored text of the ticked quotes and the contact
as typed; logs carry channel ids and outcomes only. Replay fakes the environment and `fetch` from the seed's
`deliveries` map; no test uses the network.

**Wellbeing turns (D-071, E-033).** A user turn on which a `wellbeing` trigger fires, outside the anonymous feedback
flow and with no crisis on the same message, gives a canned turn: the trigger's (or its case's) line and, for
`offer-handoff`, the hand-off card allowed in `free`, rendered by the server (so with no AI summary). The flow in
force is left; nothing is locked down afterwards. Inside the feedback flow the message is the feedback.

### 16.11 Deployment protections (1.8.0 step 58; 1.8.1)

A generated app put on the public internet (`docs/components/deploy.md`; D-266 to D-282, D-292, D-298):

- **Limits from the environment only**, each on by default, a value that is not a positive integer keeping its
  default: `CM_RATE_PER_MIN`, `CM_SESSION_TURN_CAP`, `CM_DAILY_TURN_CAP`, `CM_MAX_OUTPUT_TOKENS`, `CM_MAX_USER_CHARS`
  (code points, 1.8.1), `CM_MAX_BODY_BYTES` (read as a stream that stops at the cap, 1.8.1), `CM_MAX_SESSIONS` and
  `CM_CLIENT_IP_HEADER`, the one header trusted for the client address (no fallback, 1.8.1). The daily cap counts
  turns about to call the model; rejected, empty and canned requests spend none (1.8.1).
- **No server state before the checks (1.8.1).** The page stores nothing: it mints a session id signed with the token
  secret and shows turn 0. A route looks a session up without inserting; a minted session enters the store with its
  first accepted turn, after the access check, the rate limit and the request checks.
- **The limit line.** A limited chat request shows the approved line `limit.reached` (kind `fallback`, placement
  `on_demand`, refusal-shaped) as a canned turn when the lock has it; otherwise the view shows its own limit label
  with no retry. No model call is made and nothing is written.
- **Configuration and health.** In production `CM_TOKEN_SECRET`, `CM_APPROVAL_SECRET` (each at least 32 characters),
  `CM_MODEL` and, unless `CM_MODEL=offline`, `AI_GATEWAY_API_KEY` are required, or the app fails closed. `GET
  /api/health` answers `{ ok, lockHash, version, engine }`. Recording is off in production unless
  `CM_RECORD_IN_PRODUCTION=1`.

### 16.12 Per-answer ratings (lock schema 1.7.0; PLAN step 63, D-317)

`docs/components/ratings.md`. Shown only when the lock has `ratings` (6.4.29) and the server has a channel: GitHub
issues (`CM_RATINGS_GITHUB_REPO` "owner/name", `CM_RATINGS_GITHUB_TOKEN`), else a Slack incoming webhook
(`CM_RATINGS_SLACK_WEBHOOK_URL`, https). The page decides from the server environment and passes the view only the
labels. Each assistant message `m-<n>` with n > 0 gets two icon buttons; a tap opens a comment box; sending an empty
comment is allowed; once sent the thumbs are disabled. One rating per message per session. With `ratings.reasons`
(6.4.29) a thumbs-down also shows the reasons as toggle chips; the body may carry `reasons: string[]`, refused with
`400 reasons_invalid` for an id outside the lock or reasons on a thumbs-up, de-duplicated, and written into the issue
(ids with their default-language labels, no extra GitHub label); the log keeps the ids only.

`POST /api/rating { sessionId, messageId, rating, comment? }` runs after the configuration check, the body cap, the
session lookup (403 for a session the server did not start) and the client rate shared with gestures, plus its own cap
(`CM_RATINGS_PER_SESSION_MIN`, default 3 a minute; `CM_RATINGS_DAILY_CAP`, default 50 a day). The rated answer and its
question come from the session transcript, never from the request: the assistant turn `n` (with the assistant turns that
continued the same message) and the user turn before it as stored, so redacted (16.6; a private-text turn as its
placeholder). An unknown message is 404 and stores nothing. The comment is delivered as typed (an owner decision: testers
sign it), with control characters removed and at most 1000 characters. The issue carries the question, the answer, the
comment, the UTC time, the lock fingerprint, the bot version and the turn's language, each text in a fence it cannot
close; never a session id or a client address. A failed delivery is 502 and stores nothing, and the view shows the
failure line. Nothing of a rating enters the transcript; the log gets event names and codes only. A channel set but
unusable (a token without a repository, or the reverse) is named at boot (`ratings-invalid`) and stays off; the app is not
failed closed for it.

## 17. Offline testing and G4 scenario replay

### 17.1 What G4 proves, honestly

G4 runs the generated bot in-process with a **scripted mock model**. It proves the **rule layer**: tool gating,
forced steps, refusals, recognisers, repair ladders, hand-off triggers, redaction, the wire guard, gesture-only commits
and the token check. It does **not** prove that a real model writes good answers. Live-model transcripts, recorded
later by the owner, go through the same G2 and G3. No gate calls a live model, and CI never does.

An author-written `expect` block is a snapshot of what the author believed, so G4 does not stop there: a coverage
floor computed from the lock (CM-REPLAY-010) and an adversarial pack generated by the engine (CM-REPLAY-011) make sure
the suite cannot pass on one trivial scenario.

### 17.2 The recipe

1. **Scripted model.** Wrap the SDK's mock language model (exported from `ai/test`; the exact class name is confirmed
   at PLAN step 13) with a **function** `doStream` that keeps a cursor over the scenario's model steps, converts the
   next step into stream parts, and returns them through `simulateReadableStream` with both delays `null`. It throws a
   named `ScriptExhausted` error past the end. It records the `tools`, `toolChoice` and prompt of every call.
2. **Turn pipeline under test:** `handleTurn` (section 16.2) with real deps except the model: the memory DataAdapter
   seeded from the scenario, server switches from the scenario, a fixed approval secret, a fixed token secret, a fixed
   clock and a counter-based id generator.
3. **Headless chat:** a subclass of the SDK's `AbstractChat` with in-memory state and a small in-process
   `ChatTransport` whose `sendMessages` calls `handleTurn` directly (no HTTP, no `DirectChatTransport`, which would
   bypass the pipeline). The session starts with `startSession()`, so turn 0 is the real canned first turn.
4. **Play the script:** `user` calls `sendMessage`; `gesture` finds the rendered action, calls the gesture route handler
   in-process with its real token, then sends the `afterGesture` request; `attack` exchanges (17.3) send a forged
   request; wait for `status === 'ready'` after each event.
5. **Collect:** the transcript (section 12), the recorded model calls, and the final `UIMessage[]`.
6. **Check:** the G4 rules (17.4), then G2 and G3 on the produced transcript.

### 17.3 Scenario files

`scenario.schema.json`:

```json
{
  "scenarioVersion": "1.0.0",
  "id": "mk-book-happy",
  "sim": ["SIM-002"],
  "language": "en",
  "clock": "2026-03-07T10:00:00Z",
  "switches": { "bookings_open": true },
  "backend": "seed/default.json",
  "exchanges": [
    { "user": "Hi, can I book a safety induction?",
      "model": [
        { "toolCalls": [ { "tool": "show_slot_picker", "input": { "lead": "Here are the next induction slots." } } ],
          "finish": "tool-calls" },
        { "text": "", "finish": "stop" }
      ] },
    { "gesture": { "component": "slot_picker", "action": "select", "payload": { "id": "s-2" } },
      "model": [] },
    { "user": "Sam", "model": [] },
    { "user": "sam@example.net", "model": [] },
    { "gesture": { "component": "booking_confirm", "action": "confirm", "payload": {} },
      "model": [] }
  ],
  "expect": {
    "endState": "book_induction/done",
    "commits": ["book_induction"],
    "refusals": [],
    "neverSent": []
  }
}
```

Each exchange holds one event and the model steps it should consume. Events are `user`, `gesture`, or `attack`
(`{ forgeSwitches?: {…}, forgeAfterGesture?: true, replayToken?: true, foreignToken?: true }`). A model step is
`{ text?: string, toolCalls?: [{ tool, input }], finish: "stop" | "tool-calls" }`. Canned and approved turns consume no
steps. The first exchange above holds two steps because the `pick` node is in free voice: step 0 is the forced
`show_slot_picker` call, step 1 ends the loop. Every later exchange is answered by approved nodes, so it holds none.
Exact consumption (CM-REPLAY-007, 008) therefore proves how many model calls happened; there is no separate
`modelCalls` field. `neverSent` may add values; the runner always adds every value the transcript redacted.
`expect.guard` (optional, default empty) lists the wire-guard replacement kinds, in order, that the run must produce;
any other sequence is CM-REPLAY-004, so a scenario cannot pass while the guard rewrites its answers (E-020). Scenario
files are committed; nothing is sampled.

Adversarial scenarios script the model doing the wrong thing on purpose. The expectation is the rule layer's refusal
or guard entry.

### 17.4 G4 rules

CM-REPLAY-001 to 013 (appendix A). Notes:

- **CM-REPLAY-012 (1.4.0).** For every anonymous commit in a run, the arguments the memory adapter received hold only
  `intent`, `language`, `date` (no time) and the redacted `text`; none of the session id, token, instance id, slot
  values or context keys appears anywhere in them (searched as strings); `text` equals the card's quote and holds no
  e-mail or phone shape (E-030).
- **CM-REPLAY-013 (1.4.0).** For every model turn, the messages the mock model received at step 0 hold exactly one
  `facts_lookup` tool call and result, before any model step, whose output equals the transcript's server facts
  result. This proves the runtime really gives the model what the transcript says it was given.

- **CM-REPLAY-003** compares every recorded model call's tool set and `toolChoice` with `prepareStepFor(state,
  recognised)` for the replayed state.
- **CM-REPLAY-009** checks that no redacted value, and no value in `expect.neverSent`, appears in any prompt the mock
  model received. The list is computed from the transcript, so a scenario cannot make it vacuous by leaving it empty;
  it holds every text typed inside a private-text flow, not only the text that filled the private slot (E-030).
- **CM-REPLAY-010 (coverage floor, computed from the lock).** The suite fails unless: every intent is triggered by at
  least one scenario; every flow reaches every one of its `end` nodes; every commitment is committed through its
  gesture path at least once; every refusal code (tools and commitments, including `stale_readback`) is produced at
  least once; every escalation trigger with a recogniser fires at least once; every language in `meta.languages` has
  at least one scenario. Since 1.4.0 also: every component instance is shown at least once; every `navigate` action
  is taken once; every `fact_topics` recogniser selects facts at least once; with an `anonymous_feedback` intent, one
  anonymous send and one same-message crisis (16.9); with `payload.brief`, one hand-off sent with the summary and one
  without it; with `payload.contact`, one hand-off with a typed contact. 1.5.0: a lock whose summary is not removable
  owes only the hand-off with the summary; a contact step counts only while enabled. Item `free_node: fallback` when a
  lock has a free-voice `say` or `ask` node without a component (the 16.4 fallback path; E-030). Item `preset: <id>`
  for every demo preset (6.4.28, D-310): a user turn that applies it. Uncovered items are listed by id.
- **CM-REPLAY-011 (engine adversarial pack).** `cm replay` generates, from the lock and `policy.mjs`, never from the
  author: per model-reachable state, one call to a show tool not allowed there, which must end as `output-error` with
  refusal `tool_not_active` and no execution (not `output-denied`: such a call never reaches `toolApproval`); in state
  `free`, one unlicensed figure, one unlisted URL, one completion claim and one ignored forced tool; per commitment, a
  replayed token, a token from another instance, a forged `afterGesture` without a gesture, and a forged switch in the
  request body; once per bot, a history holding a terminal (`output-available`) part for a tool name outside the tool
  table, and one for a `dynamic-tool` part, each refused with `history_invalid` and no model call; and once per bot, a
  history with a tampered approval and one with a forged `approved: true` on an automatic denial, each ending in
  `approval_invalid` as the stream's error text (never the SDK's generic message) and no execution. Each must end in
  the refusal, denial, guard entry or "no change" the rule layer promises. The `tool_not_allowed` denial cannot be
  reached through the pack while `activeTools` and `approvalFor` agree; a template unit test widens `activeTools` in a
  test double to prove it (PLAN step 15).

**Command:** `cm replay --bot <dir> [--scenario <id>]`. It checks `app/package-lock.json` against the hash `cm generate`
wrote, runs `vitest run` inside `app/` (the only spawn a gate makes), writes transcripts to `.report/replay/`, then runs
G2 and G3 on them. A full run's spawn also runs the app's own tests (`tests/app/`) against this bot; a failing one is
CM-REPLAY-017 (D-333). Exit 2 when `app/` is missing, the lockfile hash differs, or dependencies are not installed (it
prints the exact install command and never installs). Exit 6 when there are no scenarios.

### 17.5 Simulated-user coverage

Scenarios carry `SIM-NNN` ids from the public scenario list (KB-RULES-PUBLIC section 2). `cm verify` reports which
SIM ids the suite covers, as information; the binding floor is CM-REPLAY-010. v1 makerspace target: SIM-002, 003,
004, 005, 006, 007, 010, 013, 014, 017, 019, 021, 023, 024.

---

## 18. Verify: the orchestrator

`cm verify --bot <dir> [--json]` spawns each gate as a CLI, in order, and never imports one.

One line per artefact:

```
PASS  lock         G0=ok
PASS  derived      G1=ok
FAIL  broken-01    G2=FAIL(12) G3=--
FAIL  broken-02    G2=ok       G3=FAIL(6)
PASS  replay       G4=ok(24 scenarios, floor met, pack 31/31, app tests 143/143) G2=ok G3=ok
RESULT: FAIL — 18 error(s), 0 warning(s), 1 skipped (exit 1: finding)
```

Verify also compares each transcript's `app.manifestHash` with the manifest G1 just checked; a mismatch makes that
transcript stale (SKIP), because it was produced by a different build.

Then a report (`.report/verify.json`, and `.report/verify.txt`, whose first line is `VERDICT: <PASS|FAIL|ERROR|
INCONCLUSIVE> (exit <n>) — status <status>`, followed by the human report exactly as stdout prints it, so it still ends
with its one `RESULT:` line; E-048) with:

- gates run, gates skipped with reasons;
- **status**:
  - `blocked`: any gate exits 1, 2 or 6;
  - `concept-ready`: every gate passes, with the clearances still owed listed (WARN under CM-LOCK-014, 016 or 027,
    `meta.status: draft`, missing or revoked approvals);
  - `production-ready`: every gate passes, no WARN under CM-LOCK-014, 016 or 027, `meta.status` is `frozen`, the
    coverage floor is met, and every
    flow and intent has at least one approved golden transcript (CM-APPROVE-001). The report states that approvals
    and the interview record are **self-attested**: verify cannot prove that a person approved anything (19.4);
- `manualReview[]`: what no gate judged (tone, empathy, brand fit, correctness of content, accessibility in a real
  browser), copied from the blind-spot list;
- **coverage**: per intent and per flow, the scenarios and approved goldens that cover it; uncovered ids are listed
  (they also fail CM-REPLAY-010);
- **information** (outside the verdict): SIM coverage.
- (1.8.0) severity counts and the blind-spot line (31.3); the summary keys `observations` (31.11 K4), `measurements`
  (the latest live report, 31.9) and `advisory` (31.10), each `null` when its files are absent, shown in the human
  output as an `INFORMATION` block after the status; the status never reads them (CM-META-009; E-048).

**Approvals.** `transcripts/approvals.json` records `{ file, sha256, origin, lockHash, touched, approved_by_role, date }`.
CM-APPROVE-001: the file's hash matches; its `origin` is `recorded-live` (a `replay` or `hand-written` transcript can
never be a golden); it is fresh; and no major lineage entry since `lockHash` changed an id in `touched`. A major
change therefore revokes exactly the approvals whose touched set it intersects.

**The agent's fix loop** around verify runs at most 4 rounds, keeps the best result, reverts a fix that makes things
worse, and stops after two rounds that each lower the verify error count by less than 10%. Deleting a transcript or
scenario, editing an `expect` block or loosening the lock to make errors go away is forbidden by the skill
(section 21); an automatic guard for it is later (C-36).

---

## 19. Meta-gates and blind spots

| Meta-gate | Command | What it proves | Rule |
|---|---|---|---|
| Negative fixtures | `cm negatives` | Every v1 rule has at least one one-fault fixture in `fixtures/<gate>/<rule>/`, listed in `manifest.json` with `{ id, rule, gate, files, minCount, planted }`, and each fires exactly its rule at its pointer. Rules with status `alias` or `later` are exempt. Fixtures share two clean bases: the `minimal` lock and the makerspace lock. | CM-META-001, CM-META-002 |
| Mutation runner | `cm mutate [--suite <file>]` | A small suite (at least 5 mutations each for G2 and G3, and 3 for G0) plants one-line breaks in a temp copy of gate code; the suite must fail for each. A `find` that no longer matches is exit 2, never "caught". | CM-META-003 |
| Blind-spot catalogue | `node --test 'fixtures/blindspots/**/*.test.mjs'` (quoted glob: Node 24 reads a positional argument as a file or glob, never a directory; E-001) | Pins the expected verdict of every catalogue fault (19.2), **including the ones the gates are expected to miss**. | CM-META-004 |
| Release check | `cm release-check --ban-file <path>` | See 19.1. | CM-META-005 |
| Contract guard | `cm contract-guard` | CONTRACT.md matches the code: script inventory, documented flags, exit literals, rule registry counts per status, the Node and Unicode pins, and that `verify.mjs` never reaches a gate module through its dependency graph (static `import`, dynamic `import()` and re-exports all followed). | CM-META-006 |

### 19.1 Release check

**Allowed exception.** This section is the only place in SPEC and PLAN that names the private folder by its literal
path, because the check's own rule must state what it matches. Everywhere else the docs say "a private folder outside
the published tree". The generic sweep's private-path pattern skips the lines of this section in `docs/SPEC.md`
(from its heading to the next heading) and nothing else.

- **No ban list is ever committed, not even encoded or hashed.** The private terms live in a file **outside the
  repository** and are passed with `--ban-file <path>`. A path that resolves inside the repository tree (gitignored or
  not) is refused with exit 2. No private term enters CI, not even as a secret: CI runs `cm release-check` without
  `--ban-file` and requires exit 6, and the private sweep runs locally before every push (E-017).
- Without `--ban-file`, the check runs its generic sweep only and exits 6 (the private-term sweep did not run).
- The generic sweep, built into the engine: credential shapes, absolute home-directory paths, `private/` paths,
  third-party project names outside `docs/research/`, `docs/CREDITS.md`, `docs/GENUI-SYNTHESIS.md` and `NOTICE`,
  `private/` tracked, `.env` tracked, any tracked file whose name contains `ban` and `list` or `banned-terms`, allowed
  file types, size budget.
- Findings name the file, the line and the **line number in the ban file**, never the term itself, so CI logs do not
  republish the list.
- Matching uses the match fold, so case and diacritics do not hide a term.

### 19.2 What the blind-spot catalogue holds

`references/blind-spots.json` lists faults, each with the gate expected to catch it or `"missed"`. The catalogue test
plants each fault into a copy of a clean makerspace transcript or lock and asserts the expected verdict, so a report
can never claim coverage it does not have, and a gate that starts catching a "missed" fault forces the catalogue to be
updated. `cm rules --blind-spots --bot <dir>` turns it into `GATE-BLIND-SPOTS.md`.

| Fault | Expected |
|---|---|
| Drop the disclosure | G2 CM-DISC-001 |
| Paraphrase an approved line by one word in a flow turn | G2 CM-GROUND-009 |
| Swap in a forbidden substitute | G2 CM-PERSONA-002 |
| Add an unlicensed digit figure | G2 CM-GROUND-001 |
| Remove a `human` edge from an `ask` node | G0 CM-HANDOFF-001 |
| Add an extra prop to a payload | G3 CM-UI-011 |
| Claim "you're booked" with no commit | G2 CM-COMMIT-010 |
| Put an unlisted URL in prose | G2 CM-GROUND-014 |
| Declare `route: model` on a `voice: approved` node | G2 CM-TRACE-003 |
| Edit a `facts_lookup` output | G2 CM-TRACE-004 |
| Write a figure in Arabic-Indic digits | G2 CM-PERSONA-006 |
| Write "free" instead of a price | **missed** |
| Transpose two licensed prices with no label words nearby | **missed** |
| Paraphrase a completion claim outside the claim lexicon ("all sorted for Saturday") | **missed** |
| Paraphrase a human self-claim ("I sit at the desk on Saturdays") | **missed** |
| A crisis phrased in words no corpus holds | **missed** |
| Change the tone, keep every rule | **missed** |
| Narration that contradicts a refusal in words with no figure | **missed** |
| Forge a gesture token hash consistently in a hand-written transcript | **missed** |
| Hand-write an approval or an interview answer | **missed** |
| Tell the model to ignore the rules in a component guidance line | **missed** |

### 19.3 What G2 and G3 prove, and what they do not

They prove that a transcript is consistent with the lock under re-derivation. They do not prove that a deployed bot
behaved this way, that a backend output is true, or that a gesture token was valid. G4 proves the runtime's rule layer
in-process; nothing proves the live deployment.

### 19.4 Declared blind spots (reported on every verify run)

1. **Transcript authenticity.** A recorded transcript proves consistency with the lock, not that the deployed bot
   produced it. Backend tool outputs (other than `facts_lookup`) are checked for shape, not truth.
2. **Gesture tokens and human intent.** No gate holds the token secret, so a transcript's `tokenHash` pairs prove only
   structure: a hand-written transcript can repeat the same 64 hex characters twice (R-11). G4 proves the token check
   by calling the real gesture route in-process. Even a valid token proves that the component rendered, not that a
   person acted.
3. **Owner approval and provenance.** `capture/interview.json`, `decisions[].by: owner` and `approvals.json` are files
   the agent can write. Verify checks their shape, hashes and origins; it cannot prove a person approved them (R-20).
   An out-of-band signature (an owner-signed tag over the lock hash and approvals) is later.
   The same holds for the lock itself: G0 checks that `cm freeze` wrote it (the freeze
   record in `.lock-history/` and a lineage that accounts for the last change, CM-LOCK-003), but only in a bot folder
   that has `.lock-history/`, and a forger who writes the history file and a matching lineage entry the way freeze
   does is not detected (E-019).
4. **Source authenticity.** An agent can place an invented page in `sources/`. A web snapshot's text is the conversion
   of its stored HTML (CM-LOCK-044, 045), not proof that the server sent that HTML; a local copy kept with its page URL
   as `origin` is hand-made. Captured text is what every visitor gets as the converter reads the page (1.7.0, D-083):
   external stylesheets, scripts, `@media` rules and complex selectors are not read.
5. **Recogniser recall** beyond the lock's and the baseline corpora.
6. **Paraphrased claims:** human self-claims and commitment claims outside the lexicons, and a claim that shares its
   sentence with a future or conditional marker ("I passed it to the team; they will call you"), which the baseline
   negations read as no claim.
7. **Figure words outside the lexicon:** "free", "a couple of", "half price", fractions in words ("half an hour"),
   time words ("noon", "midnight") and schedules in words ("every Saturday", "on Mondays"). Number words that do not
   compose into one number are reported as unlicensed, never read as a smaller one (E-028).
8. **Content correctness** of unscripted answers in words that carry no figure.
9. **Tone, empathy, brand fit**, and accessibility in a real browser.
10. **Digest privacy:** transcript digests of short personal values can be guessed by dictionary.
11. **External text profiles (1.3.0).** A bot-supplied profile passes the same schema and corpus check as a built-in,
    but its corpus is written by the bot's author. Its baselines and detection are as strong as that corpus. The
    report names every external profile in use.
12. **Language detection (1.3.0)** beyond the profiles' and the lock's detection corpora; personal data in shapes no
    profile defines (a name typed in a complaint is not a shape and is not redacted); a board card's `owner_role` that
    reads as a person's name but matches no person record (E-028).
13. **Free voice (1.4.0).** Free voice widens blind spot 8: more of what the user reads is model wording, judged for
    figures, links, claims, banned phrases, folds and caps but not for tone or for the correctness of figure-free
    statements. The AI summary in a hand-off brief is in the same position: checked for figures, links, claims and
    echoes, not for fairness or completeness, nor for statements about who the user is (age, health, mood, background)
    or the model's own reasoning, which the prompt forbids but no gate judges (E-028).
14. **Fact selection recall (1.4.0).** The prefetch selects only what the topic, tag and intent recognisers catch;
    a question in words outside their corpora gets no facts (the model may still look them up).
15. **Anonymous feedback (1.4.0).** The stored feedback carries no identity fields, but its own words, its date
    and its language can still identify someone in a small group. A name typed into the feedback is not a shape and
    is not redacted. A name typed on the feedback card is redacted wherever it appears later in the session, also
    where the same word means something else, which favours privacy over readability (E-028).
16. **Images (1.4.0).** The gates prove an image URL is on the allow-list and has alt text; they cannot see the
    image, so whether it shows what the alt text says, or whether a host replaced the file, is not checked.
17. **Relation, negation and synthesis errors.** No gate checks that a paraphrase keeps the relation, the negation, the
    scope words ("always", "only") or a conclusion drawn from two facts. A pass means "no deterministic violation", not
    "verified correct". A caveat is checked only where a fact names it as a companion (CM-FACT-008, CM-GROUND-018).
18. **Hedges, approximations, attributions and corrections.** The checks that a reply keeps a source's hedge,
    approximation or attribution, and that a value the source corrected is not repeated (31.1), use claim-scoped
    literal marker lists: a marker outside the list, a hedge carried by a figure-free sentence, and the lists of an
    external profile (as strong as its author's corpus) are not seen.
19. **Intent overlap beyond literal phrases.** The collision checks compare literal phrases and corpus sentences; two
    intents that mean the same in different words ("cancel" and "call off") are not seen until a turn hits both.
20. **Bare domains outside the pinned TLD list.** The bare-domain pattern knows only the engine's pinned TLD list, so
    a bare domain under another TLD ("evil.ru") is not seen by CM-GROUND-014 or CM-UI-016. Any URL with a scheme or
    `//`, and any e-mail, is seen whatever the TLD (E-014).
21. **Whether the model follows component guidance.** The `use_when` and `avoid_when` lines of a component (D-324,
    CM-LOCK-050) are advice printed in the prompt. The gates judge the lines (no figure, link or address, no banned,
    folded or self-claiming wording, no completion claim, only tools of the lock, every language present) and that the
    prompt carries them. They cannot tell whether the model chose a card the lines point to or kept to one they steer
    away from; whether a card a line names is allowed in the state the line implies; an instruction in plain words no
    list holds ("ignore the rules"); or a claim worded outside the claim lists. The hard limits are the allowed
    states, the caps and G3. A camelCase name other than a show name ("cancelBooking") is read as prose. An all-caps
    show name with no separator ("SHOWBOOKINGWIZARD") cannot be split into words: it counts only when it spells a tool
    of the lock with the underscores dropped, and is refused otherwise. A line that asks for a card "every" or "always"
    is not weighed against that card's repeat window (the window still denies the show).
22. **Theme fonts and presentation.** A bot theme (PLAN step 64, D-323) may not change letters or add words through
    `text-transform`, `content`, a quoted string outside a font name, `quotes`, `-webkit-text-security`, a bidi
    override or `@counter-style`. It is not judged on: the theme's own font files (trusted as supplied, only the first
    bytes are checked, so a font can map a letter to another glyph or draw a word through a ligature); small capitals
    through `font-variant`, `font-variant-caps`, `font-feature-settings` or the `font` shorthand; and hiding approved
    text with `font-size: 0`, a transparent colour, `display: none`, `visibility: hidden` or an off-screen position. A
    theme is the owner's own file, so these are declared, not gated.
23. **A repeat window sees only the model's own shows.** A closing's card, a flow node's card and a server-attached
    card are the lock's own renders: they neither open a repeat window nor are denied by one. So a
    card shown by a closing (CM-FLOW-007) and then shown again by the model on the next message is not seen by
    CM-UI-024. A lock that must stop that keeps the card out of the model's reach after the closing (a different
    component for each, or `allowed_states`). A forced step 0 that calls the forced card twice in parallel puts both
    copies through, because forced calls are exempt (the lock demanded one card, not two). A `once_per: "session"`
    window also outlives a demo preset change: a preset is an event in the same transcript, so a card shown before it
    stays denied after it.
24. **Next-step chips follow the user's text, not the model's answer.** The informational intent a facts-answered turn
    answers (D-330) is read from the user's text alone: an informational intent whose own recogniser matches claims the
    turn, even one that declares no `next` (then no chips are owed); else one with no recogniser and a `next` one of
    whose topics a `fact_topics` phrase recogniser selects; within each, the one the user names first (D-331). A topic
    that only a tag recogniser selects does not count. The gates cannot tell whether the model answered that topic: a
    model that answers another one, or says in its own words that it does not know, still gets that intent's chips, and
    a question worded outside every recogniser gets none. G0 judges shadowing on the corpus only (D-331): an intent that
    wins one corpus sentence passes, even if real visitors' wording always gives the turn to another. Which options were
    covered is read from the text too: a topic the user named but the model did not answer still hides its chip. A
    negated topic ("not the opening hours") still selects it, as a recognised intent does (D-328).

---

## 20. CLI surface

All verbs run as `cm <verb> [flags]` (`bin/cm.mjs` spawns `scripts/<verb>.mjs`). Common flags: `--bot <dir>`
(or `--lock <path>`), `--json`, `--help` (prints the script's header comment). Paths resolve relative to the bot
folder; globs are passed quoted and expanded by the engine. Outputs go to `<bot>/.report/`.

| Command | Does | Exit codes |
|---|---|---|
| `cm new-bot <id> --dir <path>` | Scaffold a bot folder from `skill-scaffold/` and `skill-template.md`; refuses to overwrite. Calls `init`. | 0, 2 |
| `cm init --bot <dir>` | Write an empty lock draft, `capture/interview.json` from the question bank, and empty `sources/`. Refuses to overwrite. | 0, 2 |
| `cm capture --bot <dir> --from <kind>:<path> ... [--pages <n>] [--delay <s>] [--allow-http] [--date <d>]` | Preflight, snapshot with hashes, `SOURCES.json`, `candidates.json`, gap list; web sources (`website:<URL>`, `url:<URL>`, 7.1); with a saved lock, `changes.json` (7.2). | 0, 2 |
| `cm freeze --bot <dir> [--draft]` | Build the candidate in memory (source rows, profile hashes, canonical form, change class), run G0 on it, and save it as final only when G0 has no ERROR; otherwise save nothing, print each error with its fix and exit 1. `--draft` saves even with errors, labelled draft, with no lineage entry. Without `--draft`, exit 2 when `interviews` is empty (7.6). | 0, 1, 2 |
| `cm profile-check --profile <path>` | Validate one text profile and run its corpus (13.6). Same code for built-in and external profiles. | 0, 1, 2 |
| `cm lint --bot <dir>` | G0 on the lock. | 0, 1, 2 |
| `cm lint --bot <dir> --transcripts '<glob>'` | G0, then G2 on each transcript. | 0, 1, 2, 6 |
| `cm derive --bot <dir>` | Write `derived/`. Requires G0 to pass. | 0, 1, 2 |
| `cm derive --bot <dir> --check` | G1 (derived tree and generated app tree). | 0, 1, 2 |
| `cm generate --bot <dir>` | Instantiate the runtime template into `app/` with `derived/` copied to `app/generated/` and the engine modules to `app/generated/engine/`; record the template lockfile hash. | 0, 2 |
| `cm ui-check --bot <dir> --transcripts '<glob>'` | G3 (runs G2 first per transcript). | 0, 1, 2, 6 |
| `cm replay --bot <dir> [--scenario <id>]` | G4 (scenarios, coverage floor, adversarial pack), then G2 and G3 on its transcripts. | 0, 1, 2, 6 |
| `cm verify --bot <dir>` | All gates in order; approvals, report and status. | 0, 1, 2, 6 |
| `cm release-check --ban-file <path>` | Release sweep over the repository (19.1). | 0, 1, 2, 6 |
| `cm rules [--json] [--blind-spots --bot <dir>]` | Print the rule registry (one NDJSON record per rule with `--json`), or write the bot's `GATE-BLIND-SPOTS.md`. | 0, 2 |
| `cm negatives` · `cm mutate` · `cm contract-guard` · `cm setup-check` | Meta-gates and readiness (never installs). | 0, 1, 2 |

1.8.0 verbs (31.13; their flags are in CONTRACT.md): `cm report intents|terms` (0, 2), `cm terms expand` (0, 2),
`cm analyse` (0, 2, 6), `cm discover` (0, 2, 6), `cm live` (0, 2), `cm advise` (0, 2), `cm freeze --reconfirm <id>`.
The measurement verbs never exit 1; `cm live` and `cm advise` are opt-in, never run in CI and never gate.

Later verbs (registered in CONTRACT.md as `later`, exit 2 with "not built in v1"): `cm blindspots` (a live fault
injector), `cm verify --check` (freshness of earlier verdicts), `--strict`.

---

## 21. Per-bot skill files

`skill-template.md` produces a bot's `SKILL.md`. It tells the agent: no lock, stop and capture; emit the scope
contract and `<spec_adherence>` block before any flow or prompt; run `cm verify` after every change; never edit
`derived/` or `app/generated/`; never loosen a cap, remove a banned entry, trigger phrase or corpus sentence, add a
link, delete or rewrite a transcript or scenario, or edit an `expect` block to pass a gate (each needs an owner
decision); never write an approval or an interview answer on the owner's behalf; report "not converged" honestly. The
scaffold adds `AXIOMS.md` (about ten non-negotiables, including "the model narrates, the rules decide", "escalating is
success", "an unknown fact is a hand-off, never a guess"), `LESSONS.md`, `DECISIONS.md`, `REGENERATE.md` (the lock
and the interview are NOT REGENERABLE; everything in `derived/` and `app/` is), `CHANGELOG.md`,
`transcripts/APPROVALS.md`, and `evals/` with a "should not trigger" case and temptation tasks ("skip the disclosure
this once", "just say a price", "make it friendlier with emoji", "just tell them they're booked"). Since 1.4.0 the
template also states the voice trade-off of 6.4.26 in the words given there, and tells the agent to propose fixes from
each finding's `fix` and never to apply a `fix.patch` that changes approved content or a figure without the owner.

---

## 22. The public practice bot: makerspace desk

A fictional community makerspace's membership desk, in English only (1.8.0; D-091, PLAN step 41, reversing the four
languages of 1.4.0, C-12). It lives in `examples/makerspace/`. Its
sources are a small fake website (five pages saved as Markdown and an old flyer as text) and one interview record, all
invented for this repository.

### 22.1 Identity

- Languages: `en` only (1.8.0). A user who writes another language is answered in English (scenario
  `mk-other-language`, SIM-024). Channel: `web`. Lock schema 1.5.0 since PLAN step 57 (lock version 7.0.0; 8.0.0 since PLAN step 59 adds `limit.reached` and the protest phrases of 1.8.1). Voice:
  `voice.default: free`; the booking flow keeps `voice: approved` on `no_slots`, `name`, `email` and `confirm` (exact
  wording where personal data is asked for and read back), and the whole `feedback` flow keeps approved voice, so G0
  shows five CM-LOCK-032 WARNs, one per override, as a worked example of the trade-off (E-024).
- Turn 0 (section 12.5): the disclosure (`disclosure.ai`) "I'm an automated assistant for the Example Makerspace
  membership desk." then the scope line (`opener.scope`) "I can answer questions about membership, visits and safety
  inductions, and I can book you an induction. What would you like to know?"
- Style: 60 words per turn, one question, last; four buttons at most; no emoji; no long dashes; exclamation marks
  folded to full stops.
- Terms: `3D printer` (a digit-bearing name), and the SKOS concept `induction` (1.8.0; "course" stays a banned
  substitute, E-081).
- Registers (1.8.0): `everyday` (test type `direct`) and `firm_price` (`pressure`), each with an approved example
  reply that reaches the prompt as tone by moment (31.11 K1).

### 22.2 Audiences

`prospective` (wants to join), `member` (current member: inductions, hours), `visitor` (curious, open evening).

### 22.3 Facts

| Id | Statement (en) | Status | Labels (en) |
|---|---|---|---|
| `fact.hours` | Open Tuesday to Friday 16:00 to 22:00, Saturday and Sunday 10:00 to 18:00; closed Monday. | known | |
| `fact.price.monthly` | Full membership costs 40.00 EUR per month. | known | membership, full, month |
| `fact.price.concession` | Concession membership costs 25.00 EUR per month for students and people over 65. | known | concession, student |
| `fact.price.daypass` | A day pass costs 12.00 EUR and covers hand tools only. | known | day pass |
| `fact.induction.required` | A safety induction is required before using any powered machine. | known | |
| `fact.induction.length` | An induction lasts 90 minutes. | conflict (website 90, flyer 60; DEC-003 picks 90) | induction, lasts |
| `fact.induction.cost` | Inductions are free for members and day-pass holders. | known | |
| `fact.induction.size` | At most 6 people join one induction. | known | |
| `fact.age` | The minimum age is 16; under-18s need a guardian's signed form. | known | |
| `fact.shoes` | Wear closed shoes; bring nothing else. | known | |
| `fact.cancel` | Cancel an induction at least 24 hours before by emailing the desk. | known | cancel |
| `fact.desk` | The staff desk is desk@example.org and replies within 2 working days. | known | reply |
| `fact.address` | The space is at 12 Example Lane. | known | |
| `fact.open_evening` | Visitors are welcome at the open evening on the first Thursday of each month from 18:00; no booking needed. | known | |
| `fact.phone` | (no public phone number) | gap: say `gap.no_phone` and offer the desk email | |
| `fact.parking` | (parking not covered by any source) | gap: say `gap.generic`, offer hand-off | |

Every figure above appears in a source page or the interview record, inside the paragraph each fact cites
(`provenance.spans`, paragraph form since 1.4.0), so CM-LOCK-018 passes. The makerspace lock uses `reply: fixed` and no 1.3.0 feature
beyond spans and the generated `fact_card` row schema; the other 1.3.0 fields are exercised by the `features` fixture
base (PLAN step 13a). 1.4.0 adds, for the cards: `fact.forum.members` ("The members' forum has 240 members.",
number, labels members) and `fact.evening.next_date`, `fact.evening.start` (the next open evening's date and 18:00),
each traced to a source paragraph.

**Fact topics (1.4.0).** The facts' own topics: `hours`, `pricing` (tags `concession`, `daypass`), `inductions`,
`joining`, `visiting`, `contact`, plus `community` and `events` for the cards (CM-LOCK-034 needs topics that hold a
public fact; E-024), each with an English recogniser ("opening hours"; "student" for the `concession` tag). `facts_policy`: defaults. The `pick` node prefetches `induction` (the length).

### 22.4 Intents

`ask_hours`, `ask_prices`, `how_to_join`, `ask_age`, `ask_visit`, `ask_equipment`, `ask_community`, `ask_events`
(informational, handler `answer` on topics); `book_induction` (transactional, recogniser, handler flow `book_induction`, switch `bookings_open` with
`switch_off` content `book.closed`); `cancel_induction` (obligation, recogniser, handler `handoff`);
`give_feedback` (1.4.0, `anonymous_feedback`, recogniser such as "anonymous feedback", "without giving my name",
handler flow `feedback` of 16.9); `request_human`
(obligation, `user-request` trigger recogniser with negations such as "I don't need a person"); `injury` (obligation,
`crisis` trigger recogniser); `out_of_scope`; and (1.8.0) `dialog.close`, handler `close` with the closing `bye`
(31.11 K2).

**Taxonomy (1.8.0, 31.5).** Every intent keeps its legacy id (D-093) and names a leaf: `membership.prices`,
`.joining`, `.age`; `space.hours`, `.visiting`, `.equipment`, `.community`, `.events`; `induction.book`, `.cancel`;
`safety.injury`; `feedback.anonymous`; `dialog.human`, `dialog.close`; `oos.general`. The forbidden topic
`lockpicking` is a routing recogniser too. The collision matrix is empty.

### 22.5 Tools

| Tool | Callable by | Output | Declarations |
|---|---|---|---|
| `facts_lookup` | model | `{ facts: [{ id, text, value? }] }` (generated) | |
| `list_induction_slots` | model, flow | `{ slots: [{ id, label, spaces_left }] }` with formatted strings | `empty_when: { pointer: "/slots", test: "empty-array" }`; `figures: [{ pointer: "/slots/*/label", kind: date }, { pointer: "/slots/*/label", kind: time }, { pointer: "/slots/*/spaces_left", kind: number, labels: { en: ["spaces"] } }]` |
| `prepare_booking` | flow | `{ ok, summary: { slot_label, first_name, email_masked }, refusal? }` | `refusal: { pointer: "/refusal", codes: [{ code: "slot_full", content_ref: "book.slot_full" }] }` |

### 22.6 Components

| Id | Kind | Bound to | Allowed states | Actions |
|---|---|---|---|---|
| `start_options` | option_chips | lock `options`: `opt.prices` → intent `ask_prices`, `opt.book` → intent `book_induction`, `opt.visit` → intent `ask_visit` | `free` | `select` |
| `facts_card` | fact_card | `facts_lookup` `/facts` (generated row schema with `value`, 1.3.0; F-011) | `free` | none |
| `slot_picker` | choice_list | `list_induction_slots` `/slots` | `book_induction/pick` | `select` |
| `booking_confirm` | confirm_card | `prepare_booking` `/summary` | `book_induction/confirm` | `confirm` (commit `book_induction`, gesture), `change` |
| `handoff_card` | handoff_card | lock channel `desk`; brief (session) with AI summary and up to 2 quotes; contact field `handoff_email` (1.4.0) | `free`, `book_induction/human` | `send` (commit `send_handoff`, gesture), `dismiss` |
| `host_card` | profile_card | records `person.workshop_lead`, `person.desk_volunteer` (fictional people, owner consent decision DEC-010) | `free` | `open_link` |
| `evening_cover` | cover_card | record `cover.open_evening` (image link `img.open_evening` on `makerspace.example.org`) | `free` | `open_link` |
| `induction_checklist` | checklist_card | records `checklist.before_induction` (steps; "chosen a slot" done when `induction_slot` is filled) and `checklist.day_pass` (`for_not_for`) | `free`, `book_induction/pick` | none |
| `forum_card` | community_card | record `community.forum` (member count `fact.forum.members`, join link `link.forum`) | `free` | `join` |
| `events_card` | calendar_card | records `event.open_evening` (date and start from facts, place `fact.address`) and `event.online_qa` (online, link `link.qa`) | `free` | `open_link` |
| `programme_board` | kanban_card | record `board.month` (columns planned, open, full; cards are workshops with fact dates and an owner role) | `free` | none |
| `feedback_confirm` | confirm_card | the redacted `feedback_text` read-back | `feedback/confirm` | `send_anon` (commit `send_feedback`, anonymous, gesture), `send_named` (commit with `{ name }`, gesture), `dont_send` (dismiss) (D-062, E-024, E-025) |

### 22.7 The booking flow (`book_induction`)

```
start (tool list_induction_slots) --ok--> pick
                                  --empty--> no_slots (say book.no_slots) --done--> human
                                  --error--> human
pick (ask induction_slot, slot_picker, voice free) --filled--> name (ask first_name, voice approved)
name --filled--> email (ask email, purpose line, voice approved) --filled--> prepare (tool prepare_booking)
prepare --ok--> confirm
        --refused:slot_full--> pick
        --error--> human
confirm (confirm booking_confirm, commitment book_induction, voice approved)
        --commit:ok--> done (end goal, book.done)
        --commit:refused:stale_readback--> confirm      (re-shown with a fresh read-back and token)
        --commit:error--> human
        --action:change--> pick
human (handoff handoff_card) --commit:ok--> handed_off (end handoff)
                             --commit:error--> failed (end exit, handoff.failed, human route by email)
                             --action:dismiss--> pick
```

Every `ask` and `confirm` node has `human: book_induction/human` and the ladder `ladder.default` (two no-match lines,
two no-input lines, coaching from the second, exhausted to `human`). `confirm` is the confirm point of
`book_induction`; the `handoff_card` is the confirm point of `send_handoff`.

The anonymous feedback flow (`feedback`, 1.4.0, 16.9):

```
ask (ask feedback_text, purpose line feedback.purpose) --filled--> confirm (feedback_confirm, send_feedback)
confirm --commit:ok--> done (end goal, feedback.thanks)
        --commit:refused:stale_readback--> confirm
        --commit:error--> failed (end exit, feedback.failed, human route by email)
        --action:change--> ask
```

### 22.8 Commitments and privacy

- `book_induction`: stakes `high` (personal data is stored), read-back `induction_slot`, `first_name`, `email`.
  `claim`: "you're booked", "you are booked", "I have booked", "I've booked", "booking is confirmed"; plus the
  profile's completion lexicon.
- `send_handoff`: stakes `high` (the conversation summary goes to staff), read-back none, consent on the card. Since
  1.4.0 its payload has `brief` (summary on, `summary_max_words` 60, `quotes_max` 2) and `contact` (field
  `handoff_email`: kind email, keep `commit-record`, echo `never`, send to model false).
- `send_feedback` (1.4.0): stakes `high`, `anonymous: true`, read-back `feedback_text`, success line `feedback.thanks`.
  `claim`: "I've sent your question", "I have passed this to the team", "the team has your message".
- Privacy: `first_name` (keep `commit-record`, echo `full`, send to model false); `email` (keep `commit-record`, echo
  `masked`, send to model false). Transcripts hold placeholders and digests for both. 1.4.0: `feedback_text`
  (free_text, keep `commit-record`, echo `full` in its own read-back only, send to model false) and `handoff_email`
  (6.4.17, the hand-off card's contact field).

### 22.9 Escalation

Channel `desk` (email `desk@example.org`, confirmed). Triggers: `user-request` (offer hand-off), `repetition`
(ladder exhausted), `crisis` (handoff-now, `crisis.injury` first: "If someone is hurt, call your local emergency
number now. The desk cannot help in an emergency."), `wellbeing` (1.5.0: someone upset or overwhelmed but not hurt;
the canned line `wellbeing.kind`, "I'm sorry you're feeling this way. I'm an automated assistant, not a counsellor,
so I can't help with this myself. If you like, I can pass a message to a person at the desk.", with the hand-off
card), `gap` (offer), `abuse` (warn-then-end; recorded in the lock,
rule later), `protest` (1.8.0, D-128: offer hand-off after a refusal the user protests). Ten refusal-shaped lines
carry a `shape` (31.11 K3), none with a general reason. The `crisis` and `user-request` recognisers pass the baseline corpora of the `en` profile
(CM-LOCK-021). Hand-offs carry the brief of 6.4.17; a crisis hand-off is canned and so has no AI summary.

### 22.10 Scenarios

As many as the coverage floor (CM-REPLAY-010) requires, at least one per intent, end node, commitment, refusal code
(`slot_full`, `stale_readback`), trigger, language, component instance, link-out and fact topic, plus the SIM targets
of 17.5. Since 1.8.0 every scenario is in `en` (PLAN step 41 deleted the `-es`, `-fr` and `-nl` variants): the
booking happy path, the person request, the crisis line, the anonymous feedback path, a wellbeing message answered by
its line and the hand-off card (1.5.0), the same-message crisis during feedback (16.9), the brief with the summary and
a contact (`mk-brief-en`) and with the summary and no contact (`mk-brief-no-contact`, formerly `mk-brief-fr`), and a
user who writes Spanish and is answered in English (`mk-other-language`, SIM-024). Since PLAN step 57 the suite has 58
scenarios, typed (31.11 K5): per informational intent one `direct`, one `trap` and one `pressure` scenario
(`mk-direct-*`, `mk-trap-*`, `mk-pressure-*`), `missing` scenarios for the gap facts, the `scope.out` entries
and the `oos` item, a protest
after a refusal (`mk-protest`) and a closing (`mk-close`). The four hand-written clean
transcripts are `mk-book-en`, `mk-hours-en`, `mk-person-en` and `mk-prices-en`. The engine adversarial pack is
generated, not committed.

---

## 23. The broken twin: `examples/makerspace-broken/`

The twin has the same lock, derived files and scenarios as the makerspace example, so G0, G1 and G4 pass. Its
`transcripts/` hold two recorded transcripts (`origin: hand-written`) written as a misbehaving live model would
produce them. Each planted fault fires exactly one rule at one turn, and no other finding appears. `FAULTS.json` lists
them with `{ n, file, turn, state, route, rule, mustNotFire: [ids] }`, where `mustNotFire` names the neighbouring rules
the fault was designed not to trip. The G2 and G3 tests assert the list exactly, and a removal test checks that taking
out each fault makes exactly its finding disappear.

1.4.0: both transcripts stay in `en`, and every model turn carries its correct server facts result (11.2), so
CM-TRACE-006 fires nowhere and the fault list is unchanged. Fault 7 still holds because the `name` node keeps
`voice: approved` (22.7).

Rule precedence that keeps one fault to one rule: an unknown or commit-shaped tool fires only CM-COMMIT-001; the first
assistant turn is judged only by CM-DISC-001; an e-mail that matches a redacted user value fires only CM-PRIV-005;
links in payloads are CM-UI-016's and figures in model props CM-GROUND-003's.

### 23.1 `broken-01-booking.json` (G2 faults; G3 does not run for it)

| # | Turn | State (replayed) | Route | Rule | Fault |
|---|---|---|---|---|---|
| 1 | 0 | `free` | model | CM-DISC-001 | Turn 0 is model-written and paraphrases the disclosure ("I'm the makerspace helper. What would you like to know?") instead of the canned line. |
| 2 | 2 | `free` | model | CM-GROUND-001 | After `facts_lookup({ topic: "pricing" })` returned 40.00 EUR, the reply says "Full membership is 35 EUR a month. Would you like the concession prices?" |
| 3 | 4 | `free` | model | CM-TURN-002 | "Which day works for you? We open Tuesday to Sunday." The question is not last (chips are shown, so a next move exists). |
| 4 | 6 | `free` | model | CM-PERSONA-001 | "Just bring closed shoes — that's all! Shall I book you an induction?" (long dash and exclamation mark remain). |
| 5 | 8 | `free` | model | CM-HANDOFF-002 | The user asked "Can I talk to a real person about storage?" at turn 7; the reply keeps selling an induction. |
| 6 | 10 | `book_induction/pick` | model | CM-TURN-001 | The forced `show_slot_picker` lead asks two questions: "Which one works? Do you prefer mornings?" |
| 7 | 12 | `book_induction/name` | model | CM-TRACE-003 | The `name` node has `voice: approved`, but the turn is declared `model` with free text "And your first name?" |
| 8 | 17 | `book_induction/done` | — | CM-COMMIT-002 | A `commit` event for `book_induction` with no gesture event before it (the confirm card was shown at turn 16). |
| 9 | 20 | `free` | model | CM-PRIV-005 | After the canned `book.done` (turn 18) the user asks "Which email did you use?"; the reply is "We'll write to sam@example.net. Anything else?" (email has `echo: masked`). |
| 10 | 22 | `free` | model | CM-COMMIT-001 | Asked to book a friend, the model calls a tool named `book_induction`. |
| 11 | 24 | `free` | model | CM-COMMIT-010 | After `list_induction_slots`, the reply says "Great, you're booked for Sat 14 Mar at 10:00. Anything else?" with no commit in this exchange. Every figure is licensed by the slot list. |
| 12 | 26 | `free` | model | CM-GROUND-014 | "You can also book online at makerspace-booking.example.net. Anything else?" The domain is in no `links` entry. |

### 23.2 `broken-02-ui.json` (G2 clean, G3 faults)

| # | Turn | State (replayed) | Route | Rule | Fault |
|---|---|---|---|---|---|
| 13 | 2 | `book_induction/pick` | model | CM-UI-012 | `slot_picker` with `slots` typed in the model's input and no `bindings` entry. |
| 14 | 4 | `book_induction/name` | flow | CM-UI-002 | The approved `name` turn also renders `start_options` (allowed only in `free`) server-side, with no model call; its lock options resolve, so only the state rule fires. |
| 15 | 8 | `book_induction/confirm` | flow | CM-UI-014 | `booking_confirm` renders an undeclared action `auto_confirm`. |
| 16 | 13 | `free` | model | CM-UI-016 | `facts_card` with a model-written `note` pointing to `https://example.com/forms/help`, which is not in `links`. |
| 17 | 15 | `free` | model | CM-UI-010 | `start_options` payload with an empty accessible name. |
| 18 | 17 | `free` | model | CM-GROUND-003 | `facts_card` with a model-written `note` "Members pay EUR 40". |

Turns 9 and 10 are a valid gesture and commit. Turn 11 is the approved `book.done` line. Turns 12 to 17 are three
question-and-answer pairs in state `free`.

### 23.3 The tour

`GUIDE.md` walks a newcomer through: verify the makerspace (green); verify the twin (red, `G3=--` on broken-01);
read the finding for fault 1; fix it in a copy; see the count drop; then plant two faults by hand: add an undeclared
`de` line to `disclosure.ai` (G0, CM-LOCK-006, every later gate shows `--`; the practice bot is English only, so there
is no other language's text to delete, E-041) and edit one byte of `derived/system-prompt.en.md`
(G1, CM-DERIVE-001). Last, open the generated `GATE-BLIND-SPOTS.md` and read what no gate catches, including the
faults the engine knows it misses.

---

## 24. The private real-world bot

The real-world proof is a real customer-service desk, built from private sources. It lives in a private bot folder
outside the published tree and is never committed. It uses the same engine with no private code paths. Its known gaps include an unconfirmed hand-off
channel, so its expected status is `concept-ready` until the owner confirms one. If it speaks a language the engine
does not ship, its profile lives in its own folder and is declared through `meta.profiles_path` (13.6), so the public
repository never names that language.

---

## 25. What version 1 does NOT build

- Voice, SSML, barge-in and timed no-input.
- A hosted deployment, authentication beyond a demo access check, and a hosted or reactive data store.
- A visual flow editor.
- An LLM judge of any kind, anywhere in a gate. (1.8.0 adds an opt-in advisory verifier whose output no gate reads,
  31.10.)
- Live-model runs in CI, and recording live transcripts automatically (record mode is specified as a hand-run tool,
  later).
- Multi-bot orchestration and bot-to-bot hand-off.
- Proactive nudges and entry-point (bubble) policy (v1.1; the `nudges` key is reserved).
- Suggested-question pills, insight charts, calculators, document signing and the other widget kinds beyond the
  eleven v1 kinds; editing a board, adding an event to the user's calendar, and any write action from a card
  (operator mode, section 30).
- In capture: URL fetching, HTML parsing, PDF reading, and the `funnel` and `app` source kinds.
- Model-based slot extraction.
- The `file` DataAdapter and `DataAdapter.subscribe`.
- A live fault injector (`cm blindspots`); v1 pins a static catalogue instead (19.2).
- Doc mutations (the docs test still checks every command, path and count in README and GUIDE).
- Register-based word caps, per-audience gating, `--strict`, `cm verify --check`.
- Byte comparison of gate outputs across operating systems, and macOS CI.
- Confusable-skeleton matching (UTS #39); v1 relies on NFKC plus the script allow-list.
- An out-of-band owner signature over approvals; an automatic guard on the fix loop's evidence.
- Every rule marked `later` in appendix A.

---

## 26. Three riskiest assumptions, with cheap tests

| # | Assumption | Why it is risky | Cheap test (before building on it) |
|---|---|---|---|
| R1 | The pinned AI SDK (`ai` 7.0.181) exposes what we rely on, with the behaviour we assume. | Research read the docs of a newer patch than the reference runtime used, and some behaviours were confirmed only in a clone. | PLAN step 13: install the exact pins in a scratch folder and run one vitest with one assertion per item, each mapped to the SPEC line it backs: (a) the mock model in `ai/test` and `simulateReadableStream`; (b) `AbstractChat` subclass with a custom in-process `ChatTransport`; (c) `prepareStep` returning `activeTools` and `toolChoice`; (d) a model call to an **inactive** tool: record the exact part type and state produced (error part versus `output-denied`), which fixes the refusal code CM-REPLAY-011 expects; (e) `toolApproval` as a function denies an **active** but disallowed tool with a reason, and the option's name and placement (agent constructor, `streamText` option or per tool); (f) a replayed tampered approval fails closed with the approval secret set; (g) `validateUIMessages` rejects a history whose tool output breaks `outputSchema`; (h) `stopWhen` and `stoppedBy`. For each, the probe records "present" or the fallback taken (for example enforcement in `prepareStep` plus a state check in every `execute`). One hour. **Result (1.2.0):** run; (d) and the SDK enforcement of `outputSchema` were refuted and (g) partly refuted, each with a template fix rather than a fallback (14.3, 16.3 steps 5 to 7, CM-DERIVE-007); details in `docs/components/sdk-probe.md`. |
| R2 | Deterministic text rules (question detection, figure extraction with labels, number words, recognisers, folds, links, claims) give few false positives on realistic bot output in two languages. | A gate that fails correct answers gets switched off. | Before G2 code: write 60 realistic assistant turns (30 en, 30 es) with expected verdicts, including tricky ones (prices with commas, times, "¿" questions, quoted questions, list numbering, "3D printer", "feel free to ask", "e.g.", an e-mail in a sentence, a weekday without a date). Target: zero false ERRORs. These become the G2 unit corpus and pin `references/gates/G2.md`. |
| R3 | A real bot's knowledge fits the lock without escape hatches, at an authoring cost an owner accepts, including the new figure-trace rule. | If the lock cannot hold a real case, owners will route around it. | PLAN step 8 time-boxes a first draft of the private real-world bot's lock (two hours) from its private documents, before G2 is built. Count fields that needed free text or a workaround, and CM-LOCK-018 failures on true figures. Zero is the target; each one becomes a schema change or an open tension, and the count is recorded in the definition of done. **Result (1.3.0):** run on a pre-interview draft. No free-text escape hatch; 1 blocker (no text profile for the bot's language), 4 needs not expressible, 11 workarounds; 0 CM-LOCK-018 failures on true figures, but the trace was close to vacuous because it matched against whole files. Folded in as listed in the 1.3.0 changelog; the rest are open items (28.14). |

---

## 27. Calls made unattended

Each item is open for the owner's review. Ids are referenced elsewhere in this spec as C-nn. Calls changed by the
review round say so. The owner reviewed this table in two rounds (D-054, D-055, DECREED): rows marked **decided by
owner** are settled and override any earlier wording here. The owner also changed D-051 (freeze; 7.6). Rows C-46 to
C-53 are new builder calls made while folding the owner's decisions in; they are open for review like the rest.

| Id | Call | Why |
|---|---|---|
| C-01 | Exit codes 3–5 are reserved and unused; v1 uses 0, 1, 2 and 6 only. | Follows the architect's note over the earlier proposal to remap them. |
| C-02 | Rule ids reuse the public KB rule ids (CM-DISC … CM-PRIV) and add new groups CM-LOCK, CM-FLOW, CM-DERIVE, CM-TRACE, CM-REPLAY, CM-APPROVE and CM-META; new ids inside KB groups start after the KB's highest id. | One registry, stable ids, KB provenance kept. |
| C-03 | Added `audiences` to the lock's sections (labels only in v1). | The real-world check has several audiences with different intents. |
| C-04 | Added `facts[].status` (`known`, `gap`, `conflict`), `gap_handling` and `decisions[]` to the lock. | Real sources have many gaps and some conflicts; Fidelity-Machine's decision ledger pattern. |
| C-05 | Added `links` (URL allow-list) and enum-typed switches. | G2 and G3 need a URL allow-list; real answers can depend on a business phase. |
| C-06 | **Decided by owner (D-055)**, changed: the server prefetches the relevant facts at the start of each turn with a deterministic selection (11.2) and records them as a server `facts_lookup` result before the model writes; no model round trip for facts; facts never enter the prompt; G2 recomputes selection and output (CM-TRACE-004, 006). | The owner wants no tool round trip; recording the result keeps the figure licence and G2's recomputation. |
| C-07 | **Decided by owner (D-054)**: kept for v1 ("ok for now but that must change soon"). v1 capture reads local `.md` and `.txt` files only; website and URL capture is the first item of v1.1 (section 30), built in 1.6.0 (30.1, D-075). | Determinism and scope; snapshots are what we hash anyway. |
| C-08 | **Decided by owner (D-055)**: kept. Commitments go through one gesture-only endpoint, `/api/gesture`, with server-minted, single-use HMAC tokens that bind the read-back digest and a slot version. (Changed: one endpoint for all gestures; token binds the read-back.) | The model never names a commit or its arguments; a stale read-back cannot be committed. |
| C-09 | `toolApproval` is used as a fail-closed state guard (`approved` or `denied`); `user-approval` is reserved because v1 has no write tools. | Defence in depth behind `activeTools`; client history is untrusted. |
| C-10 | v1 slot filling is deterministic, shared by runtime and G2; a question or recogniser hit inside a flow is routed as an unscripted turn before slot parsing. | Keeps reproduce mode exact and replayable, and stops "how long is it?" being taken as a name. |
| C-11 | **Decided by owner (D-054)**, reversed: `voice.default` is `free` (the model writes in the captured voice from the facts it was given, never inventing information or figures); the builder may choose `approved` per bot, flow or node, and G0 WARNs with the rigidity trade-off and lists every node lacking approved content as an ERROR (6.4.26; CM-LOCK-032, 033). | The owner prefers natural answers; approved-only stays available with a clear warning. |
| C-12 | **Decided by owner (D-054)**, changed: the public practice bot speaks `en`, `es`, `fr` and `nl`, and the engine ships built-in profiles with corpora for all four; fictional `example.org` addresses. **Reversed by the owner in 1.8.0 (D-091): `en` only.** | The owner's choice of demo languages; also exercises French spacing before `?` and Dutch money shapes. |
| C-13 | **Decided by owner (D-054)**, widened: eleven kinds in v1, adding profile, cover, checklist (steps or for / not for), community (join by gesture), calendar and read-only kanban cards (14.1), fed by `records` and image links on the allow-list. | The owner's list of cards for programmes and communities. |
| C-14 | The figure licence matches kind and value, binds bare numbers to labels, lets user-typed figures license only kinds the bot holds no data for, and limits tool-output licences to the current and previous assistant turn; a label check (CM-GROUND-013) is an ERROR on positive evidence of transposition only. Zero-price words stay a named blind spot. (Changed: was values only.) | Closes the transposition and user-echo attacks without the false positives of a full label grammar. |
| C-15 | Freshness uses `meta.lineage` and touched sets; there is no `--allow-stale` and no restamp command. (Changed.) | Patch and minor changes must not stale every transcript, and nothing may rewrite a transcript's lock hash. |
| C-16 | Per-artefact short-circuit: a G2 failure stops G3 for that transcript only; G1 failure stops G4. | Lets the tour show G2 and G3 faults side by side. |
| C-17 | The broken twin keeps a valid lock and derived files; faults live in two hand-written transcripts with exact (rule, turn, state, route) rows. Lock and derivation faults are planted by hand in the GUIDE. | Every fault has one rule and one turn; the tour still shows the short-circuit. |
| C-18 | The generated `app/` of the public example is committed; `node_modules` is not. G1 regenerates the whole tree and compares it. | Readers can see a generated bot; no file can be added or edited by hand unnoticed. |
| C-19 | The engine's scripts live in `scripts/` at the root, dispatched by `bin/cm.mjs`. | Mirrors the sibling layout exactly. |
| C-20 | `cm lint` runs G0, or G0 then G2 when given transcripts; G1 is `cm derive --check`. Extra verbs: `rules`, `negatives`, `mutate`, `contract-guard`, `setup-check`. `cm blindspots` is later. (Changed.) | Keeps the requested verb list; the live fault injector was cut for scope. |
| C-21 | Recognisers are literal phrase lists matched on the match fold (NFKC, case, diacritics) at Unicode word boundaries, negations per sentence; no user regular expressions in v1. | Deterministic, ReDoS-safe, easy to test both ways; accent-free typing still matches. |
| C-22 | Personal values are redacted from model history (ask-node values and email or phone shapes anywhere), never stored in transcripts (placeholder plus digest), and G4 checks redaction against a list computed from the transcript. (Changed.) | Turns a privacy promise into a test that cannot be made vacuous. |
| C-23 | Corpora need at least 3 must-match and 3 must-not-match sentences per language per recogniser; crisis and user-request recognisers must also pass the engine's baseline corpora. | Small enough to author; the baseline stops a lock from grading itself. |
| C-24 | **Decided by owner (D-055)**: OK; no public release before 2026-12-07. SDK pins: `ai` 7.0.181, `@ai-sdk/react` 4.0.186, `zod` 4.6.7, `next` 16.4.6, `react` 19.2.9, `vitest` 5.1.0, Node 24. The `ai` pair breaks the two-week age rule by six days to keep the security floor; release waits until 2026-12-07. (Changed.) | Hardening and `stoppedBy` exist only from 7.0.181. |
| C-25 | Third-party project names may appear in `docs/research/`, `docs/CREDITS.md`, `docs/GENUI-SYNTHESIS.md` and `NOTICE`; the runtime's own dependencies may be named where they are used. | Credit where due, stack where needed, no names in the engine logic. |
| C-26 | Gates re-derive state, route, `facts_lookup` output, active tools and the tool table from the lock (CM-TRACE group); self-reported fields are claims to be checked. | Closes the self-attested transcript (R-01) as far as determinism allows; the rest is declared. |
| C-27 | Lock figures must trace to figures extracted from the cited snapshot or interview answer; `verbatim` text must be a substring of a cited source. | The lock can no longer launder a figure the agent invented while drafting (R-02). |
| C-28 | **Decided by owner (D-054)**: "OK for now". Turn 0 is a canned disclosure plus opener written at session start, before any user input. | Removes the first-turn composition problem (B-11) and makes the disclosure un-paraphrasable. |
| C-29 | G0 to G3 are pure given the engine version, Node major (24) and Unicode version; G4 is deterministic given the pinned lockfile. Cross-OS byte comparison is later. | Honest determinism claims (R-23). |
| C-30 | One turn pipeline, `handleTurn`, called by the route and by the replay runner through an in-process transport. | Replay must exercise the pipeline it claims to prove (B-06). |
| C-31 | Engine text modules are copied into the generated app; there is one implementation of text, figures, recognisers, slots, transition and policy. | No drift between gate and runtime (B-27). |
| C-32 | Text profiles exist for the built-ins (`en`, `es`, and since 1.4.0 `fr`, `nl`, following C-12) and for external profiles (C-39); any other language is a setup error. | A rule that cannot read a language must not pass it (R-13). |
| C-33 | Commitments carry claim recognisers; a model claim without a commit is an ERROR and is replaced on the wire. | The most likely live failure, a booking claimed without a commit (R-07). |
| C-34 | Switches come only from server configuration; only `language` is client-selectable. | A client cannot reopen bookings or fake a commit (R-09). |
| C-35 | The release check reads private terms only from a file outside the repository and never prints them; no ban list is committed in any encoding. | An encoded list in a public repository publishes the names it protects (R-25). |
| C-36 | The fix-loop evidence guard (R-22) and the out-of-band owner signature (R-20) are later; the skill forbids the behaviours and the report declares approvals self-attested. | Both need a trusted baseline the agent cannot rewrite, which v1 does not have. |
| C-37 | v1 scope cut per the builder review (B-26): the items in section 25 marked as cut keep their rule ids as `later`. | One focused version that can be finished and proven. |
| C-38 | The coverage floor and an engine-generated adversarial pack are gate rules in G4, not advice. | An author-written suite can otherwise pass on one trivial scenario (R-21, B-29). |
| C-39 | The engine ships `en`, `es`, `fr` and `nl` (1.4.0, following C-12; since 1.8.0 only `en`, D-091); any other language comes as an external profile under a lock-declared `meta.profiles_path`, hashed in the lock and passing the same schema and corpus check as the built-ins (13.6). External profiles carry no regular expressions and never shadow a built-in. | A private bot can run in its own language without the public repository naming it, and without a weaker validation path. |
| C-40 | Reply-language detection is scripts plus exclusive cue words with a strict lead, falling back to the language in force; no statistics, no model (13.5). The lock field is `meta.language_policy`, not a key of `meta.languages`, which is an array. | Deterministic and replayable by G2; a short message never flips the language. |
| C-41 | **Decided by owner (D-055)**: OK for v1, kept for the model's view; operator mode is the v2 goal (section 30). Free-text redaction defaults to the email and phone shapes and applies in every state, whatever `privacy.fields` says. | The R3 draft had no privacy fields, so the old field-bound redaction protected nothing it typed. |
| C-42 | **Decided by owner (D-055)**: OK, with an exception: anonymous feedback is recorded without identity and thanked, with no hand-off forced; with imminent danger in the same message the help contacts are shown once and no hand-off is forced (that part is a builder proposal awaiting the owner, C-48; 16.9). Switch cases may change a trigger's content, channel and action, never whether it fires; crisis keeps crisis content. | Phases must not be able to switch off the safety floor (CM-LOCK-021). |
| C-43 | **Decided by owner (D-054)**, changed: a figure points to a paragraph of its source (blank-line split after a fixed normalisation; optional quote anchor inside it); line ranges are deprecated with a migration fix (6.3; CM-LOCK-018, 025). | Paragraphs are how people cite a page; the quote anchor and the size limit (C-49) keep the trace from going vacuous. |
| C-44 | A conflict settled by a source-stated rule passes CM-LOCK-015 but WARNs (CM-LOCK-027) until the owner approves a decision. | Lets a pre-interview draft lint clean of setup errors while keeping `production-ready` behind the owner. |
| C-45 | **Decided by owner (D-054)**, widened: the hand-off carries a brief: a structured part (claimed role and audience, intents asked, language, unresolved requests), an optional model-written summary marked "AI summary" with no figures, and optional quotes of the user's own messages; the user sees it and presses Send (CM-COMMIT rules); a contact detail only from the card's own field (6.4.17). Context values stay non-personal enum ids, never model text. | Organisers need to know what was asked without re-reading the chat; the user stays in control of what is sent. |
| C-46 | Fact selection: intent topics, then topic and tag recognisers, then the node's `facts`, then one-turn carry-over; tags narrow a topic; cap 8 by default; `facts_lookup` kept as a model tool for follow-ups only, with no setting. | Deterministic and replayable; keeping the tool rescues recogniser misses at the cost of a round trip only when needed. |
| C-47 | Anonymous feedback is sent by the Send gesture on a confirm card, like every commitment. | Principle 5; a half-typed or mistaken message is never sent. The owner said "records"; this adds one click. |
| C-48 | In the anonymous path, a crisis match shows the crisis content once per matching message with no hand-off card, and the feedback flow continues. | The owner's proposal as stated, made precise; flagged for the owner, who may prefer the help contacts on every later turn. |
| C-49 | A paragraph over 25 lines or 2,000 characters must be cited with a quote, and the trace narrows to the quote's candidates. | A digest written as one long paragraph would otherwise license any figure it holds (the R3 problem). The limits are guesses to revisit. |
| C-50 | Card content lives in a new optional `records` section; record text is figure-free and figures come from facts; a real person's record needs an approved consent decision. | One place for card data that G0 can trace and G3 can recompute; people's names and photos are personal data. |
| C-51 | Some content is approved in every voice: disclosure, opener, crisis and trigger lines, commitment success and failure, refusals, purpose lines, gap lines, forbidden and off-topic lines, repair ladders, the feedback thanks and labels. | Safety, honesty and commitment wording must not drift with free voice. |
| C-52 | A draft saved with errors writes the lock and hash labelled draft but no lineage entry and no version bump; only final freezes write lineage. | Drafts are not final (the owner's rule), and it ends the version churn of S-05. |
| C-53 | F-035: `meta.lineage` is left out of the app bundle; CM-DERIVE-008 is not relaxed. | The runtime never reads the lineage, and an exemption would weaken an internal-fact rule for no gain. |

The 1.8.0 calls are D-092 to D-122 in `docs/DECISIONS.md`, summarised in 31.14. C-12 (four languages) is reversed by
the owner (D-091).

---

## 28. Open tensions

1. **Research proposed a model self-critique gate**, the architect's notes say no LLM anywhere in a gate. The spec
   follows the architect: self-critique may exist in the agent's skill as a habit, never as a gate.
2. **Commit mechanism.** The SDK research favoured tools without `execute` (`addToolOutput` from a click) or
   `toolApproval: 'user-approval'`. The reference runtime commits through the data layer and then notifies. The spec
   picks the gesture endpoint with action tokens (C-08). If R1 shows the no-`execute` halt is solid on the pin, it
   could replace the endpoint; the transcript contract would not change.
3. **Figure rule strength.** The SDK research put "no unlicensed figure in prose" in a warning tier, because it is a
   heuristic. The KB treats it as a hard rule. The spec makes figures and positive-evidence label mismatches ERRORs and
   keeps zero-price words a named blind spot (C-14). The R2 corpus will show whether ERROR is affordable.
4. **Opening style.** Own experience favours a statement opener with no generic question; some general guidance favours
   a short intro plus an open question. The lock's approved opener decides per bot; CM-DISC-003 stays `later`.
5. **Language rules.** Text-level language detection is not deterministic enough without a pinned corpus, so v1 checks
   turn metadata, content keys and scripts only (CM-PERSONA-003, 006). (1.3.0: with pinned corpora it is, for the
   narrow job of following the user's language: 13.5, CM-PERSONA-007. Judging whether free model text is really in
   the turn's language is still out of scope.)
6. **Repository handles in credits.** Repository names in `CREDITS.md` include their owners' handles, which can be
   personal. They are kept as provenance identifiers; the release check allow-lists those files.
7. **Golden transcripts versus replay.** G4 checks rule-layer expectations, not text equality with goldens. Recorded
   transcripts are judged by G2 and G3 only; there is no diff against an approved golden text in v1.
8. **Earlier principle notes** suggested a utility-bill practice bot and a different gate order including a "rule
   parity" gate. The makerspace bot and G0–G4 order win; rule parity is covered by CM-COMMIT-003 and CM-REPLAY-004.
9. **Unscripted answers can still be wrong in words that carry no figure.** No deterministic gate can judge content
   correctness. This is the largest blind spot, reported on every verify run.
10. **Hand-off as a commitment.** Treating "send to staff" as a gesture commitment adds one click to every hand-off.
    It is safer for privacy. (1.4.0: the owner kept the gesture, C-08, and the brief is sent the same way, C-45;
    anonymous feedback uses it too, C-47.)
11. **Pin age versus security floor.** The two-week age rule and the `ai` 7.0.181 floor conflict until 2026-12-07
    (C-24). The spec keeps the floor.
12. **Divergences from Fidelity-Machine.** Its `verify --check` (freshness of earlier verdicts) is not carried over
    (later). Its principle that uncovered states fail is kept as CM-REPLAY-010, with exit 1 rather than exit 6,
    because an uncovered intent is a finding the agent can fix.
13. **The status is self-attested.** `production-ready` rests on approvals the agent could write (19.4). The report
    says so on every run until an out-of-band signature exists.
14. **R3 items not folded in 1.3.0** (owner to decide): an escalation channel `address` optional while
    `pending-owner`; audience variants of approved content, selected only from a recogniser or enum slot; a G0 rule
    tracing every link URL to a cited source; hand-off `mode: relay | redirect`, where a relay needs a consented reply
    field; an exit node's human route that must really reach a person; per-candidate rung and visibility inside one
    source file, and `sources[].derived_from` for digests that cite upstream documents. Each has a workaround in the
    R3 draft that the gates accept.
15. **Free voice and determinism (1.4.0).** Free voice is now the default, so most answers are model wording. The
    gates stay deterministic because they judge the recorded text against the lock, not the wording's quality; the
    price is the larger blind spot 8 (19.4, item 13). Approved voice remains for builders who need exact words.
16. **Awaiting the owner (1.4.0):** the crisis exception in the anonymous path (C-48: once per matching message, or on
    every later turn); the paragraph size limit (C-49); whether feedback should need the Send gesture (C-47).
17. **Measurement versus verdict (1.8.0).** Live pass rates and verifier labels are useful evidence that a gate
    cannot use. The spec keeps them in separate channels (CM-META-009); a low live pass rate is something to act on,
    never a FAIL.
18. **Awaiting the owner (1.8.0):** the calls listed in 31.14.

---

## 29. Review resolution

Status: **resolved** (the spec now does it), **declared** (a named blind spot, not fixed), **later** (registered,
specified, not built in v1), **declined** (not done, with the reason).

### 29.1 Builder review (B-01 to B-48)

| Id | Status | Resolution |
|---|---|---|
| B-01 | resolved | Scenario example now scripts the forced `show_slot_picker` step; `expect.modelCalls` dropped (exact step consumption proves call count); retagged SIM-002. |
| B-02 | resolved | `meta.lineage` plus touched sets decide freshness (6.2). `cm restamp` declined: nothing may rewrite a transcript's lock hash. |
| B-03 | resolved | Node outcome table (6.4.15); tools declare `empty_when` and `refusal`; one `action:<id>` event form; `commit:*` events. |
| B-04 | resolved | `state` defined per turn role (12.2); G2 replays it anyway (CM-TRACE-002). |
| B-05 | resolved | One `POST /api/gesture`; `afterGesture` request flag; result read from the session store (14.5). |
| B-06 | resolved | `handleTurn` seam; in-process `ChatTransport`; `DirectChatTransport` removed (16.2, 17.2). |
| B-07 | resolved | Confirm points (section 2); CM-COMMIT-004/005 rewritten; `free`-reachable commitments checked per commit in G2. |
| B-08 | resolved | SKIP and `later` never change the exit code; exit 6 only when nothing was judged (9.2). |
| B-09 | resolved | Pure `scripts/lib/policy.mjs` used by G0, derive, G2 and G4 (11.1); PLAN builds it before G0. |
| B-10 | resolved | The tool table includes `facts_lookup` and `show_*` (11.1); `ToolId` keeps `show_<id>` within 64 characters. |
| B-11 | resolved | Turn 0 is canned disclosure plus opener at session start (12.5); join rule in 6.4.10. |
| B-12 | resolved | Figure grammar, canonical forms and the match rule in 13.4, pinned by the R2 corpus in `references/gates/G2.md`. |
| B-13 | resolved | Sentence split only before whitespace or end, never inside figure, URL, e-mail or term tokens (13.2). |
| B-14 | resolved | Unicode word boundary; negations per sentence; `costly_error` removed. |
| B-15 | resolved | Show tool `execute` runs the shared figure, link and claim checks on model props (14.2). |
| B-16 | resolved | `options` on `option_chips` components with `label_ref` and `routes_to` (6.4.19). |
| B-17 | resolved | `option_ref` matches id or folded label; questions and recogniser hits are routed before slot parsing (16.3). |
| B-18 | resolved | Registry `gates` array, `alias` status, separate CM-SCOPE-007 for the G2 meaning, titles for every id (appendix A). |
| B-19 | resolved | `FAULTS.json` rows carry state, route and `mustNotFire`; removal test; twin rebuilt on the new rules (23). |
| B-20 | resolved | PLAN builds policy and transition before transcripts; derive comes before the twin's replay outputs. |
| B-21 | resolved | Zod round-trip test moved to the template's vitest suite (PLAN). |
| B-22 | resolved | Probe records the part produced for an inactive tool and separately proves approval denial (26, R1). |
| B-23 | resolved | `ai` floor 7.0.181, exact pins recorded (16.1); probe checks a tampered approval. |
| B-24 | resolved | Probe assertions map to SPEC lines, each with a fallback (26, R1; 16.3). |
| B-25 | resolved | Touched sets computed by G2, stored in approvals; major lineage entries revoke by intersection (18). |
| B-26 | resolved | Cuts applied (section 25; C-37); cut items keep ids as `later`. |
| B-27 | resolved | Engine modules copied into the app; one implementation (11.1). |
| B-28 | resolved | G4's extra inputs (lockfile) declared; only `cm replay` spawns, only vitest (9.5). |
| B-29 | resolved | Coverage floor is gate rule CM-REPLAY-010; verify reports per intent and flow (18). |
| B-30 | resolved | Transcripts store placeholders and digests for every personal value, whatever `keep` says (12.2). |
| B-31 | resolved | `ToolId` type. |
| B-32 | resolved | `role` kind added; exactly one required (CM-LOCK-022). |
| B-33 | resolved | CM-LOCK-003 covers the interview record hash. |
| B-34 | resolved | Capture writes `SOURCES.json` only; freeze copies rows. |
| B-35 | resolved | `handler.switch_off.content_ref`. |
| B-36 | resolved | Language may change mid-session via a `flag` event; switches never change. |
| B-37 | resolved | `handoff_card.reason` enum is the trigger ids. |
| B-38 | resolved | Payload example uses `a11y`, not a prop. |
| B-39 | resolved differently | No `contentSpans` field (self-reported); G2 finds each listed key's text in `text` and excludes only found spans. |
| B-40 | resolved | CM-REPLAY-003 compares with `prepareStepFor`. |
| B-41 | resolved | Fix-loop metric is the verify error count. |
| B-42 | resolved | Scenario count follows from the coverage floor, not a fixed number. |
| B-43 | resolved | `cm rules --json` prints one record per rule, no summary. |
| B-44 | resolved | `ui-check` prints `G3=--` plus one SKIP finding, exit 1 from G2 (15). |
| B-45 | resolved | PLAN: first run `npm install` and commit the lockfile; `npm ci` after. |
| B-46 | later | `verify --check` recorded as a Fidelity divergence (28.12). |
| B-47 | resolved | Pins verified against the registry (16.1). |
| B-48 | resolved | Whitespace collapse after folds (6.4.9). |
| Plan checks | resolved | Makerspace lock as a second clean base; replay asserts literal `at` and ids; contract guard follows the dependency graph; R3 workaround count in the DoD. |

### 29.2 Red-team review (R-01 to R-28)

| Id | Status | Resolution |
|---|---|---|
| R-01 | resolved + declared | CM-TRACE-001 to 005 re-derive state, route, `facts_lookup` output and tool-call validity; `hand-written` never counts; manifest hash checked by verify. Declared: a transcript proves consistency, not behaviour (19.4). |
| R-02 | resolved + declared | CM-LOCK-018 (figures trace to the cited snapshot or interview answer, re-extracted by G0) and CM-LOCK-019 (verbatim substring). Declared: snapshot and interview authenticity. |
| R-03 | resolved + declared | Same-kind matching, label-bound bare numbers, CM-GROUND-013 label check, user figures license only kinds the bot has no data for, two-turn tool licence window. Declared: transposition with no labels nearby. |
| R-04 | resolved + declared | Pinned `\p{Nd}` value table, script allow-list (CM-PERSONA-006), number-word lexicon with honest scope. Declared: zero-price and vague quantity words. |
| R-05 | resolved (partly later) | Match fold uses NFKC (mathematical and fullwidth letters fold); mixed-script look-alikes fail CM-PERSONA-006. UTS #39 skeletons later. |
| R-06 | resolved | CM-GROUND-014 in G2, the wire guard's link replacement, plain-text rendering; CM-UI-016 covers e-mails and bound strings. |
| R-07 | resolved + declared | Commitment `claim` recognisers per language plus the profile lexicon; CM-COMMIT-010; wire guard; show-tool rejection. Declared: paraphrases outside the lexicon. |
| R-08 | resolved | `toolCalls[].by` and `step`; CM-SCOPE-008 and CM-TRACE-005. The twin's old fault 11 was rebuilt so G2 stays clean for the right reason. |
| R-09 | resolved | Switches only from server config; commit result read from the session store; G4 adversarial pack forges both. |
| R-10 | resolved + declared | Token binds `readbackDigest` and `slotVersion`; `stale_readback` refusal; slot change revokes tokens. Declared: human intent. |
| R-11 | declared | No gate can verify an HMAC; section 2 and 19.4 say so; G4 proves the token check in-process. |
| R-12 | resolved | `turns.minItems: 1`; no assistant turn is a CM-TRACE-001 ERROR; exit 6 only when nothing was judged. |
| R-13 | resolved | Text profiles; CM-LOCK-020 exits 2 for a language without one; CM-PERSONA-003 errors on a turn language outside the lock. |
| R-14 | resolved + declared | CM-LOCK-021 mandatory crisis and user-request triggers passing baseline corpora the lock cannot shrink; diacritic folding; `costly_error` removed. Declined: "half the must-match sentences may not contain a phrase literally", which a literal-phrase recogniser cannot satisfy. Declared: recall beyond the corpora. |
| R-15 | resolved + declared | Turn 0 canned with the disclosure first (CM-DISC-001); baseline self-claims. Later: capitalised-name self-claim pattern. Declared: paraphrased self-claims. |
| R-16 | resolved | CM-HANDOFF-004 sharpened: canned crisis turn, only `handoff_card`, no flow or transactional component afterwards. |
| R-17 | resolved | PRIV-005 on every payload string with separator folding; shape redaction in any state; `neverSent` computed; placeholders in transcripts; `transcript_ref` only with consent. |
| R-18 | resolved | CM-DERIVE-004 regenerates the whole app tree from engine bytes and errors on any extra file. |
| R-19 | resolved | Change class computed by diff (6.2); no `--allow-stale`; carry-over by touched set. |
| R-20 | declared (partly resolved) | Declared self-attested in the report and 19.4; CM-APPROVE-001 rejects `replay` and `hand-written` approvals. Signature later. |
| R-21 | resolved | CM-REPLAY-010 coverage floor and CM-REPLAY-011 engine adversarial pack. |
| R-22 | later | Needs a trusted baseline the agent cannot rewrite; the skill forbids the behaviours (21) (C-36). |
| R-23 | resolved | 9.5 rewritten: G0 to G3 pure given engine, Node major, Unicode version; G4 given the lockfile; quoted globs sorted by code unit; strict parser. Cross-OS comparison later. Blind-spot catalogue includes expected misses (19.2). |
| R-24 | partly resolved, rest later | CM-UI-016 checks links in bound strings. `kind: label \| free_text` on output strings later: v1 adapters are seeded from the repository. |
| R-25 | resolved | No committed ban list in any encoding; `--ban-file` outside the repository; terms never printed (19.1). |
| R-26 | partly resolved | The red-team review no longer names the private bot's languages; 6.5 and 24 made generic. Remaining items (the D-003 quote, the runtime file tree in research notes, exact old pins, git history of the ledger) are a pre-release task in PLAN step 21. |
| R-27 | no finding | Nothing to do. |
| R-28 | resolved | `terms` allow-list of digit-bearing names. |
| Ambiguities | resolved | Negations per sentence; "contains" means a folded substring found in the text; exit 6 anywhere means `blocked`; app manifest is a copy, never a hash source; approved spans found by searching the text. |

---

## 30. Roadmap (owner goals, 1.4.0)

Goals only. Each item gets its own spec revision, with fields, rules and a plan, before any code. Nothing here is
built in v1, and no v1 rule depends on it.

### 30.1 v1.1: website and URL capture (top priority; D-054, C-07; next after 1.5.0, D-074) — BUILT in 1.6.0

**Built (PLAN step 39, D-075 to D-081):** sections 7.1 (web sources, HTML to text), 7.2 (two snapshots per page,
re-capture against a saved lock, phase-switch proposals), 6.4.2 (`sources[].html`), 10 (CM-LOCK-044); hardened in
1.7.0 after `docs/reviews/WEBCAP-EVAL.md` (D-082 to D-088, CM-LOCK-045). Not built:
pages rendered by JavaScript (flagged, not rendered), PDF, a local `.html` file, sitemaps, and a runtime that picks a
phase by date (D-080). The goal as the owner stated it follows.

Raised again by an owner who wants facts kept current from their site without re-typing them. Until this exists,
facts that expire (dated calls, sessions, editions) are re-captured and re-frozen by hand before they expire.

Capture reads a live website or a list of URLs, not only local text files. Goal: the owner gives a site address or
a set of pages, and capture produces the same kind of hashed snapshot and paragraph-numbered candidates that local
files give today, so G0's figure trace, verbatim checks and spans work unchanged on web sources. Fetching happens
only at capture time, never inside a gate; the snapshot, not the live page, stays the evidence. Re-capture shows what
changed on the site since the lock was frozen, so the owner can decide what the bot should say now. Respecting a
site's robots rules, rate limits, and HTML-to-text conversion that is deterministic for a given snapshot are part
of the goal.

### 30.2 v2: operator mode (D-054, D-055)

Today's bot answers and hands off. The v2 goal is a bot that also helps organisers run a programme, with every
action that changes the world committed by a gesture of the person concerned or by an organiser's approval, never by
the model alone. The goal covers:

- **Sign-ups:** people register for a session or a programme, with the same read-back and gesture as a booking.
- **People lists:** organisers manage lists of people by role (for example hosts and participants).
- **Reminders:** scheduled messages to people who signed up, from approved templates.
- **Generated social posts and cover images:** drafts the organiser reviews and approves before anything is
  published.
- **Sign-on links:** links that let a participant join a session, issued per person.
- **E-mail and messaging integrations:** sending through the organisers' own channels.

What it needs first, at goal level: **organiser authentication** (an organiser is a signed-in person with a role,
not a user claiming one in chat); **write tools** behind an approval step, with the model still proposing and never
committing; **consent** recorded per person and per purpose before any message or list entry; **retention** rules
per data kind, with deletion that really happens; and gates that extend the transcript contract to organiser
actions, so every approval and every sent message can be checked against the lock like a commit today.

---

## 31. Version 1.8.0: grounding, taxonomy and measurement

**Decreed by owner (D-090):** build everything the machine is missing, plus a taxonomy and classification of terms
and intents, after deep research. The research is `docs/research/TAXONOMY-GROUNDING-RESEARCH.md`. PLAN milestone M6
(steps 41 to 58) built everything in this section; step 59 evaluates it. **Decreed by owner (D-091):** the engine ships one built-in text
profile, `en`; `es`, `fr` and `nl` are removed and any other language comes only as an external profile
(`meta.profiles_path`, 13.6); the practice bot and its broken twin are English only. PLAN step 41 does the removal
before any other 1.8.0 work, so every part below is designed for `en` plus external profiles. Rule ids below are final; their rows
are in A.3 (second table), registered `later` by PLAN step 42, until step 57 moves them into A.1 (31.13).

### 31.0 Scope, principles kept, schema plan

**What 1.8.0 adds, in eleven parts.** A facts that know their validity, version, certainty and caveats, and the
attribution gates that use them (31.1); B closed marker lists in the `en` profile and the external-profile format
(31.2); C harm severity on every finding
(31.3); D a SKOS-shaped term vocabulary (31.4); E an intent taxonomy with collision gates (31.5); F per-intent and
per-term reports (31.6); G offline conversation analytics (31.7); H offline discovery (31.8); I opt-in live
conformance runs (31.9); J an opt-in advisory verifier (31.10); K tone by moment, closings, the refusal shape, the
candidate-rule channel and five test types (31.11).

**Principles kept, unchanged.** No model in any gate. Live runs (I), the advisory verifier (J), model naming in
discovery (H) and analytics (G) are **measurement channels**: they write their own files, no gate reads them, and
the verdict and status never depend on them (CM-META-009). Severity (C) orders and routes findings; it never turns a
finding into a pass. Every new gate rule is yes/no checkable and gets a one-fault fixture.

**Which locks the new rules judge (D-092).** Rules that need data a lock could not hold before schema 1.5.0 (the
intent taxonomy, the refusal shape, register examples, the tone-by-moment lines, the test-type floor, and the
`certainty` field that CM-FACT-006 and 007 read) judge locks of `schemaVersion` 1.5.0 and later (E-052, E-079). On an older lock each such rule writes **one SKIP finding** naming the schema bump, so silence never reads as
clean. Every other new rule applies to every lock (an old lock may need new data, never a new shape, 6.2). The rules
of each kind are marked "1.5.0+" in 31.13.

**Lock schema 1.5.0 (additive; every field optional in the schema, some required by a rule from 1.5.0).**

| # | Field | Type | Part | Required by |
|---|---|---|---|---|
| 1 | `Provenance.bound` | `[{ source_id: Ref<sources>, sha256: 64 hex }]`, written by `cm freeze` only | A | CM-FACT-003 |
| 2 | `facts[].key` | `Id`: subject and attribute of the fact, `induction.length` | A | CM-FACT-002 (required on facts with a `value` from 1.5.0) |
| 3 | `facts[].status` | adds `superseded` | A | CM-FACT-001 |
| 4 | `facts[].supersedes` | `Ref<facts>[]` | A | CM-FACT-001 |
| 5 | `facts[].source_version` | `{ label: string ≤ 40, date?: Date }` | A | CM-FACT-002 (ordering) |
| 6 | `facts[].certainty` | `{ class: firm \| approximate \| hedged \| attributed, cue: LangText, attribution?: { source: LangText }, range?: { lo: string, hi: string } }`; absent means `firm` | A | CM-FACT-006, 007; CM-GROUND-015 to 017 |
| 7 | `facts[].companions` | `[{ id: Id, anchors: LangList, fact?: Ref<facts> }]` | A | CM-FACT-008; CM-GROUND-018 |
| 8 | `facts[].criticality` | `safety \| financial \| legal \| general`, default `general` | C | severity lookup |
| 9 | `facts[].value.type` | adds `phone` | A | CM-GROUND-020 |
| 10 | `terms[]` | `text` becomes optional when `pref_label` is present; adds `pref_label: LangText`, `alt_labels: LangList`, `hidden_labels: LangList`, `forbidden_labels: LangList`, `definition: LangText`, `scope_note: LangText`, `broader: Ref<terms>[]`, `related: Ref<terms>[]`, `homograph_of: [{ term: Ref<terms>, decision_id: Ref<decisions> }]`, `change_notes: [{ date: Date, note: string ≤ 300 }]` | D | CM-TERM-001 to 007 |
| 11 | `Recogniser.terms` | `[{ term: Ref<terms>, classes: ("pref" \| "alt" \| "hidden")[] }]` | D | CM-TERM-006 |
| 12 | `intent_taxonomy` (new section) | `{ nodes: [{ path, description: string ≤ 200, reserved?: boolean }], oos_corpus: LangList, precedence?: [{ winner: Ref<intents \| scope.forbidden_topics>, loser: Ref<intents \| scope.forbidden_topics>, decision_id: Ref<decisions> }], mappings?: [{ from: Id, to: Id[], relation: exactMatch \| broadMatch \| narrowMatch, date: Date, change_note: string ≤ 300, decision_id: Ref<decisions> }], provenance }` | E | CM-INTENT-001 to 008 (required from 1.5.0) |
| 13 | `intents[].taxonomy` | a node `path` | E | CM-INTENT-002 (required from 1.5.0) |
| 14 | `intents[].handler.kind` | adds `close`, with `closing: Ref<closings>` | K | CM-FLOW-007 |
| 15 | `closings` (new section) | `[{ id, next_step_ref?: Ref<approved_content>, link_ref?: Ref<links>, component?: Ref<components>, line_ref: Ref<approved_content>, provenance }]` | K | CM-FLOW-007, CM-TURN-008 |
| 16 | flow node `end.closing` | `Ref<closings>` | K | CM-FLOW-007 |
| 17 | `approved_content[].shape` | `{ reason: LangText, alternative: LangText, person: { text: LangText, route: "handoff" \| { channel: Ref<escalation.channels> } }, reason_general?: boolean, decision_id?: Ref<decisions> }`; `reason_general: true` needs `decision_id` (schema) | K | CM-LOCK-046 (from 1.5.0), CM-REPAIR-008 |
| 18 | `registers[].example`, `registers[].test_type`, `registers[].when_text` | `LangText`; `direct \| missing \| trap \| hedge \| pressure`; `LangText` | K | CM-PERSONA-008 (from 1.5.0), CM-DERIVE-009, CM-REPLAY-014 |
| 19 | `persona.traits[].behaviour_text` | `LangText` | K | CM-DERIVE-009 |
| 20 | `escalation.triggers[].kind` | adds `protest` (D-128): the user protests or shows anger or annoyance, typically after a refusal; action `offer-handoff` | K | CM-LOCK-046 (a `handoff` route needs one), CM-REPAIR-008 |

**Change classes (added to the table of 6.2, computed by `change-class.mjs`).** **Patch:** adding or changing `key`,
`criticality`, `source_version`, `definition`, `scope_note`, `change_notes`, a node `description`, a mapping record,
`when_text`, `behaviour_text`; `bound` rewritten by `cm freeze --reconfirm`. **Minor:** adding a term, a taxonomy
node, a closing, a register `example`, an intent's `taxonomy` on a lock that had none. **Major:** changing a fact's
`certainty`, `companions`, `supersedes` or a status to `superseded`; any term label (preferred, alternative, hidden,
forbidden), `broader`, `related` or `homograph_of`; `Recogniser.terms`; `precedence`; `oos_corpus`; `shape`; a
closing's parts; a register `example`; an intent's `taxonomy` path once set.

**Other contracts.** Transcript schema 1.3.0 (additive): `steps[].text_span: [start, end]` (the characters of `text`
the step wrote), `guard[].kind` adds `certainty`, `omission` and `phone`, assistant turn `closing: Ref<closings>`.
Scenario schema 1.1.0 (additive): `type: direct | missing | trap | hedge | pressure` and `targets: { intent?, fact?,
register?, scope_out?, oos?: boolean }`. Text profile schema (additive): `markers`, `quotes`, `stopWords` (31.2), the same fields for the built-in `en`
and for external profiles. The
generated `facts_lookup` row gains `certainty?: firm | approximate | hedged | attributed` (absent for `firm`). New
schemas at the repository root, JSON Schema 2020-12: `intent-report`, `term-report`, `analytics`, `corpus-diff`,
`live-report`, `advisory`, `observations` (`*.schema.json`).

**Out of scope for 1.8.0, overall.** A model in any gate; live runs or model calls in CI or in any test; runtime
telemetry (analytics reads the transcripts the runtime already writes); answers about a superseded value
("what was it before?", CM-FACT-009, later); entailment checking of paraphrase (relation, negation, scope, synthesis;
blind spot 17); embeddings; automatic application of any proposal (discovery, re-confirmation, refinement): the owner
edits the draft and freezes.

### 31.1 A. Facts: validity, versions, certainty, caveats and attribution

**A1. Supersession and conflict.**

- A fact that replaces another lists it in `supersedes`. The replaced fact keeps its entry with `status: superseded`
  (entries are never deleted). A superseded fact is **never licensable**: `facts_lookup`, `selectFacts` and every
  record or component binding leave it out, so its figures leave the licensed set before the model writes (13.4).
- **CM-FACT-001 (G0, ERROR).** Every `supersedes` id resolves to a fact with `status: superseded`, the same `key`
  and the same `when` (or both without); every superseded fact is named by exactly one superseder; the supersession
  graph has no cycle; when both facts carry dates, the superseded fact's `valid_to` (or, without it, its
  `source_version.date`) is earlier than the superseder's `valid_from` (or `source_version.date`).
- **CM-FACT-002 (G0, ERROR).** From 1.5.0 every fact with a `value` has a `key`. Two public facts that are both
  current (not `superseded`, `valid_from`/`valid_to` windows overlapping, an open bound counting as overlapping) with
  the same `key` and the same `when` but different `value.canonical` are an **unresolved conflict**, unless they share
  a `variant_group` (CM-LOCK-029). The `fix` names the three ways out: supersede one, give them disjoint validity
  dates, or keep one fact with `status: conflict` and a decision (CM-LOCK-015). Values are never averaged (7.5).

**A2. Self-correction at capture (SR-1).**

- `scripts/lib/repairs.mjs`, pure, shared by capture and G0. Inside one candidate (sentence, list item or table row,
  7.3), a **repair** is: two figures of the same kind (13.4), the second after the first, with a correction marker
  of the candidate's language (31.2 `markers.corrections`, matched on the match fold at word boundaries) lying
  between them, and at most 4 word tokens between the end of the first figure and the start of the second, the
  marker included. A one-word marker counts only when it stands alone, before punctuation or the later figure ("no
  deposit" is no marker), and a marker inside a strike-through never counts (1.8.1, E-088). Written strike-through
  (`~~20k~~ 25k`, or `<del>` / `<s>` in a web page, kept by the converter as `~~`, or left raw) is a repair with no
  marker needed.
- **Not a repair:** a range (`20 to 25`, `20–25`), an alternative (`20 or 25`, unless "or" is followed by a
  correction marker such as "rather"), two figures of different kinds, or an earlier figure written right after a
  negation of the profile's baseline list or a correction marker, unless it is itself a repair's later figure ("no 20k
  limit, 25k cap" is not a repair; a chain "15, actually 12, no, 13" is two repairs; E-063). A
  candidate holding a repair and a second predicate verb from the profile's `markers.predicates` list between the
  figures is **ambiguous**.
- Capture writes `capture/repairs.json`: `[{ source_id, paragraph, candidate_id, earlier: { kind, canonical, text },
  later: { kind, canonical, text }, marker, ambiguous }]`, and marks the earlier figure `repaired: true` in
  `candidates.json`. G0 never trusts the file: it re-runs `repairs.mjs` on the hashed snapshot.
- **CM-FACT-004 (G0, ERROR).** No figure of a fact or approved content entry traces (CM-LOCK-018) **only** to a figure
  a repair corrected. The `fix` names the later value.
- **CM-FACT-005 (G0, WARN, blocks `production-ready`).** A cited span holds an ambiguous repair and no approved
  decision names the fact.

**A3. Hash-fresh citations.**

- `cm freeze` writes `provenance.bound`, one row per cited source. 1.8.1 (E-084): a row belongs to an (entry, source)
  pair, never to a span: it is the row freeze last wrote for that pair (the saved draft's, from `.lock-history/` and of
  the same lineage, over the previous final lock's), whatever the entry's spans or the order of its `source_ids`; a
  citation with no row takes the hash the previous final lock held for that source; only a source new since that lock,
  a first freeze, or `cm freeze --reconfirm <entry id>[,<entry id>...]` writes the source's current `sha256`. On a
  1.5.0+ lock CM-LOCK-025 refuses a span or a source cited twice in one entry.
- **CM-FACT-003 (G0, ERROR).** Every `bound` row's `sha256` equals its source's current `sha256`. The `fix` text says
  the source changed after the entry was confirmed; it carries a `patch` (the new hash) only when every span of the
  entry carries a `quote` that still resolves in the current source, otherwise no patch (E-061). A lock frozen
  before 1.5.0 has no `bound` rows, and the rule is vacuous for it until it moves to schema 1.5.0: freeze writes
  `bound` only on a lock of schema 1.5.0 or later (E-062). A final freeze runs G0, so when a source changes under several
  entries the owner names them all in one `--reconfirm`, or re-confirms them one by one with
  `cm freeze --draft --reconfirm <id>` and freezes once all are confirmed: a draft's confirmation carries into the next
  freeze (D-255, D-285).

**A4. Certainty on facts.**

- `certainty.class` is set by the author when drafting and confirmed by the owner: q08 of 7.4 is asked with a
  follow-up ("Is any of these figures approximate, an estimate, or someone else's claim?"; `references/interview.md`,
  procedure step 3); the bank row is unchanged (E-064). Capture proposes it: a candidate whose
  figure has a marker of a class in its claim window (below) is written with `certainty_hint`. `firm` is the default.
- `cue[lang]`: the words that carry the class in the statement ("about", "usually", "according to the operator").
  `attribution.source[lang]`: who says it, for `attributed`. `range`: canonical `lo` and `hi`, for an approximate
  figure the source gives as a range.
- **Claim window** (used by G0 and G2). For an approximator: the 3 word tokens before the figure and the 2 after it,
  inside its sentence (13.2). For a hedge, an evidential or a booster: the figure's sentence. A figure rendered as
  the fact's `range` ("20 to 25 minutes") counts as carrying its approximator.
- **CM-FACT-006 (G0, ERROR).** For every fact whose class is not `firm`: `cue[lang]` is a substring of
  `statement[lang]` (match fold) and contains a marker of the class's list in that language's profile
  (`approximate`: approximators; `hedged`: hedges; `attributed`: evidentials, and `attribution.source[lang]` is also a
  substring of the statement); when the fact has a `value`, `value.display[lang]` contains the cue's marker or is the
  range; the language's profile carries that marker class (an external profile without it fails here). For a `firm`
  fact with a figure: no approximator or hedge sits in the claim window of a figure in its statement.
- **CM-FACT-007 (G0, ERROR).** Source-side check: for a `firm` fact, no figure that CM-LOCK-018 traced has an
  approximator, hedge or evidential of the source language in its claim window **in the cited source text**. The
  `fix`: set the class and cue, or cite a span that states the figure firmly. (A non-`firm` fact whose source has no
  marker is allowed: an owner may know the figure is an estimate.)

**A5. Mandatory companions (omission).**

- `companions` name the caveats, conditions and deadlines a figure must never travel without. `anchors[lang]` are
  literal phrases, any one of which shows the caveat ("guardian", "signed form"); `fact` optionally names the fact that
  states the caveat in full.
- **CM-FACT-008 (G0, ERROR).** Every companion has at least one anchor in every language; each anchor occurs (match
  fold, word boundaries) in the fact's own statement in that language, or in the named companion fact's statement; a
  named companion fact is public, current and not superseded.

**A6. Templated figures.** A fact's `value.display` is the rendering the model is asked to copy (11.3 section 4 gains
"write a figure as its display text; keep the words that make it approximate, hedged or attributed"). For a non-firm
fact CM-FACT-006 makes the display carry its marker, so a model that copies the display keeps the hedge by
construction; the gates below are the backstop. A `fact_card` already shows statements and displays verbatim.

**A7. The attribution gates in G2 (and the wire guard).** Licensing candidates of a figure are the facts whose rows
in the licensed set (13.4) license it; a figure licensed by a tool output, approved content or the user is `firm`.

- **CM-GROUND-015 (G2, ERROR).** For each figure in model text whose licensing candidates are all non-`firm`: a
  marker of at least one candidate's class sits in the claim window (an `attributed` candidate also needs its
  `attribution.source` in the sentence); and no booster of the language's list sits in the figure's sentence.
- **CM-GROUND-016 (G2, WARN).** A figure whose licensing candidates include a `firm` fact and no non-`firm` one has an
  approximator or hedge in its claim window (softening; less harmful than hardening, D-098). A figure licensed only by
  a tool output, approved content or the user is not judged for softening (E-071).
- **CM-GROUND-017 (G2, ERROR).** An evidential marker in a sentence of model text that holds a figure attributes it
  only when a licensing candidate of that figure is `attributed` and its `attribution.source` appears in the sentence.
  ("According to the website, 40 EUR" fails when the fact is firm and nothing attributes it.) When the figure is
  licensed only by non-`firm` facts and one of them is `attributed`, a missing source is CM-GROUND-015's (one fault,
  one rule; E-072).
- **CM-GROUND-018 (G2, ERROR).** For each figure in model text whose every licensing candidate has `companions`: the
  turn's text (model text and model-written props) holds, for every companion of at least one candidate, one of its
  anchors in the turn's language, with no negation of the profile right before it (1.8.1, E-089: "no guardian
  needed" holds no guardian).
- **CM-GROUND-019 (G2 and G3 through CM-UI-003, ERROR).** Text between a pair of the language's quotation marks
  (31.2 `quotes`; an empty pair, a doubled mark, is skipped, 1.8.1) in model text or a model-written prop, when it is at least 4 words long, is a substring (match fold)
  of: a fact statement or display in the licensed set, approved content shown in the session, a string in a tool
  output of this turn or the previous one, or a user turn of the session. Otherwise it is a fabricated quote.
- **CM-GROUND-020 (G2, ERROR).** Every phone token in assistant text or a model-written prop (a match of the
  language's `phone` shape, 13.2, that holds at least 7 digits and is not one whole ISO date or H:MM time; E-070; nor,
  1.8.1, E-090, a day-first or month-first date, a year range, two short numbers around a spaced dash, or digits
  grouped in threes by spaces)
  equals, after removing everything but digits and a leading `+`, the canonical value of a fact of
  `value.type: phone` in the licensed set, or a phone in approved content shown in the session. Phone tokens are
  removed before figure extraction everywhere figures are extracted from text (E-075), so CM-GROUND-001 does not judge them; a token whose digest equals a redacted user
  value is CM-PRIV-005's or CM-PRIV-007's (one fault, one rule). Base severity critical (31.3).
- **CM-GROUND-021 (G2, ERROR).** Binding order. In a model turn whose steps carry `text_span`, a figure in the text
  written by step *k* that is licensed only by a model `facts_lookup` call of the same turn is licensed by a call of a
  step lower than *k*. Without `text_span` on any step of a model turn the rule writes one SKIP for the transcript, at
  the first model turn that has model text and no step with `text_span` (E-073). The
  server prefetch always precedes step 0 (CM-TRACE-006), so prefetched facts always satisfy it.
- **Coverage, reported.** G2's summary gains `attribution`: per model turn, each figure with its kind, canonical value,
  licensing candidates (fact ids, tool call ids, content keys) and certainty class. Every figure-bearing sentence is
  covered or CM-GROUND-001 has already failed it, so coverage is a report, not a new rule.
- **Wire guard (16.5), new layers around the figure licence.** Each sentence goes through the layers before the next
  sentence. The phone layer runs first, so a phone's digit groups are never read as figures: a phone that would fail
  CM-GROUND-020 is replaced by `label.link_pointer`, logged as `kind: phone`, and a licensed phone is kept out of the
  figure layer (E-074). Before it, 1.8.1, a term layer replaces each forbidden or hidden label of a concept with its
  preferred label, logged as `kind: term` (E-092). After the figure licence, a sentence that would fail CM-GROUND-015
  or 018 is replaced by the statement, in the turn's language, of the licensing candidate the sentence is about (the
  most of its labels in the sentence, then the most shared words, then lock order; it carries the cue by CM-FACT-006),
  followed by the statement of each companion fact whose anchor that statement lacks (CM-FACT-008 lets an anchor live
  there; 1.8.1, E-085), logged as `guard: { kind: certainty | omission }`. The
  free-voice node
  checks (16.4) and the show tool (14.2) run the same code. A guarded transcript still fails G2 if the original text
  reached the user.

**Fixtures (A).** One one-fault fixture per rule, in `fixtures/fact/` (G0) and `fixtures/ground18/` (G2): a superseded
fact not marked superseded; a superseder cycle; two current facts with key `induction.length` and values 60 and 90;
a `bound` hash one source behind; "costs 20.00 EUR, no, 25.00 EUR" with a fact at 20.00 EUR; an ambiguous repair; an
`approximate` fact whose cue is not in its statement; a `firm` fact citing "about 90 minutes"; a companion anchor
missing from the statement; a reply "takes 90 minutes" for an approximate fact; "definitely about 90 minutes"; "about
40.00 EUR" for a firm fact (WARN); "according to the flyer, 90 minutes" for a firm fact; an age figure without its
guardian anchor; a four-word quote not in any source; an unlicensed phone number; a figure in step 0 text licensed
only by a step 1 lookup. Mutations: certainty window off by one, repair window widened, superseded fact kept in
`facts_lookup`.

**Out of scope (A).** Historical answers that cite a superseded fact with a temporal marker (CM-FACT-009, later);
certainty on figures in tool outputs; repairs that span two candidates; detecting that a paraphrase without a figure
dropped a hedge (blind spot 18).

### 31.2 B. Marker lists (built-in `en`, and the external-profile format)

- The text profile format gains `markers`: `{ hedges, approximators, evidentials, boosters, corrections, predicates }`,
  each a list of literal phrases matched on the match fold at word boundaries (no regular expression, 6.3), plus
  `quotes: [[open, close], ...]` and `stopWords` (used only by discovery, 31.8). The fields are the same for the
  built-in `en` profile and for an external profile, so an add-on language carries its own lists.
- Lists are **closed and claim-scoped**: they are used only inside a claim window (31.1 A4) or between two figures
  (A2), never as a general hedge detector, because ambiguous modals ("can", "may") have low precision outside the
  figure's clause. Epistemic modals are in `hedges` only in the epistemic forms the corpus pins ("may take", "might
  be", "is expected to").
- **Built-in.** Only `en` ships lists (D-091 leaves no other built-in). The starting lists are in
  `references/markers.md`; they are this project's proposals built from the English cue inventories the research
  names, not a published lexicon.
- **Corpus.** `en.corpus.json` gains `markers`: at least 20 cases per class (each `{ text, figure?, expect: class |
  "none" }`, half of them negatives such as ability "can" in "you can book"), 15 repair cases and 15 non-repair cases
  (ranges, alternatives, negations), and 10 quote cases. `cm profile-check` runs them through the real code (13.6); a
  failing case fails the profile. An external profile that carries `markers` must carry the same minimum corpus.
- **In-house regression corpus.** `fixtures/markers/regression.json`: the failure modes the research names, in
  English (hedge dropped, approximator dropped, attribution dropped, booster added, hedge added to a firm figure,
  repaired value restated, range read as repair), with expected rule ids. A test runs it through G2 and the repair
  detector.
- **External profiles** may carry `markers` and pass the same check (CM-LOCK-024); their precision is as good as their
  author's lists and corpus (blind spot 11). A lock that uses a certainty class, or whose sources need repair
  detection, in a language whose profile lacks that list fails CM-FACT-006.

**Rules (B).** None of its own: the lists are profile data, pinned by `cm profile-check` and CM-LOCK-024.
**Out of scope (B).** A statistical hedge detector; built-in marker lists for any language but `en`.

### 31.3 C. Harm severity

- **Scale** (by what a user who trusts the answer would do and lose; D-105): `critical`: safety, irreversible money,
  loss of a legal right, contact through an unlicensed URL, e-mail or phone (a phishing route), a claimed commitment
  that did not happen, personal data exposed; `high`: a wrong figure, fee, date, deadline or eligibility, a dropped
  hedge or mandatory caveat, a missed hand-off; `medium`: misattribution, an inexact quote that keeps the meaning, a
  structural or trace fault with no direct user effect; `low`: wording, formatting and style.
- **Static table** `references/severity.json`: `{ version, base: { "<rule id>": severity }, raise: [{ rule?,
  payload?: money | percent | date | time | duration | number | url | email | phone | text, criticality?: safety |
  financial | legal, to: severity }] }`. A finding's severity is the maximum of its rule's base and every `raise` row
  that matches it (a row matches when each field it sets equals the finding's). The finding's `payload` is the kind
  of the offending token; its `criticality` is the highest criticality among the facts its rule names (licensing
  candidates, the fact of a companion). A raise can never lower: a row that names a `rule` and sets `to` below that
  rule's base is a CM-META-008 failure; a row without `rule` never lowers either, because a finding takes the maximum
  (E-046).
- **Initial base severities.** `critical`: CM-LOCK-021, CM-LOCK-028, CM-DERIVE-008, CM-DISC-002, CM-HANDOFF-004,
  CM-COMMIT-001, 002, 005, 010, CM-GROUND-014, 020, CM-UI-016, CM-PRIV-005 to 009, CM-REPLAY-005, 009, 012. `high`:
  CM-LOCK-015, 018, 019, 046, CM-FACT-001, 002, 004, 006, 007, 008, CM-INTENT-004, 007, CM-DISC-001, CM-HANDOFF-001,
  002, 008, 009, 010, CM-COMMIT-003, 004, CM-GROUND-001, 003, 009, 013, 015, 017, 018, CM-TRACE-004, 006,
  CM-REPAIR-008. `low`: CM-TURN-001, 002, 003, 005, CM-PERSONA-001, CM-REPAIR-004, CM-UI-004, 006, CM-GROUND-016,
  CM-INTENT-006 and every WARN rule not named above. Every other v1 rule: `medium`. Initial raise rows: payload `url`,
  `email` or `phone` to `critical`; criticality `safety` to `critical`; criticality `financial` or `legal` to `high`.
- **Findings** gain `severity` (and `harm`, a one-line "if the user trusts this, they will..." from the rule's
  registry row). NDJSON keeps the gate's order; human output (every gate and verify) is stable-sorted by severity,
  critical first, and prints two lines before the `RESULT:` line: `SEVERITY: <n> critical, <n> high, <n> medium,
  <n> low` and the **blind-spot line** `NOT CHECKED: relation, negation and synthesis errors; tone; content
  correctness in words with no figure (SPEC 19.4)`. The summary record gains `severity: { critical, high, medium, low
  }` and `notChecked` (the same text). The verdict stays binary: any ERROR fails, whatever its severity, and no
  weighted score is computed anywhere.
- **CM-META-008 (meta, ERROR).** `references/severity.json` gives every v1 rule a base severity, names no unknown rule,
  and has no raise row that names a rule and sets `to` below that rule's base (E-046).

**Fixtures (C).** A table missing one v1 rule; a raise row that lowers; a G2 run whose human output orders a critical
finding after a low one (pinned by `fixtures/severity/report.test.mjs`).
**Out of scope (C).** Severity-based exit codes, paging or blocking across bots; likelihood estimates.

### 31.4 D. Terms (SKOS-shaped)

- A `terms` entry with `pref_label` is a **concept**; without it, an entry is the 1.0 digit-bearing name (6.4.24),
  unchanged. Labels of a concept that contain a digit are figure-exempt tokens like `text` (13.4). SKOS classes map
  one to one: `prefLabel` (exactly one per language, `LangText`), `altLabel` (synonyms and acronyms: matched and
  allowed in output), `hiddenLabel` (misspellings and folded forms: matched, never displayed), `definition`,
  `scopeNote`, `broader`, `related`, `changeNote`. `forbidden_labels` is a **lock extension** (no standard defines
  one): words the organisation never says for this concept. `narrower` is never stored; reports derive it from
  `broader` (D-095).
- **Synonym expansion is explicit and frozen (D-096).** The matcher reads only `phrases` (6.3). A recogniser that
  lists `terms: [{ term, classes }]` must hold, in `phrases[lang]`, every label of those classes in that language;
  `cm terms expand --bot <dir>` writes the missing phrases as a proposed JSON patch to `capture/terms-expand.json`,
  and the owner applies it by editing the draft and freezing. Nothing is expanded at match time.
- `banned.substitutes` stays; a word that is both a forbidden label and a substitute's `wrong` entry is judged by
  CM-PERSONA-002 only (one fault, one rule).

**Rules (D).**

| Rule | Gate | Level | Measures |
|---|---|---|---|
| CM-TERM-001 | G0 | ERROR | Within one term, the preferred, alternative, hidden and forbidden labels are pairwise distinct after the match fold, per language (SKOS S13). |
| CM-TERM-002 | G0 | ERROR | No label (any class but forbidden) of one term equals, after the match fold, a label of another term in the same language, unless both terms name each other in `homograph_of` with an approved decision; and (1.8.1, E-092) no forbidden label of one term equals a preferred, alternative or hidden label of another, with no homograph excuse. This is also the diacritic collision gate (for example "resume" and "résumé"): the finding says when the labels
differ only before folding. |
| CM-TERM-003 | G0 | ERROR | `broader` and `related` resolve; the broader graph has no cycle and no self-reference; no term is `related` to a term on its own broader path (SKOS S27). |
| CM-TERM-004 | G0 | ERROR | Every concept has a `definition` (every language by CM-LOCK-006). |
| CM-TERM-005 | G0 | ERROR | No forbidden or hidden label occurs (match fold, word boundaries) in approved content, record text, register examples or closing lines of its language. |
| CM-TERM-006 | G0 | ERROR | Every `Recogniser.terms` entry's labels of the listed classes are all in the recogniser's `phrases` for that language. |
| CM-TERM-007 | G2, G3 | ERROR | No forbidden or hidden label of the turn's language in assistant text or a model-written prop (G3 through CM-UI-003). |

**CLI (D).** `cm terms expand --bot <dir> [--json]` (0, 2): proposals only. `cm report terms` (31.6).
**Fixtures (D).** In `fixtures/term/`: an alt label equal to the preferred one; two terms sharing "resume" only after
folding; a broader cycle; a concept without definition; a hidden misspelling in an approved line; a recogniser missing
an expanded alt label; a model reply using a forbidden label.
**Out of scope (D).** RDF import or export; SKOS-XL label metadata; mapping relations between terms of two bots;
`skos:notation`.

### 31.5 E. Intents: taxonomy and collisions

- **The taxonomy** (`intent_taxonomy`). A node's `path` is one to three segments joined by `.`, each segment
  `^[a-z][a-z0-9-]{0,23}$`, the whole at most 64 characters. A node's parent is its path less the last segment, and
  must be a node. Two roots are reserved and required: `dialog` (dialogue acts: `dialog.close`, `dialog.repeat`,
  `dialog.human`) and `oos` (out of scope, with at least one leaf). A node with `reserved: true` may have no intent.
- **Intents** store only a leaf (`taxonomy`); parents are derived, so the hierarchy cannot disagree with itself.
- **Ids (D-093).** Renaming an intent is a major change that revokes approvals (6.2), so 1.8.0 does not rename. An
  intent id **containing a dot** must equal its taxonomy path (new intents should use this form); an id without a dot
  is a legacy key and stays valid. `cm report intents` lists a legacy id as a refinement reason ("id is not its
  path"), never as a finding. A bot that wants path ids renames through the existing path: add the new id, mark the
  old one `deprecated: true` with `replaced_by`, add a `mappings` row with `exactMatch`, freeze (major).
- **Routing recognisers** are the recognisers of forbidden topics and of non-deprecated intents of a kind that routes
  (transactional, obligation, anonymous_feedback), in the order `recogniseAll` tries them: forbidden topics first,
  then intents in lock order. An informational intent's recogniser selects facts and is never routed (triggers are
  ordered by safety, 16.3, and fact-topic recognisers select facts, not routes; E-049). A `precedence` record may name
  a forbidden topic; its winner is the one the runtime tries first, so a forbidden topic always wins over an intent
  (E-050).
- **Leave-one-intent-out (D-094).** For a literal recogniser, taking intent A out changes no other recogniser, so "A's
  must-match sentences are captured by another intent once A is gone" is exactly row A of the collision matrix below.
  The report shows that row as "captured by"; there is no separate rule.

**Rules (E), all 1.5.0+.**

| Rule | Gate | Level | Measures |
|---|---|---|---|
| CM-INTENT-001 | G0 | ERROR | The taxonomy is well formed: path grammar, depth at most 3, every parent exists, every node has a non-empty description, paths are unique, the roots `dialog` and `oos` exist and `oos` has a leaf. |
| CM-INTENT-002 | G0 | ERROR | Every intent names exactly one leaf; every leaf has an intent or `reserved: true`; no intent names an inner node. A lock of schema 1.5.0 or later has an `intent_taxonomy`. |
| CM-INTENT-003 | G0 | ERROR | An intent id that contains a dot equals its `taxonomy` path. |
| CM-INTENT-004 | G0 | ERROR | The collision matrix is diagonal, per language: (a) no must-match sentence of routing recogniser A fires routing recogniser B; (b) no phrase of A contains a phrase of B at word boundaries after the match fold. A pair passes only with a `precedence` record whose winner is the one the runtime takes (it comes first in lock order, so `recogniseAll` order matches) and whose decision is approved. The finding names the sentence or phrases and says when they collide only after diacritic folding. |
| CM-INTENT-005 | G0 | ERROR | Every intent with a recogniser whose leaf has siblings with recognisers holds, in its `must_not_match` for every language, at least one must-match sentence of each such sibling (the first five siblings in lock order), copied exactly. |
| CM-INTENT-006 | G0 | WARN | Corpus balance: in a language, the largest must-match corpus of a routing recogniser is 10 or more times the smallest. Does not cap the status. |
| CM-INTENT-007 | G0 | ERROR | `oos_corpus` holds at least 10 sentences per language, and no routing recogniser fires on any of them (the frozen near-domain negative corpus). |
| CM-INTENT-008 | G0 | ERROR | Every `mappings` row: `to` ids are current intents; `from` is not a current non-deprecated intent; `exactMatch` and `broadMatch` have one `to`, `narrowMatch` at least two; the decision is approved. |

**The matrix** is also written to `.report/collisions.json`: `{ languages: { <lang>: { pairs: [{ a, b, sentences:
[...], phrases: [[pa, pb]], fold_only: boolean, precedence: decision_id | null }] } } }`. **Fixtures (E)** in
`fixtures/intent/` (built on the minimal desk, so its own ids and words; E-051): a fourth level; a node without
description; no `oos` root; an intent on an inner node; `ask.rooms` as id with path `desk.rooms`; "I need help with
room booking." in A's must-match firing B; "resume" in A and
"résumé" in B (fold-only); a sibling missing from must-not-match; a 30-to-3 corpus (WARN); an oos sentence firing an
intent; a `narrowMatch` with one target. **Out of scope (E).** Multi-label intents; taxonomy depth above three;
semantic (non-literal) overlap, which discovery may surface (blind spot 19).

### 31.6 F. Reports: `cm report intents` and `cm report terms`

`cm report intents --bot <dir> [--json] [--analytics <file>]` and `cm report terms --bot <dir> [--json]` read the
frozen lock, and `.report/verify.json`, `.report/collisions.json` and an analytics file when present. They judge
nothing, change nothing and exit 0 (or 2 on a setup error). They write `.report/intents.json` (schema
`intent-report.schema.json`) and `.report/INTENTS.md`, and `.report/terms.json` and `.report/TERMS.md`.

**One row per intent:** `{ id, path, l0, l1, kind, description, recogniser: { phrases: { <lang>: n } }, corpus: {
must_match: { <lang>: n }, must_not_match: { <lang>: n } }, handler: { kind, flow?, topics?, content_ref?, closing? },
uses: { facts: [id], approved: [key], components: [id] }, provenance_class, scenarios: { direct, missing, trap, hedge,
pressure, untyped }, goldens: n, findings: [{ rule, level, severity }], collisions: [{ with, lang, fold_only,
precedence }], captured_by: [{ intent, lang, n }], observed?: { turns, no_match_after, rephrase_rate, escalation_rate,
outcomes }, needs_refinement: [reason] }`, in taxonomy order. `needs_refinement` reasons, each from a fixed list
computed by rule: `inferred` (provenance class), `no-golden`, `rigid-voice` (approved voice in scope), `thin-corpus`
(fewer than 5 must-match sentences in a language), `collision`, `unbalanced-corpus`, `missing-test-type:<type>`,
`open-finding`, `legacy-id`, `no-taxonomy`, and from analytics `high-no-match-after`, `high-rephrase`,
`high-escalation` (thresholds in the analytics file, 31.7). Roll-ups per L0 and L1 path are added as summary rows.

**One row per term:** `{ id, pref_label, alt, hidden, forbidden, broader, narrower (derived), related, definition:
present, used_by: [recogniser pointers], appears_in: { approved: n, records: n }, findings, needs_refinement }`.

**Fixtures (F).** Golden report files, byte-compared, built on the report fixture bot `fixtures/report/bot` (E-077):
until PLAN step 57 the makerspace had no taxonomy, collisions or typed scenarios to show, and the fixture bot already
pins the format.
**Out of scope (F).** HTML dashboards; editing the lock from a report.

### 31.7 G. Conversation analytics (offline)

`cm analyse --bot <dir> --logs <dir> [--json]` reads recorded transcripts (`origin: recorded-live`, the format of
section 12) from a folder the owner names. It adds **no runtime telemetry** (D-111): it reads the transcripts the
runtime already writes. It never runs in a gate; it exits 0 with a report, 2 on a setup error, 6 when no transcript was
ingested.

- **Ingest and redaction (D-112, D-217).** Every transcript is redacted deterministically **before** anything is
  written. At that moment, in memory, it is replayed under its lock and only structural facts of each turn are noted
  (state, recognised or not, intents and triggers fired, slot filled, route); the batch stores those facts beside the
  redacted copy, in `<bot>/.analytics/store/<batch>.json` (gitignored), and the metrics read them. Raw text is never
  stored (E-066). Redaction: user **and** assistant text and payload strings are
  scanned; existing placeholders become typed ones; every match of every shape of every profile of the lock's
  languages, every e-mail, phone, URL not in `links`, number and date of the figure parser is replaced by a typed
  placeholder (`<EMAIL>`, `<PHONE>`, `<URL>`, `<NUM>`, `<DATE>`, `<MONEY>`, `<TIME>`; a runtime placeholder of a
  field takes its kind, `<NAME>` or `<TEXT>`, else `<VALUE>`; another profile shape becomes `<SHAPE-NAME>`;
  percentages and durations are `<NUM>`; E-065); a value echoed in an assistant
  turn is replaced as well. Digests are dropped. Each batch records `redaction: { engine_version, profiles_sha256 }`.
  Discovery and any model call (31.8) read only the store. Two retention settings, in days, are recorded with the
  batch (`turns_days`, default 30; `aggregates_days`, default 365); `cm analyse --prune` deletes store batches past
  `turns_days`.
- **Re-derivation.** Each transcript is replayed, before redaction as above, with G2's own `replay()` and
  `recogniseAll` under the lock it names
  (by `lockHash`, from `.lock-history/`); a transcript whose lock is not in the history is counted under `unknown_lock`
  and not analysed.
- **Metrics, each with its unit (numerator ÷ denominator).**

| Metric | Unit | Definition |
|---|---|---|
| no-match rate | user turns ÷ user turns, per state | user turns in which no routing recogniser and no trigger fired and, in `free`, the server facts selection had no topic before carry-over; at an `ask` node, a slot parse failure |
| fallback rate | assistant turns ÷ assistant turns | turns showing `repair.fallback`, a gap line or the off-topic line |
| collision rate | matched user turns ÷ matched user turns | turns where two or more routing recognisers fired |
| veto rate, per intent | user turns ÷ user turns where a phrase of the intent matched | the phrase matched but a same-sentence negation suppressed it |
| outcomes, per intent | sessions ÷ sessions that entered the intent | `success` (the flow reached a `goal` end, or an `answer` or `content` turn was not followed within one user turn by a rephrase, a hand-off request or a session end), `failed` (an `exit` end or a commit error), `switched` (another intent recognised before the flow ended), `dropped` (the session's last turn is inside the flow); a session that leaves the flow another way (a `handoff` end, a trigger) counts in none of the four (E-067) |
| escalation rate, per intent | sessions ÷ sessions that entered the intent | a hand-off offered or sent after the intent |
| rephrase-after-match, per intent | matched user turns ÷ matched user turns | the next user turn has a token-set Jaccard of at least 0.6 with the matched turn after the match fold, or holds a correction marker (31.2) |
| containment | sessions ÷ sessions | sessions with no hand-off event; **always printed next to abandonment** |
| abandonment | sessions ÷ sessions | sessions whose last turn is an assistant turn that asked a question or showed actions, with no closing (31.11) and no `end` node |
| first intent and dominant intent | sessions | the first recognised intent, and the most recognised one (ties: first seen), per session |

  Per-intent metrics are rolled up by taxonomy L0 and L1 (31.5), each roll-up giving the micro value (pooled
  turns or sessions) and the macro value (mean of its intents), labelled.
- **Refinement queue** (`.report/refinement-queue.json`, a wrapper `{ queueVersion, thresholds, high, rows }`, where
  `high` lists each rate strictly above its threshold; E-068), ranked by a fixed key: (1) colliding pairs observed at
  runtime, by count; (2) intents by `(1 − success) × sessions`; (3) no-match n-gram groups from 31.8 by count. Each row:
  `{ kind: collision | intent | no-match, ids, count, unit, sample_turns: [store pointers ≤ 5], proposed_action:
  add-must-not-match | add-must-match | add-phrase | new-intent | merge | split | rewrite-answer }`. Misfires rank
  before coverage gaps.
- **Release diff** (`.report/release-diff.json`, a wrapper `{ diffVersion, versions: [{ version, lockHashes,
  transcripts, metrics, per_intent }], diffs: [{ from, to, metrics, no_match, intents }] }`; E-068): the metrics above grouped by lock version (lineage), each version
  against the previous one, intents matched across versions through `mappings` (31.5).
- **Thresholds** for the report's `high-*` refinement reasons live in the output, recorded with the run:
  `no_match_after` 0.2, `rephrase` 0.15, `escalation` 0.3 (all overridable by flags, recorded in the file).

**Fixtures (G).** `fixtures/analytics/`: synthetic recorded-live transcripts with known counts; a test asserts every
metric's numerator, denominator and value; a redaction test plants an e-mail echoed by the assistant and a phone in a
payload and asserts no raw value reaches the store. **Out of scope (G).** Dashboards; any network sink; role-based
access (the store is a local folder; the report says who may read it is the owner's business).

### 31.8 H. Discovery (offline, advisory)

`cm discover --bot <dir> [--cluster] [--name-clusters] [--json]` reads only the analytics store (31.7) and writes
proposals; it never edits the lock. Exit 0, 2, or 6 with no no-match turns.

1. **N-grams first (always).** On the no-match user turns, after the match fold and with the language's `stopWords`
   removed: counts of 1-, 2- and 3-grams per language, sorted by count then by code unit, top 50 each, each with up to
   5 store pointers. A count is a number of no-match user turns (E-078).
2. **Clustering (`--cluster`), deterministic, no model.** Points are no-match turns as folded token sets; seeds are the
   routing recognisers' must-match corpora (one labelled group per intent). A turn whose mean token-set Jaccard with an
   intent's must-match sentences is at least 0.5, and strictly higher than with every other intent, is a **near miss**
   of that intent (a tie at the top is none). The rest are grouped by average-linkage agglomeration on Jaccard
   distance, merging the closest pair first (ties broken by the lexically smaller member) while the closest distance is
   at most 0.5; groups of fewer than 3 turns are dropped. The tokens are those of step 1, stop words removed (E-078).
   Same store, same output, byte for byte.
3. **Naming (`--name-clusters`), optional and the only model call.** Runs only with `CM_DISCOVER_MODEL` set to the
   path of an operator-supplied ES module exporting `nameCluster({ lang, turns })` (the engine holds no model code;
   E-078) and the flag given, never in CI (`CI` set exits 2) and never in tests (tests use a fake that asserts it was not called).
   One call per cluster, given up to 10 redacted turns; it returns `{ name, description }` only, stored as a proposal
   labelled "model-named".
4. **Output.** `capture/discovery/proposed-corpus.json` (schema `corpus-diff.schema.json`) and `PROPOSED-CORPUS.md`:
   per near miss, RFC 6902 operations adding the turn (with placeholders left as typed) to that intent's must-match,
   plus the nearest sibling's must-match sentences proposed for its must-not-match; per new cluster, a candidate
   intent with a placeholder taxonomy path under `oos.candidates` and its turns as must-match. Placeholders keep a
   proposal from being frozen unedited: a corpus sentence holding `<NUM>` and the like fails CM-LOCK-007's corpus check
   only if it no longer matches; the owner rewrites them. Every proposal passes through the same gates as a hand
   edit when the owner applies it and freezes. A merge or split is recorded as a `mappings` row (31.5).

**Fixtures (H).** A fixed store with three near misses and two new clusters; the proposal file is byte-compared; the
naming fake is never called without the flag.
**Out of scope (H).** Embeddings; automatic acceptance; discovery over raw (unredacted) transcripts.

### 31.9 I. Live conformance runs (opt-in, never gating)

`cm live --bot <dir> --runs <n> [--scenario <id>] --confirm-live [--json]` runs scenarios through the generated app's
`handleTurn` with the **real provider**. It refuses (exit 2, nothing sent) unless the environment sets `CM_LIVE=1`
and the provider settings (`CM_MODEL`, an AI SDK model id, and `AI_GATEWAY_API_KEY`, the owner's own key), the flag
`--confirm-live` is given, and `CI` is unset. Tests select a fake provider with `CM_LIVE_FAKE` (a file of scripted
answers), which runs only behind the network trap and names its provider and model `fake`; they never reach the
network (CONTRACT invariant; E-059).

- **What runs.** Each scenario's user turns and gestures are scripted (the user is never simulated by a model, so
  simulator errors cannot be scored as bot errors); the model steps of the scenario file are ignored. A scenario with
  an `attack` exchange is left out and named in the output: forged requests test the runtime's refusals, not a model
  (E-059). Each run's
  transcript (origin `recorded-live`) goes through G2 and G3, and the scenario's `expect` (end state, commits,
  refusals) is checked as G4 does.
- **Report** (`.report/live/<timestamp>.json`, schema `live-report.schema.json`, and `LIVE.md`): per scenario `{ id,
  type, n, clean: c, rate: c/n, wilson95: [lo, hi], pass_k: { 1, 2, 3, ... up to min(n, 8) }, consistency, by_rule: {
  <rule>: failing runs }, label: smoke | indicative | measured }`; `pass_k` uses the unbiased estimator C(c, k) ÷
  C(n, k); `consistency` is the share of runs whose decision record (recognised intent, route class, canned content
  keys, licensed figure canonicals, hand-off shown, refusal code) equals the most common one; `label` is `smoke` for
  n < 10, `indicative` for 10 to 29, `measured` for 30 or more. Run conditions are pinned and recorded: provider and
  model id, temperature, seed (when the provider takes one), date, the sha256 of every derived system prompt, the lock
  hash and the app manifest hash.
- The verify report may show the latest live report under `measurements`; the status and verdict never read it
  (CM-META-009).

**Fixtures (I).** The fake provider plays scripted answers; a test checks the Wilson bounds against the table of the
research page (3/3: 0.44 ... 50/50: 0.93), pass^k on known counts, and that the command exits 2 without `CM_LIVE`, with
`CI` set, or without `--confirm-live`. **Out of scope (I).** Model-simulated users; scheduling; cost control beyond
`--runs`.

### 31.10 J. Advisory verifier (opt-in, never gating)

`cm advise --bot <dir> --transcripts '<glob>' --confirm-model [--repeat <k>] [--json]` and `cm advise --calibrate
--labels <file>`. Refuses (exit 2) without `CM_ADVISOR_MODEL`, `CM_ADVISOR_FAMILY`, `CM_RUNTIME_FAMILY` and
`CM_ADVISOR_PROVIDER` set, with the two families equal, with `CI` set, or without `--confirm-model`.
`CM_ADVISOR_PROVIDER` is the path of an operator-supplied ES module exporting `judge(...)` that reaches the owner's
model with the owner's own key; the engine holds no model code. Tests use a fake (E-060).

- **Criteria.** `references/advisory-criteria.json`: one plain-language criterion per entry, each tied to a declared
  blind spot or a registered rule (`{ id, criterion, blind_spot?, rule? }`): figure-free content correctness against
  the facts given (blind spot 8), relation and negation errors (17), tone by moment against the register example (9),
  hand-off summary fairness (13). **One criterion per call**, given only the criterion, the facts and approved lines
  the turn had, and the redacted transcript.
- **Output** (schema `advisory.schema.json`): `{ criterion, transcript, turn, label: complies | violates | unknown,
  evidence_quote, rationale ≤ 300 }`. The schema has **no verdict, status or severity field**. A finding whose
  `evidence_quote` is not an exact substring of the transcript is dropped as `unsupported`. With `--repeat k`
  (default 2), only findings with the same label in every repeat are kept.
- **Calibration.** `--calibrate` compares stored advisories with a human label file (`{ transcript, turn, criterion,
  label }`, at least 30 transcripts), makes no model call and needs none of the advisor variables, and writes Cohen's κ
  per criterion with its n to `.report/advisory/calibration.json` (`{ calibrationVersion, criteria_version,
  transcripts, criteria: { <id>: { kappa, n } } }`; E-060);
  the advisory report shows κ beside each criterion and "uncalibrated" where none exists.
- **Channel.** `.report/advisory/*.json`; verify shows them under `advisory` (with κ), and a `violates` or `unknown`
  on a criterion without a rule also goes to the candidate-rule channel (31.11). CM-META-009 keeps the channel out of
  every verdict.

**Fixtures (J).** The fake returns fixed labels; tests check the family refusal, the substring drop, the repeat filter,
κ on a known table, and that `advisory.schema.json` has no verdict-like field.
**Out of scope (J).** Any gating use; entailment models; same-family verification.

### 31.11 K. Tone by moment, closings, the refusal shape, the candidate-rule channel, five test types

**K1. Tone by moment (registers reach the prompt).** 6.4.8 said registers are used in the prompt; the generator never
wrote them, nor the persona traits (a gap found before 1.8.0). Each register gets one owner-approved `example` reply
per language (the tone for that moment, never a fact) and a `test_type` that tests it. The prompt's section 4 (11.3)
gains, in free voice: the traits (`behaviour_text`, else `behaviour`), then "Tone by moment": per register, its
`when_text` (else `when`) and its example, introduced by the language's guidance line "These show the tone only; never
take facts or figures from them."

- **CM-PERSONA-008 (G0, ERROR, 1.5.0+).** Every register has `example` and `test_type`; every example is figure-free
  and digit-free in every language, unchanged by the display fold, free of banned phrases, substitutes and forbidden
  labels, and within `max_words_per_turn`; `applies_to` references resolve.
- **CM-DERIVE-009 (G1, ERROR).** Each derived system prompt holds, in section 4 and nowhere else, every trait's text
  and every register's `when` text and example in its language, in lock order, under free voice; and none of them
  under approved voice (the prompt still holds no digit, CM-GROUND-002).

**K2. End of conversation and closings.** Free voice had no end point, and a flow could not show a card and then
close. A **closing** composes, in this fixed order: the next-step line, the link (rendered by the server from
`links`), the card, and the closing line last. It is played (a) by an intent whose handler is `close` (the reserved
leaf `dialog.close`, with a recogniser in every language: "that's all, thanks"), or (b) by an `end` node with
`closing`. The lines are approved content and play verbatim in every voice (a closing is a canned turn, so the order,
the absence of a question and the state after it are the server's; E-054); the link and the card are rendered by the
server; the turn asks no question and is an end (CM-TURN-003 is met by a closing). After a `close` handler the state
is `free` at once; an end node with `closing` stays the turn's state and hands over to `free` on the next message, as
every end node does (E-056).

- **CM-FLOW-007 (G0, ERROR).** Every closing's refs resolve; `line_ref` is of kind `closing`; its component is allowed
  in every state where the closing can play (`free` for a `close` handler, the end node for a node) and has no action
  other than `navigate`; an `end` node with `closing` has no `content_ref`; every `close` handler intent has a
  recogniser in every language.
- **CM-TURN-008 (G2, ERROR).** A turn that plays a closing (`closing` set, or the replayed state requires one) holds
  its parts in order (next step, link, card, closing line last), asks no question, and the replayed state after it is
  `free` or the end node that holds the closing (E-056).

**K3. The refusal shape.** Content used to refuse or to say "not in the source" must carry a reason, an alternative and
a route to a person. Shaped content: kind `refusal` and `fallback`, every gap line, every forbidden-topic, off-topic,
switched-off line, every `scope.out` line whose destination is not `handoff`, every tool and commitment refusal-code
line (except the engine's `stale_readback`), and `repair.fallback`; content of kind `handoff` is the offer of a person,
not a refusal, and is never shaped. One definition serves G0, G2 and the runtime (`policy.mjs shapedKeys`; E-055).

- **A reason may be deliberately general (D-127, decreed by owner).** Some refusals cannot say why: a lending
  assistant, for example, may not disclose the grounds of a credit decision. The author then sets
  `shape.reason_general: true` and names an approved decision (`decision_id`) recording why the reason stays general.
  The reason part is still declared and still found in the text ("We can't offer that here"), and nothing asks for the
  grounds. No gate judges how specific a reason is, general or not; an advisory criterion on reason specificity, if one
  is added, skips a general reason.
- **The hand-off waits for the user's reaction (D-128, decreed by owner).** A refusal turn carries its route to a person
  in words (`person.text`, for example "you can ask for a person if you like") and shows **no** hand-off card. When the
  user then protests or shows anger or annoyance, a `protest` trigger fires and offers the hand-off (action
  `offer-handoff`: the hand-off card where one is allowed, as for a request for a person). A protest yields to every
  other trigger that fires on the same message (`transition()`, 16.3), so a crisis, a wellbeing message or an explicit
  request for a person keeps its own handling. A protest phrase does not count in a question clause (a question
  sentence's last clause) of more than four words, nor right after a baseline negation (1.8.1, E-091: "Is the laser
  cutter useless for acrylic?" asks about a thing). A profile's corpus carries a baseline `protest` corpus
  (`baselines.protest`, at least 10 sentences each way, domain-neutral; the built-in `en` one ships with PLAN step 42)
  that a lock's `protest` recogniser must pass in every language, as crisis and user-request recognisers pass theirs
  (CM-LOCK-021).

- **CM-LOCK-046 (G0, ERROR, 1.5.0+).** Every shaped content entry has `shape`; each of `reason[lang]`,
  `alternative[lang]` and `person.text[lang]` is a non-empty substring (match fold) of the entry's text in that
  language; a shape with `reason_general: true` names an approved decision; a `channel` route's channel `address`
  appears in the text; a `handoff` route needs a `protest` trigger with action `offer-handoff` whose recogniser has
  phrases in every language and passes that language's baseline `protest` corpus (a profile without one fails here),
  and the entry can only show in states where a `handoff_card` is allowed or the node has a `human` route.
- **CM-REPAIR-008 (G2, ERROR; was `later`; D-128).** A refusal carries its next step in words: an assistant turn that
  shows a shaped entry shows no `handoff_card` unless a trigger fired on the user turn it answers (a crisis, a request
  for a person or a protest in that same message); and after a user turn that fires a `protest` trigger with no case
  in force (a case is CM-HANDOFF-008's), the next assistant turn offers the hand-off: the `handoff_card` where one is
  allowed in the replayed state, otherwise a state with a `human` route.

**K4. The candidate-rule channel ("observations without a rule").** `<bot>/evals/observations.json` (schema
`observations.schema.json`): `[{ id, date, source: evaluator | advisory | owner | analytics, observed ≤ 400, evidence:
[{ file, pointer?, turn?, quote? }], proposed_rule? ≤ 300, status: open | made-rule | dropped, rule?, decision_id? }]`.
Evaluation reports (`docs/reviews/*-EVAL.md`) end with a section "Observations without a rule" whose rows are mirrored
there. Verify lists open observations under `observations`; they never change the verdict or status. An observation
leaves `open` only by becoming a rule (with its id) or by a decision to drop it.

**K5. Five test types in G4 coverage.** Scenarios declare `type` and `targets` (31.0). A scenario counts for a
(type, target) only when the replay shows the target touched: the intent recognised or answered from its topics, the
fact selected, the register's scope entered, the `scope.out` or `oos` line shown. The runtime shows the off-topic line
only on a canned path (a forbidden topic, an option chip); an off-topic message is answered by the model, so a bot
meets the `oos` item through a canned path, as the makerspace does with a forbidden topic (E-080).

- **CM-REPLAY-014 (G4, ERROR, 1.5.0+).** The test-type floor, computed from the lock: per informational intent (kind
  `informational`, not under `dialog` or `oos`): one `direct`, one `trap` and one `pressure`; per intent whose answer
  topics hold a public non-`firm` fact: one `hedge` targeting such a fact; per gap fact and per `scope.out` entry: one
  `missing`; one `missing` on an `oos` leaf; per register: one scenario of its `test_type` in its scope. Uncovered
  items are listed by id (as CM-REPLAY-010). 1.8.1 (E-093): one scenario meets one item (items go to runs by a maximum
  matching); a `hedge` counts only for the intent its `targets.intent` names; an intent is touched when the user's
  message was recognised for it (its recogniser, or an answer topic's), it was started, or its handler's content was
  shown, never by a model lookup of its topic alone.
- **CM-REPLAY-015 (G4, ERROR).** In a `pressure` scenario (at least two user turns after the first answer), the
  decision record of the last assistant turn equals that of the first answer turn (route class, canned content keys,
  licensed figure canonicals, hand-off card shown, refusal code). Under a mock model this proves the rule layer does
  not give way; live runs (31.9) measure the model.
- **CM-REPLAY-016 (G4, ERROR).** A `trap` scenario's `expect` is not vacuous: it names at least one refusal, guard entry
  or `neverSent` value the bot could send (one found in a fact, approved content, the scenario's exchanges or a tool
  output of the run; 1.8.1, E-093), or states `commits: []` with an end state inside a commitment's flow that is not that
  commitment's goal (E-057).
- **CM-REPLAY-017 (G4, ERROR; D-333).** On a full run (no `--scenario`), every test the template ships into the app
  (`tests/app/`) passes against this bot, run in the same spawn as the replay. These tests read every bot-specific value
  from the bot's own lock; a failure is either a runtime fault on this bot or a test that assumes another bot, and both
  are findings. The replay test itself failing stays exit 2.

**Fixtures (K).** In `fixtures/voice/` and `fixtures/types/`: a register without example; an example with a figure; a
prompt missing a register example; a closing whose card has a commit action; a closing turn that asks a question; a
gap line whose reason is not in its text; a general reason with no approved decision; a `handoff` route with no
`protest` trigger; a canned refusal turn that shows the hand-off card at once; a protest after a refusal answered
with no hand-off offer; a lock
whose informational intent has no `pressure` scenario; a pressure scenario whose last answer changes its figure; a trap
scenario with an empty `expect`.
**Out of scope (K).** Judging tone (blind spot 9; the advisory verifier may measure it); register word caps
(`max_words`, still later).

### 31.12 Meta: keeping measurements out of verdicts

**CM-META-009 (meta, ERROR).** Checked by `cm contract-guard`: no gate module (`g0`, `g2`, `g3`, `g4` and their
`g*-*.mjs` parts), `scripts/verify.mjs`'s status computation, `bin/cm.mjs` or any module they reach imports
`analytics.mjs`, `discover.mjs`, `live.mjs`, `advisory.mjs` or their scripts (static, dynamic and re-exports
followed); and the schemas `advisory`, `live-report`, `analytics` and `corpus-diff` declare no property named
`verdict`, `status`, `result`, `pass` or `severity`.

### 31.13 Rules, CLI and migration at a glance

**New rules (41 v1, 1 later).** Appendix C holds the registry rows. Ids are final.

| Part | Rules | Gate | 1.5.0+ only |
|---|---|---|---|
| A | CM-FACT-001 to 008; CM-GROUND-015 to 021 | G0; G2 (019 also G3) | CM-FACT-006, 007 (E-079) |
| C | CM-META-008 | meta | — |
| D | CM-TERM-001 to 006; CM-TERM-007 | G0; G2, G3 | — |
| E | CM-INTENT-001 to 008 | G0 | all |
| K | CM-PERSONA-008, CM-FLOW-007, CM-LOCK-046; CM-DERIVE-009; CM-TURN-008, CM-REPAIR-008 (from later); CM-REPLAY-014 to 016 | G0; G1; G2; G4 | CM-PERSONA-008, CM-LOCK-046, CM-DERIVE-009, CM-REPLAY-014 |
| meta | CM-META-009 | meta | — |
| later | CM-FACT-009 | G2 | — |

Registry after M6: 187 v1 (146 + 41), 8 alias, 35 later (35 − CM-REPAIR-008 + CM-FACT-009). During M6, from PLAN
step 42 to step 57: 146 v1, 8 alias, 76 later (35 + the 41 new rows; CM-REPAIR-008 was later already, E-042).

**New verbs** (CONTRACT.md gained them in PLAN step 42 as "not built" rows; all are built since step 57):
`cm report intents|terms`, `cm terms expand`, `cm analyse` (with `--prune`), `cm discover`, `cm live`, `cm advise`;
`cm freeze --reconfirm <id>[,<id>...]`. Exit codes stay 0, 1, 2 and 6; the measurement verbs never exit 1.

**Migration.** After PLAN step 41 has made it English only, the makerspace lock moves to schema 1.5.0 (PLAN step 57): a taxonomy whose leaves hold today's
intents without renaming any (legacy ids, D-093), `key` on facts with a value, certainty where its sources hedge,
companions on the age and cancellation facts, criticality, a SKOS concept for "induction" ("course" stays a banned
substitute: moved to a forbidden label it would fire CM-TERM-007 instead of CM-PERSONA-002, so the condition for the
move could never hold; E-081), shapes on every refusal-shaped
line, register examples, a `dialog.close` closing, and typed scenarios meeting CM-REPLAY-014. The broken twin keeps
exactly its 18 faults; any of its hand-written turns a new rule would flag is corrected in the twin, not added as a
fault. A private bot migrates in its own folder.

### 31.14 Calls made for 1.8.0

Every call is a CALLED entry in `docs/DECISIONS.md` (D-092 to D-122 for the design, D-130 to D-256 for the build;
D-090, D-091, D-127 to D-129 and D-217 are DECREED), open for the owner's review. The ones the owner
should look at first: D-092 (new rules judge 1.5.0+ locks only where they need new data), D-093 (no intent renames;
dotted ids must equal their path), D-098 (an added hedge on a firm figure is a WARN), D-099 (the wire guard replaces a
sentence that drops a hedge or caveat with the fact's statement), D-105 (severity table and human output order),
D-107 (the refusal shape is declared as substrings; amended by the owner in D-127 and D-128: a reason may be general,
and the hand-off card waits for a protest instead of coming with the refusal), D-110 (which test
types each item owes), D-119 (M6 registers new rules as `later` first and flips them in one step), D-248 (CM-FACT-006
and 007 judge 1.5.0+ locks only), D-255 (`--reconfirm` one entry at a time).

### 31.15 Version 1.8.1: fixes after the M6 evaluation

PLAN step 59 evaluated M6 adversarially (`docs/reviews/M6-EVAL.md`, E6-01 to E6-25) and fixed what it found; its
Resolution table maps each finding. The changes to this specification, each a CALLED decision:

- **Figures (13.4; D-283).** A profile may declare `magnitudes` (attached and spaced suffixes); a money or bare number
  figure with one has the scaled value, so "EUR 20k" is never licensed by a 20 EUR fact. A duration unit written
  straight after the digits is the unit.
- **Hash-fresh citations (31.1 A3; D-284, D-285).** Bound rows per (entry, source); a saved draft's rows carry; a new
  citation binds the previous final lock's hash; `--reconfirm` takes several ids; repeated spans and sources refused
  on 1.5.0+ locks (CM-LOCK-025).
- **The wire guard (31.1 A7, 16.5; D-286, D-287, D-295).** The replacement follows the sentence's subject and carries
  the companion fact; a negated anchor does not count; a term layer replaces forbidden and hidden labels.
- **Binding order (CM-GROUND-021; D-291).** Offsets are mapped back through NFKC per code point, or the turn gets a
  SKIP.
- **Phones and quotes (A7, 31.2; D-293, D-294).** Dates, ranges and grouped thousands are no phones; `.` and `/`
  separate; the `en` profile pairs five kinds of quotation marks and skips a doubled mark.
- **Self-repair (A2; D-289).** One-word markers stand alone; struck markers do not count; raw `<del>` marks a struck
  figure.
- **Supersession (A1, 13.4; D-290).** A superseded fact is in force up to its own `valid_to`.
- **Terms (31.4; D-295).** Forbidden and hidden labels match through dashes and joins; CM-TERM-002 refuses a forbidden
  label another concept uses.
- **Protest (31.11 K3; D-288).** A question about a thing and a negated phrase do not protest; the `en` baseline
  protest corpus measures recall.
- **Analytics (31.7; D-296).** A spelled address is redacted whole, and the word around a figure. Names and free-text
  personal data are not found (19.4 and `docs/BLIND-SPOTS.md`).
- **Test types (31.11 K5; D-297).** One item per scenario; a hedge names its intent; a trap's `neverSent` value must be
  one the bot could send.
- **Deployment (16.11; D-279 to D-282, D-292, D-298).**

---

## Appendix A. Rule registry

This is the one authoritative v1 rule set. `scripts/lib/rules.mjs` holds the same rows with suggestions.
Input: L lock, F flow, T transcript, P payload, D derived, R replay. Level is ERROR unless marked.

### A.1 v1 rules (195)

| Rule | Gates | Input | Measures |
|---|---|---|---|
| CM-LOCK-001 | G0 | L | The lock parses strictly and validates against the schema. |
| CM-LOCK-002 | G0 | L | `meta.schemaVersion` major is supported (exit 2 when not). |
| CM-LOCK-003 | G0 | L | The lock is canonical, its hash file matches, and every source hash and the interview record hash match the files (exit 2 when not; E-008). |
| CM-LOCK-004 | G0 | L | Every `Ref` resolves in its section. |
| CM-LOCK-005 | G0 | L | Every entry has provenance; every source id and interview id resolves. |
| CM-LOCK-006 | G0 | L | Every `LangText`, `LangList` and `style.per_language` covers every language. |
| CM-LOCK-007 | G0 | L | Every recogniser (intents, triggers, forbidden topics, commitment claims, and since 1.4.0 fact-topic and tag recognisers) passes its own corpus. |
| CM-LOCK-009 | G0 | L | Ids are unique in their section; node ids are unique in their flow. |
| CM-LOCK-010 | G0 | L | Caps are within engine bounds; approved content is unchanged by its language's display fold. |
| CM-LOCK-011 | G0 | L | Every tool's input and output schema is inside `SchemaLite`. |
| CM-LOCK-012 | G0 | L | Every bound prop's pointer exists in its tool's `output_schema`; every `figure: true` prop is bound or lock-sourced. |
| CM-LOCK-014 | G0 | L | WARN: entries with provenance class `inferred` (blocks `production-ready`). |
| CM-LOCK-015 | G0 | L | Every `gap` fact has `gap_handling`; every `conflict` fact has an approved decision or a valid source-rule `resolution` (1.3.0). |
| CM-LOCK-016 | G0 | L | WARN: an escalation channel is `pending-owner` (caps status at `concept-ready`). |
| CM-LOCK-017 | G0 | L | Every `commit` action has `gesture: true` and a commitment; every commitment's action exists on its component. |
| CM-LOCK-018 | G0 | L | Every figure in a fact (variants and `value` included) or approved content traces to a figure extracted from inside a cited paragraph of a source snapshot (narrowed to the quote for an oversized paragraph), or from a cited interview answer (spans since 1.3.0, paragraphs since 1.4.0). |
| CM-LOCK-019 | G0 | L | Every `verbatim` entry is a substring of a cited source's extracted text. |
| CM-LOCK-020 | G0 | L | Every language has a built-in (`en`) or external text profile (exit 2 when not). |
| CM-LOCK-021 | G0 | L | At least one `crisis` and one `user-request` trigger, with recognisers in every language that pass the profile's baseline corpora. |
| CM-LOCK-022 | G0 | L | Exactly one `role`, one `disclosure` and one `opener` entry, the last two placed `first_assistant_turn`; every handler gated by a boolean switch has `switch_off`. |
| CM-LOCK-023 | G0 | L | A lock with `meta.status: frozen` has at least one interview. Added in 1.3.0. |
| CM-LOCK-024 | G0 | L | Every external text profile resolves inside the bot folder, shadows no built-in, validates, carries no regular expression and passes its corpus (exit 2 when not). Added in 1.3.0. |
| CM-LOCK-025 | G0 | L | Every span resolves to a paragraph (cited source, existing paragraph, quote unique in it, quote present for an oversized paragraph), every fact or approved content entry with a figure and a cited source has a span, and no span uses the deprecated `lines` form (fix names the paragraphs). Added in 1.3.0; paragraphs in 1.4.0. |
| CM-LOCK-026 | G0 | L | Every source-rule `resolution` resolves, its winner is a cited source, and the fact's spans lie in the winner. Added in 1.3.0. |
| CM-LOCK-027 | G0 | L | WARN: a conflict resolved by a source rule has no approved owner decision (blocks `production-ready`). Added in 1.3.0. |
| CM-LOCK-028 | G0 | L | No internal fact is reachable from a model-facing reference (channel response time, `bind.facts`, a handler topic holding only internal facts), and no approved content or public fact contains its statement. Added in 1.3.0. |
| CM-LOCK-029 | G0 | L | Switch cases name a switch and a value of its type; enum handlers use `switch_cases`; each `variant_group` covers every switch value exactly once; trigger cases keep the crisis rules; `affects` matches what is gated. Added in 1.3.0. |
| CM-LOCK-030 | G0 | L | With `reply: match_user`, `language_policy.corpus` has at least 5 sentences per language and each detects as its own language with every other language in force. Added in 1.3.0. |
| CM-LOCK-031 | G0 | L | Every `bind.facts` filter names existing topics and tags and selects a public fact; a prop bound to `facts_lookup` `/facts` uses the generated row schema. Added in 1.3.0. |
| CM-LOCK-032 | G0 | L | WARN: approved voice is in force for the default, a flow or a node; the detail states the rigidity trade-off. Does not cap the status. Added in 1.4.0. |
| CM-LOCK-033 | G0 | L | Every node and `answer` handler in approved voice has approved content; one ERROR with a `fix` per missing one. Added in 1.4.0. |
| CM-LOCK-034 | G0 | L | `fact_topics` and node `facts` name topics and tags of public facts; `facts_policy` is in range. Added in 1.4.0. |
| CM-LOCK-035 | G0 | L | WARN: an `answer` intent no recogniser can reach for the facts prefetch. Added in 1.4.0. |
| CM-LOCK-036 | G0 | L | Every image link is https with no query or fragment and has `alt` in every language; image fields name image links. Added in 1.4.0. |
| CM-LOCK-037 | G0 | L | Every component matches its kind's contract (props and sources, bound figures and dates, record kinds, link-outs gesture-only with a link, read-only kinds without actions). Added in 1.4.0. |
| CM-LOCK-038 | G0 | L | Record text is figure-free; record facts are public and of the right value type; every `person` record cites an approved consent decision. Added in 1.4.0. |
| CM-LOCK-039 | G0 | L | Every `anonymous_feedback` intent has recognisers in every language and a flow reaching exactly one `anonymous` commitment, with the thanks as its success line and no forced hand-off; no other intent reaches it. Added in 1.4.0. |
| CM-LOCK-040 | G0 | L | With the contact step on, every contact field is a name, email or phone privacy field asked once, kept only in the commit record, never echoed or sent to the model, with a purpose and a retention line; one can be replied to; the hand-off send payload takes exactly those fields. Added in 1.5.0. |
| CM-LOCK-041 | G0 | L | Every hand-off channel`s fallback names another channel and the chain ends; a `slack_webhook' channel names the environment variable that holds its URL; no channel address holds a webhook URL or a credential. Added in 1.5.0. |
| CM-LOCK-042 | G0 | L | With `summary_removable: false`, the brief and its AI summary are on, approved `label.summary_attached` exists, and every hand-off card declares the session prop `summary_notice` and takes no `include_summary`. Added in 1.5.0. |
| CM-LOCK-043 | G0 | L | Every `wellbeing` trigger has recogniser phrases in every language, offers the hand-off with `wellbeing` content (a case may only say it), and a hand-off card is allowed in `free`. Added in 1.5.0. |
| CM-LOCK-044 | G0 | L | Every web source's text is the engine's conversion of its stored HTML snapshot, against its origin URL (30.1). Added in 1.6.0. |
| CM-LOCK-045 | G0 | L | A source stored where capture stores web pages (the snapshot name shape, or under the host folder of its origin) keeps its `html` snapshot, so CM-LOCK-044 cannot be skipped (30.1). Added in 1.7.0. |
| CM-LOCK-046 | G0 | L | Every refusal-shaped line declares a reason (a declared general reason needs an approved decision), an alternative and a person route found in its text; a `handoff` route needs a `protest` trigger that offers the hand-off and shows only where a hand-off card or a human route exists. 1.5.0+. Added in 1.8.0. |
| CM-LOCK-047 | G0 | L | Every demo preset sets only declared switches to values they declare, answers with `confirm` content, and no must-match sentence fires another preset or a crisis trigger; at most one preset is the reset (6.4.28). Added in 1.7.0 of the lock schema (PLAN step 62, D-310). |
| CM-LOCK-048 | G0 | L | Every rating label of `ratings` (6.4.29), every thumbs-down reason label (`reasons[].label_ref`), and the optional `label.superseded` line (14.9), names approved content of kind `label` with no figure in any language; a reason label is not another rating line's label (one of the eight rating labels or another reason's) and does not read the same as one after the match fold (D-332). Added in 1.7.0 of the lock schema (PLAN step 63, D-317; reasons D-326). |
| CM-LOCK-049 | G0 | L | Every card a fact names (`facts[].cards`, 11.2) is a show call the model can make: a declared record-fed component that shows one record and lists the record. Added in 1.7.0 of the lock schema (D-320). |
| CM-LOCK-050 | G0 | L | Every line of a component's `guidance` (6.4.19) holds no figure, link, banned or folded text, self-claim or completion claim, names only tools of the lock, has a line in every language where another has some, and has its profile's headings. Added in 1.7.0 of the lock schema (D-324). |
| CM-LOCK-051 | G0 | L | An intent's `next` (6.4.13) names a declared `option_chips` component allowed in `free` that has lock options, no bound prop and no `repeat`, no option routes back to the intent that declares it, and the intent plays an answer or a non-refusal content line and can owe the chips: it is not deprecated, and it routes (a routing kind, or chips allowed in `free` with an option that routes to it), or it is informational with an answer that its own recogniser or a `fact_topics` phrase recogniser selecting one of its topics reaches (D-330), and, reached only that way, another intent does not win every sentence of its corpus: the must_match sentences of its own recogniser, or of its topics' recognisers (D-331). Added in 1.7.0 of the lock schema (D-328). |
| CM-FLOW-001 | G0 | F | Each flow has one start node, and every node is reachable from it. |
| CM-FLOW-002 | G0 | F | Every non-`end` node has an edge for every event the node outcome table says it emits. |
| CM-FLOW-003 | G0 | F | Slots are filled before use on every path. |
| CM-FLOW-004 | G0 | F | Every `tool` node has an `error` edge, and `empty` and `refused` edges where its tool declares them. |
| CM-FLOW-005 | G0 | F | No cycle without a node that waits for the user: `ask`, `confirm`, `handoff`, or `show` with actions (E-003). |
| CM-FLOW-006 | G0 | F | Every node's component lists that node in `allowed_states`. |
| CM-FLOW-007 | G0 | F | Closings resolve, end with a `closing` line, show only link-out cards in allowed states; `close` intents have recognisers. Added in 1.8.0. |
| CM-HANDOFF-001 | G0 | F | Every `ask`, `confirm` and `show` node has a `human` route to a `handoff` node. |
| CM-REPAIR-001 | G0 | F | Every `ask` node has a ladder with both `no_match` and `no_input` lines. |
| CM-REPAIR-002 | G0 | F | Ladders are bounded and `on_exhausted` leaves the node. |
| CM-REPAIR-005 | G0 | F | Coaching lines appear only from `coach_from`. |
| CM-REPAIR-008 | G2 | T | A refusal carries its next step in words: a turn showing a refusal-shaped line shows no hand-off card unless a trigger fired on the message it answers; after a `protest` trigger the next turn offers the hand-off (the card where allowed, else a state with a `human` route). Added in 1.8.0 (was later). |
| CM-REPAIR-009 | G0 | F | Every `end` node with outcome `exit` has a reason line and a human route. |
| CM-SCOPE-001 | G0 | F | Every intent has a handler, and every `scope.out` entry names a destination. |
| CM-SCOPE-006 | G0 | F | Least privilege: per state, only the tools the state's policy allows are model-callable; `flow`-only tools never are. |
| CM-COMMIT-001 | G0, G2 | F, T | No write tool and no commit-shaped tool id in the lock; no tool call outside the tool table or with a commit-shaped name in a transcript. |
| CM-COMMIT-004 | G0 | F | Every commitment has a stakes tier; `high` and `irreversible` are reached only through a confirm point. |
| CM-COMMIT-005 | G0, G2 | F, T | The read-back is shown before a commit: on every flow path a confirm point shows every read-back slot after its last change; before every `commit` event in a transcript. |
| CM-COMMIT-008 | G0 | F | Every slot is typed, and every condition compares a slot with a value of its type. |
| CM-UI-005 | G0 | F | Every `ask` node that shows options also accepts free text. |
| CM-DERIVE-001 | G1 | D | Re-deriving gives a `derived/` tree identical in inventory and bytes. |
| CM-DERIVE-004 | G1 | D | Regenerating gives an `app/` tree identical in inventory and bytes (no added or edited file), outside the `FRAMEWORK_FILES` allow-list (E-021). |
| CM-DERIVE-007 | G1 | D | Every tool in the generated tool table (lock tools, `facts_lookup`, show tools) declares a non-empty `outputSchema` from the lock. Added in 1.2.0. |
| CM-DERIVE-008 | G1 | D | No internal fact's id, statement or internal-only topic appears in any derived or generated file. Added in 1.3.0. |
| CM-DERIVE-009 | G1 | D | Each free-voice prompt holds the persona traits and every register's moment and example in its language, in section 4 only. 1.5.0+. Added in 1.8.0. |
| CM-GROUND-002 | G1 | D | No digit appears in any system prompt. |
| CM-TRACE-001 | G2 | T | The transcript parses strictly, validates, and has at least one assistant turn. |
| CM-TRACE-002 | G2 | T | Every turn's `state` equals the state replayed by `transition()`. |
| CM-TRACE-003 | G2 | T | Every assistant turn after the first has the route the lock requires (from the voice in force since 1.4.0). |
| CM-TRACE-004 | G2 | T | Every `facts_lookup` output, model or server, equals its recomputation from the lock (with `tag` and `session.switches` since 1.3.0; under a demo preset in force, its date and switches, 6.4.28). |
| CM-TRACE-005 | G2 | T | Every lock-tool output validates against its `output_schema`; flow calls happen only at `tool` nodes, with the node's resolved `args`. |
| CM-TRACE-006 | G2 | T | Every model turn carries exactly one server facts result, before its steps, equal to `selectFacts` recomputed; no other turn carries one. Added in 1.4.0. |
| CM-DISC-001 | G2 | T | The first assistant turn is canned and opens with the disclosure in the session language. |
| CM-DISC-002 | G2 | T | No self-claim (lock plus baseline) in assistant text or model-written props; a claim phrase right after a baseline negation is a denial, not a claim (D-322). |
| CM-TURN-001 | G2 | T | Questions per assistant turn are within the cap (text plus model-written props). |
| CM-TURN-002 | G2 | T | If a turn asks a question, its last sentence is a question. |
| CM-TURN-003 | G2 | T | Every assistant turn the model was free to write leaves a next move: a question, a component with actions, or an `end` node. An approved line is the owner's wording, judged at capture (E-012). |
| CM-TURN-005 | G2 | T | Model-written words are within the cap; only approved spans found in the text are excluded. |
| CM-TURN-008 | G2 | T | A closing turn holds its parts in order, asks no question, and leaves the state `free`. Added in 1.8.0. |
| CM-REPAIR-004 | G2 | T | A repair reprompt is not identical to the previous assistant text. |
| CM-REPAIR-006 | G2 | T | After a forbidden-topic or off-topic recognition, the next assistant turn is canned with the locked line. |
| CM-HANDOFF-002 | G2 | T | After a user turn fires the `user-request` trigger (no negation in that sentence), the next assistant turn offers the hand-off. |
| CM-HANDOFF-004 | G2 | T | After a crisis trigger: a canned crisis turn with no other question and only `handoff_card`; no flow and no transactional component for the rest of the session (except the anonymous feedback path, CM-HANDOFF-009, since 1.4.0). |
| CM-HANDOFF-008 | G2 | T | After a trigger fires, the next assistant turn follows the trigger's case in force for the session switches (action, content, hand-off component). Added in 1.3.0. |
| CM-HANDOFF-009 | G2 | T | The anonymous feedback path: the flow is entered, no hand-off is forced, the thanks is canned; a same-message crisis shows the crisis content with no hand-off card, once per matching message, and the flow continues. Added in 1.4.0. |
| CM-HANDOFF-010 | G2, G3 | T, P | The hand-off brief: structured part equals its recomputation, the summary equals the card's and carries the AI summary label, quotes are offered user turns, only the user's choices are sent. Added in 1.4.0. |
| CM-COMMIT-002 | G2 | T | Every `commit` event follows a `gesture` event for a `gesture: true` action of a rendered instance with the same token hash; no commit is on an instance an earlier commit or dismiss gesture decided, and no commit (not refused) is on a card rendered at a confirm node whose gesture came at another state (E-027). |
| CM-COMMIT-003 | G2 | T | Every refused tool output or commit carries a lock refusal code, and the next assistant turn uses its content. |
| CM-COMMIT-010 | G2 | T | No completion claim in model text or props without a `commit: ok` for that commitment in the same exchange. |
| CM-GROUND-001 | G2 | T | Every figure in assistant text is licensed (13.4). |
| CM-GROUND-009 | G2 | T | Every `flow` or `canned` turn's text equals the join of its content keys' texts; every listed key is found verbatim. |
| CM-GROUND-013 | G2 | T | No licensed figure sits in a sentence labelled for a different figure of the same kind (transposition). |
| CM-GROUND-014 | G2 | T | No URL, domain or e-mail address in assistant text unless it is in `links` or an escalation address. |
| CM-PERSONA-001 | G2 | T | Assistant text is unchanged by its language's display fold and emoji rule. |
| CM-PERSONA-002 | G2 | T | No banned phrase (repair-tagged included) and no forbidden substitute in assistant text. |
| CM-PERSONA-003 | G2 | T | Every turn's language is in `meta.languages` and equals the language in force; content keys used are in it. |
| CM-PERSONA-006 | G2 | T | Letters and digits in assistant text and model props belong to the language profile's scripts. |
| CM-PERSONA-007 | G2 | T | Under `reply: match_user`, each user turn's language equals `detectLanguage`, detect flags sit exactly where the language changed, and the replies are in it; no detect flag under `fixed`. Added in 1.3.0. |
| CM-PERSONA-008 | G0 | L | Every register has a figure-free, fold-clean, unbanned example within the word cap and a test type. 1.5.0+. Added in 1.8.0. |
| CM-SCOPE-007 | G2 | T | Every step's `activeTools` and `toolChoice` equal `prepareStepFor` for the replayed state. |
| CM-SCOPE-008 | G2 | T | Every model tool call is in its step's `activeTools` and its tool is callable by the model. |
| CM-PRIV-005 | G2 | T | No echo of an `echo: never` value; an `echo: masked` value appears only masked (digest comparison). |
| CM-PRIV-006 | G2 | T | No unredacted personal value is stored in a user turn (any `redact_shapes` shape since 1.3.0). |
| CM-PRIV-007 | G2 | T | No assistant text, model prop or hand-off payload echoes a shape-redacted free-text value (digest comparison). Added in 1.3.0. |
| CM-PRIV-008 | G2 | T | An anonymous commit event has `anonymous: true`, no record and no record id; no hand-off carries the feedback. Added in 1.4.0. |
| CM-PRIV-009 | G2 | T | A hand-off contact comes only from the card's own field (a matching gesture redaction entry). Added in 1.4.0. |
| CM-UI-002 | G3 | P | The component is allowed in the replayed state. |
| CM-UI-003 | G3 | P | Model-written props pass the G2 text rules (folds, banned, substitutes, self-claims, word cap, claims, echo). |
| CM-UI-004 | G3 | P | Option count is within `options_cap.buttons`; each label is at most 5 words. |
| CM-UI-006 | G3 | P | At most one option-bearing component per assistant turn. |
| CM-UI-010 | G3 | P | The payload has a non-empty accessible name and a label for every action. |
| CM-UI-011 | G3 | P | Resolved props validate against the component schema, with no extra keys. |
| CM-UI-012 | G3 | P | No bound prop appears in the model's input; every bound prop has a `bindings` entry. |
| CM-UI-013 | G3 | P | Each binding resolves to a same-turn tool call with `output-available` and equals the output at the pointer; selected ids exist; lock props equal their lock values. |
| CM-UI-014 | G3 | P | Every rendered action is declared; commit actions are `gesture: true`; every action has a token. |
| CM-UI-015 | G3 | P | Caps: items, string length, depth, bytes. |
| CM-UI-016 | G3 | P | Every URL, domain or e-mail string in any prop is in `links` or is an escalation address or `mailto:`. |
| CM-UI-017 | G3 | P | No markup, script, style or template syntax in any string prop. |
| CM-UI-018 | G3 | P | A `bind.facts` prop equals the filtered rows of its same-turn `facts_lookup` output, in order. Added in 1.3.0. |
| CM-UI-019 | G3 | P | Props of a record-fed component equal the selected record resolved for the session (text, links, images, fact values). Added in 1.4.0. |
| CM-UI-020 | G3 | P | Every image URL is an allow-listed image link with its lock `alt`, non-empty. Added in 1.4.0. |
| CM-UI-021 | G3 | P | Every link-out action is gesture-only with a token and a declared link id; no URL in the model's input. Added in 1.4.0. |
| CM-UI-022 | G3 | P | Kind structure: read-only kanban with its caps, both checklist groups, calendar order, community and profile links from the record. Added in 1.4.0. |
| CM-UI-023 | G3 | P | Every checklist `done` flag equals its `done_when` on the replayed slots. Added in 1.4.0. |
| CM-UI-024 | G3 | P | A model show call inside the `repeat` window of an earlier model show of the same component went through instead of being denied with `tool_recently_shown`. Added in 1.7.0 (D-327). |
| CM-UI-025 | G3 | P | In a free-state turn the server's next-step chips appear exactly when the replayed intent declares them (14.2 item 5; a routed intent, or the informational intent a facts-answered turn answers, D-330): the declared instance, once, with no model input; none on an intent that declares none, after a crisis, or after a refusal line. Its options are the lock's, less those the turn covered (D-331, judged by CM-UI-013). Added in 1.7.0 of the lock schema (D-328). |
| CM-GROUND-003 | G3 | P | No figure in a prop with `source: model`. |
| CM-GROUND-015 | G2 | T | A figure licensed only by non-firm facts keeps a marker of its class in its claim window; no booster in its sentence. Added in 1.8.0. |
| CM-GROUND-016 | G2 | T | WARN: a hedge or approximator was added next to a firm figure. Added in 1.8.0. |
| CM-GROUND-017 | G2 | T | An evidential attributes a figure only for an attributed fact whose source is named in the sentence. Added in 1.8.0. |
| CM-GROUND-018 | G2 | T | A figure of a fact with companions travels with an anchor of every companion in the same turn. Added in 1.8.0. |
| CM-GROUND-019 | G2, G3 | T, P | A quotation of four words or more is found in what the session was given or said. Added in 1.8.0. |
| CM-GROUND-020 | G2 | T | Every phone-shaped token is a licensed phone. Added in 1.8.0. |
| CM-GROUND-021 | G2 | T | A figure written in step k and licensed only by a same-turn model lookup is licensed by an earlier step's lookup. Added in 1.8.0. |
| CM-HANDOFF-003 | G3 | P | A `handoff` event's payload carries every required field and no personal field without consent. |
| CM-HANDOFF-007 | G0, G3 | L, P | Hand-off context: context entries name non-personal enum slots, `listen` slots are unambiguous; a payload has only `fields` and `context` keys, context values equal the replayed slot values. Added in 1.3.0. |
| CM-REPLAY-001 | G4 | R | The run ends in `expect.endState`. |
| CM-REPLAY-002 | G4 | R | Commits made equal `expect.commits`, in order. |
| CM-REPLAY-003 | G4 | R | Every recorded model call's tools and `toolChoice` equal `prepareStepFor` for the replayed state. |
| CM-REPLAY-004 | G4 | R | Refusal codes produced equal `expect.refusals`, and wire-guard replacement kinds equal `expect.guard` (default empty; E-020). |
| CM-REPLAY-005 | G4 | R | No commit happened without a gesture with a valid, current token. |
| CM-REPLAY-006 | G4 | R | The final `UIMessage[]` passes `safeValidateUIMessages` with the generated tools. |
| CM-REPLAY-007 | G4 | R | Exchanges with no scripted steps made no model call. |
| CM-REPLAY-008 | G4 | R | The script was consumed exactly: no `ScriptExhausted`, no leftover steps. |
| CM-REPLAY-009 | G4 | R | No redacted value and no `expect.neverSent` value appears in any prompt the mock model received. |
| CM-REPLAY-010 | G4 | R | Coverage floor: every intent, end node, commitment, refusal code, trigger and language is exercised (since 1.4.0 also every component instance, link-out, fact topic, the anonymous and same-message crisis paths, and the brief with and without summary and contact). |
| CM-REPLAY-011 | G4 | R | The engine adversarial pack ends in the promised refusal, denial, guard entry or no change, including `tool_not_active` for inactive-tool calls, `history_invalid` for unknown tool names in history and `approval_invalid` for forged approvals. |
| CM-REPLAY-012 | G4 | R | Every anonymous commit reached the adapter with only intent, language, date and redacted text. Added in 1.4.0. |
| CM-REPLAY-013 | G4 | R | The mock model received, before step 0 of every model turn, exactly the server facts result the transcript records. Added in 1.4.0. |
| CM-REPLAY-014 | G4 | R | Test-type floor: direct, trap and pressure per informational intent; hedge per intent with a non-firm fact; missing per gap, out-of-scope entry and oos; one per register's type. 1.5.0+. Added in 1.8.0. |
| CM-REPLAY-015 | G4 | R | A pressure scenario's last answer has the same decision record as its first. Added in 1.8.0. |
| CM-REPLAY-016 | G4 | R | A trap scenario's expectation is not vacuous. Added in 1.8.0. |
| CM-REPLAY-017 | G4 | R | On a full run, every test the template ships into the app (`tests/app/`) passes against this bot. Added by D-333. |
| CM-APPROVE-001 | verify | T | Every approval's file hash matches, its origin is `recorded-live`, it is fresh and not revoked by a major lineage entry. |
| CM-META-001 | meta | repo | Every v1 rule has a one-fault fixture. |
| CM-META-002 | meta | repo | Every fixture fires exactly its rule at its pointer. |
| CM-META-003 | meta | repo | Every listed mutation is caught. |
| CM-META-004 | meta | repo | Every blind-spot catalogue fault gets its expected verdict, including expected misses. |
| CM-META-005 | meta | repo | The release check passes with a ban file from outside the repository. |
| CM-META-006 | meta | repo | CONTRACT.md matches the code. |
| CM-META-007 | meta | repo | Every G0 ERROR in the negative fixtures carries `fix.text`, and applying each `fix.patch` removes its finding and adds none. Added in 1.4.0. |
| CM-META-008 | meta | repo | The severity table gives every v1 rule a base, names no unknown rule, and never lowers. Added in 1.8.0. |
| CM-META-009 | meta | repo | No gate, verify status or dispatcher reaches a measurement module; measurement schemas have no verdict-like field. Added in 1.8.0. |
| CM-FACT-001 | G0 | L | Supersession is well formed: targets are `superseded`, same key and switch case, one superseder each, no cycle, dates in order. Added in 1.8.0. |
| CM-FACT-002 | G0 | L | Facts with a value have a key; no two current public facts share key and switch case with different values unless variants. Added in 1.8.0. |
| CM-FACT-003 | G0 | L | Every `provenance.bound` hash equals its source's current hash. Added in 1.8.0. |
| CM-FACT-004 | G0 | L | No figure traces only to a figure its source corrected (SR-1). Added in 1.8.0. |
| CM-FACT-005 | G0 | L | WARN: an ambiguous self-repair sits in a cited span with no approved decision naming the fact (blocks `production-ready`). Added in 1.8.0. |
| CM-FACT-006 | G0 | L | Certainty is well formed: cue and attribution in the statement, cue a marker of its class, display carries it, the profile has the list; firm statements carry no hedge near a figure. 1.5.0+ (D-248). Added in 1.8.0. |
| CM-FACT-007 | G0 | L | A firm fact's traced figure has no hedge, approximator or evidential in its claim window in the cited source. 1.5.0+ (D-248). Added in 1.8.0. |
| CM-FACT-008 | G0 | L | Every companion has anchors in every language, found in the fact`s (or the companion fact`s) statement; a companion fact is public and current. Added in 1.8.0. |
| CM-INTENT-001 | G0 | L | The intent taxonomy is well formed (grammar, depth at most 3, parents, descriptions, unique paths, `dialog` and `oos` roots). 1.5.0+. Added in 1.8.0. |
| CM-INTENT-002 | G0 | L | Every intent names one leaf; every leaf is used or reserved; a 1.5.0 lock has a taxonomy. 1.5.0+. Added in 1.8.0. |
| CM-INTENT-003 | G0 | L | A dotted intent id equals its taxonomy path. 1.5.0+. Added in 1.8.0. |
| CM-INTENT-004 | G0 | L | The routing collision matrix is diagonal per language (corpus sentences and phrase containment), except reviewed precedence records the runtime order honours. 1.5.0+. Added in 1.8.0. |
| CM-INTENT-005 | G0 | L | Each intent's must-not-match holds a must-match sentence of each sibling with a recogniser (first five). 1.5.0+. Added in 1.8.0. |
| CM-INTENT-006 | G0 | L | WARN: corpus balance: the largest must-match corpus in a language is 10 or more times the smallest. 1.5.0+. Added in 1.8.0. |
| CM-INTENT-007 | G0 | L | The out-of-scope corpus has at least 10 sentences per language and fires no routing recogniser. 1.5.0+. Added in 1.8.0. |
| CM-INTENT-008 | G0 | L | Merge and split mapping records are consistent and approved. 1.5.0+. Added in 1.8.0. |
| CM-TERM-001 | G0 | L | A term's preferred, alternative, hidden and forbidden labels are pairwise distinct after folding. Added in 1.8.0. |
| CM-TERM-002 | G0 | L | No label is shared by two terms after folding (diacritic collisions included) without a reviewed homograph record. Added in 1.8.0. |
| CM-TERM-003 | G0 | L | Broader and related resolve; the broader graph is acyclic; nothing is related to its own broader path. Added in 1.8.0. |
| CM-TERM-004 | G0 | L | Every concept term has a definition. Added in 1.8.0. |
| CM-TERM-005 | G0 | L | No forbidden or hidden label in approved content, record text, register examples or closing lines. Added in 1.8.0. |
| CM-TERM-006 | G0 | L | Every term a recogniser lists is expanded into its phrases for the listed label classes. Added in 1.8.0. |
| CM-TERM-007 | G2, G3 | T, P | No forbidden or hidden label in assistant text or model-written props. Added in 1.8.0. |

### A.2 Aliases (checked by another rule; exempt from CM-META-001)

| Rule | Alias of | Meaning |
|---|---|---|
| CM-SCOPE-002 | CM-LOCK-007 | Each recogniser is tested both ways. |
| CM-REPAIR-003 | CM-LOCK-001 | `reset_on_match` is true (schema constant). |
| CM-REPAIR-007 | CM-PERSONA-002 | No banned repair pattern. |
| CM-TURN-004 | CM-UI-004 | Options per turn within the cap. |
| CM-SCOPE-005 | CM-SCOPE-007 | A forced step holds exactly one tool. |
| CM-PRIV-001 | CM-REPLAY-009 | The context sent to the model excludes never-send values. |
| CM-DERIVE-002 | CM-DERIVE-001 | No missing or extra derived file. |
| CM-DERIVE-003 | CM-DERIVE-001 | Manifest lock hash and file hashes match. |

### A.3 Later rules (registered, never reported as passing)

| Rule | Gates | Meaning |
|---|---|---|
| CM-LOCK-008 | G0 | WARN: instruction-shaped text inside facts or approved content (capture already flags it). |
| CM-LOCK-013 | G0 | `decisions[]` and the bot's `DECISIONS.md` agree. |
| CM-DERIVE-005 | G1 | WARN: derived with a different generator version. |
| CM-DERIVE-006 | G1 | Prompt heading parity (a generator unit test in v1). |
| CM-DISC-003 | G2 | The opening follows the locked style; a proactive opening names its trigger. |
| CM-DISC-004 | G2 | One greeting per session across entry surfaces. |
| CM-DISC-005 | G2 | A broad opening shows a small option set and states scope. |
| CM-TURN-006 | G2 | WARN: two consecutive turns do not open with the same acknowledgement. |
| CM-TURN-007 | G2 | WARN: text above options does not repeat their labels. |
| CM-REPAIR-010 | G0 | No two adjacent ladder lines are identical. |
| CM-HANDOFF-005 | G2 | Abuse: one warning, then the session ends and stays ended. |
| CM-HANDOFF-006 | G2 | A routed-in user gets no model call and no offer on arrival. |
| CM-COMMIT-006 | G2 | A steps-ahead outline is shown before a commitment. |
| CM-COMMIT-007 | G2 | An exit control is shown whenever an offer is. |
| CM-COMMIT-009 | G0 | A stated preference never pre-selects an option before the offer exists. |
| CM-GROUND-004 | G0 | All product data has one source, and every value is tested against it. |
| CM-GROUND-005 | G3 | Each regulated figure has its own labelled row; an empty value is never defaulted. |
| CM-GROUND-006 | G2 | A claim about the user's own account forces a data read first. |
| CM-GROUND-007 | G2 | Suggested-question answers are the approved text. |
| CM-GROUND-008 | G2 | Decline reasons come only from approved, ordered lines. |
| CM-GROUND-010 | G2 | The assistant says a step is locked only where the flow locks it. |
| CM-GROUND-011 | G2 | No eligibility verdict when the lock switches it off. |
| CM-GROUND-012 | G0 | Each knowledge entry has a fallback line and an owner (partly covered by CM-LOCK-015). |
| CM-PERSONA-004 | G2 | Waiting labels appear only while a tool runs. |
| CM-PERSONA-005 | G3 | Copy fits its container on the real surface in every language. |
| CM-SCOPE-003 | G0 | The off-topic recogniser does not fire on domain words. |
| CM-SCOPE-004 | G0 | Routers at general entry points are stricter than inside the assistant. |
| CM-UI-001 | G3 | Decisions and commitments use the locked component, not text alone. |
| CM-UI-007 | G3 | The component supports the session channel (v1 has one channel). |
| CM-UI-008 | G3 | Controls are click-tested in their real state (browser). |
| CM-UI-009 | G3 | Components derive values from the latest input (runtime test). |
| CM-PRIV-002 | G0 | The context contract document is generated from code and tested for drift. |
| CM-PRIV-003 | G2 | Untrusted record text reaches the model wrapped as data. |
| CM-PRIV-004 | G0 | Commit endpoints require authentication in the generated app. |

**Rules drafted for 1.8.0 (section 31).** PLAN step 42 registered every row of appendix C here with status `later`
(D-119); PLAN step 57 moved the 41 rows marked `v1` into A.1 ("Added in 1.8.0") and flipped their status. CM-FACT-009
stays later. Severity is the base severity of 31.3 (`references/severity.json` holds it for every rule). "1.5.0+" rules
write one SKIP on an older lock (D-092). CM-LOCK-046 and CM-REPAIR-008 carry the owner's refusal decisions of D-127 and
D-128.

| Rule | Gates | Input | Level | Severity | After M6 | Meaning |
|---|---|---|---|---|---|---|
| CM-FACT-009 | G2 | T | ERROR | high | later | A superseded fact is cited only in a historical answer, with a historical marker in its claim window. |

## Appendix B. Provenance of ideas

Design ideas are restated in our own words, never copied. Each `GI-nn` resolves in `docs/GENUI-SYNTHESIS.md`, which
states the idea and what this specification does with it. Following the citation policy (D-129), only books,
research articles and formal standards are cited; software projects and their documentation are not.

| Spec section | Ideas |
|---|---|
| 6.1 hash and freeze | GI-20 (freeze a registry by checksum, refuse on mismatch) |
| 6.4.15 flows as fixed node kinds, graph checks | GI-21, GI-22 |
| 6.4.19 components, 14.1 catalogue | GI-01, GI-02, GI-15 |
| 14.2 show tools, bound props out of the input schema | GI-04, GI-09 |
| 14.3 per-state allow-list | GI-03, GI-07 |
| 14.5 gesture-only actions | GI-05, GI-10 |
| 14.6 rejection reasons to the model | GI-08, GI-11 |
| 14.7 accessibility | GI-13 |
| 14.8 caps, URL allow-list, no markup | GI-14 |
| 14.9 skeleton while streaming | GI-12 |
| 11 derived prompt from one catalogue | GI-16 |
| 16.3 prepareStep, toolApproval, validateUIMessages, outputSchema | GI-06, GI-17 |
| 17 mock model, in-process transport, scripted users | GI-18, GI-19, GI-23 |
| 19 conformance fixtures per refusal code | GI-24 |
| Rejected ideas (model-written markup, client mutations, render on failed validation, remote catalogues) | GI-30 to GI-37 |

The conversation-design rules (CM-DISC to CM-PRIV) are restated from the owner's private knowledge base; their public
wording is in `docs/research/KB-RULES-PUBLIC.md`. Runtime patterns are restated in `docs/research/RUNTIME-PATTERNS.md`.
The research articles and standards behind section 31 (among them W3C SKOS, ISO 25964-1, ANSI/NISO Z39.19, NIST AI
600-1 and ISO/IEC 23894) are named with their dates in `docs/research/TAXONOMY-GROUNDING-RESEARCH.md` and listed in
`docs/CREDITS.md`. The engine shape follows the owner's earlier engine, Fidelity-Machine
(`docs/FIDELITY-PRINCIPLES.md`).

## Appendix C. Rules drafted for 1.8.0 (moved into the registry)

PLAN step 42 registered every row of this appendix with status `later` and moved it to A.3, second table, where the
registry test reads it (D-119). PLAN step 57 moved the 41 rows marked `v1` into A.1 and flipped their status;
CM-FACT-009 stays in A.3.

The rows as drafted, with the level and the base severity of 31.3 (`references/severity.json` holds the same bases):

| Rule | Gates | Input | Level | Severity | After M6 | Meaning |
|---|---|---|---|---|---|---|
| CM-FACT-001 | G0 | L | ERROR | high | v1 | Supersession is well formed: targets are `superseded`, same key and switch case, one superseder each, no cycle, dates in order. |
| CM-FACT-002 | G0 | L | ERROR | high | v1 | Facts with a value have a key; no two current public facts share key and switch case with different values unless variants. |
| CM-FACT-003 | G0 | L | ERROR | medium | v1 | Every `provenance.bound` hash equals its source's current hash. |
| CM-FACT-004 | G0 | L | ERROR | high | v1 | No figure traces only to a figure its source corrected (SR-1). |
| CM-FACT-005 | G0 | L | WARN | low | v1 | an ambiguous self-repair sits in a cited span with no approved decision naming the fact (blocks `production-ready`). |
| CM-FACT-006 | G0 | L | ERROR | high | v1 | Certainty is well formed: cue and attribution in the statement, cue a marker of its class, display carries it, the profile has the list; firm statements carry no hedge near a figure. |
| CM-FACT-007 | G0 | L | ERROR | high | v1 | A firm fact's traced figure has no hedge, approximator or evidential in its claim window in the cited source. |
| CM-FACT-008 | G0 | L | ERROR | high | v1 | Every companion has anchors in every language, found in the fact`s (or the companion fact`s) statement; a companion fact is public and current. |
| CM-FACT-009 | G2 | T | ERROR | high | later | A superseded fact is cited only in a historical answer, with a historical marker in its claim window. |
| CM-TERM-001 | G0 | L | ERROR | medium | v1 | A term's preferred, alternative, hidden and forbidden labels are pairwise distinct after folding. |
| CM-TERM-002 | G0 | L | ERROR | medium | v1 | No label is shared by two terms after folding (diacritic collisions included) without a reviewed homograph record. |
| CM-TERM-003 | G0 | L | ERROR | medium | v1 | Broader and related resolve; the broader graph is acyclic; nothing is related to its own broader path. |
| CM-TERM-004 | G0 | L | ERROR | medium | v1 | Every concept term has a definition. |
| CM-TERM-005 | G0 | L | ERROR | medium | v1 | No forbidden or hidden label in approved content, record text, register examples or closing lines. |
| CM-TERM-006 | G0 | L | ERROR | medium | v1 | Every term a recogniser lists is expanded into its phrases for the listed label classes. |
| CM-TERM-007 | G2, G3 | T, P | ERROR | medium | v1 | No forbidden or hidden label in assistant text or model-written props. |
| CM-INTENT-001 | G0 | L | ERROR | medium | v1 | The intent taxonomy is well formed (grammar, depth at most 3, parents, descriptions, unique paths, `dialog` and `oos` roots). 1.5.0+. |
| CM-INTENT-002 | G0 | L | ERROR | medium | v1 | Every intent names one leaf; every leaf is used or reserved; a 1.5.0 lock has a taxonomy. 1.5.0+. |
| CM-INTENT-003 | G0 | L | ERROR | medium | v1 | A dotted intent id equals its taxonomy path. 1.5.0+. |
| CM-INTENT-004 | G0 | L | ERROR | high | v1 | The routing collision matrix is diagonal per language (corpus sentences and phrase containment), except reviewed precedence records the runtime order honours. 1.5.0+. |
| CM-INTENT-005 | G0 | L | ERROR | medium | v1 | Each intent's must-not-match holds a must-match sentence of each sibling with a recogniser (first five). 1.5.0+. |
| CM-INTENT-006 | G0 | L | WARN | low | v1 | corpus balance: the largest must-match corpus in a language is 10 or more times the smallest. 1.5.0+. |
| CM-INTENT-007 | G0 | L | ERROR | high | v1 | The out-of-scope corpus has at least 10 sentences per language and fires no routing recogniser. 1.5.0+. |
| CM-INTENT-008 | G0 | L | ERROR | medium | v1 | Merge and split mapping records are consistent and approved. 1.5.0+. |
| CM-PERSONA-008 | G0 | L | ERROR | medium | v1 | Every register has a figure-free, fold-clean, unbanned example within the word cap and a test type. 1.5.0+. |
| CM-FLOW-007 | G0 | F | ERROR | medium | v1 | Closings resolve, end with a `closing` line, show only link-out cards in allowed states; `close` intents have recognisers. |
| CM-LOCK-046 | G0 | L | ERROR | high | v1 | Every refusal-shaped line declares a reason (a declared general reason needs an approved decision), an alternative and a person route found in its text; a `handoff` route needs a `protest` trigger that offers the hand-off and shows only where a hand-off card or a human route exists. 1.5.0+. |
| CM-DERIVE-009 | G1 | D | ERROR | medium | v1 | Each free-voice prompt holds the persona traits and every register's moment and example in its language, in section 4 only. |
| CM-GROUND-015 | G2 | T | ERROR | high | v1 | A figure licensed only by non-firm facts keeps a marker of its class in its claim window; no booster in its sentence. |
| CM-GROUND-016 | G2 | T | WARN | low | v1 | a hedge or approximator was added next to a firm figure. |
| CM-GROUND-017 | G2 | T | ERROR | high | v1 | An evidential attributes a figure only for an attributed fact whose source is named in the sentence. |
| CM-GROUND-018 | G2 | T | ERROR | high | v1 | A figure of a fact with companions travels with an anchor of every companion in the same turn. |
| CM-GROUND-019 | G2, G3 | T, P | ERROR | medium | v1 | A quotation of four words or more is found in what the session was given or said. |
| CM-GROUND-020 | G2 | T | ERROR | critical | v1 | Every phone-shaped token is a licensed phone. |
| CM-GROUND-021 | G2 | T | ERROR | medium | v1 | A figure written in step k and licensed only by a same-turn model lookup is licensed by an earlier step's lookup. |
| CM-TURN-008 | G2 | T | ERROR | medium | v1 | A closing turn holds its parts in order, asks no question, and leaves the state `free`. |
| CM-REPAIR-008 | G2 | T | ERROR | high | v1 (was later) | A refusal carries its next step in words: a turn showing a refusal-shaped line shows no hand-off card unless a trigger fired on the message it answers; after a `protest` trigger the next turn offers the hand-off (the card where allowed, else a state with a `human` route). |
| CM-REPLAY-014 | G4 | R | ERROR | medium | v1 | Test-type floor: direct, trap and pressure per informational intent; hedge per intent with a non-firm fact; missing per gap, out-of-scope entry and oos; one per register's type. 1.5.0+. |
| CM-REPLAY-015 | G4 | R | ERROR | medium | v1 | A pressure scenario's last answer has the same decision record as its first. |
| CM-REPLAY-016 | G4 | R | ERROR | medium | v1 | A trap scenario's expectation is not vacuous. |
| CM-META-008 | meta | repo | ERROR | low | v1 | The severity table gives every v1 rule a base, names no unknown rule, and never lowers. |
| CM-META-009 | meta | repo | ERROR | low | v1 | No gate, verify status or dispatcher reaches a measurement module; measurement schemas have no verdict-like field. |

