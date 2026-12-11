# Tone by moment, closings and the refusal shape (PLAN steps 47 and 48)

Files: `scripts/lib/g0-voice.mjs`, `scripts/lib/g0-closings.mjs`, `scripts/lib/g2-voice.mjs`, `policy.mjs`
(`shapedKeys`, `closingStates`), the K1 lines of `scripts/lib/derive/prompt.mjs`, the closing and protest paths of the
runtime's turn pipeline.

## What it does

Tone by moment (SPEC 31.11 K1): every register has an owner-approved example reply and a test type; in free voice the
prompt's section 4 states the persona traits and each register's moment with its example, marked as tone only.
Closings (K2): a closing plays its next-step line, the link, the card and the closing line last, verbatim in every
voice, and asks no question; a `close` handler hands over to `free` at once, an end node with a closing on the next
message. The refusal shape (K3): every refusal-shaped line declares a reason, an alternative and a route to a person,
each found in its text; a reason may be deliberately general when an approved decision says why (`reason_general`,
D-127). A refusal shows no hand-off card; when the user protests or shows anger or annoyance, a `protest` trigger offers
the hand-off (D-128). The shaped class leaves out the offer of a person itself (`shapedKeys`, D-168).

## Inputs and outputs

A lock (G0), a transcript turn (G2), the derived prompt (G1).

## Rule ids

CM-PERSONA-008 and CM-LOCK-046 (1.5.0+), CM-DERIVE-009 (1.5.0+), CM-FLOW-007, CM-TURN-008, CM-REPAIR-008.

## Tests

`fixtures/voice/voice.test.mjs`, `fixtures/closing/closing.test.mjs`. Reading: D-107 to D-109, D-127, D-128, D-159 to
D-175.
