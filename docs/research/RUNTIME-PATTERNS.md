# Runtime patterns for a generated chatbot

A design note for the runtime every Conversation Machine bot runs on. It describes the
patterns, the widget contract and the file layout. It names no product, domain or source.
Third-party libraries are named only as the stack choice.

Stack: Next.js (app router), Vercel AI SDK (`ai`, `@ai-sdk/react`), zod, vitest. A data
store is an optional adapter.

---

## 1. Principles

1. **The model narrates, the rules decide.** Every decision that matters (what step comes
   next, whether a move is allowed, what a value is) lives in plain functions. The model only
   chooses among the tools the server allows this turn, and writes the words around them.

2. **No figure from model tokens.** Three layers:
   - Tools return resolved, formatted values, so the model repeats a string instead of
     computing or recalling one.
   - Model-written text that a widget shows verbatim is checked by its schema: a figure in it
     is a validation error the model sees and corrects.
   - A stream guard checks every figure in the model's prose against a licensed set (tool
     outputs in the transcript or earlier in the stream, the text of the screen the user is
     on, values a widget recomputed). An unlicensed figure is replaced by a pointer phrase
     ("the amount shown on the card") and logged. It is never dropped silently.

3. **Server-side ordering with recoverable refusals.** One table of states and allowed
   intents. `transition(state, intent)` returns either the next state or a refusal with a
   machine code, the current state, the allowed intents and a copy slot. The user sees a
   curated line in their language; the model sees the code and can recover. The server, not
   the model, also decides which step to show next.

4. **Only a user gesture commits.** The agent's tools are read only. Every write is a
   client-originated call from a widget, carrying a record of the gesture. A probe asserts
   that no write-shaped tool name ever appears in the stream.

5. **One copy table.** Every display string, prompt section, tool description and canned
   line lives in one typed bundle per locale. A key missing in one locale is a compile
   error. The prompt quotes on-screen text by interpolating the same entry, so they cannot
   drift. Copy is not truth: values shown come from the rules layer.

6. **Session facts ride outside the transcript.** Locale, journey mode, current screen,
   model choice, presenter switches and "a widget just committed" travel as request-body
   flags, not messages. The model cannot see or argue with them, and they apply equally on
   turn one and turn twenty. Each flag is parsed against a closed set and narrowed to a safe
   default; parsers never throw.

7. **Output rules in three layers.** Each locale declares its text rules (for example: no
   diacritics, no long dashes, no emoji, no exclamation marks). Layer one: the locale's
   prompt section. Layer two: a streaming fold on the wire, with a hold-back per text id so
   a split character is never mangled. Layer three: the same fold at render. Both folds read
   one predicate per rule. Tool input that a widget renders bypasses both, so the widget
   folds it itself.

8. **A rule the model is only asked to follow is a wish.** Anything that must hold every
   time is code before or after the model, and a test pins it.

9. **Deterministic recognisers run before the model.** Abuse, forbidden topics, harmless
   off-topic, "why was I refused", a request for a person, cancellation, a direct request
   for the offer. Each folds input first, anchors every alternative on word boundaries, and
   is tuned toward its cheaper error: one that ends a chat errs away from firing; one that
   only forces a read errs toward it.

10. **Withhold a tool instead of asking the model not to use it.** "Answer first, offer
    after" is a turn gate that removes the offer tool from the active set.

11. **Force with one tool.** A forced step pairs `toolChoice: 'required'` with exactly one
    active tool. A forced choice over many tools can be violated and kills the turn.
    `'required'` over one tool is portable across providers. If the chosen model ignores
    `'required'`, the forced step runs on a model that honours it. Force only step 0, so a
    false positive costs one read and the model still answers on the next step.

12. **Stop on a decision widget, not on a refused one.** The turn ends once a valid decision
    widget call is on screen; the next move is the user's tap. A call refused by its schema
    does not end the turn, so the model can retry.

13. **Speak where the model is listening.** A short instruction inside a tool result reaches
    the model at the moment it is composing, which a system prompt written before the
    conversation does not.

14. **Wrap untrusted data.** Strings from data rows reach the model inside an explicit
    untrusted-data tag with control characters stripped.

15. **Give the model nothing it must not say.** If a value must never be spoken, it is not
    in any tool output or prompt. Pin each tool's returned fields with a test that runs it.

16. **Canned turns cost nothing.** A predefined reply is streamed in exactly the chunk shape
    an agent turn would produce, with no agent built and no model called.

