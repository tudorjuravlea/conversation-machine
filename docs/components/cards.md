# Cards: records and the six 1.4.0 component kinds (PLAN step 31)

Files: `scripts/lib/cards.mjs`, `scripts/lib/component-schema.mjs` (`KIND_CONTRACTS`), `scripts/lib/g0.mjs`
(CM-LOCK-036 to 038), `scripts/lib/g3.mjs` (`judgeCard`: CM-UI-019 to 023), `scripts/lib/derive/index.mjs` (the
`selected` enum and `imageHosts`), `conversation-lock.schema.json` (`records`, `links[].kind` and `alt`, the six kinds,
`components[].records`, prop source `session`), `references/components/*.md`.

## What it does

A record-fed component shows one approved record (a calendar: all it lists). The model picks the record id; the server
resolves every other prop from the record, its links and its facts for the session (`resolveCardProps`). G3 recomputes
the props and judges images, link-outs, structure and done flags. G0 checks image links, the kind contracts and record
content (figure-free text, public facts of the right value type, a person's approved consent decision).

## Tests

`fixtures/ui/cards.test.mjs` (21 tests), fixtures `fixtures/lock/CM-LOCK-036`, `-036-alt`, `-037`, `-038`,
`fixtures/ui/CM-UI-019` to `-023`, all on the clean base `fixtures/bases/cards` (`fixtures/bases/cards.build.mjs`).
Decision D-060.

## Step 37 (M5 evaluation E5-07, E5-12; D-067)

`imageHosts` keeps only plain DNS hosts (`plainImageHost`), and the template's `contentSecurityPolicy` filters again.
CM-LOCK-036 refuses a wildcard, credentials, an IP literal, a port, `localhost` or separator characters in an image
host; CM-LOCK-038 requires a person record's consent decision to have scope `records`, and refuses a board card whose
`owner_role` holds a person record's name.
