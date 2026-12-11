# Lock authoring: drafting entries with provenance

How the agent turns candidates and interview answers into lock entries (SPEC 6.3 to 6.4, 7.5). G0 judges the result.

## Before you write

- Start from `capture/lock-skeleton.json`. Copy its `sources` (check each `rung` and `visibility`) and keep only the
  candidate facts you can name a topic for.
- Read the interview record. An unanswered question is a gap, not an invitation to guess.
- Emit the `<spec_adherence>` block (the bot's `SKILL.md`, section 2) before writing a flow, approved content, a
  component or a scenario. A line you cannot fill is a capture gap.

## The source ladder

Highest rung wins (`sources[].rung`): 1 owner interview and approved policy; 2 the live product or site; 3 the
knowledge base or manual; 4 marketing copy; 5 reference bots; 6 engine defaults.

## Every entry

- **Provenance on everything that lists it.** `source_ids` and `spans` for source facts, `interview_ids`
  (`int-01#q11`) for owner answers, `class: default` only for engine defaults the owner accepted.
- **Evidence classes never move up** without new evidence: `verbatim` (word for word, a substring of a candidate in
  the span), `restated`, `owner`, `inferred` (blocks `production-ready` until the owner confirms), `default`.
- **Every figure traces.** A price, time, date, count or contact in a statement, `value` or approved content must
  equal a figure inside its spans or a cited interview answer (CM-LOCK-018). A span names a source paragraph
  (`references/capture.md`).
- **Conflicts are recorded, never averaged.** Both values stay, the fact gets `status: conflict`, and a decision
  picks one (or `resolution` names a rule a source itself states, which still needs an owner decision for
  `production-ready`).
- **Gaps are explicit.** `status: gap` with `gap_handling: { action: handoff | say, content_ref }`.
- **Internal knowledge stays internal.** `visibility: internal` for anything that shaped the design but must never
  reach a user.
- **Approved content is the owner's words.** Disclosure, hand-off and gap lines need the owner's approval (q14, q26).
  Changing approved content later is a major change.

## Voice: free or approved (SPEC 6.4.26)

`voice.default` is `free` (what `cm init` writes); a flow (`flows[].voice`) or a node (`voice`) can override it. Choose
knowingly. **Free voice** sounds natural and answers questions you did not script, within the facts you captured, and
a gate checks every figure, link, claim and banned phrase, but not the tone or the correctness of figure-free wording
(blind spot 8). **Approved voice** says only what you approved, word for word, so it sounds rigid, you must write and
approve every line before the bot runs, and every unforeseen question gets the fallback line. G0 warns once per
approved scope (CM-LOCK-032) and lists as an ERROR every node or `answer` handler in approved scope with no approved
content (CM-LOCK-033). Some content is approved in every voice: the disclosure and opener, crisis and trigger lines,
commitment success, failure and refusal lines, privacy purposes, gap, forbidden-topic, off-topic and switched-off
lines, repair lines and the fallback, and labels. A lock below schema 1.2.0 with no `voice` section reads as approved
for its nodes, and `voice: model` on a node is the old name of `free` (`cm freeze` rewrites it).

## Lock schema 1.5.0: what each new entry needs

A new lock is written at schema 1.5.0. An older lock still validates; the rules that need the new fields write a SKIP
until it moves (GUIDE section 15 lists what to add). Each item below is judged by G0 unless said otherwise.

- **Facts.** A `key` on every fact with a value: two current public facts with the same key and switch case must agree
  (CM-FACT-002). `certainty` only where the source hedges (`approximate`, `hedged` or `attributed`, with the cue word
  from `references/markers.md` in the statement; CM-FACT-006, 007): capture's `certainty_hint` is a proposal the owner
  confirms (q08), never a decision. `companions` for a caveat that must travel with the figure, each with anchor words
  found in the statement (CM-FACT-008). `criticality` (`safety`, `financial`, `legal`) where a wrong answer costs
  more: it raises the severity of a finding about that fact. A new value can replace an old one by supersession: the
  new fact lists the old one in `supersedes`, the old one gets `status: superseded`, and both keep the same key
  (CM-FACT-001).
- **Never draft from a corrected figure.** A figure the source itself corrects is `repaired` in the candidates; state
  the later one (CM-FACT-004).
- **Intents.** Each intent names one leaf of `intent_taxonomy` (roots `dialog` and `oos` required). Keep existing ids;
  a new id with a dot equals its path. Each intent's `must_not_match` holds a must-match sentence of each sibling, and
  `intent_taxonomy.oos_corpus` at least 10 sentences per language that fire nothing. A real overlap is settled by a
  `precedence` record with an approved decision, never by deleting corpus sentences.
- **Terms.** A concept has a preferred label, alternatives, hidden and forbidden labels and a definition. A forbidden
  label never appears in approved content, records, register examples or closings. `cm terms expand` proposes the
  phrases a recogniser's terms are missing; the owner applies them.
- **Refusal shape.** Every refusal, fallback, gap, forbidden-topic, off-topic, switched-off and `scope.out` line, and
  every refusal-code line of a tool or commitment, has a `shape`: `reason`, `alternative` and `person` (`route` and
  `text`), each a substring of the line's text (CM-LOCK-046). When the grounds may not be disclosed, keep the reason
  general and set `reason_general: true` with the `decision_id` of the approved decision that says why. A refusal
  shows no hand-off card: the person route is in words, and a `protest` trigger (action `offer-handoff`) offers the
  hand-off when the user protests.
- **Registers and closings.** Each register has a moment (`when`, `when_text`), an example with no figure or digit,
  within the style's `max_words_per_turn`, and a test type (CM-PERSONA-008). A closing names its approved line, and a `close` intent has a recogniser
  (CM-FLOW-007).
- **Scenarios.** Type them (`direct`, `missing`, `trap`, `hedge`, `pressure`): CM-REPLAY-014 asks for a direct, a trap
  and a pressure scenario per informational intent, a hedge per intent with a non-firm fact, and a missing one per gap
  and out-of-scope entry.

## Ids

`^[a-z][a-z0-9_.-]{0,63}$`, unique per section, never reused. A rename adds the new id and deprecates the old one
(`deprecated: true`, `replaced_by`) before the old one is removed in a later major.

## Then

`cm freeze --draft` (interview pending) or `cm freeze`, read every G0 finding, fix the lock, never the gate. The
change class is computed by freeze; every major change needs a `decisions[]` entry.

Freeze writes `provenance.bound`, the hash of each source an entry cites; never write it by hand. When a cited source
changes, the entry fails CM-FACT-003 until the owner has read the cited paragraph again and the entry is re-confirmed
with `cm freeze --reconfirm <fact id or content key>[,<id>...]`. With several changed entries, name them all in one
run, or re-confirm each with `--draft` and freeze once all are confirmed (a draft's confirmation carries into the next
freeze; GUIDE section 14). An edit to the entry's spans or sources never re-confirms it. Never re-confirm without the
owner.
