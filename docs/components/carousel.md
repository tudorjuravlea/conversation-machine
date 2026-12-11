# Carousel and item ask (PLAN step 61, schema 1.6.0)

Files: `scripts/lib/component-schema.mjs` (`KIND_CONTRACTS.cover_carousel`, `ITEM_PLACEHOLDER`, calendar `itemAsk`),
`scripts/lib/cards.mjs` (`selectedRecords`, `resolveCardProps`, `itemAskText`, `itemAsks`), `scripts/lib/g0.mjs`
(CM-LOCK-004, 036, 037), `scripts/lib/g3.mjs` (`judgeCard`: CM-UI-019 to 022), `scripts/lib/derive/index.mjs` (the
optional `selected` list), `conversation-lock.schema.json` (kind `cover_carousel`, `records[].link` on a cover record),
`runtime/template/lib/components.ts` (the `asks` of an item ask), `runtime/template/lib/gesture.ts` (carousel link-outs,
item asks refused), `runtime/template/components/widgets/CoverCarousel.tsx`, `Cards.tsx` (calendar item ask),
`runtime/template/components/thread/Thread.tsx` (sends the message), `runtime/template/app/globals.css` (the
`/* carousel */` block), `references/components/cover_carousel.md`. Decision D-307.

## What it does

A `cover_carousel` shows several `cover` records as a horizontal row of cards that swipes with CSS scroll snap, with
previous and next buttons for keyboard and mouse users. The model may pass `selected`, a list of the instance's record
ids (a subset, in order); without it every record shows. Each card keeps the cover card's actions: a link-out to the
record's own `link` (a gesture, through the gesture endpoint) and an item ask.

An **item ask** is an `ask` action with `gesture: false` on a kind with item asks (`cover_carousel`, `calendar_card`).
Its `label_ref` names approved content whose text holds `{item}` exactly once in every language. For each item it
renders, the server replaces `{item}` with the item's title, literally, and gives the client the messages by item id
(`data-ui` action field `asks`; not in the transcript). The button shows the message; a tap sends it as the visitor's own
message, so it goes through the normal user turn (redaction, recognisers, the model) and the bot answers with details.
The gesture endpoint refuses an item ask (`gesture_invalid`).

## Lock shape

```json
{
  "id": "covers", "kind": "cover_carousel",
  "records": ["cover.club", "cover.cafe", "cover.lathe"],
  "description": { "en": "Shows what the club offers, one card each." },
  "props": {
    "items": { "source": "lock", "figure": false },
    "nav_labels": { "source": "lock", "figure": false },
    "lead": { "source": "model", "figure": false, "schema": { "type": "string", "maxLength": 300 } }
  },
  "allowed_states": ["free"],
  "actions": [
    { "id": "open_link", "kind": "navigate", "label_ref": "label.open", "gesture": true,
      "payload_schema": { "type": "object", "additionalProperties": false, "required": [], "properties": { "link": { "type": "string", "maxLength": 64 } } } },
    { "id": "ask_item", "kind": "ask", "label_ref": "label.ask_item", "gesture": false,
      "payload_schema": { "type": "object", "additionalProperties": false, "required": [], "properties": { "item": { "type": "string", "maxLength": 64 } } } }
  ],
  "a11y": { "label_ref": "label.carousel", "role": "region" },
  "caps": { "max_items": 12, "max_string": 300, "max_depth": 4, "max_bytes": 16384 },
  "channels": ["web"],
  "provenance": { "class": "owner", "decided": "2026-12-01", "interview_ids": ["int-01#q01"] }
}
```

with approved content `label.ask_item` ("Tell me more about {item}"), `label.previous`, `label.next`, and cover records
that may carry `"link": "<page link id>"`. The show tool's input is `{ "selected"?: [record ids], "lead": "..." }`.

## Gates

- G0 CM-LOCK-037: at most 12 records; `label.previous` and `label.next` exist; an item ask has `gesture: false` (patch
  offered) and a label with `{item}` exactly once in every language; a carousel link-out has no `link_ref` and at least
  one record with a `link`. CM-LOCK-036: a record `link` names a page link. CM-LOCK-004: it resolves.
- G3: CM-UI-019 (props equal the selected records resolved for the session; a bad, repeated or unknown `selected` id),
  CM-UI-020 (images), CM-UI-021 (link-out token), CM-UI-022 (at most 12 items, none twice).
- No new rule id. No rule judges an older lock differently: the kind and the item ask exist only from schema 1.6.0, and
  a lock that does not use them is judged as before.

## Tests

`fixtures/lock/carousel.test.mjs` (G0, 15 tests), `fixtures/ui/carousel.test.mjs` (G3 and the engine helpers, 14
tests), both on the clean base `fixtures/bases/carousel` (`fixtures/bases/carousel.build.mjs`, built from the cards
base); `runtime/template/tests/rules/carousel.test.ts` (render, asks, gesture refusals, on a copy of the makerspace
fixture bot) and `runtime/template/tests/app/widgets.test.tsx` ("1.6.0 carousel and item ask"). Mutations: seven in
`fixtures/lock/g0.mutations.mjs`, three in `fixtures/ui/g3.mutations.mjs`.

**Short button label (D-313).** An item ask may name `button_ref`, approved content without `{item}` (for example "Tell me more"). Every item's button shows it; the tap still sends the filled `label_ref` message, which is also the button's accessible name.
