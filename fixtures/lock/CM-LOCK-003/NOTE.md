# CM-LOCK-003 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: conversation-lock.sha256 names a different hash.

`cm lint --bot fixtures/lock/CM-LOCK-003` must report CM-LOCK-003 (at least 1) and no other rule, and exit 2.
