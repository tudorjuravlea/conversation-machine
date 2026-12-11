# CM-LOCK-004 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating reason unclear names approved content rating.reason.none, which does not exist.

`cm lint --bot fixtures/lock/CM-LOCK-004-reason` must report CM-LOCK-004 (at least 1) and no other rule, and exit 1.
