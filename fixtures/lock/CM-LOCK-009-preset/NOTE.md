# CM-LOCK-009 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: two demo presets share the id today.

`cm lint --bot fixtures/lock/CM-LOCK-009-preset` must report CM-LOCK-009 (at least 1) and no other rule, and exit 1.
