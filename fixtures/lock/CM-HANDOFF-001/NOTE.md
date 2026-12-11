# CM-HANDOFF-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ask node has no human route.

`cm lint --bot fixtures/lock/CM-HANDOFF-001` must report CM-HANDOFF-001 (at least 1) and no other rule, and exit 1.
