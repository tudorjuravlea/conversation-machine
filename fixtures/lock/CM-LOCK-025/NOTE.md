# CM-LOCK-025 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: fact.hours carries figures and cites the FAQ, but its span was removed.

`cm lint --bot fixtures/lock/CM-LOCK-025` must report CM-LOCK-025 (at least 1) and no other rule, and exit 1.
