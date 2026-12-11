# Components

Each component of the engine and the runtime template has a card in `docs/components/`. A card says what the
component does, its files, its inputs and outputs, the rule ids it owns and the tests that pin it. This page is the
index, grouped by layer. The design behind every card is in `docs/SPEC.md`; how the layers fit is in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Command line and reports

| Card | One line |
|---|---|
| [cm-dispatcher](components/cm-dispatcher.md) | `bin/cm.mjs` spawns `scripts/<verb>.mjs`, passes its exit code through, and never imports a gate. |
| [setup-check](components/setup-check.md) | Checks the Node major, the Unicode version and the dev dependencies; holds the one exit-code table. |
| [findings-and-report](components/findings-and-report.md) | The one `finding()` constructor with sanitising, the human and NDJSON reports, and the `RESULT:` line. |
| [rules-registry](components/rules-registry.md) | The ordered table of every rule id (194 v1, 8 alias, 35 later), each with a harm line, behind `cm rules`. |
| [release-check](components/release-check.md) | The publish sweep: ban-file terms, secrets, home and private paths, third-party names, file types, size. |
| [ci](components/ci.md) | The CI workflow: the release gate list on Linux and Node 24, read-only, pinned actions, no secret. |

## Shared text and JSON layer

| Card | One line |
|---|---|
| [strict-and-canonical-json](components/strict-and-canonical-json.md) | A strict JSON parser that refuses what `JSON.parse` lets through, and the canonical form the lock hash covers. |
| [text](components/text.md) | Locale-free text rules: display fold, match fold, sentences, questions, scripts and the text profiles. |
| [profiles](components/profiles.md) | One loader and one check for built-in and external text profiles, behind `cm profile-check`. |
| [figures](components/figures.md) | Finds money, percent, time, date, duration and number figures, in digits or words, with canonical forms. |
| [links](components/links.md) | Finds URLs, e-mail addresses and bare domains, plain or spoken, and applies the lock's link allow-list. |
| [textrules](components/textrules.md) | Runs the text-only rules on one piece of assistant text; shared by G2 and the R2 corpus test. |
| [claims](components/claims.md) | Finds a sentence that claims a commitment happened, with negations and a required subject. |
| [spans](components/spans.md) | Resolves a fact's cited line or quote span in the source snapshot. |
| [shapes](components/shapes.md) | Personal-data shape matches in user text, shared by redaction and G2 (full-width and obfuscated forms). |

## Lock and capture

| Card | One line |
|---|---|
| [lock-schema](components/lock-schema.md) | The lock's JSON Schema plus the checks a schema cannot state (term shapes, SchemaLite, language coverage). |
| [capture](components/capture.md) | `cm capture`: preflight, snapshot with hashes, candidates with figures and suspect flags, gaps, a lock skeleton. |
| [web-capture](components/web-capture.md) | Website and URL capture: polite crawl, HTML-to-Markdown conversion, two hashed snapshots per page, re-capture changes and phase proposals. |
| [new-bot-and-init](components/new-bot-and-init.md) | `cm new-bot` and `cm init`: the bot folder, its `SKILL.md`, an empty lock draft and the interview bank. |
| [freeze](components/freeze.md) | `cm freeze`: hashes, canonical form, change class, lineage, `.lock-history/`, then G0. |
| [g0](components/g0.md) | G0 lock-integrity: every v1 G0 rule, setup-level checks first. |

## Pure lock modules (shared by the gates and the runtime)

| Card | One line |
|---|---|
| [policy](components/policy.md) | The tool table, the model tools of each state, forced tools and approvals, and the repeat window a show approval enforces (`tool_recently_shown`, D-327). |
| [transition](components/transition.md) | The flow state machine: recognisers, questions inside a flow, slots, repair, gestures, commits, and the next-step chips an intent owes (D-328). |
| [slots-recognise-facts](components/slots-recognise-facts.md) | Deterministic slot parsing, literal recognisers with negations, and `facts_lookup`. |
| [facts-prefetch](components/facts-prefetch.md) | The server selects a turn's facts before the model writes, records them, and gives them to the model (1.4.0). |
| [cards](components/cards.md) | The six record-fed card kinds: props resolved from the lock's records for the session, images from image links (1.4.0). |
| [brief](components/brief.md) | The hand-off brief and the contact field, built from the replayed session and recomputed by G2 and G3 (1.4.0); the contact step and the summary always included (1.5.0). |
| [anonymous-feedback](components/anonymous-feedback.md) | Anonymous feedback and the crisis exception: routing, the three choices, what the adapter may receive (1.4.0). |
| [delivery](components/delivery.md) | Hand-off delivery along a channel chain with fallback, secrets only in the environment, and how to create a Slack incoming webhook (1.5.0). |
| [wellbeing](components/wellbeing.md) | Non-urgent wellbeing: a canned kind line and the offer of a person, distinct from crisis (1.5.0). |
| [guard-and-licence](components/guard-and-licence.md) | The figure licence of a turn and the wire guard, run by the runtime and by G2 alike. |

## 1.8.0 gate groups and measurement channels (M6)