17. **Honest fakes.** Inputs a real backend would supply (targeting, test or control group,
    idle times, a capability awaiting sign-off) are presenter switches. Only the switches the
    server needs reach it, narrowed to literal booleans. Off, the prompt is byte-identical.

18. **The recipe outlives the code.** Keep SPEC (rules with ids and the test that pins each),
    DECISIONS (why, what is left open, who decides), FAILURES (mechanism and guard),
    PHILOSOPHY and REGENERATE (rebuild order). A new test must fail first, for the right
    reason.

---

## 2. Request lifecycle

1. Client sends with `useChat` and a transport to `/api/chat`, spreading one `requestBody` of
   session flags on every send. Three senders: `send` (composer), `notify` (a widget
   committed; adds the commit flag), `ask` (a widget asks a question; no commit flag).
2. Route: access check, then parse every flag against its closed set.
3. Turn gate: decide whether the offer tool is withheld, open, or forced.
4. Canned check: if a predefined line answers, stream it and return.
5. Build or fetch a cached agent keyed on the flags: shared temperature and stop condition,
   per-turn `activeTools`, `prepareStep` forcing.
6. Stream with transforms in order: locale fold, then figure guard.
7. Client renders text through the render fold, and each tool part through the widget
   registry.
8. A widget commits through the data adapter, which runs `transition()`; only then does it
   `notify`.

---

## 3. Generative UI contract

**Registry.** A static map from tool name to `{ Component, hasExecute }`. Static so a missing
widget is a type error. `hasExecute` disambiguates `input-available`: in flight for a server
tool, waiting on the user for a client tool. An unknown tool renders nothing; raw JSON never
reaches the screen.

**Phases.** SDK part states collapse to `pending`, `awaiting-input`, `awaiting-approval`,
`working`, `settled`, `declined`, `failed`.

**Resolvers.** `display` (never resolves), `input` (writes the record first, then tells the
model), `gate` (signed approve or deny through the SDK approval path, which must re-send the
session flags).

**Purity.** A widget is a pure function of (input, output, phase, locale) plus injected
capabilities (`openSheet`, `notify`, `ask`, navigation). No timer changes appearance; no
imperative DOM; local state only for uncommitted drafts, derived from input and output on
every render (tool input can arrive after mount).

**Do not park tool calls.** Tools execute at once. Interactive widgets commit and then send
an ordinary message. A parked call blocks every later turn, so the user could not ask a
question while a widget is open.

**Lead line.** A decision widget carries a model-written `lead`. It is shown as the
assistant's line only when the turn wrote no text before the widget.

**When widgets may appear.** One pure function, `activeToolsFor(mode, gate, screen, phase)`,
holds the whole policy. `prepareStepFor` forces step 0 in a fixed priority order (exit,
person, grounding read, product view). Canned replies may carry a display widget through the
same registry. The decision part of a widget must fit the first view; secondary content
collapses below the call to action.

**Entry-point policy.** Pure functions decide where the chat bubble shows: a proactive nudge
only for targeted users; inside a traditional flow, at once for users who came from the
chat, otherwise after an idle time, or never for a control group; named waiting screens open
the bubble by themselves after a delay with that screen's line.

