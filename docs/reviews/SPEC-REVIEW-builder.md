# SPEC review: builder's read

Date: 2026-12-01. Reviewer stance: a senior builder who must implement `docs/SPEC.md` and `docs/PLAN.md` tonight without
asking anyone. Read cold, then checked against `docs/research/ARCHITECT-NOTES.md`, `docs/FIDELITY-PRINCIPLES.md`,
`docs/research/GENUI-vercel-ai.md` and `docs/research/RUNTIME-PATTERNS.md`. Read-only: no spec text was changed.

Severity: **blocker** (a builder must guess, or the spec's own example or check fails as written), **major** (causes
rework or a gate that lies), **minor** (fix when convenient).

The architecture is sound: lock as sole authority, gesture-only commits, bound props out of the model's input schema,
facts only through a tool, spawn-not-import orchestration. The problems are in the joints: flow semantics, the
transcript's `state` field, gesture transport, the replay harness path, and a few places where the spec's own example
contradicts its own rules.

---

## Blockers

### B-01 blocker: the canonical scenario example contradicts G4's own rules (SPEC 17.3, 17.4, 22.7)
`mk-book-happy` has `"model": []` on every exchange but `"expect": { "modelCalls": 1 }`. The `pick` node is
`voice: model` (22.7, 6.4.15 example), so 16.4 forces a model call to `show_slot_picker`. As written the scenario
throws `ScriptExhausted` (CM-REPLAY-008) and violates CM-REPLAY-007 on exchange 1. Also, no CM-REPLAY rule reads
`expect.modelCalls`, and the scenario is tagged `SIM-013` (invalid slot value) though it contains no invalid value.
**Fix:** put one model step `{ toolCalls: [{ tool: "show_slot_picker", input: { lead: "..." } }], finish: "tool-calls" }`
on the first exchange (plus the follow-up step if the loop continues), add CM-REPLAY-010 "model calls made equal
`expect.modelCalls`" or drop the field, and retag the scenario.

### B-02 blocker: any re-freeze makes every transcript stale, contradicting the change classes (SPEC 6.2, 13, 18, C-15)
6.2 says patch and minor changes keep golden transcripts approved. 13 says a transcript whose `lockHash` differs from
the lock is stale (SKIP, exit 6). Every patch re-freeze changes the hash, so every transcript, approval and hand-written
fixture goes stale. During PLAN steps 8 to 14 the makerspace lock will be edited repeatedly, and every edit breaks all
example transcripts and the twin.
**Fix:** add `meta.lineage: [{ lockHash, version, class }]` (hashes of earlier locks, never its own). A transcript is
fresh when its `lockHash` is the current hash or appears in `lineage` with only patch/minor entries after it. Add
`cm restamp --bot <dir>` (re-runs G2; rewrites `lockHash` only when G2 passes and the lineage allows it) so fixtures can
follow lock edits. Define "transcript touches an entry" (B-15) at the same time.

### B-03 blocker: no per-node-kind outcome table, so CM-FLOW-002, CM-FLOW-004 and `transition()` cannot be written (SPEC 6.4.15, 10, 16.2)
CM-FLOW-002 requires "an outgoing edge for every outcome it can produce", but the outcomes of each node kind are never
listed. Open questions a builder must guess: does `say` auto-advance within the same assistant turn; what events can
a `handoff` node produce (`gesture:send`, `action:dismiss`?) and where does `dismiss` go; when is a `tool` result
"empty" (which pointer, which emptiness test); how a `read` tool returns "refused" (`prepare_booking`'s `refusal?` field
vs `toolCalls.status: output-denied`); where tool refusal codes such as `slot_full` are declared (only
`commitments.refusal_codes` exists, but `prepare_booking` is not a commitment); how G0 knows a tool "can be empty or
refused" (CM-FLOW-004); the difference between `action:<id>` and `gesture:<id>` conditions (22.7 uses both).
**Fix:** add a table to 6.4.15: node kind → events it emits → required edges → whether it ends the assistant turn. Add
to `tools`: `empty_when?: { pointer, test: "empty-array" | "absent" }` and `refusal?: { pointer, codes: [{ code, content_ref }] }`.
Define `action:<id>` = any declared action of the node's component, `gesture:<id>` = only `gesture: true` actions, or
collapse them into one.

