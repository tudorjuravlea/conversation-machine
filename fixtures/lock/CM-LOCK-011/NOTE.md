# CM-LOCK-011 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the hand-off card reason schema uses "pattern", outside SchemaLite.

`cm lint --bot fixtures/lock/CM-LOCK-011` must report CM-LOCK-011 (at least 1) and no other rule, and exit 1.
