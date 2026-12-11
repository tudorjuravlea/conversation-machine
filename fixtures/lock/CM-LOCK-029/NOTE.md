# CM-LOCK-029 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a fact varies with switch "season", which does not exist.

`cm lint --bot fixtures/lock/CM-LOCK-029` must report CM-LOCK-029 (at least 1) and no other rule, and exit 1.
