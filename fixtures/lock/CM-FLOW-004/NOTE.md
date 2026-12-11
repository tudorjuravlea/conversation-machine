# CM-FLOW-004 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a tool node "lookup" with no error edge.

`cm lint --bot fixtures/lock/CM-FLOW-004` must report CM-FLOW-004 (at least 1) and no other rule, and exit 1.
