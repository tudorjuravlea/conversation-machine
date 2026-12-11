# CM-FLOW-003 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the handoff node branches on slot "topic", which is unfilled when the node is reached through the ask node's human route.

`cm lint --bot fixtures/lock/CM-FLOW-003` must report CM-FLOW-003 (at least 1) and no other rule, and exit 1.
