# Attribution gates and the certainty wire guard (PLAN step 54)

Files: `scripts/lib/certainty.mjs`, `scripts/lib/g2-attrib.mjs`, the phone layer of `scripts/lib/links.mjs`
(`findPhones`), the wire guard in `runtime/template/lib/transforms.ts`.

## What it does

`certainty.mjs` is one code for G2 and the wire guard (SPEC 16.5). `attributionContext` rebuilds the figure licence of a
turn with its sources, so each figure knows the facts, tool calls and content keys that license it. `judgeSentence`
judges one sentence: a figure licensed only by non-firm facts keeps a marker of its class in its claim window and has no
booster (015); a firm figure softened by a hedge is a WARN (016); an evidential attributes only an attributed fact whose
source is named (017); a figure of a fact with companions travels with an anchor of each (018). `unfoundQuotes` finds
quotations of four words or more that nothing in the session said (019). `guardPhones` checks phone tokens (at least
7 digits, not an ISO date or a time) against licensed phones (020). G2's `judgeAttribution` also checks binding order:
a figure licensed only by a same-turn lookup is licensed by an earlier step (021, from `text_span`). At the wire each
sentence goes through the phone layer first, then the figure licence, then the certainty and omission layer, which
replaces a failing sentence with the first candidate fact's statement.

## Inputs and outputs

A turn context; findings and G2's `attribution` coverage rows. At the wire: the guarded text and `guard` entries of kind
`phone`, `certainty` or `omission`.

## Rule ids

CM-GROUND-015 to 021 (019 also in G3 through CM-UI-003).

## Tests

`fixtures/ground18/ground18.test.mjs` (one-fault fixtures, the regression corpus, the guard at every stream split),
the template's transform tests. Reading: D-098 to D-100, D-219 to D-229, D-252.

## 1.8.1 (PLAN step 59; D-287, D-291)

CM-GROUND-018 counts an anchor only with no profile negation right before it (`certainty.mjs anchorHeld`).
CM-GROUND-021 maps figure offsets back through NFKC per code point (`g2-attrib.mjs originalOffsets`), or writes a SKIP
for the turn; fixture `CM-GROUND-021-ellipsis`.
