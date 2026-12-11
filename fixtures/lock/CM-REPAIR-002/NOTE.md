# CM-REPAIR-002 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ladder's on_exhausted goes back into the ask node.

`cm lint --bot fixtures/lock/CM-REPAIR-002` must report CM-REPAIR-002 (at least 1) and no other rule, and exit 1.
