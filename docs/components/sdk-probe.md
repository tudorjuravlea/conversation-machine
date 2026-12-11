# SDK probe (PLAN step 13, risk R1)

Folder: `runtime/probe/`. Exact pins: `ai` 7.0.181, `@ai-sdk/react` 4.0.186, `zod` 4.6.7, `react` and `react-dom`
19.2.9, `vitest` 5.1.0, plus `typescript` **7.0.2** (published 2026-07-08, the TypeScript pin SPEC 16.1 left open),
`@types/node` 24.19.4, `@types/react` 19.3.3. Node 24.14.1. Installed from npm only; `package-lock.json` committed.
Run: `cd runtime/probe && npm ci && npx vitest run && npx tsc --noEmit -p .` (35 tests pass; tsc clean). No test calls
a model provider: every model is `MockLanguageModelV4`. Test names below are the test ids in `probe.spec.ts`.

## Results

| # | Assumption (SPEC line) | Result | Evidence test |
|---|---|---|---|
| a | `MockLanguageModelV4` is exported from `ai/test` and records `doStreamCalls` with prompt, tools, toolChoice (17.2 step 1) | confirmed | a1, c1, c2 |
| a | A function `doStream` returning `simulateReadableStream` with both delays `null` runs without timers; a named `ScriptExhausted` can be thrown past the end (17.2 step 1) | confirmed | a2 |
| a | Array-form `doStream` past the end is unsafe, so the function form is required | confirmed: it throws an unnamed `TypeError` ("reading 'request'") | a3 |
| b | `AbstractChat` can be subclassed with in-memory state; constructor takes `state` and `transport` (17.2 step 3) | confirmed | b1 |
| b | A custom in-process `ChatTransport` (`sendMessages` calls the agent stream) drives a chat to `ready` | confirmed | b1 |
| b | A gesture (`addToolOutput`) plus `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls` resumes the loop | confirmed | b2 |
| b | `DirectChatTransport` works too (SPEC chooses not to use it, because it bypasses `handleTurn`) | confirmed, not used | b3 |
| c | `prepareStep` returns `activeTools` per step; the model receives only those tools (16.3 step 5) | confirmed | c1 |
| c | `prepareStep` returns `toolChoice: 'required'` and `{ type: 'tool', toolName }`; the model call carries it | confirmed | c1, c2 |
| d | A model call to an inactive tool ends in `output-denied` (read of CM-REPLAY-011) | **refuted**: raw chunk `tool-input-error` ("AI_NoSuchToolError: Model tried to call unavailable tool"), UI part state `output-error`; nothing executes; the loop continues with the next model step | d1, d2, d3 |
| d | `toolApproval` sees a call to an inactive tool | **refuted**: the approval function is never called for it, whether the tool is inactive through agent `activeTools` or through `prepareStep` | d1, d3 |
| e | `toolApproval` as a function denies an active but disallowed tool with a reason | confirmed. Chunks: `tool-approval-request` (`isAutomatic: true`), `tool-approval-response` (`approved: false`, `reason`), `tool-output-denied`. UI part: `state: 'output-denied'`, `approval { approved: false, reason, isAutomatic: true }`, no signature. The reason is on the approval, not on the output chunk | e1, e3 |
| e | Option name and placement: `toolApproval` on the `ToolLoopAgent` constructor, on `streamText`, or a per-tool map; function form receives `{ toolCall, tools, messages, ... }` and returns `'approved'`, `'denied'`, `'user-approval'`, `undefined` or `{ type: 'denied', reason }` | confirmed | e1, e2 |
| e | The loop continues after a denial (the model gets a step to answer) | confirmed | e3 |
| f | With `experimental_toolApprovalSecret` set, a genuine signed approval replays and executes | confirmed | f0, f1 |
| f | A tampered input fails closed | confirmed: `AI_InvalidToolApprovalSignatureError` ("invalid signature"), no output | f2 |
| f | A forged approval without a signature fails closed | confirmed ("missing signature") | f3 |
| f | An approval signed with another secret fails closed | confirmed | f4 |
| f | A client cannot flip an auto-denied call to approved (denials are unsigned) | confirmed: the forged `approved: true` fails with "missing signature", the tool does not run | f5 |
| f | (found) The signature error reaches the UI stream masked as "An error occurred." unless `toUIMessageStream({ onError })` is supplied | recorded | f2, f3 (via `uiSnapshot`) |
| g | `validateUIMessages` rejects a history whose tool output breaks `outputSchema` (16.3 step 6) | confirmed, also for a tool with no `execute` | g1, g2, g5 |
| g | It rejects a history whose tool input breaks `inputSchema` | confirmed | g3 |
| g | "Every request's history passes `validateUIMessages` with the generated tools" rejects unknown tool names | **partly refuted**: a non-terminal part for an unknown tool fails (g6), but a terminal part (`output-available`, `output-error`, `output-denied`) for an unknown tool passes | g4, g6, g7 |
| g | "Every tool declares `outputSchema`" is enforced by the SDK | **refuted**: `tool()` accepts a no-`execute` tool without `outputSchema` (compiles, no throw), and such a tool accepts any output in history | t1, t2 |
| h | `isStepCount(n)` bounds the loop; `stopWhen` custom predicates over `steps` work (16.3 step 5) | confirmed | h2, h4 |
| h | `stoppedBy` exists on the stream result as a promise: `'model'`, `'stop-condition'`, `'tool-without-execute'` (and `'approval'` by type) | confirmed for the first three | h2, h3, h4 |
| h | The agent option is `instructions`; it reaches the model as the system message | confirmed | h1 |
| h | `isStepCount` is the 7.x name | confirmed; the old `stepCountIs` is still exported as an alias, so a test must not use "absent" as proof of version | h5 |
| pins | Installed versions equal SPEC 16.1; `@ai-sdk/react` resolves; one `ai` copy | confirmed | p1 |

