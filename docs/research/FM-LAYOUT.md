# Fidelity-Machine layout (research note)

Read-only survey of the sibling engine, taken 2026-12-01 at package version 1.1.1
(`package.json:20`). All paths are relative to the Fidelity-Machine repo root ("FM").
Licence: Apache-2.0 (`package.json:21`, `LICENSE`).

## Repo tree, two levels, annotated

`node_modules/` and `.git/` left out. Counts are files at that level.

```
FM/
├── README.md                 pitch, install steps (ASD-STE100 style), command table, exit-code summary
├── GUIDE.md                  15-minute guided tour: break the practice system, watch the gate catch it
├── FAQ.md                    operator questions (do I need the design tool, safety of brand data, thresholds)
├── CONTRACT.md               single source of truth: topology, exit codes, invocation, invariants, gate order
├── CONTRIBUTING.md           three rules: contract first, every check can fail, engine stays brand-neutral
├── RELEASING.md              human half of release discipline (script half is release-check.mjs)
├── SECURITY.md               security policy
├── CHANGELOG.md              keep-a-changelog, each entry with change class and failure mode it closes
├── LICENSE · NOTICE          Apache-2.0 + third-party attributions
├── design-lock.schema.json   JSON Schema 2020-12 for every lock; additionalProperties:false
├── skill-template.md         per-system SKILL.md with {{SYSTEM_NAME}} {{SYSTEM_TITLE}} {{CAPTURE_NAME}}
├── package.json              ESM ("type":"module"), few runtime deps, version, licence
├── .github/
│   ├── workflows/ci.yml      static gates on Linux+macOS, pixel self-test on macOS, Windows non-blocking
│   └── ISSUE_TEMPLATE/       gate-gap.yml: "a gate said yes to broken work" report form
├── docs/                     demo.gif only (the recording the README shows)
├── fixtures/                 every test lives here, grouped by the gate it proves
│   ├── golden/               practice system: design-lock.json, screen-home.html, reference/home.png
│   ├── lint/                 one folder per lint section (34) + manifest.json + unit tests + *.mutations.mjs
│   ├── layout/               one .bad.html and one .good.html per layout rule + tests + mutations
│   ├── operable/             one bad/good page per operability rule + tests + mutations
│   ├── capture/              capture-figma unit tests, plugin-script read-only scan, mutations
│   ├── docs/                 docs held to the tree (commands, paths, counts) + doc mutations
│   ├── harness/              every script without a browser / with a missing input must exit 2 or 5
│   ├── mutation/             mutation-run's own tests
│   ├── verify/               verify --check states (FRESH, STALE, FAILING, INCONCLUSIVE, UNMEASURED)
│   ├── motion/               motion self-test: lock, golden film/deck, one negative per gate, manifest
│   └── ui-sdk/               vendored runtime tests
├── references/               28 on-demand guidance files (capture flow, modes, microcopy, craft, scope contract)
├── runtime/
│   ├── figma/                read-only scripts pasted into the design tool's plugin sandbox
│   ├── motion/               browser kit for films and clicker decks + unit tests
│   └── ui-sdk/               vendored headless behaviour runtime, hash-pinned in VENDORED.json
├── scripts/                  25 CLIs, one gate or verb each (below)
└── skill-scaffold/           project tree copied around each new private skill
    ├── README.md             the staged build order that proved out
    ├── root/                 → <skill>/: AXIOMS, DECISIONS, LESSONS, REGENERATE, CHANGELOG, evals/, gauntlet/, tools/, references/
    └── capture/              → <skill>/captures/<capture>/: BRAND-FACTS, GATE-BLIND-SPOTS, MOTION, formats.json, components/, reference/APPROVALS.md, templates/
```

### scripts/ (the gates and verbs)

