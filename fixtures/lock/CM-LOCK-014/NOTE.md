# CM-LOCK-014 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: an audience has provenance class "inferred" (WARN).

`cm lint --bot fixtures/lock/CM-LOCK-014` must report CM-LOCK-014 (at least 1) and no other rule, and exit 0.