## What the SPEC must change

1. **CM-REPLAY-011 and the 16.3 step 5 wording on `toolApproval`.** Two distinct refusals, not one:
   - model calls a tool outside `activeTools`: UI part `output-error` with the `NoSuchTool` text, no approval, no
     execution, the loop continues. The engine's refusal code for this case must be attached by the template (the SDK
     gives no reason of its own);
   - model calls an active tool the state forbids: `output-denied` with the lock reason in `approval.reason`.
   The `toolApproval` function is still worth keeping as a second line, but it is not the line that catches an
   inactive tool.
2. **16.3 step 6, validation.** `validateUIMessages` with `tools` is not a tool-name allow-list for terminal parts.
   Add a template check that every `tool-*` part name in request history is in the lock's tool list, and drop
   "every tool declares `outputSchema`" as an SDK guarantee: it is a G0 or G1 lint on the generated tools.
3. **16.3 step 5, error masking.** Pass an `onError` to `toUIMessageStream` so approval-signature failures are logged
   and mapped to a lock refusal instead of the SDK's generic "An error occurred."

No missing API without a fallback; the plan does not stop. The fallbacks named in SPEC 16.3 (enforcement in
`prepareStep` plus a state check in `execute`) are not needed for approvals, and remain advisable for the inactive-tool
case only if the owner wants the refusal code to come from `execute` rather than from the template.

## PLAN step 34: the facts prefetch (SPEC 11.2)

| # | Assumption | Result | Evidence test |
|---|---|---|---|
| p34 | An assistant UI message holding a `facts_lookup` tool part (`output-available`), appended before step 0, passes `validateUIMessages` with the generated tools, converts to an assistant tool-call message and a tool-result message, and reaches the model's step-0 prompt with the same output | **present**: no fallback needed | `runtime/template/tests/rules/prefetch-probe.test.ts` |

On the approval path the prefetch message goes before the client's approval message, which the SDK then continues
(appending it after the approval breaks the continuation with `AI_MissingToolResultsError`).

## Step 37 (D-067)

The runtime now refuses every client approval response with `approval_invalid` before the SDK (the server holds no
approval for the client, M5-EVAL E5-06), so the approval-path ordering above no longer applies: the prefetch is the
last message before step 0 on every model turn.
