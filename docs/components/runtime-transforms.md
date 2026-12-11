# Runtime: stream transforms (PLAN step 14)

Files: `runtime/template/agent/transforms.ts`; engine `scripts/lib/guard.mjs`, `scripts/lib/fold.mjs`.

## What it does

In order (SPEC 16.3 step 7, 16.5): the inactive-tool code (`tool-input-error` for a tool outside the step's
activeTools becomes `tool_not_active`; the SDK's text never leaves the server), the display fold with a hold-back per
text part, then the wire guard on released sentences. It records steps and tool calls for the writer, injects a
`data-ui` part after each shown component, prefixes a refusal's line before a `voice: model` node, appends the re-ask
after an unscripted answer at an `ask` node, and holds a forced turn's text until the forced component renders,
falling back to the approved line and a server-rendered component when it never does (also on a toolChoice violation).

## Inputs

Bot, session store, the turn, pointer phrases, fallback, prefix and append.

## Outputs

A TransformStream of UI message chunks; the turn record.

## Rule ids

CM-GROUND-001, 013, 014, CM-COMMIT-010 (what the guard pre-empts); CM-REPLAY-011 (figure, link, claim,
ignored-forced).

## Tests

`runtime/template/tests/rules/guard-split.test.ts` (every two-way and three-way split of the R2 corpus equals the
whole-text guard, which matches whole-text judgement), `tests/rules/refusals.test.ts`.

## M3 fixes

Reasoning and source chunks are dropped; `tool-input-start` and `tool-input-delta` are dropped; `tool-input-available` and
`tool-input-error` carry `input: {}` (E3-02). The transcript keeps the input.

## Stranger evaluation fixes (2026-12-01)

- A turn that would show nothing (no text, component, approval request or ask line) shows `args.empty()`: `repair.fallback` and the repair ladder's first no-match line, built in `lib/handle-turn.ts`; a held `turn_error` is dropped then. The forced-turn fallback uses the same line when it has nothing else. D-053. Test: `runtime/template/tests/app/offline.test.ts` (S-03).

## 1.7.0: next-step chips (PLAN step 69; D-328)

`turnTransform` takes an optional `next()` from `lib/handle-turn.ts` (`nextChips`): on the `finish` chunk, after the
model's text and any component of its own, it enqueues the server-rendered chips (no tool call, `modelInput: {}`), or
nothing when the turn already holds options, a hand-off card or a refusal-shaped line, or an error left it with nothing
else to show. See runtime-handle-turn.md.
