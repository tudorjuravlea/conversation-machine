# Hand-off delivery with fallback (SPEC 1.5.0, 16.10)

Files: `runtime/template/lib/delivery.ts` (`deliverHandoff`, `handoffMessage`), `runtime/template/lib/gesture.ts` (the
send path), `scripts/lib/policy.mjs` (`channelChain`), `scripts/lib/g0.mjs` (CM-LOCK-041),
`runtime/template/tests/replay/runner.ts` (the offline fake), the lock schema (`channels[].env`, `fallback`, kind
`slack_webhook`).

## What it does

A sent hand-off goes to the trigger's channel, then to each `fallback` in turn, until one delivers. A channel with no
`env`, or whose variable is unset, is skipped; one that throws or answers outside 2xx is skipped. The `handoff`
event's `channel` names the channel that delivered. If the chain sends live and nothing delivers, the commit is an
`error` and the person sees the failure line. A chain with no `env` anywhere is left to the DataAdapter (1.4.0).

| Kind | Secret in `env` | Request |
|---|---|---|
| `slack_webhook` | the incoming-webhook URL (https) | POST `{"text": ...}` as JSON |
| `email` | the e-mail provider's API key | POST `{"from","to","subject","text"}` as JSON to `CM_EMAIL_API_URL` with `Authorization: Bearer <key>`; sender `CM_EMAIL_FROM` |

The e-mail request is the shape of common transactional e-mail HTTP APIs. A provider with another shape needs a
change to `emailRequest()` only. Secrets never enter the lock: CM-LOCK-041 refuses an address that holds a webhook
URL or a credential, and a `slack_webhook` channel without `env`.

Example (the makerspace keeps a single e-mail channel; this is the shape, not its lock):

```json
"channels": [
  { "id": "team_chat", "kind": "slack_webhook", "address": "#desk-handoffs", "env": "CM_SLACK_WEBHOOK_URL",
    "fallback": "desk", "status": "confirmed", "provenance": { "class": "owner", "decided": "2026-12-01" } },
  { "id": "desk", "kind": "email", "address": "desk@example.org", "env": "CM_EMAIL_API_KEY",
    "status": "confirmed", "provenance": { "class": "owner", "decided": "2026-12-01" } }
]
```

## Creating a Slack incoming webhook

1. Open the Slack app settings page for developers (api.slack.com, "Your apps") while signed in to the workspace,
   and create a new app "from scratch" in that workspace.
2. Under **Incoming Webhooks**, switch them on, then **Add New Webhook to Workspace** and pick the channel the
   hand-offs should land in. Slack shows a URL that starts with `https://hooks.slack.com/services/`.
3. Treat that URL as a password: anyone who has it can post to the channel. Put it in the server environment under
   the name the channel's `env` gives (for example `CM_SLACK_WEBHOOK_URL` in the host's settings, or in an
   untracked `.env.local` for a local run). Never paste it into the lock or a repository.
4. If the workspace lets only admins install apps, an admin has to approve the app first. Workspaces on a free plan
   can use incoming webhooks within the plan's limit on installed apps. Until the URL is set, the channel counts as
   unconfigured and the next channel in the chain (for example e-mail) delivers.
5. To stop delivery to Slack, remove the variable or revoke the webhook in the app settings; the fallback takes over.

## Tests

`runtime/template/tests/rules/owner-answers.test.ts` (delivered by the first channel, fallback on unconfigured and
on failure, the failure line when none delivers, the request bodies, nothing live with no `env`, every run judged by
G2 and G3), `fixtures/lib/owner-answers.test.mjs` (CM-LOCK-041, `channelChain`), fixture
`fixtures/lock/CM-LOCK-041`. Decision D-069, errata E-032.
