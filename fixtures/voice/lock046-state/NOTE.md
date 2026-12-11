# CM-LOCK-046 negative fixture (lock046-state)

fixtures/lock/minimal at lock schema 1.5.0, made clean by fixtures/voice/build.mjs (voiceBase), with one planted fault: handoff.failed routes to a hand-off, but it shows at pick_topic/failed, where no hand-off card is allowed and no human route exists.

With later rules included, G0 must report CM-LOCK-046 and no other rule, and exit 1.
