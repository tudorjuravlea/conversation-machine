# CM-LOCK-046 negative fixture (lock046-channel)

fixtures/lock/minimal at lock schema 1.5.0, made clean by fixtures/voice/build.mjs (voiceBase), with one planted fault: the scope.out line out.everything_else routes to channel desk, whose address is not in its text.

With later rules included, G0 must report CM-LOCK-046 and no other rule, and exit 1.
