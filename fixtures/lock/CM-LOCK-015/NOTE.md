# CM-LOCK-015 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a gap fact has no gap_handling.

`cm lint --bot fixtures/lock/CM-LOCK-015` must report CM-LOCK-015 (at least 1) and no other rule, and exit 1.
