# Architect's notes: the calls the spec writer builds on

These were written by the orchestrating architect after reading every research summary. The spec writer must follow
them. Where research contradicts a note, raise it in "Open tensions"; do not silently diverge.

## A. Shape (mirrors Fidelity-Machine)

- **One public, brand-agnostic engine.** It is plain Node ES modules (`.mjs`), Node 20 or newer, needs no build step, and is tested
  with `node --test`. Gates are CLIs with a uniform exit-code table: 0 pass, 1 finding, 2 setup error, 6 inconclusive.
  Reserve 3–5 and do not reuse their Fidelity-Machine meanings. Every finding is one record
  `{level, rule, file, pointer, turn?, detail, suggestion}`, where `rule` is a stable id. Output has a human line, a `RESULT:` line
  and NDJSON, as in Fidelity-Machine.
- **Thin per-bot skills.** A bot is a folder holding its lock, its sources snapshot, `AXIOMS.md`, `DECISIONS.md`,
  `LESSONS.md`, `REGENERATE.md` and its golden transcripts. Public example bots live in `examples/`; private ones live outside the
  repo. Private proof bots live under `private/`, which is gitignored.
- **The reference runtime template** is TypeScript, Next.js and Vercel AI SDK v7, with zod and vitest. It lives in
  `runtime/template/` and is instantiated per bot by a deterministic generator. There is no Convex. A `DataAdapter` interface
  (`read`, `commit`, `subscribe`) has an in-memory default and a file-backed one.

## B. The conversation lock (`conversation-lock.schema.json`, JSON Schema 2020-12)

- It has a `schemaVersion` from day one. Schema changes are additive within a major version.
- **Sections:**
  - `meta`: id, version, languages, channels, dates, owner.
  - `sources`: id, kind, locator, sha256, captured_at.
  - `facts`: an atomic, citable statement with `source` ids. This is the grounding.
  - `persona`
  - `registers`: per situation.
  - `style`: machine rules such as words per turn, one question last, options cap, forbidden characters and folds per language.
  - `approved_content`: the content lock. Mandatory wording, keyed, per language, with the place it must appear.
  - `banned`: phrases, behaviours, and forbidden substitutes mapped to the approved key.
  - `scope`: in, out, handoff topics.
  - `intents`: each with recogniser test sentences, both must-match and must-not-match.
  - `slots`: typed.
  - `flows`: a state machine of fixed node kinds: `say`, `ask`, `confirm`, `tool`, `show`, `handoff`, `end`.
  - `repair`: no-match and no-input ladders with caps.
  - `escalation`: triggers, channel, and what is passed on.
  - `tools`: read-only by default, `outputSchema` required.
  - `components`: the generative-UI catalogue. Each has a props schema, data bindings to tool output paths, allowed flow states,
    actions with a `gesture: true` flag for commits, accessibility requirements and size caps.
  - `commitments`: what may only be committed by a user gesture.
  - `privacy`: what personal data may be asked for, kept or echoed.
  - `switches`: business on/off switches.
- **Provenance.** Every entry carries `provenance: {source_ids[] | interview_ids[], decided: date, class}`.
- **Freezing.** `cm freeze` writes the canonical JSON plus a sha256. Derived artefacts record the lock hash they came from
  (a hash chain). Fidelity-Machine's rule applies: no lock, no generation.

## C. Modes

1. **Reproduce:** a locked flow is played exactly.
2. **Compose:** a new flow is built only from locked parts. It must pass the lock-integrity gate before it may run.
3. **Unscripted turn:** a free answer inside the rules, grounded in facts. The transcript gates still apply.

## D. Gates (fixed order; a failure stops the later gates for that artefact)

- **G0 lock-integrity.** Schema validity, the hash, reference resolution and the flow graph: reachable, no dead ends, a handoff route from every
  `ask`, slots filled before use. Also intent recogniser tests and that approved content exists for every language.
- **G1 derivation.** The system prompt, tool schemas and component catalogue are generated from the lock
  byte-identically. This gate re-derives and diffs them, and checks the hash chain.
- **G2 transcript lint.** Per-turn deterministic rules on a transcript JSON:
  - disclosures and approved wording verbatim where required;
  - banned phrases and substitutes absent;
  - length and one question last;
  - option caps;
  - every figure or date grounded in a fact or a tool result;
  - language and fold rules;
  - handoff present when a trigger fired;
  - confirmation before any commitment;
  - nothing committed without a gesture event.
- **G3 UI payload.** Every component payload in the transcript: its schema, the state allow-list, data props bound to a tool
  result from this turn (no literals for bound fields), gesture-only actions, accessibility, size and depth caps, URL allow-list.
- **G4 scenario replay.** Scripted simulated users with fixed seeds, committed as files, are run in-process against the generated
  bot. The bot uses the AI SDK mock model with scripted model steps. This proves the **rule layer**: tool gating, refusals,
  handoff triggers, repair ladders and gesture-only commits. The transcripts it produces then pass through G2 and G3.
  - Live-model transcripts (recorded later, not tonight) go through the same G2 and G3. The spec must say this honestly: G4
    with a mocked model proves the runtime, not the model.
- **Advice (outside the verdict).** A blind-spot report lists what was not checked, such as tone, empathy and brand fit. There is no
  LLM judge anywhere in a gate.
- **Meta-gates.**
  - Every rule has a one-fault negative fixture.
  - A mutation runner proves the tests fail when the gate code is broken.
  - A blind-spot probe injects known faults and reports which gate catches each.
  - A release check sweeps banned terms, file types and private paths before anything is public.

## E. The output: "a chatbot" when it leaves the machine

A generated bot folder (`bots/<id>/` or wherever its skill points) contains:
- the frozen lock;
- the generated `system-prompt.<lang>.md`;
- `tools.ts` and `components.ts`, generated from the lock as zod schemas;
- `flows.json`;
- a Next.js app made from the template;
- the scenario suite;
- a `README.md`.

It runs with `npm run dev` and a provider key. Its tests run offline with `npm test`.

## F. Practice bots

- **Public, synthetic:** a fictional community makerspace's membership desk. It answers prospective members,
  current members and curious visitors, and books a safety induction. The booking flow covers a slot, a
  confirmation, a component and a gesture commit. It has a small fake website as its sources and a deliberately
  broken twin, `examples/makerspace-broken/`, for the guided tour. Every planted fault has a known rule and turn.
- **Private, real:** a real customer-service desk for a community programme, bilingual. It is the owner's real-world proof and lives under `private/`. It is never committed.

## G. Version 1 does NOT include

- voice/SSML;
- a hosted deployment;
- Convex;
- a visual flow editor;
- an LLM judge;
- live-model runs in CI;
- multi-bot orchestration;
- proactive nudges (deferred to v1.1; the lock section is reserved).
