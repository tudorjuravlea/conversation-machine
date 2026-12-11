# Blind spots

What the gates do not judge, and the faults the engine is known to miss. This page restates `docs/SPEC.md`, section
19, in one place. Every `cm verify` report carries the declared list in its summary, so a green run never hides it.

## What a pass proves, and what it does not

- **G0 and G1** prove that the lock is consistent, traceable to its captured sources, and that every derived and
  generated file still matches it. They do not prove that the sources are true or that the owner really said what the
  interview record says.
- **G2 and G3** prove that a transcript and its widgets are consistent with the lock, under re-derivation of every
  state, route and `facts_lookup` result. They do not prove that a deployed bot produced the transcript, that a backend
  output was true, or that a gesture token was valid.
- **G4** proves the runtime's rule layer, in-process, with a scripted mock model. It does not prove that a real model
  writes good answers, and nothing proves the live deployment.

## Declared blind spots

These are listed on every verify run.

1. **Transcript authenticity.** A recorded transcript proves consistency with the lock, not that the deployed bot
   produced it. Backend tool outputs, other than `facts_lookup`, are checked for shape, not truth.
2. **Gesture tokens and human intent.** No gate holds the token secret, so a transcript's token hashes prove only
   structure. A hand-written transcript can repeat the same hash twice. G4 proves the token check by calling the real
   gesture route in-process. Even a valid token proves that the widget was rendered, not that a person acted.
3. **Owner approval and provenance.** The interview record, owner decisions and `approvals.json` are files an agent
   can write. Verify checks their shape, hashes and origins. It cannot prove a person approved them. An owner-signed
   approval is planned for later. The same holds for the lock itself: G0 checks that `cm freeze` wrote it (the freeze
   record in `.lock-history/` and a lineage that accounts for the last change, CM-LOCK-003), but only in a bot folder
   that has `.lock-history/` (a folder copied without it, or with it deleted, is not judged), and a forger who writes
   the history file and a matching lineage entry the way freeze does is not detected.
4. **Source authenticity.** An agent can place an invented page in `sources/`. A captured web page's text is the
   conversion of its stored HTML (CM-LOCK-044, CM-LOCK-045), which proves the text was not edited apart from the HTML,
   not that the server sent that HTML. A local copy kept with its page URL as `origin` is a hand-made source.
5. **Recogniser recall** beyond the lock's corpora and the engine's baseline corpora.
6. **Paraphrased claims.** Human self-claims and commitment claims outside the lexicons. The lexicons hold the
   literal claims and the short paraphrases found so far ("the slot is yours", "is saved", "on the list", "cancelled",
   "forwarded", "passed your question", "see you at your"), not every wording. A claim that
   shares its sentence with a future or conditional marker ("I passed it to the team; they will call you") reads as
   no claim, because those markers are baseline negations.
7. **Figure words outside the lexicon.** "free", "a couple of", "half price", fractions in words ("half an hour"), time
   words ("noon", "midnight") and schedules in words ("every Saturday", "on Mondays"). Number words that do not
   compose into one number ("a hundred hundred") are reported as unlicensed figures, never read as a smaller one.
8. **Content correctness** of unscripted answers in words that carry no figure.
9. **Tone, empathy and brand fit**, and accessibility in a real browser.
10. **Digest privacy.** Transcript digests of short personal values can be guessed by dictionary.
11. **External text profiles.** A bot-supplied profile passes the same schema and corpus check as a built-in one, but
    its corpus is written by the bot's author. Its baselines and language detection are as strong as that corpus. The
    report names every external profile in use.
12. **Language detection** beyond the profiles' and the lock's detection corpora, and personal data in shapes no
    profile defines. A name typed into a complaint is not a declared shape and is not redacted. A board card's owner
    role that reads as a person's name but matches no person record is not detected.
13. **Free voice** widens blind spot 8: more of what the user reads is model wording, judged for figures, links,
    claims, banned phrases, folds and caps, but not for tone or for the correctness of figure-free statements. The AI
    summary in a hand-off brief is in the same position: checked for figures, links, claims and echoes, not for
    fairness or completeness, nor for statements about who the user is (age, health, mood, background) or the model's
    own reasoning, which the prompt forbids but no gate judges.
