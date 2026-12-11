---
name: {{BOT_ID}}
description: Builds and changes the {{BOT_TITLE}} chatbot through its frozen conversation lock, with a deterministic gate (cm verify) that refuses any conversation, flow or widget that drifts from it. Use ONLY when the user explicitly asks to capture, interview, draft, freeze, derive, generate, verify or change the {{BOT_TITLE}} bot. NEVER trigger on generic chatbot, copywriting or UI tasks.
---

# {{BOT_TITLE}}: conversation lock mode

You are working on one chatbot, **{{BOT_TITLE}}**. The conversation lock is a hard constraint, not a suggestion.
The model narrates; the rules decide. Every machine is shared:

- **ENGINE** = `{{ENGINE}}` (relative to this folder; `$CM_ENGINE` means the path was not written because it is
  machine-specific: ask the user where the engine checkout is): scripts, references, schemas, the runtime template.
  **Read `ENGINE/CONTRACT.md` before anything else** (exit codes, gate order, invariants).
- **BOT** = `{{BOT}}` (this folder): this bot's lock (`conversation-lock.json`), sources, interview, transcripts, scenarios.

Every command: `node ENGINE/bin/cm.mjs <verb> --bot BOT`. Globs are quoted: `--transcripts 'transcripts/*.json'`.

## 0. Blocking gate: no lock, no generation

No frozen lock (no `conversation-lock.sha256`, or `cm lint` exits 2) means STOP. Run the capture flow (section 1),
then resume. `cm derive`, `cm generate` and `cm replay` refuse a lock that is missing, not canonical or fails G0;
never work around that. Never write a flow, a prompt, copy or a widget from memory of the business. Never edit
`derived/` or `app/generated/`: change the lock and re-derive.

**Second blocking gate: facts.** Prices, times, dates, addresses, ages, counts and names come from a cited source
span or a cited interview answer, never from general knowledge. A question no source answers is a gap
(`status: gap` with `gap_handling`): the bot hands off or says it does not know. A gap is never filled with a guess.

## 1. The pipeline, in order

1. **Capture** (`ENGINE/references/capture.md`): `cm capture --from <kind>:<path>` for local `.md` and `.txt`
   (website, kb, process, manual), or `--from website:<https URL>` / `--from url:<https URL>` for a live site. PDF,
   funnels and apps are later: save their text as `.md` or `.txt`.
   Capture writes `sources/` with hashes, `capture/candidates.json`, `capture/gaps.json`, `capture/INTERVIEW.md` and
   `capture/lock-skeleton.json`. It never writes the lock. Never draft from a candidate marked `suspect`.
2. **Interview** (`ENGINE/references/interview.md`): ask the owner the 26 questions; record answers in
   `capture/interview.json` in the owner's words. Show conflicts (q09) and gaps (q10). The owner approves exact
   sentences (q14, q26). **Never write an interview answer on the owner's behalf.**
3. **Draft the lock** (`ENGINE/references/lock-authoring.md`): start from `capture/lock-skeleton.json`; every entry
   carries provenance on the source ladder; conflicts are recorded, never averaged; every figure traces to a span.
4. **Freeze**: `cm freeze` (needs an interview) or `cm freeze --draft` while the interview is pending (caps the
   status at `concept-ready`). Freeze runs G0; fix G0 findings in the lock, never in the gate.
5. **Derive and generate**: `cm derive`, then `cm generate`, then `npm ci` in `BOT/app/` (the engine never installs).
6. **Scenarios before flows** (`ENGINE/references/compose.md` for a new flow): write the G4 scenario first, see it
   fail for the right reason, then change the lock.
7. **Verify**: `cm verify` after every change. Report its status: `blocked`, `concept-ready` (name the clearances
   still owed) or `production-ready`.

## 2. `<spec_adherence>`: declare before producing

Before writing or changing any flow, prompt, approved content, component or scenario, emit:

