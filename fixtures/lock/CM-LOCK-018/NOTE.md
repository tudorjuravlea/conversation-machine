# CM-LOCK-018 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: fact.hours says 9:00, but its cited source says 10:00 (class restated).

`cm lint --bot fixtures/lock/CM-LOCK-018` must report CM-LOCK-018 (at least 1) and no other rule, and exit 1.