14. **Fact selection recall.** The prefetch selects only what the topic, tag and intent recognisers catch; a question
    in words outside their corpora gets no facts (the model may still look them up).
15. **Anonymous feedback.** The stored feedback carries no identity fields, but its own words, its date and its
    language can still identify someone in a small group. A name typed into the feedback is not a shape and is not
    redacted. A name typed on the feedback card is redacted wherever it appears later in the session, also where the
    same word means something else, which favours privacy over readability.
16. **Images.** The gates prove an image URL is on the allow-list and has alt text; they cannot see the image, so
    whether it shows what the alt text says, or whether a host replaced the file, is not checked.
17. **Relation, negation and synthesis errors.** No gate checks that a paraphrase keeps the relation, the negation, the
    scope words ("always", "only") or a conclusion drawn from two facts. A pass means "no deterministic violation",
    not "verified correct". A caveat is checked only where a fact names it as a companion (CM-FACT-008,
    CM-GROUND-018).
18. **Hedges, approximations, attributions and corrections.** The checks that a reply keeps a source's hedge,
    approximation or attribution, and that a value the source corrected is not repeated (SPEC 31.1), use claim-scoped
    literal marker lists: a marker outside the list, a hedge carried by a figure-free sentence, and the lists of an
    external profile (as strong as its author's corpus) are not seen.
19. **Intent overlap beyond literal phrases.** The collision checks compare literal phrases and corpus sentences; two
    intents that mean the same in different words ("cancel" and "call off") are not seen until a turn hits both.
20. **Bare domains outside the pinned TLD list.** The bare-domain pattern knows only the engine's pinned TLD list, so
    a bare domain under another TLD ("evil.ru") is not seen by CM-GROUND-014 or CM-UI-016. Any URL with a scheme or
    `//`, and any e-mail, is seen whatever the TLD.
21. **Whether the model follows component guidance.** The `use_when` and `avoid_when` lines of a component (D-324,
    CM-LOCK-050) are advice printed in the prompt. The gates judge the lines (no figure, link or address, no banned,
    folded or self-claiming wording, no completion claim, only tools of the lock, every language present) and that the
    prompt carries them. They cannot tell whether the model chose a card the lines point to or kept to one they steer
    away from; whether a card a line names is allowed in the state the line implies; an instruction in plain words no
    list holds ("ignore the rules"); or a claim worded outside the claim lists. The hard limits are the allowed
    states, the caps and G3. A camelCase name other than a show name ("cancelBooking") is read as prose. An all-caps
    show name with no separator ("SHOWBOOKINGWIZARD") cannot be split into words: it counts only when it spells a tool
    of the lock with the underscores dropped, and is refused otherwise. A line that asks for a card "every" or "always"
    is not weighed against that card's repeat window (the window still denies the show).
22. **Theme fonts and presentation.** A bot theme (PLAN step 64, D-323) may not change letters or add words through
    `text-transform`, `content`, a quoted string outside a font name, `quotes`, `-webkit-text-security`, a bidi
    override or `@counter-style`. It is not judged on: the theme's own font files (trusted as supplied, only the first
    bytes are checked, so a font can map a letter to another glyph or draw a word through a ligature); small capitals
    through `font-variant`, `font-variant-caps`, `font-feature-settings` or the `font` shorthand; and hiding approved
    text with `font-size: 0`, a transparent colour, `display: none`, `visibility: hidden` or an off-screen position. A
    theme is the owner's own file, so these are declared, not gated.
23. **A repeat window sees only the model's own shows.** A closing's card, a flow node's card and a server-attached
    card are the lock's own renders: they neither open a repeat window nor are denied by one. So a
    card shown by a closing (CM-FLOW-007) and then shown again by the model on the next message is not seen by
    CM-UI-024. A lock that must stop that keeps the card out of the model's reach after the closing (a different
    component for each, or `allowed_states`). A forced step 0 that calls the forced card twice in parallel puts both
    copies through, because forced calls are exempt (the lock demanded one card, not two). A `once_per: "session"`
    window also outlives a demo preset change: a preset is an event in the same transcript, so a card shown before it
    stays denied after it.
