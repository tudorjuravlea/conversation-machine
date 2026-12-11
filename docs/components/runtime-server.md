# Runtime: server deps, switches, offline model, bot (PLAN step 15)

Files: `runtime/template/lib/{server-deps,switches,offline-model,bot,app-bot,deps,handoff}.ts`,
`runtime/template/app/api/chat/route.ts`, `runtime/template/app/config/switches.json`.

## What it does

The route is a thin wrapper: an access check (a started session id), then `handleTurn` with the real deps: this app's
bot from `generated/`, one memory adapter seeded from `generated/seed.json`, the model named by `CM_MODEL` (unset: the
offline model, which ends every call at once, so approved and flow turns work and forced turns fall back), secrets from
`CM_APPROVAL_SECRET` and `CM_TOKEN_SECRET` (unset: random per process) and the live clock. Switch values come from the
lock defaults, `app/config/switches.json` and `CM_SWITCH_<ID>`, never from a request.

## Inputs

Environment and generated files.

## Outputs

Deps; HTTP responses.

## Rule ids

CM-REPLAY-011 (forged-switch).

## Tests

`runtime/template/tests/app/route.test.ts`.

## M3 fixes

`lib/request.ts`: both routes refuse a body over 64 KB (413) before parsing, and a malformed or unknown session id
(403); the gesture route had no id check (E3-04, E3-13).

## Stranger evaluation fixes (2026-12-01)

- `CM_RECORD_DIR` set: `serverDeps()` adds `record: recordSink(CM_RECORD_DIR)` (S-02). Unset, nothing is recorded.

## 1.8.1 (PLAN step 59; D-279 to D-282)

`/api/chat`: a streamed body cap (`lib/request.ts readCapped`), an access check that never inserts, the minted-id path
(rebuild turn 0, run the turn on a detached store, adopt it when accepted), then the limits. `/api/gesture` looks the
session up with `peek`. See `docs/components/deploy.md`.
