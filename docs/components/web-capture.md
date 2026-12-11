# Web capture (PLAN steps 39 and 40, SPEC 1.6.0 and 1.7.0)

Files: `scripts/lib/crawl.mjs` (the only module that fetches), `scripts/lib/html.mjs` (HTML to Markdown),
`scripts/lib/robots.mjs` (robots.txt), `scripts/lib/websnap.mjs` (snapshot names and ids), `scripts/lib/suspect.mjs`
(instruction-shaped lines), `scripts/lib/recapture.mjs` (what changed since the lock), `scripts/capture.mjs` (wiring);
fixtures `fixtures/capture/web/` (a local test site and its server) and `fixtures/capture/html/` (converter goldens).
Decisions D-075 to D-088; evaluation `docs/reviews/WEBCAP-EVAL.md`.

## What it does

`--from website:<https URL>` crawls a site (same origin, under the start folder, breadth-first, `--pages`, robots.txt,
`--delay`, Crawl-delay up to 60 s, a 30-minute budget); `--from url:<https URL>` takes one page. Each page is stored as
`sources/website/<host>/<slug>-<hash>.html` and its `.md` conversion (the row's `locator`), named from the URL alone,
both hashed; text hidden from any visitor is left out; `js_rendered` and `noindex` are flagged. A page skipped for a
timeout, a broken connection, 429 or 5xx makes the capture partial (exit 1, nothing marked missing). With a saved
lock, capture writes `capture/changes.json` and `CHANGES.md` and never edits the lock. The rules are SPEC 7.1 to 7.3.

## Inputs

The lock draft (languages, terms, links, channels; the saved lock for re-capture), the previous `SOURCES.json`, the
web inputs and flags, the capture date (`--date`, else the local day). The network, at capture time only.

## Outputs

The two files per page, `SOURCES.json` rows with `origin`, `html`, `js_rendered`, `noindex`; `capture/crawl.json`
(skips with reasons, `transient`, `partial`, `delay_capped`, `stopped`); `gaps.json` `js_rendered`; with a saved lock,
`capture/changes.json` (`html_only`, entries with `moved` or `span: null`) and `capture/CHANGES.md`. All files go
through a staging folder. Exit 0; 1 partial; 2 for a red preflight (bad URL, http without `--allow-http`, robots.txt
unreadable, over 512 KiB, 429 or refusing the start page, start page not captured, a file with no writable place),
with nothing written.

## Rule ids

CM-LOCK-003 also hashes `sources[].html`; CM-LOCK-044 converts the stored HTML again against `origin` and requires
the stored text byte for byte; CM-LOCK-045 requires `html` on a source stored where capture stores web pages.
Fixtures: `fixtures/lock/CM-LOCK-044/`, `fixtures/lock/CM-LOCK-045/`.

## Tests

`fixtures/capture/web.test.mjs` and `fixtures/capture/webcap.test.mjs` against a node:http server on 127.0.0.1 (never
the internet; test HTML is built in the tests): converter goldens and determinism, hidden content, tokenizer and
depth; robots precedence, encoding, tokens and grouping; the whole-site crawl (robots, Crawl-delay timing, redirect,
every skip reason, the User-Agent, both hashes, conversion reproduced, flags, suspect text), transient skips and exit
1, the delay ceiling and budget, oversized and 429 robots.txt; names safe on a case-insensitive filesystem and
independent of crawl order, the place check; identical re-capture, `--pages`, `missing_since`; refusals writing
nothing; a cited page frozen and linted clean, and refused without its HTML; re-capture reports (figure change,
HTML-only, moved, bare, sibling); switch proposals across the new year. Mutations:
`fixtures/capture/web.mutations.mjs` (36) and `lock044-off`, `lock045-off` in `fixtures/lock/g0.mutations.mjs`.

## Limits

No JavaScript rendering, no sitemap, no PDF, no login or cookies, no local `.html` file (its links have no base URL).
A snapshot proves what the server sent to the capture, not what every visitor sees; hidden text is judged from the
page alone (no external stylesheet or script). The suspect filter is a phrase list. A converter change changes the
evidence: captured pages must be captured again (CM-LOCK-044 names it). See `docs/BLIND-SPOTS.md`.