### B-04 blocker: `turn.state` is ambiguous (before or after the transition) (SPEC 12.2, 13.1, 15)
"`state` (the `StateRef` when the turn happened)". CM-UI-002 (component allowed in the turn's state), CM-SCOPE-006
(activeTools subset of the policy for the turn's state), CM-TURN-003 (state is an `end` node) and broken-02 fault 11
all depend on which one it is. Example: the assistant turn that shows `booking_confirm` is produced while leaving
`prepare` and entering `confirm`.
**Fix:** state it: an assistant turn's `state` is the state whose node produced the turn (the state after any
transitions caused by the preceding user turn or event); a user turn's `state` is the state in which the message was
received. Add `stateAfter` to assistant turns if both are needed. Re-check fault 11 against the rule.

### B-05 blocker: non-commit gestures have no transport (SPEC 14.5, 17.2, 12.2)
14.5 defines only `POST /api/commit` for commit gestures. `select` on `slot_picker`, `change` on `booking_confirm`,
`dismiss` and `ask` on chips are gestures too (12.2 `gesture` event, scenario `gesture` exchanges), yet nothing says how
they reach the server or advance the flow. 17.2 step 4 routes every gesture through the commit route handler, which
would call `DataAdapter.commit` for a slot selection.
**Fix:** one endpoint for all gestures, `POST /api/gesture { token, instanceId, action, payload }`. It verifies the
token, records the `gesture` event, and either runs `transition(state, gesture:<id>)` (non-commit) or `transition` then
`DataAdapter.commit` (commit). The client then sends `notify`. Define `notify` precisely: a request-body flag with an
empty user message that is not written as a user turn.

### B-06 blocker: the G4 recipe bypasses the route pipeline it claims to prove (SPEC 17.1, 17.2, 16.3)
`DirectChatTransport({ agent })` calls the agent directly (GENUI-vercel-ai.md line 157). Recognisers, slot parsing, the
canned short-circuit, flag parsing, the transforms and the transcript writer all live in `app/api/chat/route.ts`
(16.2, 16.3), so they never run in replay. CM-REPLAY-007 ("canned exchanges made no model call") would pass trivially.
Also, the agent is cached per (language, state, flags) but a `DirectChatTransport` is bound to one agent instance.
**Fix:** extract the route body into a pure `handleTurn({ messages, flags, sessionId, deps })` returning a UI message
stream. The route calls it with real deps; the replay runner uses a small custom `ChatTransport` whose
`sendMessages` calls `handleTurn` in-process with the scripted model. Drop `DirectChatTransport` from the recipe and
from R1.

### B-07 blocker: the makerspace lock fails its own G0 on `send_handoff` (SPEC 6.4.20, 10 CM-COMMIT-004/005, 22.6, 22.8)
`send_handoff` has stakes `high`. CM-COMMIT-004 says high stakes are reached only through a `confirm` node. The hand-off
card is shown in state `free` by the model (no flow node at all) and in the flow by `human`, which is a `handoff` node,
not `confirm`. CM-COMMIT-005 ("every path to a commitment passes a confirm node") is undefined for commitments reached
outside flows.
**Fix:** define a "confirm point" as either a `confirm` node or a component of kind `confirm_card` / `handoff_card`
whose payload shows every readback slot. Rewrite CM-COMMIT-004/005 against confirm points, and state that a commitment
reachable from `free` is checked by G2/G3 (CM-COMMIT-005 in G2) rather than by the G0 graph search.

### B-08 blocker: exit semantics of SKIP and `later` rules are undefined (SPEC 9.2, 9.3, appendix A)
"A later rule ... is reported as SKIP when relevant" and "SKIP names something the gate could not check". Is a run with
only SKIP findings exit 0 or 6? If 6, every real run returns 6 because `later` rules are always relevant somewhere, and
the DoD "verify makerspace exit 0" fails. "Relevant" is not defined.
**Fix:** SKIP never changes the exit code; exit 6 is reserved for "nothing to judge" (no transcripts, no scenarios,
all transcripts stale). `later` rules appear only in the summary record's `rules` map with `status: later`, never as
per-turn findings.

### B-09 blocker: G2 needs the per-state policy, but policy is a derive product built later (SPEC 3.1, 11.1, 13.1 CM-SCOPE-006; PLAN 8, 10)
CM-SCOPE-006 (G2) checks `activeTools` against "the policy for the turn's state". Principle 1 says gates read the lock
and nothing else, and `policy.json` is produced by `cm derive` (PLAN step 10), which step 8 does not depend on.
**Fix:** put the policy computation in a pure module `scripts/lib/policy.mjs` (lock → per-state policy), used by derive,
G0 (CM-SCOPE-006 in G0), G2 and G4. Move it into PLAN step 5 or a new step 5b so steps 8 and 10 both depend on it.

### B-10 blocker: CM-COMMIT-001 in G2 fires on every generated tool call (SPEC 13.1, 11.2, 14.2)
"No tool call names a tool absent from the lock." `facts_lookup` and every `show_<componentId>` are generated by
derivation and are not in `lock.tools`. Every clean transcript would fail.
**Fix:** "absent from the lock's tool table", where the tool table is `lock.tools` plus `facts_lookup` plus one
`show_<id>` per component, computed by the same `scripts/lib/policy.mjs`. Also state that `show_` ids are not
commit-shaped and that `show_` + component id must still match `Id` (64 chars; components need `maxLength` 58).

### B-11 blocker: the first turn's composition is undefined (SPEC 13.1 CM-DISC-001/CM-GROUND-009/CM-TURN-001, 22.1, 17.3)
Does the bot speak before the user (broken-01 turn 0 is an assistant turn; the scenario starts with a user message)?
If the user's first message is "can I book an induction", the reply must carry `disclosure.ai` plus `opener.scope`
(which ends in a question) plus the flow's first node (another question): CM-TURN-001 and CM-TURN-002 then fail on a
correct bot. CM-GROUND-009 says a canned turn's text "equals the approved content", but a turn with two content keys
needs a join rule (separator, order).
**Fix:** specify: the runtime emits turn 0 as a `canned` assistant turn on session start (`disclosure` + `opener`,
joined by a single space, in `contentKeys` order) before any user input. If the transport cannot do that, specify the
alternative: the first reply prepends the disclosure only and omits the opener's question. State the join rule once in
13.2 and make CM-GROUND-009 "text equals the join of `contentKeys`' texts".

---

## Major

### B-12 major: the figure licence has no equivalence rule (SPEC 13.4, 3.4, 6.4.5)
Builders cannot tell whether "40 euros", "€40", "EUR 40" and "40" are licensed by `40.00 EUR`; which date shapes are
figures ("Sat 14 Mar", "14/03", "March 14"); whether list numbering ("1.") and ordinals count; how `PT90M` relates to
"90 minutes"; whether a bare number in a tool output licenses the same number with a currency. R2 is supposed to settle
false positives, but the algorithm must exist before the corpus can be scored.
**Fix:** write the grammar in 13.4: token kinds (money, number, percent, time, date) with the exact accepted shapes per
language; canonical forms; and the match rule "a figure is licensed if its canonical value equals a licensed canonical
value of the same kind, or it is a bare number equal to the numeric part of any licensed figure". Exempt list markers
at line start. Put it in `references/gates/G2.md` and pin it with the R2 corpus.

### B-13 major: sentence splitting on "." breaks decimals, domains and abbreviations (SPEC 13.2)
"Sentences split on `.`, `?`, `!`". "40.00 EUR", "desk@example.org" and "e.g." split mid-token, which feeds wrong
sentences into CM-TURN-002 and CM-TURN-006.
**Fix:** split only on `.`, `?`, `!`, `？`, `。` followed by whitespace or end of text, and never inside a token matched
by the figure parser or an email/URL pattern.

### B-14 major: "word boundary" is ASCII-only in JavaScript (SPEC 13.2, 6.3 Recogniser, 9.5)
`\b` in JS regexes ignores accented letters, so "inducción" matching misbehaves.
**Fix:** define the boundary as "the neighbouring code point is not `\p{L}`, `\p{N}` or `\p{M}`" and implement with the
`u` flag lookarounds. Define recogniser `negations` semantics (any negation phrase anywhere in the message suppresses the
match?) and either define what `costly_error` changes or drop it.

### B-15 major: "figure-free by schema" is impossible in `SchemaLite` (SPEC 6.3, 14.1, 16.4, 16.5)
`SchemaLite` forbids `pattern`, and zod emitted from it cannot express "no digits". 16.4 and 16.5 still rely on it.
**Fix:** say the show tool's `execute` runs the shared figure extractor on every `source: model` prop and returns
`rejected: [{ code: "figure-in-model-text" }]`. G3 CM-GROUND-003 already checks the same thing after the fact.

### B-16 major: `option_chips` lock-sourced options cannot be declared (SPEC 6.4.19, 14.1, 22.6)
A `lock` prop has one `content_ref`. `start_options` needs a list of labels, each with a select payload (the intent or
content it routes to).
**Fix:** add `options: [{ id, label_ref: Ref<approved_content>, routes_to: { intent?: Ref, content_ref?: Ref } }]` to
`option_chips` components, or allow `lock` props to take `content_refs: Ref[]`.

### B-17 major: slot parsing contradicts CM-UI-005 and cannot tell a question from an answer (SPEC 16.3, 8, 10 CM-UI-005)
`option_ref` parses "by id in the bound list", so typing "Saturday 10am" never matches, yet CM-UI-005 says the node
accepts free text. `name` and `text` parse "by length", so "how long is the induction?" at the `name` node is accepted
as a name. Mode "unscripted turn: a question inside a flow" has no deterministic detector.
**Fix:** `option_ref` matches by id or by exact folded label of a bound item. Before slot parsing, a message that is a
question per 13.2 (ends in `?`) or fires a recogniser is routed as an unscripted turn and the node is re-asked; only
otherwise is the slot parser tried.

### B-18 major: the rule registry cannot represent rules that live in two gates or two meanings (SPEC 9.4, appendix A)
The registry entry has one `gate`, but CM-COMMIT-001, CM-COMMIT-005, CM-REPAIR-004 and CM-SCOPE-006 appear in two gates,
and CM-SCOPE-006 means different things in G0 (least privilege in the lock) and G2 (activeTools in a transcript). CM-SCOPE-002 is
"v1 (as CM-LOCK-007)", so CM-META-001 needs a fixture that fires CM-SCOPE-002 alone, which the implementation never
emits. Appendix A also lists ids defined nowhere (CM-COMMIT-009, CM-GROUND-004/010/011/012, CM-SCOPE-004, CM-PRIV-002,
CM-PERSONA-005), so the builder must invent titles.
**Fix:** make `gate` an array; give the G2 activeTools check a new id (CM-SCOPE-007) instead of reusing 006; mark
CM-SCOPE-002 `status: "alias"`, `aliasOf: "CM-LOCK-007"` and exempt aliases from CM-META-001; give every listed id a
one-line title in appendix A.

### B-19 major: the broken twin's "one fault, one rule" is fragile as described (SPEC 23.1, PLAN 7 and 8)
Examples: turn 18 ("Done, Sam ...") sits at or after the `done` end node, whose content is approved; unless its `route` is
`model`, CM-GROUND-009 fires too. Turn 20 (model calls `book_induction`) happens after an `end` node, so what state is it in,
and do CM-TURN-003 and CM-SCOPE-006 stay quiet? Turn 6's fold violation also changes the word count. PLAN step 8's check
requires exactly nine records.
**Fix:** add `route`, `state` and the expected non-firing neighbours to each `FAULTS.json` row; author broken-01 only
after B-03, B-04 and B-11 are settled; add a test that removing each fault makes exactly its finding disappear.

### B-20 major: the plan writes transcripts before the tools they reference exist (PLAN 7, 10)
Step 7 hand-writes transcripts with `show_*` and `facts_lookup` calls, outputs, `steps.activeTools` and `lockHash`, but
the generated tool names, output shapes and policy come from step 10, which depends only on step 5. Any lock fix in steps
8 to 14 also invalidates every transcript (B-02).
**Fix:** run step 10 (derive) and the policy module (B-09) before step 7, or at least before the transcripts in step 7.
Add `cm restamp` (B-02) to step 7.

### B-21 major: the engine cannot run the zod round-trip test with its declared dependencies (PLAN 10, SPEC 5.1)
Step 10 asks that "the emitted zod ... round-trips the same accept/reject verdicts as ajv on a 30-case table". The engine
declares only `ajv` and `ajv-formats` as dev dependencies and has no TypeScript loader, so `tools.ts` cannot be imported
under `node --test`.
**Fix:** move that test to the template's vitest suite (step 11b), which has zod and TS, or add `zod` as an engine dev
dependency and emit a `.mjs` twin for testing. Record a DEC.

### B-22 major: the R1 probe does not prove the behaviour the spec relies on (SPEC 26 R1, 16.3, 14.3; PLAN 11a, 13)
The probe has "`prepareStep` limits `activeTools` to one tool, `toolApproval` denies a second tool". An inactive tool is
not offered to the model; if the mock still emits a call to it, the SDK will most likely produce an invalid-tool or
no-such-tool error part, not run the approval function. Step 13's "model calls `show_booking_confirm` in state `free`,
expects a denial" depends on which of these happens, and the refusal code expected in `expect.refusals` depends on it too.
**Fix:** the probe must record, for a call to an inactive tool, the exact part type and state produced (error vs
`output-denied`), and separately prove that `toolApproval` denies an active but disallowed tool with a reason. The spec
then names the refusal code for each case.

### B-23 major: SDK pin floor and the "fail closed" claim (SPEC 16.1, 16.3, C-09, C-24)
Research (GENUI-vercel-ai.md lines 25 to 29) shows UI-message validation hardening in 7.0.171/174, a change to the
signing of auto-denied approvals in 7.0.178, and `stoppedBy` only from 7.0.181; the reference runtime pins 7.0.107. The
spec says only "`ai` 7.0.x", yet claims replayed approvals "fail closed" and validates untrusted client history.
**Fix:** set the floor to `ai` >= 7.0.181 (exact pin chosen in 11a), state that in 16.1 and C-24, and make the probe
check one replayed tampered approval.

### B-24 major: `toolApproval` / `experimental_toolApprovalSecret` placement and shape are unverified (SPEC 16.3)
The spec names a function form with deny reasons on the agent. Research cites a `{ name: ... | fn }` shape from 7.0.186
docs, not the pin, and does not say whether it is a `ToolLoopAgent` constructor option, a `streamText` option or per tool.
`validateUIMessages` checking `outputSchema` is also cited from the clone, not the pin (research open question 1).
**Fix:** list these three as explicit probe assertions in PLAN 11a, each mapped to the SPEC line it backs, and add
"if absent: fallback" text per item (for example, enforce in `prepareStep` plus `execute`-time state checks).

### B-25 major: golden revocation is unimplementable as worded (SPEC 6.2, 18; PLAN 20)
"Every golden transcript that touches the changed entry loses its approval." "Touches" is undefined, and the lock does not
record which entries changed between versions.
**Fix:** define the touched set of a transcript as the content keys, node ids, tool ids, component ids and slot ids it
references; store it in `approvals.json` at approval time; on a major change, `cm freeze` diffs the old and new locks by
id and revokes approvals whose touched set intersects the changed ids. PLAN step 20 must test revocation, not only edits.

### B-26 major: v1 scope is far beyond one night (PLAN overall; SPEC 19, 7, 16.7)
About 100 v1 rule ids, each with a one-fault fixture, plus mutation runner, blind-spot probe, contract guard, release check,
doc tests with doc mutations, two languages everywhere, five widget kinds, an HTML capture extractor with no parser
dependency, two DataAdapters, CI on two OSes and a private bot end to end.
**Cut for v1 (keep ids registered as `later`):** `DataAdapter.subscribe` (no consumer) and the `file` adapter; `cm
blindspots` (keep a static `GATE-BLIND-SPOTS.md` generated from rule metadata); doc mutations; `registers` gating; `costly_error`;
`audiences` beyond a label; HTML parsing in capture (accept `.md` and `.txt` only, which the makerspace sources can be);
CM-TURN-006/007 WARNs; `--strict`; macOS CI. Keep: G0 to G4, negatives, a small mutation suite for G2 and G3, contract
guard, release check.

### B-27 major: two implementations of the text and figure rules will drift (SPEC 16.2 `lib/figures.ts` "ported"; PLAN 3, 11b)
Folds, sentence split, recognisers and figures exist once in `scripts/lib/*.mjs` and again in TypeScript.
**Fix:** `cm generate` copies `scripts/lib/{text,figures,recognise}.mjs` into `app/generated/engine/` with their hashes in
the manifest, and the template imports them (`allowJs`). One implementation, one corpus, G1 checks the copy.

### B-28 major: G4 is not a pure function of the declared inputs (SPEC 9.5, 17.4)
`cm replay` spawns vitest inside `app/` and depends on `app/node_modules`. 9.5 forbids child processes inside a gate and
claims purity over (lock, artefact, engine version).
**Fix:** state the exception: G4's inputs also include `app/package-lock.json`, whose hash the replay summary records;
the runner is the only gate allowed to spawn, and only vitest.

### B-29 major: Fidelity principle 21 is weakened: uncovered intents and flows are not reported (SPEC 17.5, 18; FIDELITY 21(c), 7(c))
Fidelity says states and intents with no golden transcript are reported and exit 6, never pass. The spec reports SIM
coverage only and returns exit 0 for a bot whose flows have no scenario or golden at all.
**Fix:** verify reports per-intent and per-flow coverage (a scenario or an approved golden), lists uncovered ones in the
report, and caps status at `concept-ready` when any intent is uncovered. Keep exit 0 if you want, but write the
divergence in section 28.

### B-30 major: transcripts keep raw personal data regardless of `privacy.keep` (SPEC 12.2, 6.4.21, 16.6)
User turns keep "the text itself as typed", including emails, even when `keep: never`. Recorded-live transcripts of the
private bot then hold personal data on disk.
**Fix:** the transcript writer masks values of fields with `keep: never` or `keep: session` in stored text (span kept,
value replaced). G2 CM-PRIV-005 then reads the masked span's field, not the raw value. G4 still checks `neverSent`
against the in-memory run.

---

## Minor

- **B-31 (6.4.18, 6.3)** Tool `id` is "`Id` (snake_case)" but `Id` allows `.` and `-`. Fix: a separate `ToolId`
  `^[a-z][a-z0-9_]{0,57}$`.
- **B-32 (11.3)** "Role ... from approved content `role`": `kind` has no `role` value. Fix: add `role` to the kind enum
  and require exactly one.
- **B-33 (6.4.3, 10)** `interviews[].sha256` is checked by no rule. Fix: extend CM-LOCK-003 to the interview record.
- **B-34 (6.4.2, 7.2)** "`sources` written by `cm capture`" vs "re-capture never overwrites a lock". Fix: capture
  writes `SOURCES.json` only; freeze copies rows into `lock.sources`.
- **B-35 (6.4.13, 6.4.22)** What happens when a handler's switch is off is undefined. Fix: `switch_off: { content_ref }`
  on the handler.
- **B-36 (6.4.1, 12.4)** "Language chosen once per session" vs "language changes through a `flag` event". Pick one;
  SIM-024's expected behaviour depends on it.
- **B-37 (14.1)** `handoff_card.reason` is "(model, enum)" with no enum source. Fix: the enum is `escalation.triggers[].id`.
- **B-38 (12.3)** The example payload has a prop `a11y_label`, but accessibility is `a11y.label_ref` on the component.
  Make the example match.
- **B-39 (13.1 CM-TURN-005)** Approved spans are "not counted", but a model turn records `contentKeys` without offsets.
  Fix: add `contentSpans: [{ key, start, end }]`.
- **B-40 (17.4 CM-REPLAY-003)** "tool set equals `activeToolsFor(state)` ... and forced calls hold exactly one": the
  forced set is never equal to `activeToolsFor`. Fix: compare with `prepareStepFor(state, recognised)`'s output.
- **B-41 (18)** Fix-loop "improve by less than 10%" has no metric. Fix: error count of the verify summary.
- **B-42 (22.10, 17.5; PLAN 14)** 14 SIM ids plus "both languages" for three paths means at least 17 scenarios; the plan
  says 14.
- **B-43 (PLAN 2)** `cm rules --json | wc -l` counts the summary line if one is printed. Define `rules --json` output.
- **B-44 (PLAN 9)** The check says `ui-check` "prints `G3=--`", which is verify's line format (18). Define ui-check's
  output when G2 fails (SKIP finding plus exit 1?).
- **B-45 (PLAN 11a, 12)** `npm ci` needs a committed `package-lock.json`; the first run is `npm install`. Say so.
- **B-46 (FIDELITY 19)** Fidelity's `verify --check` (FRESH/STALE of earlier verdicts) is not carried over. Record that
  it was dropped, or add it later.
- **B-47 (16.1)** Baseline pins `vitest` 5.0.x, `zod` 4.6.x, `next` 16.3.x are copied from RUNTIME-PATTERNS without
  evidence; step 11a covers it, but say "unverified" in 16.1.
- **B-48 (6.4.9)** The `dash` fold `—` → `, ` leaves stray spaces ("a — b" → "a ,  b"). Define whitespace collapse after
  folding.

---

## What the plan's checks do not prove

- PLAN 5: "fixture fires exactly its rule" proves rules fire on their fixture, not that `minimal` is a realistic lock.
  Add the makerspace lock as a second clean base.
- PLAN 13: "a scenario run twice gives byte-identical transcripts" also passes if the clock or the id generator is
  ignored entirely. Add one assertion that `at` and `instanceId` match expected literal values.
- PLAN 15: "verify never imports a gate (grep for `import` of `scripts/lib/g*`)" misses dynamic `import()` and
  re-exports. Contract guard should check the dependency graph of `verify.mjs`.
- PLAN 24: verifying the private bot at `concept-ready` proves nothing about R3; record the workaround count from step 7
  in the DoD.

---

## Verdict: ready-after-blockers

The design holds and most of it is buildable as written. The eleven blockers are spec edits, not redesigns: a node-kind
outcome table (B-03), the meaning of `turn.state` (B-04), one gesture endpoint (B-05), a `handleTurn` seam for replay
(B-06), confirm points (B-07), SKIP exit semantics (B-08), a shared policy module (B-09, B-10), the first-turn rule (B-11),
lock lineage (B-02) and a corrected scenario example (B-01). Fix those in SPEC and PLAN, reorder PLAN steps 7 and 10,
apply the cuts in B-26, and the plan can start. Without them a builder will make at least five silent guesses that the
gates then enforce.