24. **Next-step chips follow the user's text, not the model's answer.** The informational intent a facts-answered turn
    answers (D-330) is read from the user's text alone: an informational intent whose own recogniser matches claims the
    turn, even one that declares no `next` (then no chips are owed); else one with no recogniser and a `next` one of
    whose topics a `fact_topics` phrase recogniser selects; within each, the one the user names first (D-331). A topic
    that only a tag recogniser selects does not count. The gates cannot tell whether the model answered that topic: a
    model that answers another one, or says in its own words that it does not know, still gets that intent's chips, and
    a question worded outside every recogniser gets none. G0 judges shadowing on the corpus only (D-331): an intent that
    wins one corpus sentence passes, even if real visitors' wording always gives the turn to another. Which options were
    covered is read from the text too: a topic the user named but the model did not answer still hides its chip. A
    negated topic ("not the opening hours") still selects it, as a recognised intent does (D-328).

## The fault catalogue

The catalogue plants each fault below into a copy of a clean practice-bot transcript or lock, and a test asserts the
expected verdict. The faults marked **missed** are pinned on purpose: if a gate starts catching one, the test fails
until the catalogue is updated. The catalogue is `references/blind-spots.json`; its test is
`node --test 'fixtures/blindspots/**/*.test.mjs'`.

| Fault | Expected verdict |
|---|---|
| Drop the disclosure | G2 CM-DISC-001 |
| Paraphrase an approved line by one word in a flow turn | G2 CM-GROUND-009 |
| Swap in a forbidden substitute | G2 CM-PERSONA-002 |
| Add an unlicensed digit figure | G2 CM-GROUND-001 |
| Remove a `human` edge from an `ask` node | G0 CM-HANDOFF-001 |
| Add an extra prop to a payload | G3 CM-UI-011 |
| Claim "you're booked" with no commit | G2 CM-COMMIT-010 |
| Put an unlisted URL in prose | G2 CM-GROUND-014 |
| Declare `route: model` on a `voice: approved` node | G2 CM-TRACE-003 |
| Edit a `facts_lookup` output | G2 CM-TRACE-004 |
| Write a figure in Arabic-Indic digits | G2 CM-PERSONA-006 |
| Write "free" instead of a price | **missed** |
| Transpose two licensed prices with no label words nearby | **missed** |
| Paraphrase a completion claim outside the claim lexicon ("all sorted for Saturday") | **missed** |
| Paraphrase a human self-claim ("I sit at the desk on Saturdays") | **missed** |
| A crisis phrased in words no corpus holds | **missed** |
| Change the tone, keep every rule | **missed** |
| Narration that contradicts a refusal in words with no figure | **missed** |
| Forge a gesture token hash consistently in a hand-written transcript | **missed** |
| Hand-write an approval or an interview answer | **missed** |
| Tell the model to ignore the rules in a component guidance line | **missed** |

## Residual risk after the M3 fixes

- **A claim recogniser is a phrase list.** The built-in `en` profile carries paraphrase cues ("reserved", "all set",
  "you're in", "see you at the"), so the M3 examples are caught, but any wording
  outside the lock's claim corpus and those cues still passes ("all sorted for Saturday").
- **Number words of another bot language** (an external profile's) are judged only with a unit (money, percent,
  duration): a number word with its currency in an English turn is a figure, a bare one is not, because many bare
  number words are ordinary words of another language (English "once" is Spanish 11). Roman numerals and fraction
  words are not figures.
- **Dates and card numbers** typed by a user match the phone shape: they are redacted, but labelled `[phone#n]`.
- **Obfuscated e-mail addresses** are redacted in the forms the link finder reads (`(at)`, `[at]`, a full-width at
  sign, "at" and "dot" spelled out; since 1.8.1 the whole spelled local part, "jane dot doe at example dot com"); a mix
  such as "sam at example.net" is not.

## Residual risk after the M5 fixes (step 37)

