# Generate (PLAN step 15)

Files: `scripts/generate.mjs`, `scripts/lib/generate.mjs`, `scripts/derive.mjs` (CM-DERIVE-004).

## What it does

`cm generate` writes `<bot>/app/`: the template minus its own tests, the re-derived files under `generated/`, byte
copies of the engine modules (the import closure of the runtime's entries) and profiles under `generated/engine/`,
`generated/bundle.json` (the runtime lock without sources, interviews, decisions, provenance, `meta.lineage` or internal facts; copy and
prompts per language; external profiles), `generated/seed.json`, and `generated/app-manifest.json` (every file's sha256
and the template lockfile's; its own sha256 is the transcripts' `app.manifestHash`). Files are written in place;
`node_modules/` and `.next/` are kept. `cm derive --check` regenerates in memory and compares (CM-DERIVE-004), and
extends CM-DERIVE-008 to `app/generated/`. Generated apps are not committed (`examples/*/app/` is ignored).

## Inputs

A bot folder whose lock passes G0.

## Outputs

`app/`; exit 0 or 2.

## Rule ids

CM-DERIVE-004, CM-DERIVE-007, CM-DERIVE-008.

## Tests

`fixtures/generate/generate.test.mjs`, `fixtures/generate/f035.test.mjs`, `fixtures/derive/g1-app.test.mjs`, `fixtures/derive/g1.test.mjs`.

## Stranger evaluation fixes (2026-12-01)

- `FRAMEWORK_FILES` / `frameworkAllowance()`: the explicit allow-list of files CM-DERIVE-004 does not judge (`next-env.d.ts` content, Next's managed `AGENTS.md`, `.env.local` and two variants); `cm generate` keeps them; the template sets `agentRules: false` and `license: Apache-2.0`. CM-DERIVE-004 messages name the cause (inputs changed since `cm generate`, or a hand edit) and say to re-run it. `cm generate` prints how to run the app. D-048, E-021. Tests: `fixtures/derive/g1-app.test.mjs` (S-01, S-10, S-11).

## F-035 fix (PLAN step 25, SPEC 1.4.0)

`runtimeLock()` drops `meta.lineage`: freeze records changed ids there, an internal fact's id included, and the bundle
copied it, so CM-DERIVE-008 failed a correct bot. The rule stays strict. Test: `fixtures/generate/f035.test.mjs`.

## 1.4.0 (PLAN step 34)

`ENGINE_ENTRIES` adds `cards`, `brief`, `replay` and `component-schema`, so the app computes card props, the hand-off
brief and each kind's own depth with the engine's one copy.

## Theme letters (PLAN step 64; D-323)

`loadTheme` (here) refuses, as a setup error, a `theme.css` that changes letters or adds words: a `text-transform`
other than `none`, a `content` other than `none`, `normal` or an empty string, a quoted string outside a font name,
and the letter-changing values listed in theme.md, which documents the check and blind spot 22.
