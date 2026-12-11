# CM-LOCK-022 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a second approved content entry of kind "disclosure".

`cm lint --bot fixtures/lock/CM-LOCK-022` must report CM-LOCK-022 (at least 1) and no other rule, and exit 1.
