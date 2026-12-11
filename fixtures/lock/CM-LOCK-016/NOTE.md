# CM-LOCK-016 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the escalation channel is "pending-owner" (WARN).

`cm lint --bot fixtures/lock/CM-LOCK-016` must report CM-LOCK-016 (at least 1) and no other rule, and exit 0.