| Card | One line |
|---|---|
| [markers](components/markers.md) | The closed, claim-scoped marker lists of a text profile: hedges, approximators, evidentials, boosters, corrections, predicates. |
| [severity](components/severity.md) | Harm severity and the harm line on every finding, the severity-sorted human report and the `NOT CHECKED:` line. |
| [fact-validity](components/fact-validity.md) | Supersession, conflicts by key, self-repairs at capture, hash-bound citations and `--reconfirm`, certainty and companions (CM-FACT). |
| [attribution](components/attribution.md) | The attribution gates and the certainty, omission and phone layers of the wire guard (CM-GROUND-015 to 021). |
| [voice-closings-shape](components/voice-closings-shape.md) | Tone by moment in the prompt, closings, the refusal shape with general reasons, and the protest hand-off. |
| [test-types](components/test-types.md) | The five test types and the test-type floor of G4 (CM-REPLAY-014 to 016). |
| [terms](components/terms.md) | The SKOS-shaped term vocabulary: label helpers, CM-TERM-001 to 007 and `cm terms expand`. |
| [taxonomy](components/taxonomy.md) | The intent taxonomy and the routing collision matrix: CM-INTENT-001 to 008 and `.report/collisions.json`. |
| [live](components/live.md) | Live conformance runs: `cm live`, the report with Wilson interval, pass^k and consistency, and the fake provider. |
| [advisory](components/advisory.md) | The advisory verifier: `cm advise`, one criterion per call by another model family, quoted evidence and κ calibration. |
| [analytics](components/analytics.md) | Offline analytics: `cm analyse` notes safe facts on raw transcripts, stores them with a redacted copy, and writes the metrics, refinement queue and release diff. |
| [discovery](components/discovery.md) | Offline discovery: `cm discover` proposes corpus changes from the analytics store (n-grams, near misses, new clusters); the owner applies them by hand. |
| [reports](components/reports.md) | `cm report intents` and `cm report terms`: one row per intent or term, joining the lock with verify, collisions, analytics and scenarios, with fixed refinement reasons. |

## Derivation and generation

| Card | One line |
|---|---|
| [derive](components/derive.md) | `cm derive` writes `derived/` from the lock (component guidance printed once in the prompt, D-324); `--check` runs G1 on it. |
| [generate](components/generate.md) | `cm generate` writes `app/` from the template, the derived files and the engine modules, with a manifest. |

## Transcripts and the gates that read them

| Card | One line |
|---|---|
| [transcript-schema](components/transcript-schema.md) | The transcript and scenario contracts and what their validator adds to the schemas. |
| [replay](components/replay.md) | Re-derives each turn's state and route from the lock, never from the transcript's own fields. |
| [g2](components/g2.md) | G2 transcript lint: shape, freshness, replayed state, facts, tool calls, text and commitment rules. |
| [g3](components/g3.md) | G3 UI payload: every widget of a G2-clean transcript, on the state G2 replayed, the repeat window (CM-UI-024) and the server's next-step chips (CM-UI-025) included. |
| [g4](components/g4.md) | G4 scenario replay in the generated app, with the coverage floor and the adversarial pack. |
| [approvals](components/approvals.md) | Golden transcript approvals (CM-APPROVE-001), coverage per flow and intent, and the status. |
| [verify](components/verify.md) | `cm verify`: every gate in order, per-artefact short-circuit, approvals, status and report. |

## Runtime template

| Card | One line |
|---|---|
| [runtime-handle-turn](components/runtime-handle-turn.md) | `handleTurn`: the whole turn pipeline, shared by the chat route and the replay runner; it hands the repeat-window log to the approval step and appends the next-step chips. |
| [runtime-start-session](components/runtime-start-session.md) | Creates a session and writes turn 0: the disclosure and opener. |
| [runtime-redact](components/runtime-redact.md) | Redacts personal values before the transcript writer and before the model sees history. |
| [runtime-canned](components/runtime-canned.md) | Streams approved-line turns in the same shape as a model turn, with no model call. |
| [runtime-agent-tools](components/runtime-agent-tools.md) | The agent settings and the read, `facts_lookup` and show tools, gated per state. |
| [runtime-transforms](components/runtime-transforms.md) | Stream transforms in order: the inactive-tool code, the display fold, the wire guard. |
| [runtime-history-errors](components/runtime-history-errors.md) | The history check before any model call, and the error mapper that returns only engine codes. |
| [runtime-components](components/runtime-components.md) | One resolver for widget payloads, from a show tool or from an approved flow node. |
| [runtime-gesture](components/runtime-gesture.md) | The one gesture endpoint: token check, flow transition, commit through the data adapter. |
| [runtime-data](components/runtime-data.md) | The data adapter interface and the in-memory adapter seeded from a backend seed. |
| [runtime-transcript](components/runtime-transcript.md) | Writes the transcript format, with placeholders and digests for personal values. |
| [runtime-server](components/runtime-server.md) | The real dependencies: model from `CM_MODEL` (or the offline model), secrets, switches. |
| [runtime-ui](components/runtime-ui.md) | One renderer per widget kind and the conversation view; assistant text is rendered as plain text; an older card whose decision moved on loses its deciding controls, and a reply that ended draws no skeleton (D-325). |
| [sdk-probe](components/sdk-probe.md) | The probe that tested every assumption about the pinned `ai` package before the runtime relied on it. |

## Examples and fixtures

| Card | One line |
|---|---|
| [makerspace-example](components/makerspace-example.md) | The fictional English practice bot (lock schema 1.5.0, 58 scenarios) and its broken twin with 18 planted faults. |
| [fixture-bases](components/fixture-bases.md) | The clean bases negative fixtures are built on: a minimal lock, the makerspace, and a features base. |
| [theme](components/theme.md) | A bot's theme/ (stylesheet and fonts) copied into app/public/theme/ and linked after globals.css; a theme never changes letters or adds words (D-323). |
| [carousel](components/carousel.md) | The cover carousel and the item ask: a swipeable row of cover cards, and a tap that sends a question about one item. |
| [demo-presets](components/demo-presets.md) | Demo time presets: a recognised visitor message makes that conversation answer as of another date and phase, until "back to today". |
| [ratings](components/ratings.md) | Per-answer ratings for test demos: a thumbs up or down and an optional comment under each answer, sent to the owner as a GitHub issue, with optional thumbs-down reasons from a closed list (D-326); opt-in by the lock and a configured channel. |
