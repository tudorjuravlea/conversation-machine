# CM-LOCK-002 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: meta.schemaVersion is 2.0.0, a major the engine does not support.

`cm lint --bot fixtures/lock/CM-LOCK-002` must report CM-LOCK-002 (at least 1) and no other rule, and exit 2.
