# Generative-UI design ideas

Date: 2026-12-01, revised for the citation policy of D-129 (PLAN step 58). This page lists the design ideas behind
the engine's generative-UI contract, its flows and its offline tests, one id (`GI-nn`) per idea, so that
`docs/SPEC.md` (appendix B) and other pages can point at them. Each idea is stated in our own words, with what we did
with it. Ideas met in software projects and their documentation are not credited to them (`CONTRIBUTING.md`, "What
we cite"); no code was copied.

Verdicts:

- **Adopt**: used as stated.
- **Adapt**: taken with a change, stated in the "How we use it" column.
- **Reject**: deliberately not used, with the reason.
- **Later**: kept for a later version.

| Id | Idea | Verdict | How we use it, or why not | Lands in SPEC |
|---|---|---|---|---|
| GI-01 | UI is validated data checked against a closed catalogue | Adopt | The lock carries the catalogue; G3 validates every payload against it. | 6.4.19, 14.1, 15 |
| GI-02 | A component is a tool: one tool name maps to one widget | Adopt | Each component gets a generated `show_<id>` tool; the registry is static. | 14.1, 14.2 |
| GI-03 | Each mount point or target lists the components it accepts | Adapt | Targets become conversation states: `allowed_states` per component, from the lock on the server, never from the browser. | 14.3, CM-UI-002 |
| GI-04 | The model names what to show; the server fetches the figures | Adopt | Bound props are absent from the show tool's input schema; the server fills them from tool results. | 14.2, 14.4 |
| GI-05 | Gesture-only functions that the agent can never call and props cannot bind to | Adopt | Actions with `gesture: true`; commit actions must carry it (CM-LOCK-017). | 14.5 |
| GI-06 | Render from the tool result, keep the model's input apart | Adopt | Renderers read `part.output` only; CM-UI-012 refuses bound props in the input. | 14.2 |
| GI-07 | Decide the presentation before the model writes, then enforce it by filtering tools | Adapt | No classifier model: a lookup in `policy.json` per state drives `prepareStep` and `activeTools`. | 14.3, 16.3 |
| GI-08 | Rejections go back to the model as data, with caps on count and length | Adapt | Closed code list, at most 5 reasons of at most 160 characters, one retry in the same turn. | 14.6 |
| GI-09 | Provenance by reference to a tool result, not a free-text label | Adapt | `bindings` record tool call id and JSON Pointer; G3 checks value equality. | 14.4, CM-UI-013 |
| GI-10 | A small, typed, single-claim bridge for widget actions, with proof of a real user event | Adapt | Server-minted, single-use HMAC action tokens; the model never sees them. | 14.5 |
| GI-11 | A closed error vocabulary: code, path, short hint | Adopt | Show-tool rejection codes; finding format with JSON Pointers. | 9.3, 14.6 |
| GI-12 | Streaming equals batch; nothing interactive runs while streaming | Adapt | Neutral skeleton while input streams; actions enabled only at `output-available`. | 14.2, 14.9 |
| GI-13 | A closed accessibility vocabulary; labels required on interactive widgets | Adapt | `a11y.label_ref` required and resolved from approved content (CM-UI-010). | 14.7 |
| GI-14 | Hard caps, URL scheme and host allow-list, no code strings in data | Adopt | Lock caps per component; `links` allow-list; CM-UI-015 to CM-UI-017. | 14.8 |
| GI-15 | Composition rules: allowed parents and children, one root, no cycles | Later | v1 components are flat (one component per payload), so nesting rules are not needed yet. | 14.1 |
| GI-16 | The prompt is derived deterministically from the same catalogue the renderer uses | Adopt | Prompt, tools and components are derived byte for byte from the lock; G1 checks it. | 11 |
| GI-17 | Per-step tool control, approval policy next to the call, schema checks on replayed history | Adopt | `prepareStep` with `activeTools`, `toolApproval` as a pure function, `validateUIMessages`, `outputSchema` on every tool. | 16.3 |
| GI-18 | A mock model plus an in-process transport for offline tests | Adopt | Scripted mock model, `simulateReadableStream` with null delays, `DirectChatTransport`, headless chat. | 17.2 |
| GI-19 | Two test layers never mixed; scripted users as replay fixtures | Adopt | Gates use only scripted users and a scripted model; live runs are reports, not verdicts. | 17 |
| GI-20 | Freeze a registry with a checksum and refuse on mismatch | Adopt | Canonical lock plus sha256; every derived file and transcript records the hash. | 6.1 |
| GI-21 | Closed node kinds, typed inputs and conditions, human hand-off as a node kind | Adapt | Seven node kinds; typed slots and conditions, fixing string comparison of conditions. | 6.4.15 |
| GI-22 | Structural graph checks before anything runs | Adapt | One start, reachability, no dead ends, slots before use, error edges (CM-FLOW). | 10 |
| GI-23 | Goal nodes define pass or fail | Adopt | `end` nodes carry an outcome; scenarios assert `endState`. | 6.4.15, 17.3 |
| GI-24 | Conformance fixtures: plain input plus expected verdict, one folder per code | Adopt | One negative fixture per rule with a manifest; `cm negatives`. | 19 |
| GI-25 | Free text is scoped to the current state; a no-match keeps the place and re-prompts | Adapt | Deterministic slot parsing per node with bounded repair ladders that end in a hand-off. | 6.4.16, 16.3 |
| GI-26 | Review before commit: the card shows exactly what changes | Adopt | `confirm_card` with read-back slots; CM-COMMIT-005. | 14.1, 6.4.20 |
| GI-27 | Strict all-required schemas for the model, mapped back for the app | Adapt | `SchemaLite` keeps model input small and strict; optional fields stay server-side. | 6.3 |
| GI-28 | Model-emitted ids pass an allow-list parser; bad input becomes null, never a guess | Adopt | Selected ids must exist in the bound list (`option_ref` slots, CM-UI-013). | 6.4.14, 14.4 |
| GI-29 | Citations resolve to this turn's sources; fail loudly instead of dropping | Adapt | The figure licence and binding checks refuse instead of silently dropping. | 13.4, 14.4 |
| GI-30 | Model-written HTML, CSS and JavaScript, even sandboxed | Reject | Cannot be checked against a lock; can render invented figures and unaudited controls. | 14.1 |
| GI-31 | Model-written literal data in UI props | Reject | Breaks "no figure from model tokens". | 14.2, CM-GROUND-003 |
| GI-32 | Mutations chosen by the model and run from the client, or auto-filled results | Reject | Commits are server actions reached only by a gesture. | 14.5 |
| GI-33 | Rendering after failed validation, or dropping the broken part and showing the rest | Reject | A partial widget can mislead; refuse the whole component. | 14.6 |
| GI-34 | A catalogue supplied by the browser or by remote widget servers | Reject | The catalogue comes from the frozen lock on the server only. | 14.1, 14.3 |
| GI-35 | Model edits to components already placed, or two-way shared state for decisions | Reject | Committed facts change only through a gesture-driven server action. | 14.5 |
| GI-36 | Hosted classifiers, hosted repair, telemetry in the parse path, runtime CDN imports | Reject | Nondeterministic, sends content off-site, breaks reproducibility. | 9.5 |
| GI-37 | Client arithmetic on figures, agent-initiated renderer functions, unbounded agent loops | Reject | Figures come from server rules; `stopWhen` is always explicit and bounded. | 14.5, 16.3 |
| GI-38 | A computed figure must fail, not default, when its inputs are unknown | Adopt (from an anti-pattern) | Gap facts answer with approved content and a hand-off, never a default value. | 6.4.5 |
| GI-39 | Record and replay a real model through middleware | Later | A hand-run record mode for live transcripts; never in CI. | 25 |
| GI-40 | Two-pass JSON repair with an explicit outcome state | Adapt | Allowed only for streaming previews; gates judge the final, strictly parsed payload. | 14.9 |
| GI-41 | Prop-level streaming status | Later | Useful for skeletons per field; v1 shows one skeleton per component. | 14.9 |
| GI-42 | Record the presentation decision per user turn | Adapt | `state` events and per-step `activeTools` in the transcript. | 12.2 |
| GI-43 | Give the model a reduced view of a tool result | Adopt | `model_view.omit` (for example action tokens) via `toModelOutput`. | 6.4.18 |
| GI-44 | Approval metadata carries the rule that triggered it | Adapt | Denials carry a lock reason code; metadata never decides the outcome. | 16.3 |
| GI-45 | A benchmark harness scoring "block found, valid, valid against protocol" per model | Later | Could score live models against a lock; not part of any verdict. | 25 |
| GI-46 | A compact payload language with positional arguments | Reject for v1 | Named JSON props are easier to review and audit; the SDK already validates tool calls. | 14.2 |
| GI-47 | Transient status parts that do not persist | Later | Waiting labels per tool (CM-PERSONA-004 is later). | 6.4.18 |

## Second pass (2026-12-08, PLAN steps 64 to 72)

A second component kit was read as ideas only: nothing installed, run or copied, and a security read found no
malicious content (D-329). Most of it lets the model compose the interface, so most of it is rejected here; what is
new for us is per-component choice guidance, what a card does once its decision has moved on, two small UX contracts,
and a copy rule that exposed a live defect (approved dates shown in capitals by a bot theme). Ten further ideas were
already covered by GI-01 to GI-47 (one schema used for tools, validation and props; typed closed results; worded
validation failures; hand-off with context; entity and event cards from data; empty results in words; data-only
fields; reduced motion; interaction only at output; per-component tests) and get no new id.

| Id | Idea | Verdict | How we use it, or why not | Lands in SPEC |
|---|---|---|---|---|
| GI-48 | Each component says when to use it and when to prefer another | Adapt | Optional `components[].guidance` in the lock, printed once in the prompt; advisory only, a declared blind spot; CM-LOCK-050 keeps it figure-free, link-free and naming only real components (D-324). | 6.4.19, 11.3, A |
| GI-49 | "Do not show it again so soon" | Adapt | A wish turned rule: `components[].repeat`, a show inside the window is denied `tool_recently_shown`; G3 recomputes it (CM-UI-024, D-327). | 6.4.19, 14.6, 16.3 |
| GI-50 | A card whose decision moved on becomes inert, pointing to the newer one | Adapt | Client only, from server output: an earlier card of the same component loses its commit, select and dismiss controls, keeps its content and link-outs, and may carry an approved note pointing to the newer card; the server still refuses any stale token (D-325). | 14.2, 14.5 |
| GI-51 | A cancelled or failed stream leaves no half-drawn component | Adapt | Nothing is drawn (GI-33), not a notice: the thread alert carries the retry (D-325). | 14.9 |
| GI-52 | One-tap next steps after an answer | Adapt | Declared per intent (`intents[].next`) and attached by the server, labels from approved content; never model-written (CM-LOCK-051, CM-UI-025, D-328). | 6.4.13, 14.2 |
| GI-53 | A thumbs-down asks why, from a short closed list | Adapt | `ratings.reasons`, sent to the owner only; no model sees them, no regenerate button (D-326). | 6.4.29 |
| GI-54 | Sentence case: styling never changes the letters | Adapt | Stronger for us: approved text reaches the user as approved, so a theme may not transform case or add words through CSS (D-323). | 14.7, theme |
| GI-55 | A fact answer carries a button to the page it came from | Later | Value is low until a bot uses `fact_card` again. | 6.4.5 |
| GI-56 | A receipt after a commit, from session values | Later | Compatible; the success line and the hand-off brief suffice today. | 14.5 |
| GI-57 | Several short questions answered with one submit | Later | Needs a multi-slot node kind. | 6.4.15 |
| GI-58 | A glossary card from the term vocabulary | Later | Needs definitions as approved content. | 6.4.24 |
| GI-59 | A single notice card for the one thing not to miss | Later | Text carries it; overuse needs GI-49 first. | 14.1 |
| GI-60 | Add an event to the visitor's calendar, built by the server | Later | Needs a lock time zone; current events are date-only. | 6.4.1, 6.4.27 |
| GI-61 | Strict provider-side tool input, with limits moved into descriptions | Later | Provider-specific; adds no proof our server checks lack. | 6.3 |
| GI-62 | A skeleton shaped like the coming kind | Later | Cosmetic; extends GI-41. | 14.9 |
| GI-63 | A prompt size report per section | Later | A report, never a gate; useful once GI-48 grows prompts. | 11.3 |
| GI-64 | A group of cards declared in the lock | Later | Only a lock-declared group; GI-15 stays its home. | 14.1 |
| GI-65 | Unconfirmed selections reported to the model as drafts | Reject | Only a gesture commits and the server holds state; free text is scoped to the state (GI-25). | 14.5 |
| GI-66 | What the user changed in the interface added to the next turn | Reject | The server reads gestures from its own store, never from the client; such notes would carry injected text with the user's trust. | 14.5 |
| GI-67 | The model points at tool-result values instead of retyping them | Reject | Weaker than GI-04: bound props never reach the model's input. | 14.4 |
| GI-68 | Model-composed layouts with values passed between sibling cards | Reject | Model-written layout (GI-30) and client-side state flow. | 14.1 |
| GI-69 | Client-clock stale and expired states | Reject | Tokens expire with the session; facts resolve per session date on the server. | 14.5 |
| GI-70 | A visible notice for a failed or unknown component | Reject | Closed catalogue and G3; a refused show goes back to the model and draws nothing (GI-33). | 14.6 |
| GI-71 | The model rates its own confidence on a card | Reject | Certainty is checked by marker and attribution rules; an unknown becomes a hand-off. | 13.4 |
| GI-72 | The model lists its assumptions for the user to correct | Reject | We do not guess; slots are parsed deterministically. | 6.4.16 |
| GI-73 | Approval tiers with press-and-hold or a typed phrase | Reject | Proof is the token bound to the read-back (GI-10), not effort; hold gestures hurt accessibility. | 14.5 |
| GI-74 | Restore points for long agent runs | Reject | No long runs, no undo of external commits. | 16.3 |
| GI-75 | Adapters for several agent protocols | Reject | One SDK; remote catalogues are GI-34. | 16.1 |
| GI-76 | A copy-in registry integrators edit | Reject | Closed engine catalogue; G1 forbids hand edits of generated files. | 11.4 |
| GI-77 | Design-role tokens for type, motion and chart colours | Reject | No charts; each bot's `theme/` covers the look. | theme |
| GI-78 | Picking components by category or visual function | Reject | The per-state allow-list from the lock decides (GI-03, GI-07). | 14.3 |
| GI-79 | Numbers and dates formatted in the viewer's locale at render | Reject | Would show a figure no gate saw. | 13.4 |
| GI-80 | Model-written follow-up suggestions | Reject | Model-written UI text with routing (GI-31); kept in its lock form as GI-52. | 14.2 |
| GI-81 | Forms whose fields the model defines | Reject | Fields, slots and their parsing are lock-defined. | 6.4.14 |

Negative lessons from the security read, already refused by GI-14, GI-30 and GI-34: an unsandboxed frame for a
model-supplied URL can show a live phishing page inside the chat; images loaded from model-supplied URLs with no click
can leak the conversation; runtime loads from public CDNs and install-time pulls from remote registries are not
pinned.

## Notes

- Names such as `prepareStep`, `activeTools`, `toolApproval`, `validateUIMessages`, `toModelOutput`,
  `simulateReadableStream` and `DirectChatTransport` are parts of the runtime's own dependency, the AI SDK the
  generated bots are built on (SPEC 16.1); they say how we use it, not where an idea came from.
- Ideas from the reference runtime and from the conversation-design knowledge base are not in this table. They are
  restated in `docs/research/RUNTIME-PATTERNS.md` and `docs/research/KB-RULES-PUBLIC.md`.
