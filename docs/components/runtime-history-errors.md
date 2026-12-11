# Runtime: history check and onError mapper (PLAN step 14)

Files: `runtime/template/lib/history.ts`, `runtime/template/lib/errors.ts`.

## What it does

History (SPEC 16.3 step 6): every `tool-*` part names a tool of the tool table and no part is `dynamic-tool`
(`validateUIMessages` accepts a terminal part for an unknown tool: SDK probe g4, g7); then `safeValidateUIMessages` with
the generated tools. A failure is one error chunk `history_invalid`, before any write or model call.
onError (16.3 step 7): `approval_invalid` for an approval-signature error, `history_invalid`, else `turn_error`; it logs
the error name and the code only.

## Inputs

The bot and the request history; any error.

## Outputs

A boolean; a safe engine code.

## Rule ids

CM-REPLAY-011 (pack items history-*, tamper-approval, forge-approval).

## Tests

`runtime/template/tests/rules/refusals.test.ts`, `tests/app/route.test.ts`, `fixtures/replay/adversarial.test.mjs`
(mutations that disable each make the pack fail).

## M3 fixes

A role other than user or assistant is `history_invalid` (E3-17). `{}` is a valid tool input beside the tool's schema,
because the server sends every tool part with `input: {}` (E3-02).

## Step 37 (D-067)

A client approval response no longer reaches the SDK: `handleTurn` refuses it with `approval_invalid` itself (M5-EVAL
E5-06). The mapper still turns any SDK approval error into `approval_invalid`; the pack mutation test now removes the
runtime refusal instead of the mapper.
