# Lock schema and shape checks (PLAN step 4)

Files: `conversation-lock.schema.json`, `scripts/lib/schema-lite.mjs`, `scripts/lib/lock-validate.mjs`.

## What it does

The JSON Schema 2020-12 of SPEC 6 (`additionalProperties: false` everywhere). `validateLock` runs it with ajv in strict mode, then the term-shape check, the SchemaLite meta-check on every tool, prop and payload schema, and the language coverage of every LangText, LangList, style and address form.

## Inputs

A parsed lock.

## Outputs

[{ rule, pointer, message }], stopping at the first failing layer.

## Rule ids

CM-LOCK-001, CM-LOCK-006, CM-LOCK-011 (alias CM-REPAIR-003)

## Tests

`fixtures/lock/schema.test.mjs` (18 one-change variants)

## Schema 1.1.0 (SPEC 1.3.0)

Additive only: `meta.language_policy`, `profiles_path`, `profiles`; `provenance.spans`; `facts[].resolution`,
`visibility`, `tags`, `when`, `variant_group`; `handler.switch_cases`; `slots[].listen`; `triggers[].cases`;
`payload.context`; `bind.facts` and an optional `schema` on a `facts_lookup` `/facts` prop; `privacy.redact_shapes`;
`affects.kind` `trigger` and `fact`. A 1.0.0 lock still validates (`fixtures/lib/r3fold.test.mjs`).

## Schema 1.4.0 (SPEC 1.6.0)

Additive only: `sources[].html { locator, sha256 }`, the HTML snapshot a web page's text was converted from
(SPEC 30.1; D-075). CM-LOCK-003 hashes it and CM-LOCK-044 converts it again. Older locks still validate.

## Schema 1.7.0, component guidance (D-324)

Additive only: `components[].guidance { use_when, avoid_when }`, each a per-language list (`$defs/guidanceList`: at most
3 lines, each 1 to 160 characters; both lists required when `guidance` is present). Both lists are in
`LANGLIST_PATHS`, so a missing language is CM-LOCK-006; CM-LOCK-050 judges the wording. Older locks still validate.

## 1.7.0: `components[].repeat` (PLAN step 68; D-327)

Optional, one of two forms: `{ not_within_turns: 1..20 }` or `{ once_per: "session" }` (a `oneOf` of two closed objects:
no empty object, no 0 or 21, no non-integer, no unknown value, no both). No G0 rule: the schema is the whole check, and
a window on a component the model can never show is harmless. The runtime denies a show inside the window with
`tool_recently_shown` and G3 judges it (CM-UI-024). Test: `fixtures/ui/repeat.test.mjs` ("the lock schema takes exactly").

## 1.7.0: `ratings.reasons` (PLAN step 67; D-326)

Optional inside `ratings`: one to five `{ id, label_ref }`, ids matching `^[a-z][a-z0-9_]{0,31}$`. Unique ids are
CM-LOCK-009's, a dangling `label_ref` CM-LOCK-004's, the label's kind, figures and sharing CM-LOCK-048's.

## 1.7.0: `intents[].next` (PLAN step 69; D-328)

Optional: the id of an `option_chips` component the server appends after the intent's answer or content turn. The
schema takes an id; CM-LOCK-051 judges what it names (a dangling id is that rule's, not CM-LOCK-004's).
