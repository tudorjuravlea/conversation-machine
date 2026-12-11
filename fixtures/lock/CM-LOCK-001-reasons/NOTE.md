# CM-LOCK-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ratings block lists six reasons, one over the limit of five.

`cm lint --bot fixtures/lock/CM-LOCK-001-reasons` must report CM-LOCK-001 (at least 1) and no other rule, and exit 1.
