# CM-LOCK-004 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ratings send button names approved content rating.none, which does not exist.

`cm lint --bot fixtures/lock/CM-LOCK-004-ratings` must report CM-LOCK-004 (at least 1) and no other rule, and exit 1.