| Script | Role | Lines |
|---|---|---|
| `setup-check.mjs` | readiness; never installs | 166 |
| `new-system.mjs` | scaffold a private skill from template + scaffold; refuses overwrite | 94 |
| `capture-figma.mjs` | capture bundle → lock + derived token files + provenance receipt | 1376 |
| `adherence-lint.mjs` | static gate: lock invariants, source adherence, microcopy, gate integrity | 3957 |
| `render.mjs` | deterministic screenshot + geometry + layout dump | 670 |
| `geometry.mjs` | rendered boxes vs captured rects | 237 |
| `layout-audit.mjs` (+ `-core`) | rendered boxes vs themselves, no reference needed | 144 / 613 |
| `operability-audit.mjs` (+ `-core`) | names, keyboard reach, focus, widget keys | 222 / 1173 |
| `diff.mjs` + `pixelmatch-threshold.mjs` | pixel gate, per-tile ceilings, triplet crops | 497 / 5 |
| `colour-census.mjs` | colour drift below the pixel gate's cutoff | 346 |
| `verify.mjs` | orchestrator: fixed gate order, loop memory, `--check`, `--calibrate` | 955 |
| `contract-guard.mjs` | meta-gate: CONTRACT.md vs code; `--self-test` runs golden pipeline | 827 |
| `lint-negatives.mjs` | proves every lint section still fires | 355 |
| `mutation-run.mjs` | plants one-line breaks, requires the suite to fail | 180 |
| `probe-blind-spots.mjs` | injects fixed faults, reports which gate caught each | 563 |
| `eval-correction.mjs` | A/B/C correction experiment over temptation/neutral tasks | 1838 |
| `release-check.mjs` | brand leakage, clean tree, completeness, size, fresh install | 538 |
| `motion.mjs`, `continuity-core.mjs`, `activity.mjs`, `ui-sdk.mjs`, `build-component-fixture.mjs` | media verbs, not core to the pattern | — |

### Tooling

- Language: Node.js, plain ES modules (`.mjs`), no build step, no TypeScript (`package.json:5`).
  Node 20+ required (`README.md:101`); CI uses Node 22 (`.github/workflows/ci.yml:32`).
- Runtime deps: a pinned headless browser driver (Playwright), pixelmatch, pngjs, esbuild,
  React, and the vendored UI SDK (`package.json:6-15`). Dev deps: ajv + ajv-formats for schema
  validation (`package.json:16-19`).
- Tests: the built-in `node --test` runner over `fixtures/<area>/*.test.mjs`
  (`.github/workflows/ci.yml:45-52`). No Jest, no Vitest.
- Mutation lists: `fixtures/<area>/<suite>.mutations.mjs`, run by `scripts/mutation-run.mjs`
  (`.github/workflows/ci.yml:53-70`).
- CI: least privilege `permissions: contents: read` (`ci.yml:17-18`); Linux + macOS blocking,
  Windows `continue-on-error` (`ci.yml:91-94`).

### Private skill side (for contrast)

A private skill is a separate git repo, symlinked as `~/.claude/skills/<name>`. It binds to the
engine through a second symlink, `~/.claude/fidelity-engine → FM`, and calls every gate as
`node ENGINE/scripts/<name>.mjs --lock LOCK [--screen <id>]` (private-skill/SKILL.md:11-17).
Its root holds SKILL.md, AXIOMS.md, DECISIONS.md, LESSONS.md, REGENERATE.md, CHANGELOG.md,
`captures/`, `evals/` (evals.json, tasks.json, HARNESS.md), `gauntlet/`, `references/`,
`tools/`, `research/`. Brand name withheld per BRIEF rule 3.

Note: CONTRACT.md:14 and new-system.mjs:4 still say the engine lives at
`~/.claude/fidelity-machine/`; the real install uses `~/.claude/fidelity-engine/`. Doc drift
that contract-guard does not catch (inference: it checks script names and flags, not paths in
the topology diagram).

## Exit-code table (exact, from CONTRACT.md:126-138)

| Code | Meaning | Actionable by |
|---|---|---|
| 0 | pass | — |
| 1 | fidelity/lint failure — real finding, feed evidence back to the model | model fix round |
| 2 | setup/usage error (missing dep, bad args, unparseable lock) | human/setup |
| 3 | DIMENSION_MISMATCH — render dims ≠ reference dims. Config error, NOT a fix target. Never silently resample. | lock config |
| 4 | FONT_PARITY — a required `document.fonts.check()` failed. Refuse to screenshot a fallback. | fonts/bundling |
| 5 | render failure/timeout | environment |
| 6 | INCONCLUSIVE — the tool could not judge: nothing to measure, or geometry still moving when measured. Not a pass, not a finding; never a fix target for the model. A real finding (1) and the setup codes (2–5) take precedence over it. | re-run after settling the page, or declare what to audit |

Precedence and aggregation rules:

- `verify.mjs` exits non-zero if any hard gate fails. Each screen has `status` of `pass`,
  `fail` or `inconclusive` plus a `manualReview[]` list. Exit 6 only when nothing failed and at
  least one screen is inconclusive (CONTRACT.md:138).
