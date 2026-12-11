# CM-LOCK-048 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating thanks line is answer-kind content, not a label.

`cm lint --bot fixtures/lock/CM-LOCK-048` must report CM-LOCK-048 (at least 1) and no other rule, and exit 1.
