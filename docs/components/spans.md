# Spans (PLAN step 13a)

File: `scripts/lib/spans.mjs` (and `extract.mjs`, which now records each candidate's `line` and `endLine`).

## What it does

`resolveSpan(span, snapshot)` resolves a `lines` span (1-based, at most 20 lines, inside the file) or a `quote` span
(occurring exactly once) and returns the extracted candidates the span touches. G0 uses it for the figure trace
(CM-LOCK-018), verbatim text (019), span validity and presence (025) and source-rule resolutions (026).

## Tests

`fixtures/lib/r3fold.test.mjs` (the R3 digest case: a figure outside the span fails, inside passes; a 21-line span
and a twice-occurring quote fail), fixtures CM-LOCK-025 and 026. Reading: D-041.

## 1.4.0: paragraph spans (PLAN step 27; SPEC 6.3, C-43, C-49)

`normaliseSource`, `splitParagraphs` and `paragraphsOfLines` implement SPEC 6.3's paragraph split. `resolveSpan`
resolves `{ paragraph }`, `{ paragraph, quote }` (quote once in the paragraph) and `{ quote }` (once in the file, inside
one paragraph); a paragraph over 25 lines or 2,000 characters needs a quote and narrows to the quote's candidates. The
`lines` form never resolves (`deprecated: true`, with the covering `paragraphs`): CM-LOCK-025 reports it with a fix
text naming the paragraphs and a replace patch when exactly one paragraph covers the lines and it needs no quote.
`candidatesWithParagraphs` gives capture each candidate's paragraph; the lock skeleton cites paragraphs. A span moved
from `lines` to `paragraph` on the same source is a patch change (`change-class.mjs`). The makerspace, its twin and the
features base were migrated by applying the fix patches (one span covering two paragraphs was set by hand to the
paragraph holding its figures) and re-frozen (makerspace 2.0.1, patch); hand-written transcripts were re-stamped to the
new hash. Tests: `fixtures/lib/spans-paragraph.test.mjs`, `fixtures/lib/r3fold.test.mjs`, fixture
`fixtures/lock/CM-LOCK-025-lines` (its patch is checked by CM-META-007).
