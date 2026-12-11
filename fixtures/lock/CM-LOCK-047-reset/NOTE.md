# CM-LOCK-047 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: a second reset preset (date null, no switches) beside today.

`cm lint --bot fixtures/lock/CM-LOCK-047-reset` must report CM-LOCK-047 (at least 1) and no other rule, and exit 1.
