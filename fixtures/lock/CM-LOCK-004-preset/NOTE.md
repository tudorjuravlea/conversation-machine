# CM-LOCK-004 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: preset today answers with approved content preset.none, which does not exist.

`cm lint --bot fixtures/lock/CM-LOCK-004-preset` must report CM-LOCK-004 (at least 1) and no other rule, and exit 1.
