# CM-LOCK-021 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the only crisis trigger is re-kinded "sensitive", so no crisis trigger exists.

`cm lint --bot fixtures/lock/CM-LOCK-021` must report CM-LOCK-021 (at least 1) and no other rule, and exit 1.
