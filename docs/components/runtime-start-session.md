# Runtime: startSession (PLAN step 14)

Files: `runtime/template/lib/start-session.ts`, `runtime/template/app/page.tsx`.

## What it does

Creates the session (transition context, transcript envelope, server switches) and writes turn 0: the disclosure and
the opener joined by one space, route `canned`, state `free`, no model call (SPEC 12.5). The page's server component and
the replay runner both call it; the chat gets turn 0 as its initial message.

## Inputs

`deps`, `{ sessionId, startedAt, language?, switches }`.

## Outputs

`{ sessionId, message }`; turn 0 in the session store.

## Rule ids

CM-DISC-001.

## Tests

`runtime/template/tests/rules/session.test.ts` ("turn 0").

## 1.8.1 (PLAN step 59; M6-EVAL E6-02; D-279)

The page no longer stores the session it starts: it mints an id (`lib/session-id.ts mintSessionId`, signed with the
token secret) and runs `startSession` on a detached store to show turn 0. The chat route rebuilds the same turn 0 from
the id's start time when the first message is accepted.

## 1.7.0 (PLAN step 68; D-327)

Turn 0 is the opener, before any user turn: it opens no repeat window (the window counts user turns, and turn 0 has no
model show call).
