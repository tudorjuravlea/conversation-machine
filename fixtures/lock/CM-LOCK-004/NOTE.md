# CM-LOCK-004 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ask node names approved content "ask.nope", which does not exist.

`cm lint --bot fixtures/lock/CM-LOCK-004` must report CM-LOCK-004 (at least 1) and no other rule, and exit 1.
