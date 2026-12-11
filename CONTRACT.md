# Contract

This file is the single source of truth for how the engine is called and what it promises. The code follows it, and
`cm contract-guard` checks that the two agree. The full design is in `docs/SPEC.md`.

## Topology

```
Conversation-Machine/            the engine (this repository)
├── bin/cm.mjs                   dispatcher: spawns scripts/<verb>.mjs, never imports a gate
├── scripts/<verb>.mjs           one CLI per gate or verb
├── scripts/lib/*.mjs            shared pure modules (strict JSON, canonical JSON, findings, rules,
│                                text, figures, links, recognise, slots, transition, policy, facts,
│                                schema-lite, change-class, flow graph, spans, profiles,
│                                component-schema, html, robots, recapture, websnap, suspect,
│                                g0, g2, g3; crawl,
│                                the only module that fetches, imported by capture alone)
│                                1.8.0 (SPEC 31): markers, repairs, certainty, terms, taxonomy,
│                                collisions, severity; the gate parts g0-*, g2-*, g4-*, coverage-types;
│                                the measurement modules analytics, discover, stats, advisory, kappa
├── scripts/lib/profiles/        the built-in text profile (en) with its corpus, and the pinned digit table
├── *.schema.json                conversation-lock (1.7.0), transcript (1.4.0), scenario (1.1.0), text-profile, intent-report (1.0.0), term-report (1.0.0), analytics (1.0.0), corpus-diff (1.0.0), live-report (1.0.0), advisory (1.0.0), observations (1.0.0) (JSON Schema 2020-12)
├── fixtures/<area>/             every engine test, grouped by gate
└── examples/                    the public practice bot and its broken twin

<bot>/                           one bot folder (SPEC 5.2)
├── conversation-lock.json       frozen, canonical
├── conversation-lock.sha256     "<64 hex>  conversation-lock.json"
├── .lock-history/<sha256>.json  every frozen lock, for change classes
├── <profiles_path>/             optional external text profiles <lang>.json and <lang>.corpus.json (SPEC 13.6)
├── sources/ capture/            snapshot (a web page as .html plus its .md conversion) and interview record
├── transcripts/                 recorded transcripts
├── evals/observations.json      observations without a rule (SPEC 31.11 K4; never changes a verdict)
├── .analytics/store/            redacted analytics batches (gitignored; SPEC 31.7)
└── .report/                     gate outputs (gitignored): verify.json, verify.txt, collisions.json (cm lint, schema 1.5.0+),
                                 live/ (cm live), advisory/ (cm advise)
```

Paths given to a script resolve relative to the bot folder. Outputs go to `<bot>/.report/`. Globs are passed quoted
and expanded by the engine, sorted by UTF-16 code unit.

## Pins

Every gate's verdict is a pure function of the lock bytes, the artefact bytes, the engine version and these two
values (SPEC 9.5). A gate exits 2 when the host differs.

- Node major: `24`
- Unicode version: `17.0`

`scripts/lib/pins.mjs` holds the same values. The digit table `scripts/lib/profiles/digits.json` is generated once
per Unicode version by `node scripts/dev/gen-digits.mjs`; `digits.json` sha256: `b8ae29d0c6766a3439a872008ffadcc61a30239f192bdab7558350a39ba0900a`.

## Exit codes

| Code | Meaning | Actionable by |
|---|---|---|
| 0 | pass | |
| 1 | finding: a real rule violation; feed the findings back to the agent | the agent's fix round |
| 2 | setup or usage error: bad arguments, missing or unparseable lock, hash mismatch, missing dependency | the human |
| 3–5 | reserved; never used in v1 | |
| 6 | inconclusive: nothing was judged (no transcript given, every transcript stale, no scenarios) | the human |

Precedence: 2 beats 1, and 1 beats 6. Runners over fixture sets use 0 all good, 1 something failed to bite, 2 could
not run. `scripts/lib/exit.mjs` mirrors this table as `EXIT_MEANING`.

**SKIP and `later` never change the exit code.** A SKIP finding names something a gate could not check, so that
silence never reads as clean. Exit 6 means nothing at all was judged. `later` rules never produce per-turn findings.
An empty transcript, or one with no assistant turn, is an ERROR (CM-TRACE-001), not "nothing to judge".

## Gate order

G0 lock-integrity, G1 derivation, G2 transcript lint, G3 UI payload, G4 scenario replay. A failure stops the later
gates for the same artefact only: G0 blocks everything; G1 blocks G4; G2 on a transcript blocks G3 on that transcript.

## Finding format

