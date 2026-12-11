# CM-LOCK-023 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the lock says frozen but its interviews array is empty (every interview citation turned into a default).

`cm lint --bot fixtures/lock/CM-LOCK-023` must report CM-LOCK-023 (at least 1) and no other rule, and exit 1.
