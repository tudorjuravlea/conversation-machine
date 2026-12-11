# CM-LOCK-006 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: banned.self_claims has no "en" list.

`cm lint --bot fixtures/lock/CM-LOCK-006` must report CM-LOCK-006 (at least 1) and no other rule, and exit 1.
