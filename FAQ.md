# FAQ

## Who is this for?

Conversation designers, product managers and engineers who build chatbots with an AI coding agent and need the bot to
keep its agreements. You run commands in a terminal and read their output. The agent writes the lock drafts, flows and
fixes; the gates judge them.

## Do I need to be a developer?

You need to be comfortable in a terminal. The [guided tour](GUIDE.md) uses `node`, `cp` and a text editor, nothing
more. Building a real bot goes through an AI coding agent, which does the code work. A developer helps when you deploy
the generated app.

## Do I need a model API key?

Not for the engine. No gate calls a model, and the scenario replay uses a scripted mock model. The generated app runs
without a key too: with no model configured (`CM_MODEL` unset) it uses an offline model that ends every call at once,
so approved and flow turns work and turns that need the model fall back: the user sees the lock's approved fallback
line (`repair.fallback`) and the repair ladder's first question, never silence. To talk to a real model, set
`CM_MODEL` to a model id the `ai` package understands, with that provider's credentials in your environment or in
`app/.env.local` (git-ignored, and on G1's allow-list of framework files, so it does not fail CM-DERIVE-004).

Two optional commands do call a model, and only with your own settings: `cm live` (live runs of your scenarios, with
`CM_LIVE=1`, `CM_MODEL` and `AI_GATEWAY_API_KEY`) and `cm advise` (a second opinion from a model of another family,
through a provider module you supply in `CM_ADVISOR_PROVIDER`). Both need an explicit confirmation flag, refuse to run
in CI, send nothing until every setting is in place, and never change a verdict (GUIDE section 17).

## How do I record a live conversation?

Run the app with `CM_RECORD_DIR=<folder>` set. After every turn the app writes the session's transcript to
`<folder>/<session id>.json`, in the format the gates read, with `origin: "recorded-live"`, the lock and app manifest
hashes, and the user's values replaced by placeholders. Move it into the bot's `transcripts/`, run
`cm lint --transcripts`, read it, and have the owner approve it in `transcripts/approvals.json`. GUIDE step 8 walks
through it. Unset, the app records nothing.

## Do I need Claude?

The skill template that teaches an agent to work through a lock is written for Claude Code. The gates are plain
command-line tools with no model inside. Any agent that can read a markdown skill and run commands can drive them.

## What is the conversation lock?

One JSON file, `conversation-lock.json`, with a sha256 beside it. It holds the bot's facts with their sources, the
approved lines, the intents, the flows as state machines, the tools, the widgets, the commitments, the privacy rules,
the hand-off channels and the style rules, in every language the bot speaks. It is frozen: a change goes through
`cm freeze`, which records a change class and a lineage entry. Everything else is derived from it or checked against
it. The full schema is `conversation-lock.schema.json`, and `docs/SPEC.md` section 6 explains every field.

## Can the model still write its own answers?

Yes, where the lock allows it. In free voice (the default), the model writes the turn in its own words. It can use
only the tools allowed in that state, and it states only the facts it was given for that turn. Before every model
turn the server picks the relevant facts from the lock itself, using the lock's fact topics and their recognisers, and
records them in the transcript as a `facts_lookup` call with `by: "server"`. The model may look up more facts with
`facts_lookup`. Every figure it writes must be licensed by a tool result or approved content. Steps in approved voice
are played from the lock word for word. The model narrates; the rules decide what happens next.

## What is the difference between free voice and approved voice?

The lock sets a voice for the whole bot, for a flow or for a single step (`docs/SPEC.md` section 6.4.26).

- **Free voice** sounds natural and can answer questions nobody scripted, within the captured facts. Each free step
  is one model call. The gates still check every figure, link, claim and banned phrase. In a flow, a step whose
  model turn fails its checks shows the step's approved line instead. No gate judges the tone.
- **Approved voice** shows only exact approved text, and no model writes that turn. It is rigid: the bot sounds
  scripted, every line must be written and approved before the bot runs, and every unforeseen question gets the
  fallback line.

Some content is approved in every voice: the disclosure and opener, crisis lines, refusals, privacy purpose lines,
the repair lines and the fallback. G0 reports a CM-LOCK-032 WARN for every place where approved voice is in force, so
nobody picks it without seeing the cost. The WARN does not lower the status. The practice bot shows five: it keeps
approved voice on the booking's name, e-mail and confirm steps, on its no-slots line, and on the anonymous feedback
flow.

## Why can the model not confirm a booking?

Because a sentence is not a booking. The model has no write tools. A commitment happens only when the user acts on a
rendered confirm card, and the server checks a token minted for that card. A transcript where the bot says "you're
booked" without a commit fails CM-COMMIT-010. This is the rule people notice first, and the one that matters most.

## What happens when the bot does not know something?

It hands off to a person. An unknown fact becomes a hand-off, never a guess. Every ask, confirm and show node in a
flow must have a human route (CM-HANDOFF-001), and a user who asks for a person must be offered one on the next turn
(CM-HANDOFF-002). Escalating to a human counts as success.

When the bot refuses, or the answer is not in its sources, the line says why, offers an alternative and names a way
to reach a person, in words. Where the grounds may not be disclosed (a credit decision, say), the reason can stay
general, backed by an approved decision. The refusal shows no hand-off card; if the user then protests or gets
annoyed, the bot offers the hand-off on its next turn (GUIDE section 16).

The hand-off card carries a brief for the staff: a structured part, an AI summary the user can untick, and quotes from
the conversation that the user ticks to include. It can also have a contact field, such as an e-mail address. Nothing
is sent until the user presses Send on the card.

## Can a user give feedback without giving their name?

Yes, when the lock has an anonymous feedback flow. In the practice bot, "I want to give anonymous feedback" opens it.
The bot asks for the feedback, then shows a card that quotes it and offers three choices: "Yes, anonymously", "Yes,
with my name" and "Don't send". Only a press on the card sends it. A typed "yes" never does. Sent anonymously, the
feedback reaches the organisers with no name, no contact details and no link to the conversation.

## What can the bot show besides text?

Widgets declared in the lock: option chips, fact cards, slot pickers, confirm cards, the hand-off card, and six card
kinds filled from approved lock records: profile, cover, checklist, community, calendar and kanban. The model picks a
record and may add a short lead line without figures; it never writes the card's content, figures or links. A link
on a card opens through the server's gesture endpoint, and images come only from the lock's image links. The
generated app's content security policy lists their hosts and no others.

## What do the statuses mean?

- `blocked`: a gate failed, could not run, or judged nothing.
- `concept-ready`: every gate passed. Some clearances are still owed: an approved golden transcript per flow and
  intent, an owner decision, an escalation channel still pending, or a lock in `draft`.
- `production-ready`: every gate passed, nothing is owed, the coverage floor is met, and every flow and intent has an
  approved golden transcript recorded from a live session.

## Why does a hand-written transcript never count as a golden?

A golden is evidence of what the live bot did. A transcript written by hand, or produced by the replay with a mock
model, is evidence of what someone expected. Both are useful as tests. Neither is evidence of live behaviour, so
CM-APPROVE-001 refuses them as goldens. Verify reads the origin from the transcript itself, never from the approval
record.

## Can it prove that a recorded transcript is genuine?

No. A recorded transcript proves consistency with the lock, not that the deployed bot produced it. Approvals and the
interview record are files an agent could write. Verify checks their shape, hashes and origins, and every report says
that they are self-attested. [docs/BLIND-SPOTS.md](docs/BLIND-SPOTS.md) lists this and the other limits.

## Which languages does it support?

English. The engine ships one built-in text profile, `en`, and the practice bot speaks English only. A text profile
holds a language's sentence and question marks, number words, digits and baseline corpora. Any other language comes
as an external profile in the bot folder, declared in the lock with `meta.profiles_path`; the engine never needs to
know which languages a bot speaks. `cm profile-check --profile <path>` validates it and runs its corpus with the same
code as the built-in. The gates are only as strong as that corpus. `fixtures/profiles/external-es/` is a worked
example: a small bot whose Spanish is an external profile.

## Can I capture from a live website or a PDF?

A website, yes: `--from website:<https URL>` crawls a site politely and `--from url:<https URL>` takes one page. Each
page is kept as its HTML and a Markdown conversion, and the gates read the stored snapshot, never the live page
(GUIDE section 12). Pages whose text is built by JavaScript are flagged, not guessed. A PDF, no: version 1 refuses it
with exit 2; save its text as `.md` or `.txt` first. Local `.md`, `.markdown` and `.txt` files always work.

## What does the severity on a finding mean?

How much harm the finding could do to a user who trusts the answer: `critical` (safety, unrecoverable money, a
phishing route, a commitment that never happened, personal data), `high` (a wrong figure or date, a dropped caveat, a
missed hand-off), `medium` (structural faults) or `low` (wording and style). Findings are listed most severe first,
and a `SEVERITY:` line counts them. It does not change the verdict: any ERROR fails, whatever its severity (GUIDE
step 3).

## Will the engine ever change my lock by itself?

No. Only `cm freeze` writes the lock, and only when you run it. `cm terms expand` and `cm discover` write proposals
beside the lock; `cm analyse` and the reports write under `.report/` and `.analytics/`. The owner reads a proposal,
edits the draft and freezes, and the gates judge the change like any hand edit. When a captured source changes,
freeze keeps the old hash until the owner re-confirms each entry with `cm freeze --reconfirm <id>[,<id>...]` (GUIDE section 14).

## Can I see how the bot does with real users?

Record live sessions with `CM_RECORD_DIR`, then run `cm analyse --bot <dir> --logs <folder>`. It redacts every
transcript before storing it and measures, per intent, how often a turn was not understood, how often users
rephrased or asked for a person, and how sessions ended. `cm report intents` adds those rates to each intent, and
`cm discover` proposes corpus changes from the turns nobody understood. All of this is measurement: it never changes a
gate's verdict.

## Why are the gates so strict about one extra space in a prompt?

Because the gate cannot tell a harmless edit from a harmful one, and a person reviewing a diff at speed cannot either.
Derived files are a pure function of the lock. To change one, change the lock and derive again. G1 then passes, and
the change is recorded where it belongs.

## Why not use a model to judge the transcripts?

A model judge gives a different verdict on another day, and nobody can say why. These gates give the same verdict on
the same input, with a rule id. What a deterministic rule cannot judge, such as tone or empathy, is listed as a blind
spot for human review instead of being guessed at.

## The agent says the bot is fine. The gates say it is not. Who wins?

The gates. Findings go back to the agent with the rule, the file and the turn. The fix loop runs at most four rounds,
keeps the best result and reverts a fix that makes things worse. If it does not converge, it reports "not converged".
Deleting a transcript, editing an `expect` block or loosening the lock to make an error go away is not a fix; it needs
an owner decision.

## How do I put a bot online?

Follow `docs/components/deploy.md`. A generated app limits requests per client, per conversation and per day, refuses
large bodies, checks its configuration at boot, answers `GET /api/health`, and sends strict security headers, all set
through `CM_*` environment variables. Add an approved `limit.reached` line to the lock so a limited user reads a real
sentence. Before a public demo, run the card's staging check that a made-up client header cannot dodge the rate limit,
and set the model provider's spending cap.

## Does it run on Windows?

Not tested. macOS and Linux with Node 24 are the supported platforms.

## Is my bot's content safe if the engine is public?

Yes. Your bot folder lives outside this repository, and nothing in the engine reads it unless you pass `--bot`. The
engine holds only the fictional practice bot. `cm release-check` sweeps the engine for private terms, secrets,
home-directory paths and private paths before every release.
