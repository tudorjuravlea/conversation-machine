# Demo time presets (PLAN step 62, lock schema 1.7.0, transcript 1.4.0)

Files: `scripts/lib/presets.mjs` (`presetsOf`, `isReset`, `presetHit`, `applyPreset`, `factDate`, `startView`,
`viewAfter`, `viewDate`), `scripts/lib/transition.mjs` (`applyUser`: the preset branch), `scripts/lib/replay.mjs` (the
`preset` event bookkeeping), `scripts/lib/policy.mjs` (`alwaysApprovedKeys`), `scripts/lib/licence.mjs` and
`scripts/lib/certainty.mjs` (the licence and attribution views), `scripts/lib/g2.mjs` and `scripts/lib/g3.mjs` (facts and
cards recomputed under the replayed view), `scripts/lib/g0.mjs` (CM-LOCK-004, 007, 009, 047),
`scripts/lib/lock-validate.mjs` (languages), `scripts/lib/coverage.mjs` (the `preset` floor item),
`conversation-lock.schema.json` (`demo_presets`), `transcript.schema.json` (event kind `preset`),
`runtime/template/lib/handle-turn.ts`, `agent/tools.ts`, `lib/components.ts`, `agent/transforms.ts`,
`lib/transcript.ts`. Decision D-310; SPEC 6.4.28.

## What it does

A demo bot can let a visitor say "let's pretend we are just after the sign-up period for mentors". The bot confirms with
an approved line ("OK. From now on I answer as if the mentor sign-up had just closed.") and, for that conversation only,
answers as of that moment: its facts are filtered by the preset's date, and its switches (the phase) are the
deployment's switches overridden by the preset's. "Back to today" returns to the clock date and the deployment's
switches. Nothing else changes: the clock still drives session ids, token expiry, limits and timestamps.

A preset is an explicit, lock-declared opt-in. It can set the session's fact date and the switches it lists, to values
those switches declare, and nothing else. A lock without `demo_presets` runs and is judged exactly as before.

## Lock shape

```json
"demo_presets": [
  {
    "id": "after_signup",
    "recogniser": {
      "phrases": { "en": ["just after the sign-up period", "pretend the sign-up has closed", "as if the sign-up had closed"] },
      "corpus": {
        "must_match": { "en": ["Let's pretend we are just after the sign-up period for mentors.", "Pretend the sign-up has closed.", "Answer as if the sign-up had closed."] },
        "must_not_match": { "en": ["When does the sign-up close?", "Back to today, please.", "Is the wood workshop open?"] }
      }
    },
    "date": "2027-01-15",
    "switches": { "season": "break", "bookings_open": false },
    "content_ref": "preset.after_signup",
    "provenance": { "class": "owner", "decided": "2026-12-01", "interview_ids": ["int-01#q24"] }
  },
  {
    "id": "today",
    "recogniser": { "phrases": { "en": ["back to today", "back to the real date"] }, "corpus": { "must_match": { "en": ["Back to today, please.", "OK, back to today.", "Go back to the real date."] }, "must_not_match": { "en": ["Pretend the sign-up has closed.", "What is open today?", "Is mentor sign-up still open?"] } } },
    "date": null,
    "switches": {},
    "content_ref": "preset.today",
    "provenance": { "class": "owner", "decided": "2026-12-01", "interview_ids": ["int-01#q24"] }
  }
]
```

with approved content `preset.after_signup` and `preset.today` of kind `confirm`. `date: null` with no switches is the
reset. A preset with `date: null` and some switches changes only the phase.

## Precedence

Crisis triggers (with the anonymous feedback crisis exception of 16.9), then presets, then the anonymous feedback
intent, the other triggers, forbidden topics, intents and flows. A crisis on the same message wins and no preset is
applied. Inside a private-text flow (the anonymous feedback text) the message stays the feedback. A preset turn leaves
the flow in force (state `free`).

## Where the preset date and switches apply

The session context holds the preset: `ctx.demo = { preset, date, base }` (`base` the deployment's switches) and
`ctx.switches` the overridden values. A reset restores `ctx.switches` to `base` and removes `ctx.demo`.

- Fact date (`factDate(ctx, clockDate)`): the runtime's server facts prefetch (`lib/handle-turn.ts` `prefetchFor`),
  the model's `facts_lookup` (`agent/tools.ts`), record-fed cards (`lib/components.ts` `renderComponent`); in the gates,
  G2's tool licence, CM-TRACE-006 (`selectFacts`) and CM-TRACE-004 (`factsLookup`), and G3's card recomputation
  (`judgeCard`), each from the replayed ctx of the turn.
- Switches (`ctx.switches`): every switch reader that already took `store.ctx.switches` or the replayed ctx (handler
  cases, trigger cases, fact `when`, redaction's recogniser pass, the same fact call sites).
- The licence and attribution contexts (`licenceContext`, `attributionContext`) take the deployment's switches
  (`session.switches`) and walk the transcript's `preset` events (`startView`, `viewAfter`), so every earlier turn's
  facts are recomputed under the view it ran under.

The clock is untouched everywhere else: transcript `at`, session ids, gesture token expiry, the adapter's commit date
and the rate, session and daily limits.

## Transcript

```json
{ "index": 2, "role": "event", "at": "2026-03-07T10:00:02Z", "state": "free", "kind": "preset", "preset": "after_signup" }
```

written right after the user turn that applied it (after its `by: detect` flag, if any). The runtime writes
transcript 1.4.0 for a bot with `demo_presets`, 1.3.0 otherwise, so other bots' transcripts are unchanged byte for byte.
`session.switches` keeps the deployment's values.

## Gates

- G0 CM-LOCK-047: switches declared and set to declared values; `content_ref` of kind `confirm`; at most one reset; no
  must-match sentence fires another preset or a crisis trigger. CM-LOCK-009 (unique ids), 004 (`content_ref`), 006
  (languages), 007 (corpora, at least 3 sentences each), 001 (a calendar date).
- G2: the replay applies the preset from the user's text; a missing, stray or wrong `preset` event, or a confirmation
  turn without the preset's line, is CM-TRACE-002; facts are recomputed under the preset's date and switches
  (CM-TRACE-004, 006); a model turn where the preset's switch makes the answer canned is CM-TRACE-003.
- G4: the coverage floor owes `preset: <id>` for every preset (CM-REPLAY-010).

## Tests

`fixtures/lock/presets.test.mjs` (G0, 10 tests), `fixtures/transcript/presets.test.mjs` (replay, G2, G3, licence view,
coverage, 9 tests), on the clean base `fixtures/bases/presets` (`fixtures/bases/presets.build.mjs`, built from the
features base); `runtime/template/tests/rules/presets.test.ts` (4 tests on the `presets` fixture bot). Negative rows
`CM-LOCK-047`, `-undeclared`, `-kind`, `-reset`, `-collision`, `-crisis`, `CM-LOCK-009-preset`, `CM-LOCK-004-preset`,
`CM-LOCK-007-preset`, `CM-LOCK-001-preset-date` in `fixtures/lock/manifest.json`. Mutations: nine in
`fixtures/lock/g0.mutations.mjs`, nine in `fixtures/transcript/g2.mutations.mjs`.

Not covered by a test: the G3 card recomputation under a preset (no fixture bot has a record-fed card with a dated fact
and presets), and a figure licensed only under a preset date (the dated facts are figure-free).
