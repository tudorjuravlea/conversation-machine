# The minimal example: a small help desk

The practice bot (`examples/makerspace`) shows everything the engine can judge, and its lock is 90 KB. This folder is
the other end: the smallest lock that passes G0, for one language (English), built from one captured page
(`sources/website/faq.md`) and a four-answer owner interview (`capture/interview.json`). Start your own lock by reading
this one, not by adapting the practice bot: an adapted lock carries the practice bot's wording (its disclosure, its
bookings, its corpus questions) into your bot, and no gate can see that wording is about someone else's business.

## What is in the lock

| Section | What it holds here |
|---|---|
| `meta` | id, name, one language, `status: frozen`, the lineage `cm freeze` writes |
| `sources`, `interviews` | the captured page and the interview, each with its sha256 (G0 recomputes both) |
| `facts` | one fact (`fact.hours`), cited to the line of the page that states it |
| `approved_content` | every line the bot may say word for word: role, disclosure, opener, repair lines, fallbacks, hand-off lines |
| `intents` | `ask_hours` (answered from the `hours` facts) and `ask_topic` (runs the flow) |
| `flows` | `pick_topic`: ask for a slot, say the answer, end; plus the `human` hand-off node and its two exits |
| `slots` | `topic`, the one value the flow asks for |
| `scope` | what is in scope, what is out (handed off), and the off-topic line |
| `repair` | the generic fallback line and one no-match / no-input ladder |
| `escalation` | one confirmed hand-off channel (the desk mailbox) and two triggers: a person request and a crisis |
| `components` | the hand-off card, the one widget this bot shows |
| `persona`, `style`, `privacy`, `banned` | tone, word caps, what is never stored or sent, and what is never said |
| `decisions` | the one owner decision the lock cites |

It has no tools, no commitments beyond sending a hand-off, and no links.

## Try it

From the repository root:

```bash
node bin/cm.mjs lint --bot examples/minimal          # G0: exit 0
node bin/cm.mjs derive --bot examples/minimal --check # G1 on derived/: exit 0 (app/ not generated: one SKIP)
```

To see freeze build it from the draft, work on a copy:

```bash
rsync -a --exclude .report --exclude app examples/minimal/ /tmp/cm-minimal/
rm -r /tmp/cm-minimal/conversation-lock.sha256 /tmp/cm-minimal/.lock-history
node bin/cm.mjs freeze --bot /tmp/cm-minimal          # canonical lock, hash, freeze record: exit 0
node bin/cm.mjs lint --bot /tmp/cm-minimal            # exit 0
rm -rf /tmp/cm-minimal
```

Then change one thing at a time (a second fact with its cited span, a second intent) and run `cm freeze` after each
change. Each run prints the findings that block the lock, with the pointer and the fix; `references/lock-authoring.md`
explains provenance, and `conversation-lock.schema.json` is the full shape.
