# Slots, recognisers and facts_lookup (PLAN step 5)

Files: `scripts/lib/slots.mjs`, `scripts/lib/recognise.mjs`, `scripts/lib/facts.mjs`.

## What it does

`parseSlot` fills a slot deterministically (enum, email, name, option_ref by id or exact folded label, and so on). `matchRecogniser` matches literal phrases per sentence with negations in the same sentence; `corpusFailures` runs a corpus and a baseline; `recogniseAll` returns hits in priority order. `factsLookup` is the generated tool's pure output.

## Inputs

A lock, text, a language, a date.

## Outputs

Slot values, recogniser hits, `{ facts: [...] }`.

## Rule ids

CM-LOCK-007, CM-LOCK-021, CM-TRACE-004, CM-HANDOFF-002

## Tests

`fixtures/lib/modules.test.mjs`

## 1.3.0 (D-041)

- `facts.mjs`: `factsLookup(lock, { topic, tag? }, language, date, switches)` leaves out internal facts and facts whose
  `when` does not hold; `factTopics` and `factTags` read public facts only.
- `recognise.mjs`: trigger hits carry the action, content and channel of the case in force.
- `slots.mjs`: `listenValue` for `listen` enum slots (baseline negations honoured, E-015).

## 1.4.0: the server facts prefetch (PLAN step 30; SPEC 11.2; D-059)

`selectFacts(lock, { userText, state, previousTopics, language, date, switches })` returns `{ topics, tags, truncated,
facts }`: answer intents that fired, fact topics and tags whose recognisers fired, the node's `facts`, then
carry-over of the previous result's topics (one step, never chained); rows by `serverRows` (tag narrowing, one row per
fact, the `max_facts` cap, default 8). G2's CM-TRACE-006 recomputes it for every model turn of a lock that prefetches;
`licence.mjs` licenses a server result's rows. G0: CM-LOCK-034 (topics and tags of public facts, policy range; topic
and tag recognisers join CM-LOCK-007's corpus check), CM-LOCK-035 (WARN: an unreachable answer intent). Tests:
`fixtures/lib/select-facts.test.mjs`, `fixtures/transcript/trace006.test.mjs`, `fixtures/derive/prefetch-prompt.test.mjs`.
D-330 (PLAN step 73): an optional `tapped`, the intent a chip tap routed to (`transition.mjs` `pending.tapped`), puts
that intent's answer topics first, since a tap has no text for a recogniser. The informational intent a facts-answered
turn answers (`transition.mjs` `answeredIntent`) is read with the same recognisers on the user's text, but only an
intent's own recogniser or a `fact_topics` phrase recogniser counts, not a tag (E73-03); its `next` chips the turn then
owes. D-331: `matchRecogniser` also returns `at`, where the earliest counted phrase of the matching sentence starts, so
`answeredIntent` can let the intent the user names first win within a rule.

## 1.8.1 (PLAN step 59; M6-EVAL E6-10; D-288)

`matchRecogniser(rec, text, lang, folds, { protest: true })`, used for protest triggers by `recogniseAll`,
CM-LOCK-007 and CM-LOCK-046: a phrase in a question clause of more than four words, or right after a baseline negation,
does not count. The `en` baseline protest corpus gained paraphrases and question-form negatives.
