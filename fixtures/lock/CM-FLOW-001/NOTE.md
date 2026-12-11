# CM-FLOW-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a say node "orphan" that no edge reaches.

`cm lint --bot fixtures/lock/CM-FLOW-001` must report CM-FLOW-001 (at least 1) and no other rule, and exit 1.
