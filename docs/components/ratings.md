# Per-answer ratings (PLAN step 63, lock schema 1.7.0)

Files: `runtime/template/lib/ratings.ts` (labels, the rated turn, the issue, delivery, the rating cap, `handleRating`),
`runtime/template/app/api/rating/route.ts` (`POST /api/rating`), `runtime/template/components/thread/Rating.tsx` (the
thumbs and the comment box), `runtime/template/components/thread/Thread.tsx` and `runtime/template/app/page.tsx` (where
they show), `runtime/template/lib/config-check.ts` (`ratingsChannel`, `ratingsProblems`),
`runtime/template/instrumentation.ts` (the boot log line), `runtime/template/lib/server-deps.ts` (the cap from the
environment), `scripts/lib/g0.mjs` (CM-LOCK-004 references, CM-LOCK-048), `conversation-lock.schema.json` (`ratings`).
Decision D-317 (thumbs-down reasons: D-326); SPEC 6.4.29 and 16.12.

## What it does

A demo bot shown to testers can ask them to rate each answer. Under every assistant message except the welcome (turn 0)
there are two small icon buttons, a thumbs up and a thumbs down. They have no visible text; their accessible names are
the lock's labels. A tap opens a small box under that message: a comment field (its placeholder is also its accessible
name), one helper line, and two buttons, send and cancel. Sending an empty comment is allowed. Once sent, both thumbs are
disabled and a short thanks is announced. If the send fails, the lock's failure line shows and the box stays, so the
tester can try again. Each assistant message takes one rating per conversation.

The rating goes to the owner as a GitHub issue (or, as the alternative, a Slack message). It is never written to the
transcript.

Ratings are opt-in twice. The lock must have a `ratings` block, and the server must have a delivery channel configured.
Without both, the page shows no thumbs (as for the hand-off form, D-303: a visitor is never offered a form that cannot
be sent). A lock without `ratings` runs and is judged exactly as before, and its generated `bundle.json` and prompts are
unchanged.

## Lock shape

```json
"ratings": {
  "up_ref": "rating.up",
  "down_ref": "rating.down",
  "placeholder_ref": "rating.placeholder",
  "helper_ref": "rating.helper",
  "send_ref": "rating.send",
  "cancel_ref": "rating.cancel",
  "thanks_ref": "rating.thanks",
  "failure_ref": "rating.failure",
  "provenance": { "class": "owner", "decided": "2026-12-02", "interview_ids": ["int-01#q30"] }
}
```

Each `*_ref` names approved content of kind `label` (placement `on_demand`), with a text in every language. The keys are
the owner's to choose. English example texts:

| Ref | Example |
|---|---|
| `up_ref` | Good answer |
| `down_ref` | Poor answer |
| `placeholder_ref` | What did not work, or what would you change? |
| `helper_ref` | Sign your comment at the end. |
| `send_ref` | Send |
| `cancel_ref` | Cancel |
| `thanks_ref` | Thank you, sent. |
| `failure_ref` | That did not send. Please try again later. |

Optional: `"reasons": [{ "id": "wrong", "label_ref": "rating.reason.wrong" }, ...]`, a closed list of one to five
thumbs-down reasons (D-326). Each `id` matches `^[a-z][a-z0-9_]{0,31}$` and is unique in the list; each `label_ref`
names approved content of kind `label` in the same way as the eight references above. English examples: "Wrong
answer", "Hard to follow", "Not what I asked". The block is still valid without `reasons`; a lock without them
behaves, and generates, exactly as before.

A Romanian example, in the owner's wording: `up_ref` "Răspuns bun", `down_ref` "Răspuns slab", `placeholder_ref`
"Ce n-a mers sau ce ai schimba?", `helper_ref` "Semnează-te la final.", `thanks_ref` "Mulțumim, am trimis."

## Gates

- CM-LOCK-001: the block has exactly the eight references, `provenance` and, optionally, `reasons` (one to five items,
  each `{ id, label_ref }`, ids in the pattern above).
- CM-LOCK-004: every reference, and every reason's `label_ref`, resolves in approved content. A reason whose label is
  missing from approved content is this rule's finding (a reference that resolves nowhere), at `/ratings/reasons/<i>/label_ref`.
- CM-LOCK-009: reason ids are unique.
- CM-LOCK-006: every text exists in every language (as for all approved content).
- CM-LOCK-010: every text is unchanged by its language's display fold (as for all approved content).
- CM-LOCK-048: every reference, and every reason's `label_ref`, names content of kind `label` with no figure in any
  language. The rule was extended, not given a sibling (D-326): a reason chip is a rating label in every respect that rule
  judges. It also refuses a reason whose `label_ref` is one of the eight rating references or another reason's (two lines that
  read the same), at `/ratings/reasons/<i>/label_ref`, and (D-332) a reason under a key of its own whose text reads the same as
  another rating line's in some language after the match fold with the lock's display folds (fixture
  `CM-LOCK-048-reason-text`). A figure on a feedback
  button has no source to stand on, so it is refused even when a source holds it. The same rule judges
  the optional `label.superseded` line (D-325, `runtime-ui.md`): kind `label`, no figure.

