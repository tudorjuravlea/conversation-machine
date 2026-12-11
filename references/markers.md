# Marker lists: hedges, approximators, evidentials, boosters, corrections, predicates

A text profile may carry closed lists of the words that make a figure approximate, hedged or someone else's claim, the
words that strengthen a claim, and the words that correct a figure just written (SPEC 31.2). The gates use them to
check that a reply keeps the certainty of the fact it states (CM-FACT-006, 007; CM-GROUND-015 to 017), that a quote is
real (CM-GROUND-019) and that capture does not take a corrected figure for the right one (CM-FACT-004, 005). The
built-in `en` profile ships the lists below (D-106); an external profile carries its own, in the same format.

The lists are this project's proposals, built from the English cue inventories the research names (section 3 of
`docs/research/TAXONOMY-GROUNDING-RESEARCH.md`), not a published lexicon. Their corpus pins them, negatives included.

## How a list is used

- **Literal phrases, never patterns.** Each entry is matched on the match fold (NFKC, format characters removed, case
  and diacritics folded, runs of white space collapsed, typographic apostrophes read as `'`) at word boundaries. "about"
  matches "ABOUT" and "about," but never "thereabout" or "throughout". No entry is a regular expression (6.3).
- **Claim-scoped.** A list is read only inside a claim window around a figure, or between two figures, never over a
  whole reply. Outside the figure's clause the ambiguous words have low precision, so the lists stay silent there.
- **Claim windows (31.1 A4, D-097).** An approximator counts when it lies within the 3 word tokens before the figure or
  the 2 after it, inside the figure's sentence: "the tour lasts **about** 90 minutes", "90 minutes **or so**". A hedge,
  an evidential or a booster counts anywhere in the figure's sentence. A phrase must lie wholly inside the window, so a
  four-word approximator before a figure can never count; keep approximators short.
- **Between two figures (31.1 A2).** A correction counts when it lies between a figure and the next figure of the
  same kind, at most 4 word tokens apart, the marker included: "20.00 EUR, **no**, 25.00 EUR". A predicate verb between
  them ("20 EUR, sorry, the deposit **is** 25 EUR") makes the repair ambiguous, which goes to the owner (CM-FACT-005).

## The classes

| Class | What it marks | Used by | `en` entries (examples) |
|---|---|---|---|
| `hedges` | the figure may not hold: epistemic forms only | CM-FACT-006, 007; CM-GROUND-015, 016 | "may take", "is expected to", "usually", "probably", "in most cases" |
| `approximators` | the figure is not exact | CM-FACT-006, 007; CM-GROUND-015, 016 | "about", "around", "roughly", "nearly", "or so", "an estimated" |
| `evidentials` | someone else says so | CM-FACT-006, 007; CM-GROUND-015, 017 | "according to", "reportedly", "is said to", "says", "we were told" |
| `boosters` | the claim is made stronger | CM-GROUND-015 | "definitely", "exactly", "always", "guaranteed", "of course" |
| `corrections` | the next figure replaces the last | repairs.mjs; CM-FACT-004, 005 | "no", "sorry", "I mean", "or rather", "actually", "make that" |
| `predicates` | a second claim, not a correction | repairs.mjs (ambiguity) | "is", "costs", "takes", "opens", "requires", "comes to" |

The full `en` lists are in `scripts/lib/profiles/en.json` under `markers`.

**What the `en` lists leave out on purpose.**

- The bare modals "can", "may", "could", "should", "will", "would". In "you can book" or "you may bring a guest" they
  mean ability or permission, and the research measured very low precision for them. Only the epistemic forms are
  listed ("may take", "may vary", "could be", "might").
- "some", "close to", "up to", "at least": "some of the 3 rooms" and "close to 3 entrances" are not estimates, and a
  bound is a firm statement.
- "rather" alone: "25 EUR rather than 20 EUR" is a contrast, not a correction; "or rather" is listed.
- Bare "claims", "states", "reports": "Claims take 5 days" and "the United States" are not attributions; the forms
  "claims that" and "states that" are listed.

**Known limits.** A list word inside the window can still be used in another sense ("ask us about the 3 plans"), and a
"no" between two prices can be a negation ("20 EUR and no more than 25 EUR"). The window keeps these rare; the
regression corpus measures them. A paraphrase that drops a hedge without a figure is not seen at all (blind spot 18).

## Quotes and stop words

- `quotes`: pairs `[open, close]`. Text between a pair is a quote (CM-GROUND-019 checks quotes of 4 words or more).
  `en` lists straight `"` and curly `“ ”`. Single quotes are left out: `’` is also the apostrophe of "don’t".
- `stopWords`: words discovery ignores when it clusters messages (31.8). No gate reads them.

## The corpus

`<lang>.corpus.json` carries a `markers` object. `cm profile-check` runs every case through `scripts/lib/markers.mjs`;
one wrong case fails the profile.

| Part | Minimum | Case | Checked |
|---|---|---|---|
| each class the profile lists | 20 cases, at least 10 positives and 10 negatives | `{ text, figure?, expect: <class> \| "none" }` | a marker of the class inside the claim window of `figure` (the figure as written in `text`), or anywhere in `text` without one |
| `repairs` (when `corrections` is listed) | 15 repairs and 15 non-repairs | `{ text, expect: "repair" \| "none", why? }` | a correction between two figures of one kind, at most 4 tokens apart |
| `quotes` (when the profile has `quotes`) | 10 cases | `{ text, expect: [inner, ...] }` | the quoted texts, in order |

Non-repairs should cover ranges ("20 to 25"), alternatives ("20 or 25"), negations ("no 20k limit, 25k cap"), two kinds
and distance. Negatives should cover the ability and permission modals, the same words inside longer words, and the
marker outside the window (another sentence, more than 3 tokens before). Strike-through, negated figures and
ambiguity are the repair detector's (`scripts/lib/repairs.mjs`), not the list's, and are not judged here.

A corpus that carries cases for a class the profile does not list fails, so a list cannot be removed without its cases.
A profile without `markers` needs no marker corpus; a lock that uses a certainty class in that language fails
CM-FACT-006 instead.

## Adding lists to an external profile

1. Add `markers` (any of the six classes), and `quotes` if the language has its own marks, to `<lang>.json`.
2. Add the `markers` corpus to `<lang>.corpus.json` with at least the minimums above, written from real sources in
   that language, negatives first.
3. Run `cm profile-check --profile <path>`; it must exit 0.
4. Re-freeze the bot: the profile's hash is part of the lock (CM-LOCK-003), and a changed list is a major change.

`fixtures/profiles/external-es/profiles/es.json` and `es.corpus.json` hold a worked Spanish set (lists and corpus):
the external `es` profile of the external-profile test bot. An external profile's precision is as good as its author's lists and
corpus (blind spot 11).

## Sources

- Baradziej, "Do large language models keep the hedge?", Frontiers in Language Sciences, 2026: hedge loss in model
  summaries, and the precision of a deterministic lexicon by class.
- Farkas et al., "The CoNLL-2010 Shared Task: Learning to Detect Hedges and their Scope in Natural Language Text",
  CoNLL 2010; Vincze et al., "The BioScope corpus", BMC Bioinformatics 9 (Suppl 11), 2008: English hedge cues.
- Shriberg, "Preliminaries to a Theory of Speech Disfluencies", PhD thesis, University of California at Berkeley,
  1994: reparandum, editing term and repair.
