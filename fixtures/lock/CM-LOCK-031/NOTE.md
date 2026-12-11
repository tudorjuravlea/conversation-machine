# CM-LOCK-031 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a fact card binds a facts subset of topic "parking", which holds no fact.

`cm lint --bot fixtures/lock/CM-LOCK-031` must report CM-LOCK-031 (at least 1) and no other rule, and exit 1.
