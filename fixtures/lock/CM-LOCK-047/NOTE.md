# CM-LOCK-047 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: preset after_signup sets switch season to "winter", which the switch does not declare.

`cm lint --bot fixtures/lock/CM-LOCK-047` must report CM-LOCK-047 (at least 1) and no other rule, and exit 1.
