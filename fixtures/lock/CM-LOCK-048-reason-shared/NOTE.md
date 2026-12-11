# CM-LOCK-048 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating reason unclear reuses the label of reason wrong.

`cm lint --bot fixtures/lock/CM-LOCK-048-reason-shared` must report CM-LOCK-048 (at least 1) and no other rule, and exit 1.