One constructor, `finding()` in `scripts/lib/findings.mjs`. Every string from a lock or transcript is sanitised:
control and format characters (Cc, Cf) removed, line breaks collapsed, U+2028 and U+2029 written as escapes.

```json
{"type":"finding","level":"ERROR","rule":"CM-DISC-001","group":"DISC","gate":"G2","file":"transcripts/x.json","pointer":"/turns/0/text","turn":0,"detail":"...","suggestion":"...","severity":"high","harm":"..."}
```

- `level`: `ERROR` fails the run; `WARN` never fails a run in v1; `SKIP` names something not checked.
- 1.8.0 (SPEC 31.3): every record carries `severity` (`critical`, `high`, `medium` or `low`, from
  `references/severity.json`: the rule's base, raised by any matching row, never lowered) and `harm` (the registry
  row's line) when the rule is registered; `payload` and `criticality` when the rule passes them. A rule with no base
  falls back to `medium` for an ERROR and `low` for a WARN or SKIP. Severity orders and routes; it never changes a
  level or an exit.
- Human line: `[ERROR] CM-DISC-001 — <file> turn 0 — <detail> — <suggestion>`. Human output lists the findings
  sorted by severity, critical first (a stable sort), then `SEVERITY: <n> critical, <n> high, <n> medium, <n> low`
  (ERROR and WARN findings only) and `NOT CHECKED: <the SPEC 19.4 classes>`.
- Every human run ends with exactly one `RESULT:` line, for example
  `RESULT: FAIL — 12 error(s), 0 warning(s), 0 skipped (exit 1: finding)`.
- `--json` prints NDJSON: the same findings in the gate's order, then one summary record
  `{"type":"summary","gate","result","errors","warns","skips","lock","files","inputs":{"engine","node","unicode"},"rules":{...},"touched"?:{...},"attribution"?:{...},"manual":[...],"severity":{"critical","high","medium","low"},"notChecked"}`.
  A G2 summary (`cm lint --transcripts`, per file in `.report/g2/<name>.ndjson` and in `--json`) carries `attribution`
  (SPEC 31.1 A7): `{ <file>: [{ turn, rows: [{ raw, kind, canonical, facts, toolCalls, contentKeys, user, certainty }] }] }`,
  one row per figure of a model turn's model text, `certainty` being `firm`, the first candidate's class, or `null`
  when nothing licenses it (CM-GROUND-001's). It is a report, not a rule.
- `cm verify` writes `.report/verify.txt` with one first line `VERDICT: <PASS|FAIL|ERROR|INCONCLUSIVE> (exit <n>) —
  status <status>`, then the human report as stdout prints it. Its summary also carries `observations`,
  `measurements` (the latest `.report/live/*.json`) and `advisory` (`.report/advisory/*.json` with κ from
  `calibration.json`), each `null` when absent: information shown after the status, which never reads it
  (CM-META-009).

## Rule registry

`scripts/lib/rules.mjs` holds one row per rule id (SPEC appendix A). `cm rules --json` prints one NDJSON record per
rule and no summary record.

| Status | Count |
|---|---|
| v1 | 195 |
| alias | 8 |
| later | 35 |

SPEC 1.8.0 added 42 rows (registered later by PLAN step 42, D-119); PLAN step 57 made 41 of them v1 (CM-REPAIR-008,
later before, among them) and left CM-FACT-009 later. A gate reports only v1 rules (`reported()` in
`scripts/lib/rules.mjs`); a test may judge a later rule with `{ includeLater: true }`.

## Verbs

| Command | Does | Exit codes | Built in |
|---|---|---|---|
| `cm new-bot <id> --dir <path>` | Scaffold a bot folder; refuses to overwrite. | 0, 2 | step 22 |
| `cm init --bot <dir>` | Empty lock draft, interview question bank, empty `sources/`. | 0, 2 | step 22 |
| `cm capture --bot <dir> --from <kind>:<path> ... [--pages <n>] [--delay <seconds>] [--allow-http] [--date <YYYY-MM-DD>]` | Snapshot with hashes, `SOURCES.json`, `candidates.json` (each figure with `repaired` and `certainty_hint` where they apply) and `capture/repairs.json` (every self-repair found, unambiguous or ambiguous, SPEC 31.1 A2). `--from website:<https URL>` crawls the site (same origin, under the start folder, robots.txt obeyed, at most `--pages`, default 50, `--delay` seconds apart, default 1) and `--from url:<https URL>` takes one page; each page is stored as its HTML and its Markdown conversion, under names that depend on its URL alone. With a saved lock it also writes `capture/changes.json` and `CHANGES.md` (what changed, the citing facts, expired facts, phase-switch proposals for `--date`, default the local day); it never edits the lock. Exit 1: partial, a page skipped for a timeout, a broken connection, 429 or 5xx (what was reached is written). | 0, 1, 2 | step 22, 39, 40, 52 |
| `cm freeze --bot <dir> [--draft] [--reconfirm <entry id>[,<entry id>...]]` | Copy source rows and external profile hashes, canonicalise, change class and lineage against the previous final lock, run G0 on the in-memory candidate, and write only when G0 is clean. On an ERROR it writes nothing, prints each finding with its `fix` and "nothing was saved". Without `--draft`, exit 2 when `interviews` is empty; `--draft` saves `status: draft` even with errors (no lineage entry, no version bump). On a schema 1.5.0 lock it writes each cited fact's and content entry's `provenance.bound`; `--reconfirm <id>[,<id>...]` rewrites the named entries' rows only (one row per entry and cited source; a saved draft's rows carry into the next freeze, and an edit to spans or to the order of sources never rebinds); an unknown id or an entry citing no source is exit 2. | 0, 1, 2 | step 4, 13a, 26, 52, 59 |
| `cm profile-check --profile <path>` | Validate one text profile (built-in or external) and run its whole corpus. | 0, 1, 2 | step 13a |
| `cm lint --bot <dir>` | G0 on the lock. | 0, 1, 2 | step 6 |
| `cm lint --bot <dir> --transcripts '<glob>'` | G0, then G2 on each transcript. | 0, 1, 2, 6 | step 9 |
| `cm derive --bot <dir> [--check]` | Write `derived/`; with `--check`, G1 (CM-DERIVE-004 compares `app/` when it exists, and is a SKIP without it). | 0, 1, 2 | step 12, 15 |
| `cm generate --bot <dir>` | Instantiate the runtime template into `app/` (template, re-derived files, engine copies, seed, `app-manifest.json` with the template lockfile hash). Deterministic; never installs. The generated runtime writes transcript schema 1.3.0: each step that wrote model text carries `text_span`, and the wire guard logs `guard[].kind` `figure`, `link`, `claim`, `certainty`, `omission` or `phone`. | 0, 2 | step 15, 54 |
| `cm ui-check --bot <dir> --transcripts '<glob>'` | G3 (G2 first per transcript). | 0, 1, 2, 6 | step 11 |
| `cm replay --bot <dir> [--scenario <id>]` | G4 (scenarios; without `--scenario` also the coverage floor and the engine adversarial pack), then G2 and G3 on its transcripts. Exit 2 when `app/` is missing, stale, its lockfile edited or its modules not installed (prints the install command). | 0, 1, 2, 6 | step 16, 17 |
| `cm verify --bot <dir>` | All gates in order; approvals, report, status. | 0, 1, 2, 6 | step 19 |
| `cm release-check --ban-file <path>` | Release sweep with a ban file from outside the repository. | 0, 1, 2, 6 | step 21 |
| `cm rules [--json] [--blind-spots --bot <dir>]` | Print the rule registry; with `--blind-spots`, write the bot's generated `GATE-BLIND-SPOTS.md`. | 0, 2 | step 2, 20 |
| `cm negatives [--json] [--fixtures <dir>]` | Meta-gate: every v1 rule has a manifest row, and every fixture fires exactly its rule (CM-META-001, 002). | 0, 1, 2 | step 20 |
| `cm mutate [--suite <file>] [--only <id>] [--json]` | Meta-gate: every planted one-line break makes its suite fail (CM-META-003). | 0, 1, 2 | step 20 |
| `cm contract-guard [--json] [--root <dir>]` | Meta-gate: this file matches the code (CM-META-006). | 0, 1, 2 | step 20 |
| `cm setup-check` | Readiness; never installs. | 0, 2 | step 1 |
| `cm report intents --bot <dir> [--json] [--analytics <file>]`, `cm report terms --bot <dir> [--json]` | Per-intent and per-term reports (SPEC 31.6): `.report/intents.json` and `INTENTS.md`, `.report/terms.json` and `TERMS.md`. Reads `.report/verify.json` (ignored, and said so, when written for another lock), `.report/collisions.json`, the analytics file (`--analytics`, relative to the bot folder, else `.report/analytics.json` when present; it must pass `analytics.schema.json` and name the lock's bot) and the scenarios. Human output: one line per row and a `REPORT:` line, no `RESULT:` line; `--json`: one record per row, then a summary. Judges nothing, changes nothing. Exit 2: no sub-command, no lock or a lock that no longer matches its hash, an input that does not parse, a bad analytics file. | 0, 2 | step 56 |
| `cm terms expand --bot <dir> [--json]` | Proposes the missing expanded phrases of recogniser terms as a JSON patch (RFC 6902 `add` operations) in `capture/terms-expand.json`, rewritten on every run (`[]` when nothing is missing); never edits the lock (SPEC 31.4). | 0, 2 | step 45 |
| `cm analyse --bot <dir> --logs <dir> [--json] [--prune] [--turns-days <n>] [--aggregates-days <n>] [--no-match-after <x>] [--rephrase <x>] [--escalation <x>]` | Offline analytics over recorded transcripts (SPEC 31.7). Notes each transcript's structural facts on its raw text in memory, then redacts it into `.analytics/store/<day>-<hash>.json` (gitignored; facts and redacted text only, raw text never written); writes `.report/analytics.json`, `.report/refinement-queue.json` and `.report/release-diff.json`; `--prune` deletes batches past their `turns_days`. Exit 6 when no transcript of a known lock was read. A measurement channel. | 0, 2, 6 | step 53 |
| `cm discover --bot <dir> [--cluster] [--name-clusters] [--json]` | Proposals from the analytics store (`.analytics/store/*.json`, written by `cm analyse`) and the lock (SPEC 31.8): n-grams of no-match user turns per language; with `--cluster`, near misses of the routing intents and new clusters (deterministic, no model). Writes `capture/discovery/proposed-corpus.json` (corpus-diff schema, RFC 6902 operations the owner applies by hand) and `capture/discovery/PROPOSED-CORPUS.md`; never edits the lock, never proposes a merge or a split. `--name-clusters` implies `--cluster` and has a model name each cluster: `CM_DISCOVER_MODEL` is the path of an operator-supplied ES module exporting `async nameCluster({ lang, turns }) -> { name, description }`; refused (exit 2, nothing loaded, called or written) when `CI` is set to any value or `CM_DISCOVER_MODEL` is blank. Exit 2: no store batch ("run cm analyse first"), an unreadable lock or batch, a usage error. Exit 6: no no-match user turn in the store (nothing written). A measurement channel. | 0, 2, 6 | step 55 |
| `cm live --bot <dir> --runs <n> [--scenario <id>] --confirm-live [--json]` | Live conformance runs with the real provider (SPEC 31.9): refused with exit 2, before the bot is read, unless `CI` is unset, `CM_LIVE=1`, `--confirm-live` is given, `CM_MODEL` names the model and `AI_GATEWAY_API_KEY` holds its key (`CM_LIVE_FAKE`, a file of scripted answers, replaces the last two in the engine's tests only). Writes `.report/live/<timestamp>.json` (live-report schema), `.report/live/LIVE.md` and each run's transcript in `.report/live/runs/`. Exit 6: no scenario to run. A measurement channel. | 0, 2, 6 | step 50 |
| `cm advise --bot <dir> --transcripts '<glob>' --confirm-model [--repeat <k>] [--json]`, `cm advise --bot <dir> --calibrate --labels <file>` | Advisory verifier of another model family: one criterion per call, quoted evidence, κ calibration (SPEC 31.10). Refused with exit 2, nothing sent, when `CI` is set, `--confirm-model` is missing, or `CM_ADVISOR_MODEL`, `CM_ADVISOR_FAMILY`, `CM_RUNTIME_FAMILY` or `CM_ADVISOR_PROVIDER` (an operator-supplied module that calls the model) is unset, or the two families are equal. Writes `.report/advisory/<timestamp>.json` (advisory schema, no verdict field) and appends violations on criteria without a rule to `evals/observations.json`; `--calibrate` calls no model and writes `.report/advisory/calibration.json` (`{ calibrationVersion, criteria_version, transcripts, criteria: { <id>: { kappa, n } } }`). Human output has no `RESULT:` line. A measurement channel. | 0, 2 | step 51 |

A verb whose script is not built yet exits 2 and names its PLAN step. Every 1.8.0 verb (`report`, `terms`, `analyse`,
`discover`, `live`, `advise`) is built. The measurement verbs (`analyse`, `discover`, `live`, `advise`) never
exit 1: they report, they do not judge.

**Later** (registered, exit 2 with "not built in v1"): `cm blindspots` (a live fault injector), `cm verify --check`
(freshness of earlier verdicts), `--strict` on any verb.

Common flags: `--bot <dir>` (or `--lock <path>`), `--json`, `--help` (prints the script's header comment).

## Meta-gates

- `cm negatives` reads every `fixtures/<area>/manifest.json`. G0, G1, G2 and G3 rows are judged in the run (a G1 row in
  a temp folder that is removed at once); a row with `test: <file>` (G4, verify and the meta-gates, whose faults need a
  runtime or a whole run) is pinned by that test, which must exist and name the rule. Alias and later rules are exempt:
  a row of a later rule is counted, not judged. Rows are judged by their `gate`, in any area (`fixtures/<area>/<id>/`
  holds `conversation-lock.json` for G0, `transcript.json` for G2 and G3). `judgeFixture(row, { includeLater })` in
  `scripts/negatives.mjs` is the same judge, exported for the group tests of PLAN M6.
- `cm mutate` runs every `fixtures/**/*.mutations.mjs` (at least 3 for G0, 5 for G2, 5 for G3). Each mutation's `from`
  must occur exactly once in its file, or the run exits 2 before any copy. One temp copy of the engine at a time
  (no `node_modules`, `.next` or `.git`; `node_modules` is linked), removed when its run ends; under 10 GiB free the run
  stops with exit 2. The suite must pass on an untouched copy first.
- `references/blind-spots.json` is the fault catalogue (SPEC 19.2) and the declared blind spots (SPEC 19.4);
  `node --test 'fixtures/blindspots/**/*.test.mjs'` pins every verdict, the expected misses included (CM-META-004).
- `cm contract-guard` checks the pins, the exit-code table and every exit literal, the registry counts, the verbs and
  their documented flags, the schema versions, the harm-severity table (CM-META-008, reported under that id:
  `references/severity.json` exists and gives a base to every v1 rule, names known rules and values only, and no
  raise row that names a rule sets `to` below that rule's base), and that `bin/cm.mjs` and `scripts/verify.mjs` reach no gate module
  through static imports, dynamic `import()` or re-exports. It also checks CM-META-009 (SPEC 31.12), reported under
  that id: no gate module (`scripts/lib/g0.mjs`, `g2.mjs`, `g3.mjs`, `g4.mjs`, every `scripts/lib/g*-*.mjs` part,
  `coverage.mjs`, `coverage-types.mjs`, `scripts/lib/derive/`, the gate CLIs), `scripts/verify.mjs` and `bin/cm.mjs`
  reaches a measurement module (`scripts/lib/analytics.mjs`, `discover.mjs`, `stats.mjs`, `advisory.mjs`,
  `kappa.mjs`, or the scripts `analyse`, `discover`, `live`, `advise`), and the schemas `advisory`, `live-report`,
  `analytics` and `corpus-diff` declare no property named `verdict`, `status`, `result`, `pass` or `severity`.

## Invariants

- No network, no clock, no randomness and no child process inside G0 to G3. The engine fetches only in `cm capture`,
  through `scripts/lib/crawl.mjs`; a gate reads the stored snapshot, never the live page. G4's one child process is `vitest run` inside
  the bot's `app/` (`cm replay`); its scripted model makes no provider call, and every test fails an outbound fetch.
- Every JSON file a gate reads goes through the strict parser (`scripts/lib/json.mjs`).
- No digit value comes from the runtime: other-script digits map through `scripts/lib/profiles/digits.json`.
- A gate never trusts a field the runtime wrote about itself; it re-derives it from the lock.
- Measurement channels (SPEC 31.12): analytics, discovery, live runs and the advisory verifier write their own files;
  no gate, no verify status and no dispatcher reads or imports them, and the verdict and status never depend on them
  (CM-META-009). Live runs and model calls never run in CI or in a test: every test uses a fake and fails an outbound
  fetch. Severity orders and routes findings; it never turns a finding into a pass.
- A generated app put online (`docs/components/deploy.md`): every limit is on by default and set only through `CM_*`
  environment variables (`CM_RATE_PER_MIN`, `CM_SESSION_TURN_CAP`, `CM_DAILY_TURN_CAP`, `CM_MAX_OUTPUT_TOKENS`,
  `CM_MAX_USER_CHARS`, `CM_MAX_BODY_BYTES`, `CM_MAX_SESSIONS`, `CM_CLIENT_IP_HEADER`); `CM_MODEL=offline` calls no
  provider; recording is off in production unless `CM_RECORD_IN_PRODUCTION=1`; `GET /api/health` answers
  `{ ok, lockHash, version, engine }`. No request creates server state before its access check, rate limit and request
  checks pass: the page stores nothing, and a session enters the store with its first accepted turn. A limited request
  shows the approved line `limit.reached` when the lock has it, else the view's own limit label.
