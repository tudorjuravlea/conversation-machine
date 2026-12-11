# CM-LOCK-047 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: a must-match sentence of after_signup fires the crisis trigger, which wins.

`cm lint --bot fixtures/lock/CM-LOCK-047-crisis` must report CM-LOCK-047 (at least 1) and no other rule, and exit 1.