**Proactive nudges.** A nudge is data: a statement naming the observed need (never "how can I
help"), two reply chips (yes / not now), a decline line, a timed pattern of thinking labels,
prose and insight widgets, an offer and a close. It reveals on the first interaction or after
a short delay, once per visit, with an unread badge.

**Suggested questions.** Per screen, pills under the last reply. A tapped question gets the
source answer word for word with no model turn.

### Widget kinds

| Kind | Data it needs |
|---|---|
| Option chips | options, single or multi select |
| Product cards | items: name, image, key terms |
| Single item terms | one item's labelled rows |
| Comparison table | items as columns, only differing rows |
| Consent sheet | consent text, linked document, checkbox |
| Check in progress | phase only (progress derived from phase) |
| Amount slider / editor | min, max, allowed max, step, current |
| Prefilled form | fields from the record, edit path |
| Confirm a held value | value, where it is changed |
| Option choice from policy | options with descriptions |
| Document review and sign | summary, document sheet, gesture (tap or slide) |
| Progress / celebration | phase, artwork |
| Add to wallet / activation | item, identifier tail |
| Secret entry (PIN) | digit count |
| Summary / done | record state |
| Offer summary tiles | tag line, key-value tiles |
| Calculator | input amount, formula inputs, limits; recomputed client side by the same formula the server licenses |
| Handover offer | heard need, why it fits, chosen item, collapsed step outline, accept / decline |
| Exit confirm | current state, whether stopping is still allowed |
| Refusal notice with question chips | refusal line, chips sent through `ask` |
| Hand-off to a person | reason, channel |
| Insight charts | time series or category totals (balance over time, spending split, signals, timeline, priorities) |
| Lesson hub / lesson step / completion | lesson list, step content, progress |
| Suggested-question pills | per-screen questions and fixed answers |

---

## 4. Testing

- Unit tests run with no network and no model: one test file per rule module and recogniser,
  with both-ways corpora (should fire, should not), at turn one and later turns.
- The route is tested with a mocked agent that throws, proving canned turns never reach it,
  and that the transforms are installed in order.
- Agent shape is tested through the pure `activeToolsFor` and `prepareStepFor`; every forced
  turn holds exactly one tool.
- The prompt is tested per locale: same section keys, every callable tool named, on-screen
  text quoted, its own output rule obeyed.
- The figure guard is tested at every two- and three-way split and over seeded random splits,
  against whole-text judgement (never against its own streaming output).
- A probe harness runs paid adversarial questions against a live server, once per locale,
  graded deterministically: vocabulary classes per locale, structural checks on the tool
  stream where prose would mislead, an output-rule check on every reply, exact match for
  canned lines. The harness itself is unit-tested (every probe in every locale, unique ids,
  identical vocabulary classes, word-boundary anchors, graders pinned on real sentences).
- Layout, touch and CSS regressions need a browser check that clicks and measures.

Lessons that shaped these rules: stream guards fail at chunk boundaries; figures hide in
other scripts, invisible characters and digit-free claims; label scope is hard; each fix round
tends to over-correct the last; graders are code and need tests; prompt-only rules fail in
real use; persistent facts must survive leaving a screen; length budgets must be measured.

---

## 5. Template layout

```
app/
  api/chat/route.ts          access, flag parsing, turn gate, canned short-circuit, agent, transforms
  page.tsx                   session state and Chat
lib/
  locale.ts                  LOCALES, default, parser, number-format tag (zero imports)
  copy.ts                    typed copy bundle per locale, generated from the lock
  output-rules.ts            fold predicates and streaming folder
  figures.ts                 figure parsing, normalisation, label-aware licensing
  canned-reply.ts            ordered predefined-turn rules
  recognisers/*.ts           conduct, person request, cancel, domain intents
  turn-gate.ts               withheld | open | forced
  bubble-policy.ts           entry point and nudge timing
  rules/                     state machine, policy, catalogue (domain)
agent/
  agent.ts                   prompt assembly, activeToolsFor, prepareStepFor, stop condition, cache
  tools.ts                   read-only tools, zod schemas, figure-free widget text, turn notes
  transforms.ts              locale fold and figure guard stream transforms
  data.ts                    data adapter interface
components/
  widgets/registry.tsx       tool name -> component
  widgets/types.ts           phases, resolvers, props
  widgets/WidgetPart.tsx     part state -> phase, approval plumbing
  widgets/*.tsx              one component per widget kind
  chassis/Chat.tsx           useChat, requestBody, send / notify / ask, render fold
evals/
  probe.mjs                  runner, stream parser, probes from the lock
  probe.test.ts              harness self-test
docs/
  SPEC.md DECISIONS.md FAILURES.md PHILOSOPHY.md REGENERATE.md
```

**Generic (engine):** route pipeline, flag parsers, widget contract and registry shape, stop
and forcing logic, figure-guard mechanics, canned-reply ordering, recogniser discipline,
bubble policy, probe runner and self-test, recipe docs.

**Per bot (from the lock):** states, intents and refusal codes; locales and output rules;
widget kinds and payloads; which tools are decision widgets and when each is forced; figure
units, labels and exemptions; canned lines and topic lists; vocabularies; targeting and
timings; probe questions.

**Versions to pin and re-verify on upgrade:** `ai` 7.0.x, `@ai-sdk/react` 4.0.x, `zod` 4.6.x,
`next` 16.3.x, `react` 19.2.x, `vitest` 5.0.x, `typescript` 5.x. Read the installed framework
docs rather than assume APIs.

**Data store as an optional adapter.** The rules never import a store. The agent reads
through one read-only adapter; commits go through `transition()` behind any handler. Define
`DataAdapter { read(query); commit(intent, gesture); subscribe(query) }`, ship an in-memory
adapter with seed fixtures as the default, and offer a reactive store as an opt-in adapter
that adds live widget queries, an append-only event log and a guardrail-event log.
