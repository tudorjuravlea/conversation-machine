# CM-LOCK-047 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: preset today answers with answer-kind content, not confirm.

`cm lint --bot fixtures/lock/CM-LOCK-047-kind` must report CM-LOCK-047 (at least 1) and no other rule, and exit 1.
