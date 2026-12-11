# CM-REPAIR-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ask node has no repair ladder.

`cm lint --bot fixtures/lock/CM-REPAIR-001` must report CM-REPAIR-001 (at least 1) and no other rule, and exit 1.