- Runners over fixture sets (`lint-negatives`, `motion --self-test`): 0 all pass, 1 any fixture
  failed, 2 setup or any BLOCKED fixture; 2 wins over 1 (CONTRACT.md:153, 163).
- `mutation-run`: 0 every break caught, 1 a break survived, 2 could not look (CONTRACT.md:154).
- `verify --check`: 0 every screen FRESH, 1 a standing fail, 6 anything else (CONTRACT.md:156).
- `eval-correction`: own space 0/1/2 only; 1 means a task errored, not that a gate failed
  (`scripts/eval-correction.mjs:21-32`).
- The same meanings are mirrored as an `EXIT_MEANING` map in the orchestrator
  (`scripts/verify.mjs:81-89`) and printed beside every child exit.
- `contract-guard.mjs` fails any `process.exit(<literal>)` whose code is not in the table
  (`scripts/contract-guard.mjs:11`).

## Finding format (exact)

Single constructor, so no section can skip sanitising (`scripts/adherence-lint.mjs:181-186`):

```js
{ level, section, file, detail, line, suggestion }
// level ∈ ERROR | WARN | SKIP   (order: scripts/adherence-lint.mjs:3451)
```

Human line (`scripts/adherence-lint.mjs:3911-3914`):

```
[<LEVEL>] <section> — <file>[:<line>] — <detail>[ — <suggestion>][ — <lock note>]
```

Real example (`GUIDE.md:68-69`):

```
[ERROR] raw-hex — screen-home.html:42 — raw hex #16A34A (1x) outside :root/[data-theme]
        — all colors must come from tokens.css vars
```

Human run ends with a section summary and one verdict line
(`scripts/adherence-lint.mjs:3943, 3947`):

```
RESULT: FAIL — <n> error(s), <n> warning(s), <n> skipped (exit 1: fidelity/lint failure — feed the findings back to the model)
RESULT: PASS — 0 error(s), <n> warning(s), <n> skipped (exit 0)
```

Machine form, `--json`, NDJSON, same order and exit codes (`scripts/adherence-lint.mjs:3880-3906`,
CONTRACT.md:152):

```json
{"type":"finding","level":"ERROR","section":"raw-hex","group":"source","file":"screen-home.html","line":42,"detail":"…","suggestion":"…"}
{"type":"summary","result":"FAIL","errors":1,"warns":0,"skips":0,"files":3,"html":1,"lock":"…","src":"…","note":null,"sections":{"raw-hex":{"group":"source","errors":1,"warns":0,"skips":0}}}
```

Rule ids are the section names, grouped in one registry (`scripts/adherence-lint.mjs:121-142`):

- `lock`: schema-sanity, caps-enforcement, mask-budget
- `source`: raw-hex, css-vars, tokens-only-spacing, type-scale, placeholders, em-dash,
  banned-fonts, contrast, transition-all, a11y, forbidden-substitutes, raw-motion,
  tabular-nums, text-wrap, radius-arithmetic, scheme-mixing, export-artifacts,
  phone-runnable, token-scales
- `microcopy`: banned-jargon, disclosure-presence, ro-diacritics, button-length,
  sentence-length, color-only-status, content-lock
- `gate-integrity`: signatures, imagery-provenance, figid-coverage, provenance,
  unreadable-values

New sections are appended at the end of their group so existing report positions never move
(`scripts/adherence-lint.mjs:124-130`). `--list-sections [--json]` prints the registry without a
lock; `--self-test` proves the registry, call sites and JSON/human parity agree
(CONTRACT.md:152).

Hardening worth noting: every lock-sourced string in a finding is stripped of control and
format characters and newline-collapsed, because a lock could otherwise forge a
`RESULT: PASS` line (`scripts/adherence-lint.mjs:154-179`). U+2028/2029/0085 are escaped in
NDJSON so any line splitter keeps one record per line.

Orchestrator one-liner per screen (`GUIDE.md:28, 54`):

```
PASS  home [B2]  lint=ok render=ok geometry=ok layout=ok diff=ok census=ok  globalPct=0.0000% (pass <= 0.5000%)
FAIL  home [B2]  lint=FAIL(1) render=-- geometry=-- diff=-- census=--
```

`--` means the gate never ran because an earlier gate blocked.