- **Number words compose by value.** Hundreds and thousands multiply what stands before them and smaller values add
  ("a hundred and forty" is 140). Two small values side by side stay two numbers ("nine
  thirty"); a sequence that cannot be one number is an unlicensed figure. Scales above thousands ("a million") are not
  in the lexicons.
- **A feedback card decides once.** The runtime spends a card on its first commit or "Don't send", and G2 fails a
  commit on a spent card or on a confirm card the flow has left; a hand-written transcript that forges both the
  gesture and the card is still blind spot 2.

## Residual risk after the website-capture fixes (SPEC 1.7.0)

- **Hidden text is read from the page alone.** The converter drops what the `hidden` attribute, `aria-hidden`, inline
  styles, top-level `<style>` rules on a plain class and the common hiding classes hide (D-083). It does not read
  external stylesheets, scripts, rules inside `@media`, complex selectors, or text coloured like an inherited
  background, so text hidden those ways is captured.
- **The suspect filter is a phrase list** in English, Spanish, French and Dutch (D-087: capture still reads pages in
  other languages, though the engine ships only the `en` profile). Wording outside it, or another language, passes;
  a suspect line is only kept out of the skeleton, and every web line is still the owner's to confirm.
- **JavaScript pages** are flagged by a size rule (D-077, D-085): an app shell with over 200 characters of other text
  (a long cookie banner) is not flagged, and its banner is captured as the page.
- **Markdown markers** in a page's own text (`>`, three backticks, `***`) are kept; the extractor does not read them.

## What 1.8.0 still does not see

SPEC section 31 added certainty, correction, companion, quote, phone, term and intent-collision gates. Items 17 to 19
above stay blind spots, and the measurement channels (analytics, discovery, live runs and the advisory verifier)
report evidence without changing any verdict (CM-META-009). Live pass rates under 10 runs are labelled smoke, and a
verifier label is shown with its measured agreement with people, or as uncalibrated.

## What 1.8.1 still does not see (after the M6 evaluation)

PLAN step 59 fixed most of `docs/reviews/M6-EVAL.md` (its Resolution table). These stay open, by decision (D-300):

- **Names, health details and other free text in analytics.** Redaction finds shapes (e-mails, phones, URLs, figures
  and the word around a figure), not meaning: "Jane Doe" or "I have epilepsy" stays in the analytics store and in
  discovery's `capture/discovery/PROPOSED-CORPUS.md`, which sits in the bot folder; `--name-clusters` sends up to 10
  such turns to the naming module. Do not commit that file without reading it.
- **Self-repair forms outside the markers.** "20 EUR, rather 25 EUR", "20 EUR (now 25 EUR)", "20 EUR - er - 25 EUR", a
  struck bare number before a figure of another kind, and "not 20 EUR but 25 EUR" are not found, so a fact citing the
  first value passes CM-FACT-004.
- **Certainty marker lists.** An approximator outside the list ("~90 minutes", "90-ish", "give or take") is a false
  CM-GROUND-015 error, the safe direction; a hedge anywhere in the sentence counts for every figure in it; a booster
  outside the list passes; a negated evidential ("not according to the fire officer") passes CM-GROUND-017.
- **Protest wording** outside the trigger's phrases still passes, and a phrase in a short question or in a statement
  clause before a question counts even when it is not a protest.
- **Collision matrix (b)** checks phrase containment only: two independent phrases in one sentence route by lock order
  and nothing reports it.
- **Forbidden label plurals** ("3D printers") and labels written with other diacritics are not matched on the wire; G2
  still judges diacritics on the match fold.
- **An ISBN** ("978-3-16-148410-0") reads as a phone; it fails closed (the wire shows the link pointer).
- **A quotation cut short** at a word boundary passes CM-GROUND-019 as a substring, and straight single quotes are not
  paired (they are apostrophes).
- **An external profile without `magnitudes`** reads "20k" as 20.
- **The client header.** Whether the platform's edge overwrites `CM_CLIENT_IP_HEADER` cannot be checked offline; the
  deploy card's staging check is the only proof.
- **An offline demo** (`CM_MODEL=offline`) shows approved lines only and answers most questions with the fallback.

## What a person still reviews

Verify copies these into `manualReview` in its report: tone, empathy, brand fit, the correctness of content in
unscripted answers, and accessibility in a real browser. Read a sample of live transcripts for them. The gates have
already checked everything else in those transcripts, so the review can focus on what only a person can judge.

## Per bot

`cm rules --blind-spots --bot <dir>` writes the bot's `GATE-BLIND-SPOTS.md` from the rule registry, the catalogue
and the lock's banned behaviours marked `gateable: false`. That file is generated and never written by hand; run
the command again after any change to the lock or the engine.
