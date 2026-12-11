# CM-LOCK-043 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the wellbeing trigger forces the hand-off (handoff-now) instead of offering it.

`cm lint --bot fixtures/lock/CM-LOCK-043` must report CM-LOCK-043 (at least 1) and no other rule, and exit 1.
