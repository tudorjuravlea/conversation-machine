# CM-LOCK-007 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: a must-not-match sentence of preset today matches it.

`cm lint --bot fixtures/lock/CM-LOCK-007-preset` must report CM-LOCK-007 (at least 1) and no other rule, and exit 1.
