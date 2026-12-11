# CM-FLOW-002 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the handoff node has no edge for action:dismiss.

`cm lint --bot fixtures/lock/CM-FLOW-002` must report CM-FLOW-002 (at least 1) and no other rule, and exit 1.
