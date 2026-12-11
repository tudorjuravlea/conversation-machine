# Runtime: component resolution (PLAN step 15)

Files: `runtime/template/lib/components.ts`.

## What it does

One resolver for a show tool's `execute` and a `voice: approved` node (SPEC 14.2 to 14.8): model props pass the shared
figure, link, claim and markup checks (a hit is a closed-code rejection); bound props come from the most recent
successful call of the bound tool in the same turn (a `bind.facts` filter keeps matching rows); lock props from approved
content; props validate against the generated schema and caps; one token per action. The client gets a `data-ui` part
(props, labels, tokens); the transcript gets the payload with token hashes only.

## Inputs

Bot, session store, token secret, the turn, component id, model input, show call ids.

## Outputs

`{ ok, part, payload, output }` or `{ ok: false, output: { shown: false, rejected } }`.

## Rule ids

CM-UI-002, 011, 012, 013, 014, 015, 018 (G3 checks its output).

## Tests

`runtime/template/tests/app/gesture.test.ts`; G3 on every replayed transcript.

## 1.4.0 (PLAN step 34)

Record-fed kinds take every prop but the model's `lead` from the record the model selects (input `selected`), resolved
by the engine's `cards.mjs` for the session (language, date, switches, slots); `session` props come from the engine (the
hand-off card's `brief` and `quote_options` from `brief.mjs` over the replayed transcript, a confirm card's `quote` from
its commitment's read-back slot); the model-text checks are the engine's `modelTextRejection`; a kind's own nesting depth
(`KIND_CONTRACTS`) raises the depth cap as G3 does. An action whose payload needs a typed string carries `fields`, and
the hand-off card part carries its contact input (`inputs.contact`), for the renderer only. Tests:
`tests/app/{cards,handoff-brief}.test.ts`. Decision D-064.
