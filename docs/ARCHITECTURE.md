# Architecture

This page shows how the parts fit together. The full design, field by field and rule by rule, is in `docs/SPEC.md`.
The calling contract (verbs, flags, exit codes, invariants) is in `CONTRACT.md`.

## The principle: the model narrates, the rules decide

A chatbot built on a language model has two kinds of work. One is deciding: what is true, which step comes next,
which tools may be called, what the user may be shown, and whether anything is committed. The other is narrating:
putting those decisions into friendly words.

Conversation Machine gives the deciding to plain code derived from the lock, and lets the model narrate only where the
lock allows it. Everything that must hold every time is code, and a test pins it. A rule that the model is only asked
to follow in its prompt is a wish. The prompt still states the rules, but the runtime enforces them, and the gates
check afterwards that they held.

## The layers

```
  content sources ──┐
  owner interview ──┴──> cm capture ──> sources/ snapshot, candidates, interview sheet, lock skeleton
                                              │
                                   (the agent drafts the lock)
                                              │
                                         cm freeze
                                              │
┌─────────────────────────────────────────────▼─────────────────────────────────────────────┐
│ 1. LOCK         conversation-lock.json + .sha256       the only authority      ── G0       │
└─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                              │ cm derive
┌─────────────────────────────────────────────▼─────────────────────────────────────────────┐
│ 2. DERIVE       derived/: system prompts, tool and widget schemas, flows, copy, policy      │
│                 byte for byte from the lock                                   ── G1       │
└─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                              │ cm generate
┌─────────────────────────────────────────────▼─────────────────────────────────────────────┐
│ 3. GENERATE     app/: runtime template + derived files + a copy of the engine's pure        │
│                 modules + app-manifest.json                                   ── G1       │
└─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                              │ npm ci, then run (live) or cm replay (mock model)
┌─────────────────────────────────────────────▼─────────────────────────────────────────────┐
│ 4. RUNTIME      one turn: redact → recognisers → slot parsing → canned short-circuit →      │
│                 model step with only the tools this state allows → stream guard →         │
│                 gesture endpoint for every commit                             ── G4       │
└─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                              │ transcript writer
┌─────────────────────────────────────────────▼─────────────────────────────────────────────┐
│ 5. TRANSCRIPT   transcripts/*.json (recorded) and .report/replay/*.json (replayed)          │
└─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                              │
┌─────────────────────────────────────────────▼─────────────────────────────────────────────┐
│ 6. GATES        G2 transcript lint → G3 UI payload, per transcript                         │
│                 cm verify: G0 → G1 → G2/G3 → G4 → approvals → status and blind spots      │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1. Lock

`conversation-lock.json` holds the bot's facts with their sources and cited line spans, approved lines in every
language, intents, flows as state machines, tools, widgets, commitments, privacy rules, hand-off channels, switches,
links and style rules. It is stored in canonical form, and its sha256 sits beside it. `cm freeze` is the only honest
way to change it: it canonicalises, computes the change class (patch, minor or major) against the previous frozen
lock, appends a lineage entry, keeps the old lock in `.lock-history/`, and runs G0.

**G0 lock-integrity** checks the lock by itself and against its snapshot: canonical form and hashes, schema,
references, provenance, every figure traced to a figure in a cited source span, language coverage, recogniser
corpora, flow graph shape (reachability, edges for every event, a human route from every ask, confirm and show node,
bounded repair ladders), least-privilege tool policy, and commitments that only a gesture on a confirm point can
cause. A G0 failure stops every later gate.

### 2. Derive

`cm derive` writes nine kinds of file into `derived/`: a system prompt per language, the tool and widget schemas
(zod), the flows, the approved copy per language, the tool policy per state, and a manifest. Nothing in it is edited
by hand. **G1** re-derives in memory and compares inventory and bytes (CM-DERIVE-001), checks that no digit appears
in a system prompt (CM-GROUND-002), that every tool declares an output schema (CM-DERIVE-007), and that no internal
fact reaches a derived file (CM-DERIVE-008).

### 3. Generate

`cm generate` writes `app/`: the runtime template, the derived files under `app/generated/`, byte copies of the
engine's pure modules (text, figures, links, recognisers, slots, transition, policy, facts, guard) under
`app/generated/engine/`, a seed for the memory data adapter, and `app-manifest.json` with every file's hash and the
template lockfile's hash. G1 regenerates in memory and compares (CM-DERIVE-004). A transcript names the manifest hash
of the build that produced it; verify treats a transcript from another build as stale.

The runtime and the gates share the same engine modules. The figure licence the runtime enforces on the wire is the
one G2 checks afterwards, line for line.

### 4. Runtime

The reference runtime is a Next.js app with React, zod and the `ai` package. One function, `handleTurn`, runs every
turn, for the live route and for the replay runner alike:

1. Load the session from the data adapter. Redact personal values in the declared shapes, before anything is stored
   or sent to the model.
2. Run the recognisers (crisis, request for a person, forbidden topics, intents) on the user text, before the model.
3. At an `ask` node, parse the slot deterministically, or climb the repair ladder with approved lines.
4. Play approved lines, `voice: approved` nodes, refusals and commit results from the lock, with no model call.
5. Otherwise call the model with only the tools this state allows. A node can force one tool on the first step. A
   call to any other tool is refused with an engine code, and the model gets a step to answer.
6. Stream the answer through the display fold and the wire guard. The guard replaces an unlicensed figure, an
   unlisted link or a completion claim with an approved pointer phrase, and logs each replacement.
7. Write the turn to the transcript.

Commitments never go through the model. A widget's action carries a server-minted token. The gesture endpoint checks
the token, moves the flow and calls the data adapter's `commit`. The model has no write tools at all.

**G4 scenario replay** runs this runtime in-process with a scripted mock model. It proves the rule layer: tool
gating, forced steps, refusals, repair, hand-offs, redaction, the wire guard, gesture-only commits and the token
check. A coverage floor computed from the lock and an adversarial pack generated from the lock make sure a thin suite
cannot pass.

### 5. Transcript

The transcript is the contract between the runtime and the gates (`transcript.schema.json`). It records each turn's
role, state, route (`canned`, `flow` or `model`), text, content keys, model steps with their active tools, tool calls
with their status, widget payloads, guard replacements, and events (gestures, commits, flags). Personal values appear
as placeholders and digests. Its `origin` is `recorded-live`, `replay` or `hand-written`.

### 6. Gates

**G2 transcript lint** never trusts what the runtime wrote about itself. It replays the user turns and events through
the lock's state machine from `free` and compares the states and routes. It re-runs `facts_lookup` against the lock.
Then it checks every assistant turn: disclosure first, approved lines verbatim, every figure licensed, one question
per turn and last, no unlisted link, no completion claim without a commit, hand-off offered when asked, crisis lines,
no echo of a redacted value, the reply language.

**G3 UI payload** judges every widget of a transcript that passed G2, on the state G2 replayed: allowed in that state,
props valid, bound data by reference, declared actions, gesture-only commits, an accessible name, no figure in a
model-written prop, no unlisted link in a prop.

**`cm verify`** runs every gate in order, spawning each as a CLI so that no gate can lean on another's internals. It
checks approved golden transcripts, computes the status (`blocked`, `concept-ready`, `production-ready`), and writes
the report with the coverage per flow and intent, the manual-review list and the declared blind spots.

## What 1.8.0 added, and the measurement channels

SPEC 1.8.0 (section 31) widened the gates without changing their order:

- **Facts know their validity** (G0, CM-FACT): a superseded fact is never licensable, two current facts may not
  silently disagree, a value the source corrected cannot be cited, a citation is bound to its source's hash at freeze,
  and a fact carries its certainty (firm, approximate, hedged, attributed) and the caveats it never travels without.
- **Attribution** (G2 and the wire guard, CM-GROUND-015 to 021): a reply keeps a fact's hedge and caveats, adds no
  booster or false attribution, quotes nothing nobody said, shows only licensed phone numbers, and writes a figure only
  after the lookup that licenses it. The runtime and G2 run the same code (`certainty.mjs`).
- **Terms and intents** (G0, CM-TERM, CM-INTENT): a SKOS-shaped vocabulary with forbidden labels, an intent taxonomy,
  and a collision matrix over the routing recognisers (`.report/collisions.json`).
- **Voice** (G0, G1, G2): tone by moment in the prompt, closings, the refusal shape (reason, alternative, a route to a
  person) and the hand-off offered when the user protests.
- **Five test types** (G4): direct, missing, trap, hedge and pressure scenarios owed per intent, fact and register.
- **Severity**: every finding carries a harm severity and a harm line; the human report sorts by it and prints what no
  gate checks. The verdict stays binary.

Beside the gates sit **measurement channels**. None of them is a gate, and no gate, verify status or dispatcher may
import them (CM-META-009, checked by `cm contract-guard`):

```
  recorded-live transcripts ──> cm analyse ──> .analytics/store (redacted, structural facts) ──> metrics, queue, diff
                                                         └──> cm discover ──> proposals (the owner edits and freezes)
  lock + verify + collisions ─> cm report intents | terms ──> one row per intent or term, refinement reasons
  scenarios + the owner's own keys ──> cm live (opt-in) ──> .report/live/      ┐  shown by verify,
  transcripts + the owner's provider ─> cm advise (opt-in) ──> .report/advisory/┘  never read by the status
