# Derivation and G1 (PLAN step 12)

Files: `scripts/derive.mjs`, `scripts/lib/derive/{index,prompt,zod-emit,flows,copy,manifest}.mjs`.

## What it does

`cm derive --bot <dir>` runs G0, then writes `derived/` (SPEC 11.1): `system-prompt.<lang>.md` (nine fixed
headings, no figures, no facts), `tools.ts` (zod schemas for the lock tools and `facts_lookup`), `components.ts`
(the `show_<componentId>` tools with input, output and props schemas, actions and caps), `flows.json`, `policy.json`
(per state: model tools, forced tool, components, approvals; folded recognisers; refusal codes), `copy.<lang>.json`
and `MANIFEST.json`. Same lock and engine give the same bytes; files are overwritten in place.
`cm derive --bot <dir> --check` re-derives in memory and runs G1: CM-DERIVE-001 (missing, extra or differing file,
with the first differing line), CM-GROUND-002 (a digit in a prompt), CM-DERIVE-007 (a tool of the tool table whose
generated outputSchema is absent, empty or `any`). Writes `.report/g1.ndjson`.

## Inputs

A frozen lock that passes G0 (exit 2 otherwise, nothing written).

## Outputs

The derived tree; G1 findings; exit 0, 1 or 2.

## Rule ids

CM-DERIVE-001, 007, CM-GROUND-002. CM-DERIVE-004 needs `cm generate` (PLAN step 15). Readings: D-037.

## Tests

`fixtures/derive/g1.test.mjs` (byte determinism, the file set, the manifest, heading parity, outputSchema per tool,
facts out of the prompt, one edited byte with its line, extra and missing files, G0 refusal, the step 12 check, one
fixture per built G1 rule under `fixtures/derive/<rule>/`).

## M2 fixes and 1.3.0 (D-040, D-041)

- The prompt's engine guidance lines are written to `copy.<lang>.json` under `engine` and read from there; scope
  entries are listed by id only (E2-12).
- `facts_lookup` input: `topic` (public topics) and an optional `tag` enum (public tags); internal facts name nothing.
  A prop bound to `facts_lookup` `/facts` uses the generated row schema (`scripts/lib/component-schema.mjs`).
- `cm derive --check` adds CM-DERIVE-008 (no internal fact id, statement or internal-only topic in `derived/`) and names
  operating-system metadata in `derived/` as such (E2-14). Tests: `fixtures/derive/g1.m2eval.test.mjs`, fixture
  CM-DERIVE-008.

## PLAN step 24

- `guidanceFor(lang)` returns the built-in guidance (`en` since 1.8.0; `es` until then) or, for a language the engine does not ship, the `prompt`
  block of the external profile G0 registered; `engineCopy` and the facts_lookup description read it the same way.
  Placeholders are filled in one pass. No guidance for a lock language is a plain exit 2 from `cm derive` and
  `cm generate`. Test: `fixtures/derive/external-guidance.test.mjs` (a made-up language). Reading: D-047.

## Stranger evaluation fixes (2026-12-01)

- CM-DERIVE-004 uses `frameworkAllowance()` from `scripts/lib/generate.mjs` and names the cause of a difference (D-048). The derive tests copy bots with `botTreeCopy`, never the checkout's `app/` (D-049, F-033).

## Step 37 (M5 evaluation E5-19; D-067)

A lock whose hand-off brief has the AI summary on gets one more line in the prompt's hand-off section (`summary` in the
built-in guidance; an optional `prompt.summary` in an external profile).

## Component guidance (D-324)

A component with `guidance` gets its lines in the prompt's Components section, once, under its bullet: the bullet's
first line is unchanged (`show_<id>: <description> (allowed in ...)`), then an indented `Use when:` list and an
`Avoid when:` list (an empty list prints no heading). The headings are engine text (`useWhen`, `avoidWhen` in the
built-in guidance, optional in an external profile's `prompt` block; a lock with guidance in a language whose profile
lacks them is a CM-LOCK-050 finding, and a derive error naming `profiles/<lang>.json` and the keys). `copy.<lang>.json` gains `guidance { <id>: { use_when, avoid_when } }`
and `engine.useWhen` / `engine.avoidWhen` only for such a lock, so every other lock, the makerspace example included,
keeps its bytes (CM-DERIVE-004). `copy.tools.show_<id>` stays the one-line description, and `tools.ts` and
`components.ts` do not carry the lines. Test: `fixtures/lock/component-guidance.test.mjs`; mutation `derive-guidance-off`.