## Reasons after a thumbs-down (D-326)

With `reasons`, a thumbs-down (and only a thumbs-down) shows the reasons as toggle chips, in a `role="group"` named by the down thumb's label (`aria-labelledby`; no new lock field), above the comment field. Opening the box after a thumbs-down moves focus to the first chip (to the comment field when the lock has no reasons). The chips: several
may be on, each is a button with `aria-pressed`, and tapping again turns it off. A thumbs-up shows none, and switching
from down to up clears them. The page passes the labels in each language (`RatingLabels.reasons`, `[{ id, label }]`, in
lock order) the way it passes the other labels; the reasons are not in the generated prompt or the derived files, and no
model ever sees them or the chosen ids. The send body is built by the pure `ratingBody` (`Rating.tsx`): `reasons: ["wrong", ...]` only after a thumbs-down with at least one chip on. The one request is `sendRating` (`Rating.tsx`, D-332): it posts that body as JSON to `/api/rating` and reports success only for a 2xx answer.

The server (`cleanReasons` in `lib/ratings.ts`) accepts `reasons` as an array of strings: it answers `400
reasons_invalid` (same `{ ok: false, code }` shape as the other refusals; nothing is stored or sent) for any id that is
not in the lock, for a value that is not an array of strings, and for reasons on a thumbs-up. A lock with no `reasons`
therefore refuses every id. Valid ids are de-duplicated and kept in the lock's order (so never more than the lock's count).
The issue body gains a `### Reasons` section between the answer and the comment, one line per id with its label in the
bot's default language (`- \`wrong\`: \`Wrong answer\``, the label in a code span, any backtick in it replaced by an apostrophe, so a label cannot ping or link); with no reasons there is no section. **No GitHub label is added**: the
labels stay the closed set `feedback` / `thumbs-up` / `thumbs-down` the owner created once (a label per reason id would
make the owner's setup depend on the lock and GitHub drops labels a token may not create); the owner searches the
issue body for the id instead. The log record `rating-sent` carries the ids as `reasons` (never a label or the comment);
a refusal logs the code only. `cm analyse` reads neither rating issues nor logs, so it counts nothing and is left
unchanged; the owner counts reasons in the repository.

## The request

`POST /api/rating` with `{ sessionId, messageId, rating: "up" | "down", comment?: string, reasons?: string[] }`. Checks, in order:

| Check | Answer |
|---|---|
| The configuration check failed | `503 unavailable` |
| The lock has no `ratings`, or no channel is configured | `404 ratings_off` |
| The body is over 16 KiB (or the deployment's smaller cap), or not JSON | `413` or `400` |
| The session is not one this server started (a lookup that never inserts) | `403 unknown_session` |
| The client is over the rate it shares with gestures (`CM_RATE_PER_MIN`) | `429` with `Retry-After` |
| `rating` is not `up` or `down`; the comment is not text or over 1000 characters; a reason is unknown or on a thumbs-up | `400 rating_invalid`, `400 comment_invalid`, `400 reasons_invalid` |
| `messageId` is not an assistant turn of this session's transcript, or is turn 0 | `404 unknown_message` |
| The message was rated already | `409 already_rated` |
| The rating cap: `CM_RATINGS_PER_SESSION_MIN` (default 3) per conversation per minute, `CM_RATINGS_DAILY_CAP` (default 50) for the app per UTC day | `429 rating_limited`, `429 rating_daily_cap` |
| The channel did not take it (an exception or a status outside 2xx) | `502 delivery_failed` |
| Sent | `200 { ok: true }` |

A refusal stores nothing. The rating cap counts delivery attempts, so a failing channel is not hammered.

**The text comes from the transcript, never from the request.** The view's message ids are `m-<turn index>`, so the
server finds the assistant turn by its index. The answer is that turn's text, joined with the assistant turns that
continued the same message after a button, up to the next user turn. The question is the user turn before it, as the
transcript stores it: already redacted (emails and phone numbers are placeholders such as `[email#1]`; a private feedback
text is its field placeholder, as the model saw it). Any `question` or `answer` field in the request is ignored.

**The comment is delivered as typed** (owner decision): testers sign their comments, so emails and phone numbers stay.
Only control characters are removed (line breaks and tabs stay) and the length is capped at 1000 characters. The comment
reaches the channel and nothing else: not the transcript, not the store, not the log.

**The log** gets `rating-sent` with `up` or `down`, `rating-refused` or `rating-limited` with the code, and at boot
`ratings-invalid` with the names of settings that are set but unusable. A failed send (`delivery_failed`) also carries
`status`: the channel's HTTP status, or `network` when the request threw (D-318), so a revoked token (401), a token
without Issues access (403), a missing repository (404) and a rate limit (429) can be told apart in the server log. The
visitor's answer carries the code only. Never the comment, the question, the answer, a session id or an address.

## The issue

`POST https://api.github.com/repos/<CM_RATINGS_GITHUB_REPO>/issues` with `Authorization: Bearer <token>`,
`Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`. The body:

```json
{ "title": "Feedback: 👎 When is the desk open? Write to [email#1].", "labels": ["feedback", "thumbs-down"], "body": "..." }
```

The title is `Feedback: 👍` or `Feedback: 👎` and the first 60 characters of the question (of the answer when the answer
followed a button). The body, in Markdown:

````markdown
**Rating:** 👎 down
**Time (UTC):** 2026-12-02T14:03:11Z
**Bot:** makerspace-desk 8.0.0 (lock 3c586c6d4d7a)
**Language:** en

### Question
```text
When is the desk open? Write to [email#1].
```

### Answer
```text
The desk is open in the afternoon.
```

### Comment
```text
The hours were vague. Signed, Sam (sam@example.org)
```
````

Question, answer and comment are each in a fenced block whose fence is longer than any run of backticks in the text, so
the text shows exactly as typed and cannot become Markdown, a link or an @-mention. There is no session id and no client
address. The lock fingerprint is the first 12 characters of the lock hash.

**Slack alternative.** With `CM_RATINGS_SLACK_WEBHOOK_URL` (https) and no GitHub settings, the same title and body are
posted as `{ "text": "<title>\n\n<body>" }` to that incoming webhook. GitHub wins when both are set.

## Owner setup (GitHub issues on Railway)

1. Pick or create the repository that should receive the feedback (a private one is fine).
2. In GitHub, open Settings, Developer settings, Personal access tokens, Fine-grained tokens, and generate a new token:
   resource owner the repository's owner, repository access "Only select repositories" with that one repository,
   repository permissions Issues: Read and write. Nothing else. Set an expiry date you will remember.
3. In the repository, create the labels `feedback`, `thumbs-up` and `thumbs-down` once (Issues, Labels). GitHub drops
   labels a token may not create.
4. Set the two variables on the Railway service, the token with `--stdin`, so it never appears in shell history or the
   process list (as for the other secrets, `docs/components/deploy.md`):

   ```bash
   railway variable set --service <service> CM_RATINGS_GITHUB_REPO=<owner>/<repository>
   railway variable set --service <service> --stdin CM_RATINGS_GITHUB_TOKEN   # paste the token, then Ctrl-D
   ```
5. Add the `ratings` block and its eight label lines to the lock, freeze, generate and deploy. Open the demo: the thumbs
   show under every answer but the first. Rate one; the issue appears in the repository.
6. Optional: `CM_RATINGS_PER_SESSION_MIN` and `CM_RATINGS_DAILY_CAP` change the caps (a value that is not a positive
   integer keeps the default).

If only one of the two GitHub variables is set, or the repository is not `owner/name`, the boot log has
`{"cm":{"event":"ratings-invalid","name":"CM_RATINGS_GITHUB_REPO"}}` (names only), the thumbs do not show, and the rest
of the app serves as usual. Rotate the token by setting a new one the same way; revoke it in GitHub when the tests end.

## Tests

`fixtures/lock/ratings.test.mjs` (G0, 7 tests on `fixtures/lock/minimal` with a ratings block);
`runtime/template/tests/app/ratings.test.tsx` (28 tests: the route, delivery shape, refusals, caps, the configuration
check, the page decision and the view's markup in each state). Negative rows `CM-LOCK-048`, `CM-LOCK-048-figure`,
`CM-LOCK-004-ratings` and `CM-LOCK-010-ratings` in `fixtures/lock/manifest.json`; D-326 adds `CM-LOCK-048-reason`,
`CM-LOCK-004-reason`, `CM-LOCK-009-reason`, `CM-LOCK-001-reasons`, `CM-LOCK-048-reason-shared` and `CM-LOCK-048-reason-thumb`. Mutations `lock048-kind-off`, `lock048-figure-off`
and `lock004-ratings-off` in `fixtures/lock/g0.mutations.mjs`; D-326 adds `lock048-reasons-off`, `lock048-reason-share-off`,
`lock004-reasons-off` and `lock009-reasons-off`. The reasons tests (`thumbs-down reasons (D-326)`) are in `ratings.test.tsx`; G0 tests for
them are in `fixtures/lock/ratings.test.mjs`.

Not covered by a test: focus moving into the comment field and back to the thumb (it needs a browser; the tests render
on the server), and a live call to GitHub or Slack (every test is offline).
