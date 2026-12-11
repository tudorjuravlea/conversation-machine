# CM-LOCK-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: an unknown key "colour" on a flow node.

`cm lint --bot fixtures/lock/CM-LOCK-001` must report CM-LOCK-001 (at least 1) and no other rule, and exit 1.
