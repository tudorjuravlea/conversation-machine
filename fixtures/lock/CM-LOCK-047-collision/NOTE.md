# CM-LOCK-047 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: a must-match sentence of after_signup fires preset today too.

`cm lint --bot fixtures/lock/CM-LOCK-047-collision` must report CM-LOCK-047 (at least 1) and no other rule, and exit 1.