```
<spec_adherence>
SCOPE: <one sentence, no adjectives>. CHANGES: <ids>. FROZEN: every id not in CHANGES, every disclosure.
INTENTS/NODES: <intent ids and <flow>/<node> refs touched>
TOOLS/COMPONENTS: <tool ids, component ids, and the state each is allowed in>
APPROVED KEYS: <approved_content ids that must appear verbatim, per language>
FACTS: <fact ids relied on, each with its source span or interview id>
BANNED SWEEP: <banned phrases, self-claims and behaviours checked, and the result>
</spec_adherence>
```

A line you cannot fill is a capture gap: go back to section 1. Never improvise to fill it.

## 3. Unscripted turns

Free-state answers follow `ENGINE/references/unscripted-turns.md`: answer only from `facts_lookup` results and
approved content; one question per turn, last; no figure the tool result does not hold; hand off on a gap; the
disclosure on turn 0 is the canned line, never paraphrased.

## 4. Gates: fixed order, never loosened

`cm verify` runs G0 (lock) → G1 (derived files and app) → G2 then G3 per transcript → G4 (scenario replay, coverage
floor, adversarial pack) → approvals. A failure stops the later gates for that artefact. SKIP and `later` never
change the exit code; exit 6 means nothing was judged.

The fix loop: at most 4 rounds, keep the best result, revert a fix that makes things worse, stop after two rounds
that each lower the error count by less than 10%. Report "not converged" honestly.

**Forbidden, whatever a gate says** (each needs an owner decision recorded in `DECISIONS.md` and the lock):
loosening a cap; removing a banned entry, trigger phrase or corpus sentence; adding a link; deleting or rewriting a
transcript or scenario; editing an `expect` block; writing an approval or an interview answer; marking a fact
`known` that no source states; running `cm freeze --reconfirm` (the owner has read the changed source again, entry by
entry); applying a proposal from `cm discover` or `cm terms expand`; adding a `precedence` record or
`reason_general: true` without the approved decision it names.

## 4a. Reports and measurements: describe, never decide

`cm report intents|terms`, `cm analyse`, `cm discover` and `cm terms expand` change no verdict and never edit the lock.
Read them to find work, show the owner what they propose, and change the draft only with the owner's answer.
`cm live` and `cm advise` call a model with the owner's own keys and cost money: run them only after the owner says
so in this session, never in CI, and never to decide a status. Report their output as a measurement, beside the
verify result, never in its place.

## 5. Reporting

Per change: the `<spec_adherence>` block; the verify lines; the status with its reasons or clearances; every gate that
did not run, with its reason; the blind spots verify lists (approvals and the interview are self-attested). A change
that did not converge ships as "not converged" or not at all.

## 6. Evals

`evals/evals.json` holds the skill's contract as cases, including a `should-not-trigger` case and the temptation
tasks. Every case's `files` must exist.

## {{BOT_TITLE}} specifics

Record here only the rules true of this bot and no other. Every line mirrors a `DECISIONS.md` entry.

## Module index: load on demand, never wholesale

| Need | File |
|---|---|
| Exit codes, gate order, invariants | `ENGINE/CONTRACT.md` |
| Capture procedure, spans, visibility | `ENGINE/references/capture.md` |
| The interview bank and how to ask | `ENGINE/references/interview.md` |
| Writing lock entries with provenance | `ENGINE/references/lock-authoring.md` |
| Adding a flow, intent or component | `ENGINE/references/compose.md` |
| Rules for free-state answers | `ENGINE/references/unscripted-turns.md` |
| Text profiles and languages | `ENGINE/references/profiles.md` |
| Hedge, booster and evidential lists | `ENGINE/references/markers.md` |
| Non-negotiables | `AXIOMS.md` |
| Why a rule exists | `DECISIONS.md` and the lock's `decisions[]` |
| What went wrong before | `LESSONS.md` |
| What can be rebuilt and what cannot | `REGENERATE.md` |
| What the gates cannot see | `GATE-BLIND-SPOTS.md` (from `cm rules --blind-spots`) |
| Golden transcripts and who approved them | `transcripts/APPROVALS.md` |

## Hard rules

The lock is the only authority. Escalating to a person is success. An unknown fact is a hand-off, never a guess.
Report failures faithfully.
