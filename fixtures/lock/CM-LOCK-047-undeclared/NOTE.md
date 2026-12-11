# CM-LOCK-047 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: preset after_signup sets switch weather, which the lock does not declare.

`cm lint --bot fixtures/lock/CM-LOCK-047-undeclared` must report CM-LOCK-047 (at least 1) and no other rule, and exit 1.
