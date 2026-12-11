# CM-LOCK-025 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: fact.hours cites its FAQ paragraph with the deprecated 1.3.0 lines form [5, 5]; the fix patch names paragraph 3 (SPEC 6.2 migration).

`cm lint --bot fixtures/lock/CM-LOCK-025-lines` must report CM-LOCK-025 (at least 1) and no other rule, and exit 1.
