# Proposed corpus changes for minimal-desk

A proposal from `cm discover` (SPEC 31.8): advisory, not applied, no verdict. The operations are in
`proposed-corpus.json` (RFC 6902, in document order; a sentence or node is proposed once, by the first entry that
needs it). Apply what you accept to the draft by hand, rewrite every placeholder (`<NUM>`, `<EMAIL>` and the like),
add the phrases that make the new sentences match, and freeze: the change passes the same gates as any hand edit.
A merge or a split of intents is recorded as an `intent_taxonomy.mappings` row with an approved decision (31.5,
CM-INTENT-008).

Store batches read: 2026-11-30-e985fded195a.

## N-grams of the no-match turns

### en, 1-grams (top 10 of 13)

- "bike": 3 turn(s)
- "keys": 3 turn(s)
- "lost": 3 turn(s)
- "parking": 3 turn(s)
- "room": 2 turn(s)
- "<NUM>": 1 turn(s)
- "blue": 1 turn(s)
- "book": 1 turn(s)
- "booking": 1 turn(s)
- "help": 1 turn(s)

### en, 2-grams (top 9 of 9)

- "bike parking": 3 turn(s)
- "lost keys": 2 turn(s)
- "<NUM> keys": 1 turn(s)
- "blue one": 1 turn(s)
- "book room": 1 turn(s)
- "booking room": 1 turn(s)
- "lost <NUM>": 1 turn(s)
- "parking spaces": 1 turn(s)
- "topic help": 1 turn(s)

### en, 3-grams (top 2 of 2)

- "bike parking spaces": 1 turn(s)
- "lost <NUM> keys": 1 turn(s)

## Near misses

- "book room" is a near miss of `book_room` (mean Jaccard 0.6667; 2026-11-30-e985fded195a/d1#1).
  - add /intents/2/recogniser/corpus/must_match/en/-: "book room"
  - add /intents/2/recogniser/corpus/must_not_match/en/-: "I need help with something."
  - add /intents/2/recogniser/corpus/must_not_match/en/-: "Can you help with a topic?"
  - add /intents/2/recogniser/corpus/must_not_match/en/-: "I want to pick a topic."
- "booking a room" is a near miss of `book_room` (mean Jaccard 0.5278; 2026-11-30-e985fded195a/d2#1).
  - add /intents/2/recogniser/corpus/must_match/en/-: "booking a room"
- "topic help" is a near miss of `ask_topic` (mean Jaccard 0.5; 2026-11-30-e985fded195a/d3#1).
  - add /intents/1/recogniser/corpus/must_match/en/-: "topic help"
  - add /intents/1/recogniser/corpus/must_not_match/en/-: "I want to book a room."
  - add /intents/1/recogniser/corpus/must_not_match/en/-: "Can I book a room?"
  - add /intents/1/recogniser/corpus/must_not_match/en/-: "Room booking please."

## New clusters

### c1: candidate intent `oos.candidates.c1` (3 turns)

- "Any bike parking spaces?" (2026-11-30-e985fded195a/d3#3)
- "bike parking" (2026-11-30-e985fded195a/d2#3)
- "Is there bike parking?" (2026-11-30-e985fded195a/d1#3)

### c2: candidate intent `oos.candidates.c2` (3 turns)

- "I lost <NUM> keys." (2026-11-30-e985fded195a/d4#3)
- "I lost my keys." (2026-11-30-e985fded195a/d1#5)
- "lost keys" (2026-11-30-e985fded195a/d3#5)
