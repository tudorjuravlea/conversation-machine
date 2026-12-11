# CM-LOCK-012 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the model-written "reason" prop is marked figure: true.

`cm lint --bot fixtures/lock/CM-LOCK-012` must report CM-LOCK-012 (at least 1) and no other rule, and exit 1.
