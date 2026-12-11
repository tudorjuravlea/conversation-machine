# Deployment protections and the Railway recipe

Files: `runtime/template/lib/limits.ts` (cost and abuse limits), `runtime/template/lib/request.ts` (the streamed body
cap), `runtime/template/lib/session-id.ts` (minted session ids, 1.8.1), `runtime/template/lib/config-check.ts` (boot-time
configuration check), `runtime/template/instrumentation.ts` (the boot log line), `runtime/template/app/api/health/route.ts`
(health check), `runtime/template/next.config.mjs` (security headers), `runtime/template/.railway/railway.ts` (build, start,
health check and restart policy for Railway, D-302), `scripts/lib/generate.mjs` `RAILWAY_IGNORE` (the app's `.railwayignore`), tests in
`runtime/template/tests/app/deploy.test.ts`.

## What it does

A generated app can be put on the public internet as a demo without a person watching it. Every protection is on by
default, configured only through environment variables, and costs no model call when it acts.

### Cost and abuse limits

All limits live in the server process's memory. A restart resets them, and two replicas count separately, so a public
demo runs one replica.

| Variable | Default | What it limits |
|---|---|---|
| `CM_RATE_PER_MIN` | 10 | Chat and gesture requests per client in a sliding 60-second window. Every request counts, malformed ones too. Past the rate, a chat request gets the limit line. Past twice the rate, it gets a bare `429` with `Retry-After`. A gesture past the rate always gets `429`. |
| `CM_SESSION_TURN_CAP` | 40 | User turns in one conversation. After that, every message gets the limit line. |
| `CM_DAILY_TURN_CAP` | 1000 | Model turns the whole app takes per UTC day, in this process. Only a turn that is about to call the model counts; a rejected, empty, too long or canned request never does. Once the cap is reached, every new turn gets the limit line until 00:00 UTC. |
| `CM_MAX_OUTPUT_TOKENS` | 800 | `maxOutputTokens` on every model call. |
| `CM_MAX_USER_CHARS` | 4000 | Length of one user message. Longer text is refused with `message_too_long`: nothing is written and the model is not called. |
| `CM_MAX_BODY_BYTES` | 65536 | Request body size of `/api/chat` and `/api/gesture`. The body is read as a stream and the read stops at the cap, with or without a `Content-Length`, so a larger body gets `413` without being held in memory. |
| `CM_MAX_SESSIONS` | 5000 | Conversations kept in memory. Past it, the least recently used one is dropped. A conversation enters the store only with its first accepted turn, so page loads and made-up session ids take no place in it. |
| `CM_CLIENT_IP_HEADER` | `x-real-ip` | The one header the app trusts for the client address: the header the platform's edge sets. No other header is read. With `x-forwarded-for`, the rightmost entry is used (the one the proxy appended). When the header is missing, every such request shares one key. |

A value that is not a positive integer keeps the default. A typo can't switch a limit off, and there is no "off" value.

- **The client key.** The client address is hashed with HMAC-SHA256 under a random salt made fresh in each process. The
  hash is truncated, and only that is kept. The address itself is never stored or logged, and a hash can't be compared
  across restarts. The rate window tracks at most 10 000 clients at once; past that, the oldest entries are dropped.
- **Sessions.** The page stores nothing. It mints a session id signed with `CM_TOKEN_SECRET` (it carries its start time
  and is valid for a day) and shows turn 0. The chat route only looks ids up and never creates a store for an unknown
  id. The first message of a minted id rebuilds turn 0, and the conversation enters the store only when that message is
  accepted as a turn, after the rate limit and the request checks. A made-up id gets `403` and stores nothing.
- **The limit line.** A limited chat request gets the lock's approved line `limit.reached` as a canned turn. Nothing is
  written to the transcript and no model is called. If the lock has no `limit.reached`, the request gets the error code
  instead (`rate_limited`, `session_cap` or `daily_cap`), and the conversation view shows its own limit label ("You have
  reached the limit for now. Please try again later.") with no retry button; a bare `429` shows the same label. To give
  people an approved sentence in their language, add `limit.reached` to the lock: kind `fallback`, placement
  `on_demand`, one text for each language. The makerspace example has one.
- **One line per cause (D-309).** A lock may add `limit.rate`, `limit.session`, `limit.daily` and `limit.model` (kind
  `fallback`, placement `on_demand`); each cause without its own line uses `limit.reached`.
- **The provider's refusal.** When the model provider refuses a call for credit, a spend cap or rate (HTTP 402, 412 or 429, also after
  the SDK's retries), the stream's error code is `model_limit` and the conversation view shows the lock's
  `limit.reached` line (in the bot's default language) instead of the generic error with its retry button (D-301).
- **The log.** It gets `turn-limited` or `gesture-limited` with the code. It never gets the client key, the address or
  the message.

- **No hand-off form without a channel (D-303).** When the lock's escalation channels name environment variables and
  none of them is configured, the model is not offered the hand-off card at all, so no visitor fills a form that cannot
  be sent. Set the Slack webhook or the e-mail provider settings to bring it back.
- **Per-answer ratings (D-317).** A lock with `ratings` shows a thumbs up and down under each answer only when
  `CM_RATINGS_GITHUB_REPO` and `CM_RATINGS_GITHUB_TOKEN` (or `CM_RATINGS_SLACK_WEBHOOK_URL`) are set. `/api/rating`
  shares the gesture rate and has its own cap (`CM_RATINGS_PER_SESSION_MIN`, default 3; `CM_RATINGS_DAILY_CAP`, default
  50). A half-set channel is logged at boot as `ratings-invalid` (names only) and stays off. See
  [ratings.md](ratings.md).

### Boot-time configuration check

In production (`NODE_ENV=production`, which `next start` sets) these settings are required:

- `CM_TOKEN_SECRET` and `CM_APPROVAL_SECRET`, each at least 32 characters.
- `CM_MODEL`: an AI SDK model id, or `offline` for the offline model, which shows approved lines only and calls no
  provider.
- `AI_GATEWAY_API_KEY`, unless `CM_MODEL` is `offline`.
- Or, instead of the AI Gateway, any OpenAI-compatible endpoint (a router or a provider that speaks the chat completions
  protocol): `CM_MODEL_BASE_URL` (https only, for example `https://<router>/v1`) and `CM_MODEL_API_KEY` replace
  `AI_GATEWAY_API_KEY`, and `CM_MODEL` is the model id that endpoint expects. The app sends it the bot's tools, so pick a
  model the endpoint serves with tool calling (D-301).

If any of them is missing or too short, the app fails closed:

- The start-up log has one line, `{"cm":{"event":"config-invalid","name":"<names>"}}`. It gives names only, never
  values.
- The page says the assistant is not available and starts no session.
- `/api/chat` and `/api/gesture` answer `503`.
- `/api/health` answers `503`, so a platform health check never makes that deployment the live one.

Outside production nothing is required. Unset secrets are random for each process, and an unset `CM_MODEL` means the
offline model.

`CM_RECORD_DIR` (live transcripts) is ignored in production unless `CM_RECORD_IN_PRODUCTION=1` is also set, so a public
demo keeps no transcripts by default. The boot log says `record-off` when it ignores the setting.

### Health endpoint

`GET /api/health` returns `{ ok, lockHash, version, engine }` with `Cache-Control: no-store`. The status is `200`, or
`503` when the configuration check failed. The body never holds a setting, a secret or the name of a missing one.

### Security headers

Every response carries these headers:

- `Content-Security-Policy`: images from this app and from the lock's image hosts only. Scripts, styles, fonts and
  connections from this app only, so no third-party script can load. Next.js needs `'unsafe-inline'` for its own
  inline bootstrap, and `next dev` also needs `'unsafe-eval'`. The policy also sets `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'` and `frame-ancestors 'none'`.
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy`: no camera, microphone, geolocation, payment or USB.

`frame-ancestors` stays `'none'`, not `'self'`: the chat is never framed, not even by its own origin.

## The Railway recipe

`cm generate` writes everything a Railway service needs into `<bot>/app/`:

- `.railway/railway.ts`: Railway's infrastructure-as-code file (it replaces `railway.json`, which Railway stops reading
  on 2027-01-01; D-302). Build `npm ci && npm run build`, start `npm run start`, health check `/api/health` (timeout
  120 s), restart on failure up to 3 times, variables unmanaged. Railway never reads it during a deploy: `railway config
  apply` writes it to the service once, and again after each change. The service's name comes from `CM_RAILWAY_SERVICE`
  at apply time (required: without it the file refuses to evaluate) and the project from the folder's link, so the file is the same for every bot. It needs
  the `railway` SDK, a pinned dev dependency, and Railway CLI 5.42.1 or newer. The region and replicas are not in it:
  keep one replica (the limits are per process) and choose the region with `railway scale`.
- `.railwayignore`: `node_modules`, `.next`, `.report`, `.env*`, `*.tsbuildinfo` and `.DS_Store`. The app's
  `.gitignore` lists the same, and `railway up` honours both.
- `package.json` with `engines.node` `>=24 <25`, so the builder picks Node 24, and `package-lock.json`.
- `next start`, which listens on `$PORT`.

The app folder is self-contained. Nothing in it points outside the folder except a local `node_modules` link, and
`railway up` doesn't upload that.

Deploy from a copy of the app outside any git repository. The CLI archives the project directory and honours the
`.gitignore` files it finds there, so run it from the copy with `--path-as-root`:

```
rsync -a --exclude node_modules --exclude .next --exclude .report --exclude '.railway/.cac-*' <bot>/app/ <staging>/
cd <staging>
railway init --name <project>          # or: railway link --project <project>
railway add --service <service>
npm ci                                 # the railway SDK, for the next two commands
CM_RAILWAY_SERVICE=<service> railway config plan    # read-only: what apply would change
CM_RAILWAY_SERVICE=<service> railway config apply --yes
railway scale --service <service> <region>=1        # optional: the region (eu-west, us-east, us-west, southeast-asia)
#   then set every other region the output lists to 0 (a first deploy can show a placement such as `sfo`), until it
#   says `1 replica configured`: the limits are counted per process
railway variable set --service <service> CM_MODEL=<model id> NEXT_TELEMETRY_DISABLED=1
railway variable set --service <service> --stdin CM_TOKEN_SECRET        # paste the value, then Ctrl-D
railway variable set --service <service> --stdin CM_APPROVAL_SECRET
railway variable set --service <service> --stdin AI_GATEWAY_API_KEY
#   or, for an OpenAI-compatible endpoint: CM_MODEL_BASE_URL=https://<router>/v1 and --stdin CM_MODEL_API_KEY
railway up . --path-as-root --service <service> --detach
railway domain --service <service>     # a generated *.up.railway.app domain, or: railway domain <custom domain>
curl -s https://<domain>/api/health    # {"ok":true,"lockHash":"<the lock hash>",...}
```

A service that was deployed with `railway.json` keeps reading it until it is switched over: run `railway config apply`
as above, then `railway config migrate cutover` (reversible with `railway config migrate undo`; it keeps its snapshot in
`.railway/.cac-migration.json`, which the rsync above leaves in place), then deploy again.

- **Check the client header on staging.** Railway's edge is expected to set `X-Real-IP` to the client address and to
  replace a value the client sent; this build cannot prove that offline, so check it once per deployment target. With
  the default `CM_RATE_PER_MIN=10`, open the page once to get a session id (the `sessionId` in the page source), then
  send 25 chat requests on it, each with a different made-up `X-Real-IP`:

  ```
  for i in $(seq 1 25); do
    curl -s -o /dev/null -w '%{http_code}\n' -H 'content-type: application/json' -H "X-Real-IP: 10.0.0.$i" \
      --data "{\"sessionId\":\"<id>\",\"messages\":\"x\"}" https://<domain>/api/chat
  done | sort | uniq -c
  ```

  Some `429` lines (after the first 20) mean the made-up header was ignored, so the key is the edge's. Only `200` lines
  mean the edge passes the header through: set `CM_CLIENT_IP_HEADER` to a header the edge does overwrite (for example
  `x-forwarded-for`, whose rightmost entry the edge appends) and run the check again. Do not open the demo until it
  shows `429`.
- **Rollback.** Use the previous deployment's "Rollback" in the Railway dashboard, or run `railway up` again from the
  staging copy of the earlier app.
- **Take it down.** `railway down --service <service>` removes the latest deployment, and `railway service delete`
  removes the service.
- **Secrets.** Set them with `--stdin`, so they never appear in shell history or the process list.

### Building it locally first

`next build` does not run in an app whose `node_modules` is a link out of the folder (F-088). To prove a production
build offline, copy the app to a staging folder, copy `runtime/template/node_modules` into it (the same
`package-lock.json`, so nothing is installed), then `npm run build` and `npm start` with `NODE_ENV=production`,
`CM_MODEL=offline` and test secrets. `CM_MODEL=offline` shows approved lines only and answers most questions with the
fallback line: it checks the deployment, it is not a demo of the bot.

## What it does not do

- It doesn't share limits across replicas or restarts, and it has no persistent store. A demo that needs exact daily
  budgets uses the model provider's spending cap as well.
- It can't tell whether the platform's edge overwrites `CM_CLIENT_IP_HEADER`. If the edge passes a client's own value
  through, every client chooses its own key and the per-client rate limit does nothing: each made-up value is a fresh
  budget. The session and daily caps, the body cap and the provider's spending cap still hold. Check it on staging
  (below) before a public demo. Only when the header is missing altogether do all clients share one key, which limits
  more, never less.
- It doesn't translate the unavailable page or the view's error label. They are runtime text, not lock content.
- It doesn't deploy. The recipe is for a person to run.
