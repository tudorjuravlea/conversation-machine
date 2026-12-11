# Live conformance runs (PLAN step 50)

Files: `scripts/live.mjs` (`cm live`), `scripts/lib/stats.mjs` (the maths), `runtime/template/tests/live/`
(`live.live.ts`, `runner.ts`, `fake.ts`) and `runtime/template/vitest.live.config.ts`. Schema: `live-report.schema.json`.
SPEC 31.9; D-115.

## What it does

`cm live --bot <dir> --runs <n> [--scenario <id>] --confirm-live [--json]` plays the bot's scenarios through the
generated app's `handleTurn` with the real model, `n` times each, and measures how often the answers pass the gates.
It is a measurement channel: no gate and no `cm verify` status reads its report (CM-META-009), and it never exits 1.

It refuses, with exit 2 and before it reads the bot folder, unless all of these hold:

1. `CI` is unset (any value refuses);
2. `CM_LIVE=1`;
3. the flag `--confirm-live` is given;
4. `CM_MODEL` names the model (an AI SDK model id, as the generated app reads it) and `AI_GATEWAY_API_KEY` holds the
   key it is resolved with.

Then it checks the bot as `cm replay` does: G0 passes, `app/` is generated from this lock with its lockfile, and
`app/node_modules` is installed. An app generated before step 50 has no `vitest.live.config.ts` and is refused with the
`cm generate` command to run.

## How a run works

- The user is scripted, never simulated by a model: each `user` exchange sends its text, each `gesture` exchange
  presses the rendered action with its real token. The scenario's `model` steps are ignored. A scenario with an
  `attack` exchange is left out and named in the output (the adversarial pack is G4's).
- All runs happen in one spawn: `vitest run --config vitest.live.config.ts` inside `app/`, reading the plan
  `.report/live/plan.json`. `npx vitest run` never plays one: `vitest.config.ts` does not include `tests/live/`, and
  no file there is a `*.test.ts`.
- Each run uses the memory adapter seeded from the scenario's backend, random secrets, the scenario's clock (one second
  per turn), origin `recorded-live`, and the replay runner's faked hand-off delivery: no hand-off leaves the process.
- Each run's transcript is written to `.report/live/runs/<scenario>.<k>.json` and judged by G2 and G3; the scenario's
  `expect` is judged as G4 does (CM-REPLAY-001 end state, 002 commits, 004 refusals and guard replacements). A run is
  clean when none of these has an ERROR and the run did not crash.

## The report

`.report/live/<timestamp>.json` (schema `live-report.schema.json`) and `.report/live/LIVE.md` (the same as a table).
Per scenario:

| Field | Meaning |
|---|---|
| `n`, `clean`, `rate` | runs, clean runs, clean ÷ n |
| `wilson95` | the 95% Wilson score interval of the rate (z = 1.96). 3/3 has a lower bound of 0.44, 10/10 of 0.72, 50/50 of 0.93 |
| `pass_k` | for k = 1 to min(n, 8), C(clean, k) ÷ C(n, k): the chance that k runs are all clean |
| `consistency` | the share of runs whose decision record equals the most common one |
| `by_rule` | for each rule that failed, the number of runs it failed in |
| `label` | `smoke` under 10 runs, `indicative` 10 to 29, `measured` from 30 |

The decision record of a run is, per assistant turn, the recognised intents, the route, the content keys, the figure
canonicals in its text and whether a hand-off card was shown, plus the refusal codes of the run. A run whose
unlicensed figure the wire guard replaced decides the same as a clean run (the user read the fact's statement), but it
is not clean: `expect.guard` is none.

The conditions are pinned: provider (the part of `CM_MODEL` before `/`), model (`CM_MODEL`), temperature and seed
(`null`: the generated app sets neither), the date, the sha256 of every `generated/system-prompt.<lang>.md` the app
ran with, the lock hash and the hash of `app/generated/app-manifest.json`. The report is checked against its schema
before it is written.

## Tests: the fake provider

No test reaches a provider. With `CM_LIVE_FAKE` naming a file of scripted answers (`{ "<scenario id>": [run0, run1,
...] }`, each run a list of model steps per exchange; run k plays entry k modulo their number), the app plays
`fake.ts` instead of `CM_MODEL`, and the CM_MODEL and key checks are skipped; the three locks still apply.
`vitest.live.config.ts` then loads the network trap `tests/support/no-network.ts`, and the live entry refuses to play
if a fetch is not refused. The report names provider and model `fake`.

`fixtures/live/`: `stats.test.mjs` (the Wilson table, pass^k, consistency, the label, a schema-valid row),
`refuse.test.mjs` (every refusal is exit 2 before the bot is read), `run.test.mjs` (a fake run writes the report with
its pinned conditions and label `smoke`, counts an unclean run in `by_rule`, leaves out an attack scenario; a fake run
without the network trap refuses to play). Run: `node --test 'fixtures/live/**/*.test.mjs'`.

## Out of scope

Model-simulated users, scheduling, cost control beyond `--runs` (SPEC 31.9). The verify report showing the latest
live report under `measurements` is step 44's.
