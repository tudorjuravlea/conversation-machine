# CM-LOCK-005 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: an audience cites interview answer int-01#q99, which does not exist.

`cm lint --bot fixtures/lock/CM-LOCK-005` must report CM-LOCK-005 (at least 1) and no other rule, and exit 1.