```

`cm live` and `cm advise` call a model, so they run only with the owner's own settings and an explicit flag, never in
CI and never in a test.

## Order and short-circuit

| Gate | Artefact | A failure blocks |
|---|---|---|
| G0 | the lock | everything |
| G1 | `derived/` and `app/` | G4 |
| G2 | one transcript | G3 for that transcript |
| G3 | that transcript's widgets | nothing |
| G4 | the scenario suite | its own transcripts are then judged by G2 and G3 |

A gate that did not run shows `--` with its reason. A SKIP finding names what was not checked and never changes the
exit code. Exit 6 means nothing at all was judged.

## Determinism

G0 to G3 are pure functions of the lock bytes, the artefact bytes, the engine version, the Node major and the
Unicode version. They use no network, no clock, no randomness and no child process; they iterate in a defined order;
they parse JSON strictly; and their text handling does not depend on the host locale. Digit values come from a pinned
table. G4 is deterministic given the pinned install of the generated app, whose lockfile hash is recorded.

## Where things live

| Path | What |
|---|---|
| `bin/cm.mjs` | The dispatcher. Spawns `scripts/<verb>.mjs`; never imports a gate. |
| `scripts/*.mjs` | One CLI per verb. |
| `scripts/lib/` | Pure shared modules: strict and canonical JSON, findings, rules, severity, text, markers, figures, links, recognisers, slots, transition, policy, facts, repairs, certainty, terms, taxonomy, collisions, G0 to G4 and their 1.8.0 parts, and the measurement modules (analytics, discover, live, advisory), which no gate imports. |
| `scripts/lib/profiles/` | The built-in text profile `en` with its corpus, and the pinned digit table. Other languages come as external profiles (SPEC 13.6). |
| `*.schema.json` | Lock, transcript, scenario and text-profile schemas, and the report, analytics, live, advisory and observation schemas (JSON Schema 2020-12). |
| `runtime/template/` | The reference runtime template (TypeScript, Next.js, vitest). |
| `references/` | Guidance the agent loads (capture, interview, lock authoring, compose, unscripted turns, profiles, markers) and the engine's tables (severity, blind spots, advisory criteria). |
| `skill-template.md`, `skill-scaffold/` | What `cm new-bot` copies into a bot folder. |
| `fixtures/` | Every engine test, grouped by gate. |
| `examples/` | The practice bot and its broken twin. |
| `docs/components/` | One card per component: [COMPONENTS.md](COMPONENTS.md). |
