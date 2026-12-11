# CM-LOCK-007 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ask_topic corpus says "I need help with tools." must not match, but it does.

`cm lint --bot fixtures/lock/CM-LOCK-007` must report CM-LOCK-007 (at least 1) and no other rule, and exit 1.
