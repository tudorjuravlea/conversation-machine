# CM-LOCK-009 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: two rating reasons share the id wrong.

`cm lint --bot fixtures/lock/CM-LOCK-009-reason` must report CM-LOCK-009 (at least 1) and no other rule, and exit 1.
