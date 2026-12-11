# CM-COMMIT-005 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: send_handoff reads back slot "topic", which no confirm point shows.

`cm lint --bot fixtures/lock/CM-COMMIT-005` must report CM-COMMIT-005 (at least 1) and no other rule, and exit 1.
