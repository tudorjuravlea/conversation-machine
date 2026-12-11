# CM-FLOW-005 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: two say nodes form a cycle with no ask node in it.

`cm lint --bot fixtures/lock/CM-FLOW-005` must report CM-FLOW-005 (at least 1) and no other rule, and exit 1.
