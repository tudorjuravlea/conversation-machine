# Discovery (PLAN step 55)

Files: `scripts/discover.mjs` (`cm discover`), `scripts/lib/discover.mjs` (n-grams, clustering, the proposal, merge
and split records). Schema: `corpus-diff.schema.json`. SPEC 31.8; D-113, D-114, D-230 to D-236.

## What it does

`cm discover --bot <dir> [--cluster] [--name-clusters] [--json]` reads only the analytics store that `cm analyse`
wrote (`<bot>/.analytics/store/*.json`, redacted text and the facts noted at ingestion) and the lock, and proposes
corpus changes. It never edits the lock. It is a measurement channel: no gate, no `cm verify` status and no dispatcher
reads its files or imports it (CM-META-009), and it never exits 1.

- Exit 0: the proposal was written.
- Exit 2: no store batch ("run cm analyse first"), an unreadable lock or batch, an invalid external profile, a usage
  error, or a naming refusal.
- Exit 6: the store holds no no-match user turn (nothing written).

A transcript id is read once, the first batch in name order winning. No-match turns come from the facts noted at
ingestion (`observed`, D-217); an entry without them is observed from its redacted text under its history lock.

## What it reads (D-230)

Tokens are the match fold of the stored text (with the lock's folds), split into words (an inner apostrophe kept) and
typed placeholders (`<NUM>`, `<EMAIL>` and the like, one token each, written back in capitals). The language's
`stopWords` are removed, for the n-grams and for the clustering.

## Output

`capture/discovery/proposed-corpus.json` (corpus-diff schema) and `capture/discovery/PROPOSED-CORPUS.md`:

1. **N-grams (always, D-231).** 1-, 2- and 3-grams per language over the no-match user turns. `count` is the number of
   turns holding the gram, not occurrences. Grams never cross a sentence boundary. Sorted by count, then by code unit;
   top 50 each; up to 5 store pointers (`<batch>/<transcript>#<turn>`). The refinement queue's third tier reads the
   same function (`ngrams`).
2. **Clusters (`--cluster`, D-232).** Seeds are the must-match corpora of the routing intents. A turn is a near miss of
   an intent when its mean token-set Jaccard with that intent's sentences is at least 0.5 and strictly higher than
   with every other intent. The rest are grouped by average linkage on Jaccard distance, merging while the closest
   distance is at most 0.5; groups under 3 are dropped. Ids `c1`, `c2`, ... by size.
3. **Operations (D-233).** RFC 6902, applied in document order without duplicates. A near miss adds its turn to the
   intent's `must_match` and the nearest sibling's must-match sentences to its `must_not_match`. A cluster adds the
   taxonomy nodes it needs (`oos.candidates.<id>`, only when the lock has `intent_taxonomy`) and a candidate intent
   with empty phrases: schema-valid, but it fails CM-LOCK-007 until the owner writes phrases, so it cannot be frozen
   unedited.

The owner applies a proposal by hand and freezes; every change passes the same gates as a hand edit.

## Naming (`--name-clusters`, D-235)

The engine holds no model code. `CM_DISCOVER_MODEL` is the path of an operator-supplied ES module exporting
`async nameCluster({ lang, turns }) -> { name, description }`; one call per cluster with the first 10 redacted turns.
Refused (exit 2, nothing loaded, called or written) when `CI` is set to any non-empty value or `CM_DISCOVER_MODEL` is
blank. `--name-clusters` implies `--cluster`. Names are cut to 80 and 300 characters, labelled `named_by: model`, and
change no operation. Tests use `fixtures/discover/fake-namer.mjs`.

## Merges and splits (D-234)

`cm discover` never proposes a merge or a split. `mappingOps(lock, { kind, from, to, date, decision_id, change_note })`
in `scripts/lib/discover.mjs` is the record format the owner uses when they decide one: a merge writes one
`broadMatch` row per retired intent (each deprecated with `replaced_by`), a split one `narrowMatch` row with two or
more targets (the old intent deprecated), the shapes CM-INTENT-008 accepts.

## Limits

- Average linkage is O(n³): fine for a few thousand no-match turns, slow beyond.
- Clustering is lexical: paraphrases that share no words stay apart.
- A model-written name is unchecked text; it is a label for the owner, never written into the lock.

## Tests

`node --test 'fixtures/discover/**/*.test.mjs'`: the fixed store's proposal is byte-identical across two runs; near
misses and new clusters as expected; the naming fake is not called without the flag and the variable; exit 2 with
`CI` set.
