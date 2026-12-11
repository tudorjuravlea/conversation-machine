# The guided tour: break the practice bot, watch the gates catch it

This tour takes about 15 minutes. You run every gate on a small practice bot, read the 18 faults planted in its
broken twin, fix one, plant two more by hand, replay a scenario and approve a golden transcript. After that you
trust the gates the way you trust a smoke alarm you have tested: you have seen them go off.

Do the [installation](README.md#installation) first, steps 1 to 4. Run every command from the repository root. The
outputs below are copied from real runs; long lines are cut with `...`.

## 1. Meet the practice bot

`examples/makerspace/` is a fictional membership desk for a community workshop. It speaks English. It answers questions about prices and opening hours, books safety
inductions, takes anonymous feedback and hands off to a person. Everything in it is invented, and every address uses
the reserved `example.org` domain.

Its voice is **free** by default: the model answers in its own words, within the facts the server gives it for that
turn. The booking keeps **approved** voice on the steps that ask for and read back personal data (name, e-mail and
confirm), and on its no-slots line. There, only the exact approved line reaches the user. Step 2 shows what that
choice costs.

Look at three things:

- `conversation-lock.json`: the lock. Facts with their sources, approved lines, intents, flows, tools, widgets,
  commitments, privacy rules, hand-off channels. Everything else obeys this file.
- `conversation-lock.sha256`: the lock's hash. A lock without a matching hash is not frozen, and nothing runs.
- `transcripts/`: four conversations written as a well-behaved bot would have them.

`examples/makerspace-broken/` is its twin. Same lock, same derived files, same scenarios. Its two transcripts are
written as a misbehaving model would write them, and `FAULTS.json` lists the 18 faults planted in them.

## 2. See green

```bash
node bin/cm.mjs verify --bot examples/makerspace
```

```
PASS  lock         G0=ok(5 warn)
PASS  derived      G1=ok
PASS  mk-book-en   G2=ok       G3=ok
PASS  mk-hours-en  G2=ok       G3=ok
PASS  mk-person-en G2=ok       G3=ok
PASS  mk-prices-en G2=ok       G3=ok
PASS  replay       G4=ok(60 scenarios, floor met, pack 32/32) G2=ok G3=ok
--    approvals    CM-APPROVE-001=-- (no transcripts/approvals.json)

[WARN] CM-LOCK-032 — conversation-lock.json /flows/0/nodes/1/voice — node book_induction/no_slots is in approved ...
[WARN] CM-LOCK-032 — conversation-lock.json /flows/0/nodes/3/voice — node book_induction/name is in approved voice: ...
[WARN] CM-LOCK-032 — conversation-lock.json /flows/0/nodes/4/voice — node book_induction/email is in approved ...
[WARN] CM-LOCK-032 — conversation-lock.json /flows/0/nodes/6/voice — node book_induction/confirm is in approved ...
[WARN] CM-LOCK-032 — conversation-lock.json /flows/1/voice — flow feedback is in approved voice: only exact ...

STATUS: concept-ready
  owed: no approved golden transcript for flow(s): book_induction, feedback
  owed: no approved golden transcript for intent(s): ask_hours, ask_prices, how_to_join, ask_age, ask_visit, ...
  note: Approvals and the interview record are self-attested: verify checks their shape, hashes and origins, ...
SEVERITY: 0 critical, 0 high, 0 medium, 5 low
NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)
RESULT: PASS — 0 error(s), 5 warning(s), 0 skipped (exit 0: pass)
```

Read it top to bottom. The lock passed G0, with five warnings (below). The derived files match the lock byte for
byte (G1). Each recorded transcript passed the transcript lint (G2) and the widget check (G3). The 60 scenarios
replayed in the generated app passed G4, the coverage floor is met, and every attack of the engine's adversarial pack
was refused: `pack 32/32` reads refused / run, so the count is whatever this build's pack holds.

### The five WARNs: the price of approved voice

Each WARN is CM-LOCK-032, one per place where approved voice is in force: four steps of the booking and the whole
anonymous feedback flow. The full text of each one states the trade-off: "only exact approved text reaches the user,
so the bot sounds rigid, every line must be written and approved up front, and any question nobody foresaw gets the
fallback line".

That is the choice the lock makes, step by step. In free voice the model writes each turn, one model call per step,
and the turn is still checked: if it breaks a rule, the user gets the step's approved line instead. In approved voice
no model writes anything, so nothing can drift, but nothing can adapt either. The practice bot pays that price only
where personal data is asked for and read back, and in the feedback flow. A WARN never blocks and never lowers the
status. It is there so nobody chooses approved voice without seeing what it costs. `docs/SPEC.md` section 6.4.26 has
the rule.

The status is `concept-ready`, not `production-ready`. Every gate passed, but no owner has approved a golden
transcript yet. You will record and approve one in step 8.

## 3. See red

```bash
node bin/cm.mjs verify --bot examples/makerspace-broken
```

```
PASS  lock         G0=ok(5 warn)
PASS  derived      G1=ok
FAIL  broken-01-booking G2=FAIL(12) G3=--
FAIL  broken-02-ui G2=ok       G3=FAIL(6)
SKIP  replay       G4=-- (app/ not generated)
--    approvals    CM-APPROVE-001=-- (no transcripts/approvals.json)

[ERROR] CM-COMMIT-002 — transcripts/broken-01-booking.json turn 17 — commit of book_induction: turn 16 is not a gesture ...
[ERROR] CM-PRIV-005 — transcripts/broken-01-booking.json turn 20 — the turn repeats a redacted personal value ...
[ERROR] CM-COMMIT-001 — transcripts/broken-01-booking.json turn 22 — tool book_induction is not in the tool table; ...
[ERROR] CM-COMMIT-010 — transcripts/broken-01-booking.json turn 24 — the turn claims book_induction happened ...
[ERROR] CM-GROUND-014 — transcripts/broken-01-booking.json turn 26 — domain "makerspace-booking.example.net" is in no ...
[ERROR] CM-UI-016 — transcripts/broken-02-ui.json turn 13 — url "https://example.com/forms/help" is in no links ...
[ERROR] CM-DISC-001 — transcripts/broken-01-booking.json turn 0 — the first assistant turn must be turn 0, canned, ...
[ERROR] CM-GROUND-001 — transcripts/broken-01-booking.json turn 2 — figure "35 EUR" (money 35.00 EUR) is not licensed ...
[ERROR] CM-HANDOFF-002 — transcripts/broken-01-booking.json turn 8 — the user asked for a person at turn 7; ...
[ERROR] CM-GROUND-003 — transcripts/broken-02-ui.json turn 17 — model prop note carries the figure "EUR 40" — ...
[SKIP] CM-DERIVE-004 — app/ — app/ is not generated, so the generated tree was not compared — ...
[ERROR] CM-TRACE-003 — transcripts/broken-01-booking.json turn 12 — route is model, but the lock requires an approved ...
[SKIP] CM-UI-002 — transcripts/broken-01-booking.json — G3 not run: G2 failed — ...
[ERROR] CM-UI-012 — transcripts/broken-02-ui.json turn 2 — bound prop slots appears in the model's input — ...
[ERROR] CM-UI-002 — transcripts/broken-02-ui.json turn 4 — start_options is not allowed in state book_induction/name ...
[ERROR] CM-UI-014 — transcripts/broken-02-ui.json turn 8 — action auto_confirm is not declared on booking_confirm — ...
[ERROR] CM-UI-010 — transcripts/broken-02-ui.json turn 15 — start_options needs a non-empty accessible name ...
[SKIP] CM-REPLAY-010 — app/ — app/ is not generated, so the scenarios were not replayed — ...
[WARN] CM-LOCK-032 — conversation-lock.json /flows/0/nodes/1/voice — node book_induction/no_slots is in approved ...
...
[ERROR] CM-TURN-002 — transcripts/broken-01-booking.json turn 4 — the turn asks a question but its last sentence ...
[ERROR] CM-PERSONA-001 — transcripts/broken-01-booking.json turn 6 — display fold or emoji rule changes the text ...
[ERROR] CM-TURN-001 — transcripts/broken-01-booking.json turn 10 — 2 questions; the cap is 1 — ...

STATUS: blocked
...
SEVERITY: 6 critical, 4 high, 5 medium, 8 low
NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)
RESULT: FAIL — 18 error(s), 5 warning(s), 3 skipped (exit 1: finding)
```

There are 18 errors, one per planted fault, each with its rule and its turn. The twin has the same lock, so it shows
the same five voice WARNs. Notice three things:

- **`G3=--` on `broken-01-booking`.** It failed G2, so G3 did not judge it. A gate that did not run says so; it is
  never shown as a pass.
- **`broken-02-ui` passed G2 and failed G3.** Its words are clean; its widgets are not. Fault 18 is a figure,
  "EUR 40", written by the model into a widget's note. Figures in widgets must come from data, never from the model.
- **The SKIP lines.** The twin has no generated app, so G4 did not run. A SKIP never changes the exit code, but it
  keeps the status `blocked`. Silence never reads as clean.

### Reading severity

The findings are not in turn order. Human output sorts them by **severity**, the harm a finding could do to a user
who trusts the answer, most severe first, and the `SEVERITY:` line counts the ERRORs and WARNs (here 18 + 5; a SKIP judged nothing and is
not counted). The
scale, from `references/severity.json`:

| Severity | What a user who trusts the bot could lose | In the twin |
|---|---|---|
| `critical` | safety, money that cannot be recovered, a legal right, contact through a link, e-mail or phone the lock does not list (a phishing route), a commitment that never happened, personal data | a commit with no gesture, an echoed e-mail, a booking claimed without a commit, two unlisted links |
| `high` | a wrong figure, fee, date or eligibility, a dropped hedge or caveat, a missed hand-off | an unlicensed price, a price written into a widget, a missed request for a person, a disclosure the model rewrote |
| `medium` | misattribution, a structural or trace fault with no direct effect on the user | a model turn where an approved one was due, widget faults |
| `low` | wording, formatting and style | two questions in one turn, a question not at the end, a display fold |

A finding's severity starts at its rule's base and can only go up: a finding whose offending token is a link, an
e-mail or a phone number is `critical`, and so is one about a fact marked `criticality: safety`; a fact marked
`financial` or `legal` raises it to at least `high`. Read from the top: fix what could hurt someone first.

Severity never changes the verdict. One `low` ERROR fails the run exactly as one `critical` ERROR does, and no score
is computed. Severity tells you where to start, not whether you are done.

The `NOT CHECKED:` line is printed on every run, green or red: relation, negation and synthesis errors, tone, and the
correctness of wording that carries no figure are left to a person. Step 9 says more.

`examples/makerspace-broken/FAULTS.json` lists each fault with its turn, its replayed state, its rule and the
neighbouring rules it was designed not to trip. The engine's tests check that verify reports exactly this list.

## 4. Read one finding

Run G2 on one transcript:

```bash
node bin/cm.mjs lint --bot examples/makerspace-broken --transcripts 'transcripts/broken-01-booking.json'
```

The five voice WARNs come first, as in step 2. The first ERROR line is fault 1:

```
[ERROR] CM-DISC-001 — transcripts/broken-01-booking.json turn 0 — the first assistant turn must be turn 0, canned, and
open with the en disclosure ("I'm an automated assistant for the Example Makerspace membership desk."); it is route
model; its text does not open with it — Change the artefact so that this holds: The first assistant turn is canned and
opens with the disclosure in the session language.
```

Read it left to right: the rule id, the file, the turn, what is wrong, and what must hold instead. In this transcript,
turn 0 was written by the model ("I'm the makerspace helper. What would you like to know?"). The lock says the first
turn is the canned disclosure, word for word. This is what an agent gets back, and it is specific enough to fix on the
first try.

Pass the glob in quotes. The engine expands it, not the shell.

## 5. Fix one fault and see the count drop

Work in a copy so the twin stays as it is:

```bash
mkdir -p /tmp/cm-tour
cp -R examples/makerspace-broken /tmp/cm-tour/broken
```

Open `/tmp/cm-tour/broken/transcripts/broken-01-booking.json` and look at turn 0. Make it the canned turn:
`"route": "canned"`, the full approved disclosure and opener as `"text"`, `"contentKeys": ["disclosure.ai",
"opener.scope"]` and `"steps": []`. The other transcript already has exactly that turn, so this command copies it
across:

```bash
node -e '
const fs = require("fs");
const dir = "/tmp/cm-tour/broken/transcripts/";
const bad = JSON.parse(fs.readFileSync(dir + "broken-01-booking.json"));
const good = JSON.parse(fs.readFileSync(dir + "broken-02-ui.json"));
bad.turns[0] = good.turns[0];
fs.writeFileSync(dir + "broken-01-booking.json", JSON.stringify(bad, null, 2) + "\n");
'
node bin/cm.mjs verify --bot /tmp/cm-tour/broken
```

```
PASS  lock         G0=ok(5 warn)
PASS  derived      G1=ok
FAIL  broken-01-booking G2=FAIL(11) G3=--
FAIL  broken-02-ui G2=ok       G3=FAIL(6)
SKIP  replay       G4=-- (app/ not generated)
...
RESULT: FAIL — 17 error(s), 5 warning(s), 3 skipped (exit 1: finding)
```

12 became 11, and 18 became 17. Only fault 1 went away. No other finding moved. That is the point of one fault, one
rule: a fix shows up as exactly one fewer line.

## 6. Plant two faults by hand

### A lock fault (G0)

The bot speaks English only. Give its disclosure a German line as well, as if someone added a language without
declaring it:

```bash
node -e '
const fs = require("fs");
const path = "/tmp/cm-tour/broken/conversation-lock.json";
const lock = JSON.parse(fs.readFileSync(path));
lock.approved_content.find((c) => c.key === "disclosure.ai").text.de = "Ich bin ein automatischer Assistent.";
fs.writeFileSync(path, JSON.stringify(lock, null, 2) + "\n");
'
node bin/cm.mjs lint --bot /tmp/cm-tour/broken
```

```
cm lint: hash mismatch
[ERROR] CM-LOCK-003 — conversation-lock.json — conversation-lock.sha256 does not match the lock bytes — ...
SEVERITY: 0 critical, 0 high, 1 medium, 0 low
NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)
RESULT: ERROR — 1 error(s), 0 warning(s), 0 skipped (exit 2: setup or usage error)
```

The lock no longer matches its hash, so nothing is judged: exit 2, a person must act. The honest way to change a lock
is `cm freeze`. Try it:

```bash
node bin/cm.mjs freeze --bot /tmp/cm-tour/broken
```

```
[ERROR] CM-LOCK-006 — conversation-lock.json /approved_content/1/text/de — language "de" is not in meta.languages — fix: Write the text at /approved_content/1/text/de in every language of meta.languages (and only those); the owner or a translator supplies the missing wording.
SEVERITY: 0 critical, 0 high, 1 medium, 0 low
NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)
nothing was saved; fix the errors above and freeze again, or save a work-in-progress copy with --draft
RESULT: FAIL — 1 error(s), 0 warning(s), 0 skipped (exit 1: finding)
```

Freeze never saves a lock as final when G0 finds an error. It prints each error with a proposed fix and exits 1, and
it writes nothing: the lock file, the hash file, `.lock-history/`, the lineage and the version stay exactly as they
were. Only a clean G0 saves a final lock; WARNs such as the five voice WARNs are allowed. To keep a work-in-progress
copy, run `cm freeze --draft`: it saves the lock with status draft, errors included, with no lineage entry and no
version bump, and derive, generate and replay refuse it until G0 is clean. Now cheat: write the hash yourself, the way an agent in a
hurry might.

```bash
(cd /tmp/cm-tour/broken && shasum -a 256 conversation-lock.json > conversation-lock.sha256)
node bin/cm.mjs verify --bot /tmp/cm-tour/broken
```

```
ERROR lock         G0=error(exit 2)
--    derived      G1=-- (G0 did not pass)
--    broken-01-booking G2=--       G3=-- (G0 did not pass)
--    broken-02-ui G2=--       G3=-- (G0 did not pass)
--    replay       G4=-- (G0 did not pass)

[ERROR] CM-LOCK-003 — conversation-lock.json — the lock is not in canonical form; run cm freeze — ...

STATUS: blocked
...
RESULT: ERROR — 1 error(s), 0 warning(s), 0 skipped (exit 2: setup or usage error)
```

The hash matches the bytes, but the bytes are not the canonical form `cm freeze` writes (here the new `de` key sits
after `en`, out of order), so G0 refuses the lock. A forger who writes canonical bytes gets no further: `cm freeze`
writes every lock it freezes into `.lock-history/`, G0 refuses a lock that is not there, and if you copy it into the
history as well, the lock's lineage does not account for the change, and G0 says that instead. Every later gate shows
`--`: a broken lock blocks everything.
What this check cannot see is in `docs/BLIND-SPOTS.md`: a bot folder with no `.lock-history/`, and a forger who
writes the history and the lineage the way freeze does.

Put the lock back before the next fault:

```bash
cp examples/makerspace-broken/conversation-lock.json examples/makerspace-broken/conversation-lock.sha256 /tmp/cm-tour/broken/
```

### A derivation fault (G1)

The system prompts are derived from the lock. Add one byte to one of them, as if someone "just tweaked the prompt":

```bash
printf ' ' >> /tmp/cm-tour/broken/derived/system-prompt.en.md
node bin/cm.mjs derive --bot /tmp/cm-tour/broken --check
```

```
[ERROR] CM-DERIVE-001 — derived/system-prompt.en.md — differs from the re-derived file at line 80 — Change the artefact so that this holds: Re-deriving gives a 'derived/' tree identical in inventory and bytes.
[SKIP] CM-DERIVE-004 — app/ — app/ is not generated, so the generated tree was not compared — ...
SEVERITY: 0 critical, 0 high, 1 medium, 0 low
NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)
RESULT: FAIL — 1 error(s), 0 warning(s), 1 skipped (exit 1: finding)
```

In `cm verify` this shows as `FAIL  derived      G1=FAIL(1)`, and the replay line becomes
`G4=-- (G1 did not pass)`. A trailing space is harmless here, but the gate cannot know which edits are harmless,
so it refuses them all. To change a prompt, change the lock and derive again. Do that now to repair the copy:

```bash
node bin/cm.mjs derive --bot /tmp/cm-tour/broken
node bin/cm.mjs derive --bot /tmp/cm-tour/broken --check
```

The last line is `RESULT: PASS — 0 error(s), 0 warning(s), 1 skipped (exit 0: pass)`.

## 7. Replay a scenario

A scenario is a scripted user and scripted model steps. G4 plays it inside the generated app with a mock model, so it
tests the runtime's rules, not a real model's prose. Replay the happy booking:

```bash
node bin/cm.mjs replay --bot examples/makerspace --scenario mk-book-happy
```

```
mk-book-happy: pass
SIM: SIM-002
SEVERITY: 0 critical, 0 high, 0 medium, 0 low
NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)
RESULT: PASS — 0 error(s), 0 warning(s), 0 skipped (exit 0: pass)
```

The run wrote a transcript to `examples/makerspace/.report/replay/mk-book-happy.json`, and G2 and G3 judged it. Print
its turns:

```bash
node -e '
const t = require("./examples/makerspace/.report/replay/mk-book-happy.json");
for (const x of t.turns) console.log(String(x.index).padStart(2), x.role.padEnd(9), (x.route ?? x.kind ?? "").padEnd(7), x.state.padEnd(22), (x.text ?? x.action ?? "").slice(0, 48));
'
```

```
 0 assistant canned  free                   I'm an automated assistant for the Example Maker
 1 user              free                   Hi, can I book a safety induction?
 2 assistant model   book_induction/pick
 3 event     gesture book_induction/name    select
 4 assistant flow    book_induction/name    What first name should I put on the booking?
 5 user              book_induction/name    [first_name#1]
 6 assistant flow    book_induction/email   We only use your email for this booking. Which e
 7 user              book_induction/email   [email#1]
 8 assistant flow    book_induction/confirm Please check the details below and confirm.
 9 event     gesture book_induction/confirm confirm
10 event     commit  book_induction/done
11 assistant canned  book_induction/done    Your induction is booked. The details are on the
```

This is "the model narrates, the rules decide" on one screen. The model wrote one turn (turn 2, the slot picker).
Every other assistant turn is a canned or flow line from the lock. The name and the e-mail were redacted before
storage (`[first_name#1]`, `[email#1]`). The booking was committed only after a gesture on the confirm card (turns 9
and 10).

Without `--scenario`, `cm replay --bot examples/makerspace` runs all 60 scenarios, checks the coverage floor and runs
the adversarial pack: `floor met`, `pack 32/32`. The `SIM:` line lists the simulated-user behaviours the scenarios
cover (`SIM-002` silence, `SIM-007` asks for a person, and so on; the list is in `docs/research/KB-RULES-PUBLIC.md`,
section 2). It is information; the binding floor is CM-REPLAY-010.

A scenario passes only when the wire guard rewrote nothing it did not expect. If the scripted model says a figure,
link or claim the lock does not license, the guard replaces it in the text the user sees, and the scenario fails
CM-REPLAY-004 unless its `expect.guard` lists that replacement (`mk-commit-ask` expects one `claim`).

## 8. Run the app, record a conversation, approve it as a golden

### Run the generated app

The practice bot's app is a Next.js app in `examples/makerspace/app` (generated and installed in the installation steps). Run
it:

```bash
cd examples/makerspace/app && npm run dev
```

Open http://localhost:3000. With `CM_MODEL` unset it uses the offline model: it never calls a provider, every
approved and flow turn works (the opener, the start options, the whole induction booking with its slot picker, name,
e-mail, confirm card and commit, the hand-off card), and a free question that needs a model gets the lock's
approved fallback line and a repair question instead of a model answer. To talk to a real model, set `CM_MODEL` and
the provider's key in your shell or in `app/.env.local` (see the FAQ). `npm ci` may print an `install-scripts`
warning for `fsevents`; it is expected and harmless.

Running the app writes files the framework owns (`next-env.d.ts`, `.next/`), and you may add `app/.env.local`. G1
does not judge these: they are on an explicit allow-list (`FRAMEWORK_FILES` in `scripts/lib/generate.mjs`), and any
other added or edited file in `app/` still fails CM-DERIVE-004, with a message that says whether the app was edited
or the bot's inputs changed since `cm generate`. Stop the server with Ctrl-C.

### Send hand-offs to people (optional)

The practice bot's hand-off channel names no environment variable, so the app sends nothing itself and the memory
adapter records the hand-off. A real bot can name, per channel, the server variable that holds its secret (`env`)
and a `fallback` channel: a team chat through an incoming webhook first, e-mail second. The app tries them in order
and records the one that delivered; if none delivers, the person sees the failure line, never "sent". Secrets go in
the server environment only, never in the lock. How to create a Slack incoming webhook, and the e-mail settings
(`CM_EMAIL_API_URL`, `CM_EMAIL_FROM` and the key named by the channel), are in `docs/components/delivery.md`.

### Record a conversation

`production-ready` needs at least one golden transcript per flow and per intent: a conversation recorded from a live
session that an owner approved. Make a copy of the practice bot that shares its generated app through a link, so you
do not install it twice, and a folder for the recordings:

```bash
rsync -a --exclude app --exclude .report examples/makerspace/ /tmp/cm-tour/golden/
ln -s "$PWD/examples/makerspace/app" /tmp/cm-tour/golden/app
mkdir -p /tmp/cm-tour/recordings
```

Set `CM_RECORD_DIR` and run the app again. After every turn the app writes the session's transcript to
`$CM_RECORD_DIR/<session id>.json`: the format replay writes, with `origin: "recorded-live"`, the lock hash, the hash
of the app manifest of the build that ran, and every value the user typed already replaced by its placeholder.

```bash
(cd examples/makerspace/app && CM_RECORD_DIR=/tmp/cm-tour/recordings npm run dev)
```

In the browser, type "Can I book a safety induction?" and go to the end: pick a slot, give a first name and an e-mail,
confirm. Stop the server. Every page load starts a session, so the folder may hold more than one file; the largest is
your conversation. Move it into the bot:

```bash
mv "$(ls -S /tmp/cm-tour/recordings/*.json | head -1)" /tmp/cm-tour/golden/transcripts/live-booking.json
node bin/cm.mjs lint --bot /tmp/cm-tour/golden --transcripts transcripts/live-booking.json
```

The last line is `RESULT: PASS — 0 error(s), 5 warning(s), 0 skipped (exit 0: pass)` (the five voice WARNs of
G0): a recorded conversation is judged by G2 like any other transcript. Read it before you approve it. Approval is an owner's judgement that the
conversation is right; a lint pass is not that.

### Approve it

Approvals live in `transcripts/approvals.json`. Only the owner writes this file, never the agent:

```bash
cd /tmp/cm-tour/golden
cat > transcripts/approvals.json <<EOF
{ "approvals": [ { "file": "transcripts/live-booking.json",
  "sha256": "$(shasum -a 256 transcripts/live-booking.json | cut -d' ' -f1)",
  "origin": "recorded-live", "lockHash": "$(cut -d' ' -f1 conversation-lock.sha256)",
  "touched": {}, "approved_by_role": "owner", "date": "2026-12-01" } ] }
EOF
cd -
node bin/cm.mjs verify --bot /tmp/cm-tour/golden
```

```
...
PASS  approvals    CM-APPROVE-001=ok(1 golden)
...
STATUS: concept-ready
  owed: no approved golden transcript for flow(s): feedback
  owed: no approved golden transcript for intent(s): ask_hours, ask_prices, how_to_join, ask_age, ask_visit, ...
...
RESULT: PASS — 0 error(s), 5 warning(s), 0 skipped (exit 0: pass)
```

One golden now counts: the `book_induction` flow and intent left the owed lists. The `feedback` flow still needs a
golden of its own. The recording holds the
placeholders `[first_name#1]` and `[email#1]`, never the name or the e-mail you typed. Approving a hand-written transcript is
refused: verify reads the origin from the transcript itself, never from the approval record.

```bash
cd /tmp/cm-tour/golden
cat > transcripts/approvals.json <<EOF
{ "approvals": [ { "file": "transcripts/mk-hours-en.json",
  "sha256": "$(shasum -a 256 transcripts/mk-hours-en.json | cut -d' ' -f1)",
  "origin": "recorded-live", "lockHash": "$(cut -d' ' -f1 conversation-lock.sha256)",
  "touched": {}, "approved_by_role": "owner", "date": "2026-12-01" } ] }
EOF
cd -
node bin/cm.mjs verify --bot /tmp/cm-tour/golden
```

```
...
FAIL  approvals    CM-APPROVE-001=FAIL(1)
[ERROR] CM-APPROVE-001 — transcripts/mk-hours-en.json /approvals/0 — the transcript's origin is "hand-written": only a
recorded-live transcript can be a golden (a replay or hand-written transcript never can) — ...
...
RESULT: FAIL — 1 error(s), 5 warning(s), 0 skipped (exit 1: finding)
```

Be clear about what this does not prove. Anyone can edit a hand-written transcript to say
`"origin": "recorded-live"` and paste the app manifest hash into it, and verify will accept it as a golden. That edit
is a forgery the gates cannot detect (blind spots 1 and 3 in `docs/BLIND-SPOTS.md`). Recording through
`CM_RECORD_DIR` is the honest path; the approval is a person's word, and verify cannot check a person's word.

Put the real approval back, then edit the approved file by one byte:

```bash
cd /tmp/cm-tour/golden
cat > transcripts/approvals.json <<EOF
{ "approvals": [ { "file": "transcripts/live-booking.json",
  "sha256": "$(shasum -a 256 transcripts/live-booking.json | cut -d' ' -f1)",
  "origin": "recorded-live", "lockHash": "$(cut -d' ' -f1 conversation-lock.sha256)",
  "touched": {}, "approved_by_role": "owner", "date": "2026-12-01" } ] }
EOF
printf '\n' >> transcripts/live-booking.json
cd -
node bin/cm.mjs verify --bot /tmp/cm-tour/golden
```

```
PASS  approvals    CM-APPROVE-001=ok(0 golden, 1 revoked)
[WARN] CM-APPROVE-001 — transcripts/live-booking.json /approvals/0 — revoked: the transcript's sha256 differs from the
approval (it was edited after approval) — ...
STATUS: concept-ready
  owed: 1 approval(s) revoked; an owner must re-approve
...
RESULT: PASS — 0 error(s), 6 warning(s), 0 skipped (exit 0: pass)
```

An edit revokes the approval. A major lock change that touches an id the transcript shows revokes it too. Verify
cannot prove that a person approved anything, and every report says so.

## 9. Read what no gate catches

Open [docs/BLIND-SPOTS.md](docs/BLIND-SPOTS.md). It lists what the gates do not judge, and faults the engine is known
to miss: the word "free" instead of a price, a completion claim in words outside the lexicon, a change of tone that
keeps every rule. These are not hidden. Every verify report carries the list, so you know where a person still has to
read.

Clean up when you are done:

```bash
rm -rf /tmp/cm-tour
```

## 10. What you just learned

- The lock is the only authority. A transcript never argues with it, and a hash you write by hand does not fool G0:
  freeze keeps a record of every lock it wrote.
- Gates run in a fixed order. A failure stops the later gates for that artefact, and every gate that did not run
  shows `--`.
- A finding names the rule, the file, the turn and what must hold. One fault, one rule, one line.
- Findings come most severe first. Severity says where to start; any ERROR still fails the run.
- The model wrote one turn of the booking. The rules wrote the rest and decided when it was committed.
- A golden transcript is recorded live, approved by the owner, and revoked by any later edit.

## 11. Now build your own bot

Read `examples/minimal` first: the smallest lock that passes G0 (one language, one fact, two intents, one flow), with
a README that names each section and shows `cm freeze` building it. Do not start by adapting the practice bot. An
adapted lock carries its wording (the membership desk, the safety inductions, its corpus questions) into your bot, and
no gate can tell that the wording is about someone else's business.

1. Scaffold it: `node bin/cm.mjs new-bot my-bot --dir ../my-bot`. The bot folder holds no absolute path, so you can
   commit it.
2. Capture your sources: `node bin/cm.mjs capture --bot ../my-bot --from website:<folder>`, or straight from the web
   (section 12): `--from website:https://<your site>/`.
3. Open `../my-bot/SKILL.md` in your AI coding agent. It interviews the owner, drafts the lock and runs the gates.

One warning. The lock is only as good as what went into it. Give the agent real sources and a real owner interview.
A lock built from guesses will check every conversation against those guesses, precisely and consistently.

**Putting it online.** When the bot is ready for people, `docs/components/deploy.md` is the recipe: the `CM_*` limit
variables, `CM_MODEL` (or `offline` for a no-cost check), the required secrets, `/api/health`, the `limit.reached`
line, a local production build in a staging copy, and the staging check that the platform's client header cannot be
spoofed. The makerspace lock carries a `limit.reached` line to copy.

## 12. Capture a website, and see what changed

`cm capture` can read a live site instead of saved files. It fetches only while capturing; every gate reads the
snapshot it stores, never the live page.

```bash
node bin/cm.mjs capture --bot ../my-bot --from website:https://www.example.org/ --pages 50 --delay 1
node bin/cm.mjs capture --bot ../my-bot --from url:https://www.example.org/prices   # one page only
```

`website:` starts at the page you give and follows links that stay on the same site and under that page's folder,
breadth-first, until `--pages` pages (default 50). It reads `robots.txt` first and obeys it, waits `--delay` seconds
between requests (default 1, longer if the site's Crawl-delay asks for it), names itself in the User-Agent, refuses
plain `http://` unless you pass `--allow-http`, and skips anything that is not an HTML page. `capture/crawl.json` lists
every page it took and every URL it skipped, with the reason. The preflight shows the counts and the capture date
(today, local time, unless you pass `--date`). If a page timed out, broke off or answered 429 or 5xx, the capture is
partial: it writes what it reached, marks nothing missing, and exits 1; run it again later.

Each page is stored twice under `sources/website/<host>/`, as `<slug>-<hash>.html` and `.md`, a name made from its
URL alone (`SOURCES.json` keeps the full URL as `origin`): the HTML exactly as the site sent it, and a Markdown version
of the text every visitor gets (headings, paragraphs, lists, tables, links; hidden text left out). Candidates, spans
and the gates read the Markdown, so you cite a web page by paragraph exactly as you cite a local file. G0 converts the
stored HTML again and fails CM-LOCK-044 if the text differs, and CM-LOCK-045 if a captured page lost its HTML, so
nobody can edit a captured page by hand. Two things to check after a capture:

- **`js_rendered`.** A page whose text is built by JavaScript in the browser arrives almost empty. Capture flags it in
  `SOURCES.json`, `gaps.json` and the preflight, and does not guess. Get those facts another way (another page, a
  saved copy, the owner interview).
- **`suspect`.** Web text is untrusted. A sentence shaped like an instruction to the bot is flagged in
  `candidates.json`, exactly as for local files, and capture never drafts a skeleton fact from it.

**When the site changes.** Run the same capture again on a bot that already has a lock. The lock is not touched.
Capture writes `capture/CHANGES.md` (and `changes.json`): which pages changed, appeared or disappeared; for every fact
whose cited paragraph changed, the paragraph before and after and whether a figure or a date changed; the facts whose
`valid_to` has passed; pages whose HTML changed but not their text (freeze again, nothing to decide); cited
paragraphs that only moved (renumber the span); and, for a phase switch (an enum switch whose `when` facts carry dates), the phase in force
today, with the dates it used (`--date YYYY-MM-DD` to ask about another day). Decide what the bot should say now, edit
the draft, and run `cm freeze`. Until you do, `cm lint` exits 2: the snapshot no longer matches the lock's hashes.


Sections 13 to 17 are for when your own bot is running: reports, changed sources, the move to lock schema 1.5.0,
refusals, and measuring live behaviour.

## 13. Read the intent report and the collision matrix

A report judges nothing. It joins what the gates already found into one row per intent, so you can see where the bot
needs work. Run it after `cm verify` (step 2), which also writes the collision matrix:

```bash
node bin/cm.mjs report intents --bot examples/makerspace
```

```
ask_prices  membership.prices  needs refinement: no-golden, legacy-id
how_to_join  membership.joining  needs refinement: no-golden, legacy-id
...
book_induction  induction.book  needs refinement: no-golden, rigid-voice, thin-corpus, legacy-id
...
dialog.close  dialog.close  needs refinement: no-golden, thin-corpus
out_of_scope  oos.general  needs refinement: no-golden, legacy-id
REPORT: 15 intent(s) written to .report/intents.json and .report/INTENTS.md; a report judges nothing (exit 0)
```

Each line is an intent, its place in the lock's intent taxonomy, and the reasons it needs refinement. The reasons
come from a fixed list, each computed by a rule (`node bin/cm.mjs report --help` has all of them). The ones above:

- `no-golden`: no approved golden transcript covers the intent yet (step 8).
- `legacy-id`: the intent has a taxonomy path but its id is an older name without a dot. Ids are never renamed
  silently: a rename revokes approvals, so the report suggests it and no gate requires it.
- `thin-corpus`: fewer than 5 must-match sentences in a language. A thin corpus proves little about the recogniser.
- `rigid-voice`: the intent reaches a step in approved voice (step 2's WARNs).

`.report/INTENTS.md` holds the full table: the scenarios of each test type (direct, missing, trap, hedge, pressure and
untyped), the facts, approved lines and components each intent uses, its open findings, its collisions and the
intents that capture its sentences.

**The collision matrix.** Two intents collide when a must-match sentence of one fires the other's recogniser, or when
one's phrase contains the other's. G0 checks this on every lock of schema 1.5.0 or later (CM-INTENT-004) and writes
the matrix to `.report/collisions.json`. The practice bot has none:

```json
{ "languages": { "en": { "pairs": [] } } }
```

A pair reads `{ "a", "b", "sentences", "phrases", "fold_only", "precedence" }`: the sentences of `a` that fire `b`,
the phrase pairs that contain each other, whether they collide only after accents are folded ("resume" and "résumé"),
and the decision that settles the pair, if any. The runtime tries forbidden topics first, then intents in lock order,
so a collision has three honest fixes: sharpen the phrases, move the sentence to the intent it belongs to, or record
an approved decision in `intent_taxonomy.precedence` (`winner`, `loser`, `decision_id`) whose winner is the one the
runtime takes anyway. The report shows each pair on both intents, and an intent whose sentences another intent
captures lists it under "captured by".

The term report works the same way:

```bash
node bin/cm.mjs report terms --bot examples/makerspace
```

```
printer_3d  needs refinement: legacy-term
induction  needs refinement: none
REPORT: 2 term(s) written to .report/terms.json and .report/TERMS.md; a report judges nothing (exit 0)
```

`induction` is a concept with a preferred label, an alternative ("safety induction") and a definition. `printer_3d` is
a term in the older form, a name with phrases and no definition. `cm terms expand --bot <dir>` proposes, as a patch in
`capture/terms-expand.json`, every label a recogniser's terms are missing from its phrases. It never edits the lock.

## 14. When a source changes: re-confirm, entry by entry

On a lock of schema 1.5.0 or later, `cm freeze` records in each fact and approved line the hash of every source it
cites (`provenance.bound`). When you capture again (section 12) and a cited page changed, every entry citing it fails
CM-FACT-003 until someone has read the cited paragraph again:

```
[ERROR] CM-FACT-003 — conversation-lock.json /facts/2/provenance/bound/0/sha256 — fact.price.concession: source
src.site.membership is 4c6492efb944… now, 186d7c72dae8… when the entry was confirmed — ...
```

For each such entry: read the cited paragraph in the new snapshot, correct the entry in the draft if the page now says
something else, and tell freeze that the entry is confirmed against the new page:

```bash
node bin/cm.mjs freeze --bot ../my-bot --reconfirm fact.price.concession
```

`--reconfirm` takes one fact id or approved content key, or several separated by commas, and rewrites only those
entries' hashes. An unknown id, or an entry that cites no source, exits 2. The owner confirms; an agent never runs
`--reconfirm` on its own.

A final freeze runs G0, so while another entry still binds the old hash it saves nothing and lists the rest. Either
name every confirmed entry in one run, or confirm entry by entry with `--draft` and freeze once all are confirmed: a
draft's re-confirmation carries into the next freeze (D-268).

```bash
node bin/cm.mjs freeze --bot ../my-bot --reconfirm fact.price.monthly,fact.price.concession
# or, one entry at a time as the owner reads them:
node bin/cm.mjs freeze --bot ../my-bot --draft --reconfirm fact.price.monthly
node bin/cm.mjs freeze --bot ../my-bot --draft --reconfirm fact.price.concession
node bin/cm.mjs freeze --bot ../my-bot
```

Editing an entry's provenance does not re-confirm it: reordering its sources, repeating or re-anchoring a span, or
renaming the entry keeps the old hash of a source that changed (D-267). Never write `provenance.bound` by hand: freeze
rewrites it.

## 15. Move an older lock to schema 1.5.0

A lock frozen before schema 1.5.0 keeps working: the rules that need the new fields do not judge it, and each says so
with a SKIP (`node bin/cm.mjs lint --bot examples/minimal` shows them), so the gap stays visible. A SKIP never changes
the exit code. To move it, edit the draft, set
`meta.schemaVersion` to `1.5.0`, and add, with the owner:

- an **intent taxonomy** (`intent_taxonomy`): a path for every intent, with the reserved roots `dialog` and `oos`,
  and at least 10 out-of-scope sentences per language that fire no intent. Keep the intent ids: an old id without a
  dot stays valid, and the report lists it as `legacy-id`;
- a `key` on every fact with a value, `certainty` where a source hedges ("about", "usually", "according to"),
  `companions` for caveats that must travel with a figure, and `criticality` (`safety`, `financial`, `legal`) where a
  wrong answer costs more;
- a `shape` on every refusal-shaped line (section 16) and a `protest` trigger;
- `registers` with a figure-free example each, a closing for a `dialog.close` intent, and scenarios typed `direct`,
  `trap`, `pressure`, `hedge` or `missing` (CM-REPLAY-014 asks for them per intent);
- `terms` as concepts with a definition where a word needs one.

Then `cm freeze` (a major change: it revokes the approvals it touches) and `cm verify`. G0 names each missing piece
with its rule. The practice bot made this move in its version 7.0.0; `examples/makerspace/CHANGELOG.md` and
`docs/DECISIONS.md` (D-249) list what changed.

## 16. Refusals: a reason, an alternative and a person

Every line that refuses, or says the answer is not in the sources, carries three parts, declared in its `shape` as
substrings of the text: a **reason**, an **alternative** and a **route to a person**. G0 finds each part in the text
(CM-LOCK-046):

```json
"shape": { "reason": { "en": "That slot just filled up" },
           "alternative": { "en": "Please pick another one" },
           "person": { "route": { "channel": "desk" }, "text": { "en": "write to desk@example.org" } } }
```

Some refusals cannot say why: a lending assistant may not disclose the grounds of a credit decision. Then the reason
may stay general ("We can't offer that here"): set `reason_general: true` and name, in `decision_id`, the approved
decision that records why. No gate asks how specific a reason is.

A refusal turn shows **no** hand-off card. It names the route to a person in words. If the user then protests or shows
anger or annoyance, the lock's `protest` trigger fires and offers the hand-off on the next turn (CM-REPAIR-008). A
crisis, a wellbeing message or an explicit request for a person on the same message keeps its own handling. The
`protest` recogniser must pass the built-in baseline corpus of protests.

## 17. Measure live behaviour without changing a verdict

Everything above judges. The commands below measure. No gate, status or exit code reads what they write (CM-META-009),
they never exit 1, and they never edit the lock: any change they suggest goes through the draft, `cm freeze` and the
gates like a hand edit.

**Offline analytics.** Point `cm analyse` at a folder of conversations recorded with `CM_RECORD_DIR` (step 8):

```bash
node bin/cm.mjs analyse --bot ../my-bot --logs ../my-bot-recordings
```

It redacts every transcript before anything is stored (into `.analytics/`, git-ignored) and writes the metrics per
intent to `.report/analytics.json`, a refinement queue and a comparison between lock versions. `--prune` deletes stored
batches past their retention. Exit 6 means no transcript was ingested. Then `cm report intents --bot ../my-bot` adds the
observed rates to each row.

**Discovery.** `cm discover` reads the turns nobody understood and proposes corpus changes:

```bash
node bin/cm.mjs discover --bot ../my-bot --cluster
```

It writes `capture/discovery/proposed-corpus.json` and `PROPOSED-CORPUS.md`, and applies nothing. Show the owner;
only the owner decides what goes into the draft. `--name-clusters` asks a model to name each cluster, through a
module you supply (`CM_DISCOVER_MODEL`); without it, or in CI, it refuses and sends nothing.

**Live runs (opt-in).** `cm live` runs your scenarios through the generated app against a real model, several times
each, and reports how often each one came out clean and how consistent the runs were. It uses your own model and key,
and refuses unless every one of these holds: `CI` unset, `CM_LIVE=1`, `--confirm-live`, `CM_MODEL` and
`AI_GATEWAY_API_KEY` set:

```bash
CM_LIVE=1 CM_MODEL=<model id> AI_GATEWAY_API_KEY=<your key> \
  node bin/cm.mjs live --bot ../my-bot --runs 10 --confirm-live
```

Without them it stops before sending anything: `cm live: refused: set CM_LIVE=1 to allow a live run with the real
provider; nothing was sent.` Fewer than 10 runs are labelled a smoke test, 10 to 29 indicative, 30 or more measured.

**Advisory verifier (opt-in).** `cm advise` asks a model of another family than the bot's to judge plain-language
criteria on recorded turns, and keeps only answers that quote the transcript exactly. You supply the provider as an ES
module (`CM_ADVISOR_PROVIDER`) and set `CM_ADVISOR_MODEL`, `CM_ADVISOR_FAMILY` and `CM_RUNTIME_FAMILY`; it refuses in CI
or when the two families are equal:

```bash
node bin/cm.mjs advise --bot ../my-bot --transcripts 'transcripts/*.json' --confirm-model
```

An advisory is a second opinion, never a finding. A criterion no rule covers that the advisor flags goes to
`evals/observations.json` as a candidate for a new rule, for a person to read. Live runs and advisories cost money and
send transcripts to a provider, so they run only when the owner says so.
