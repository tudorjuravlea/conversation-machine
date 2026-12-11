# CM-LOCK-045 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a captured web page (stored under website/<host of its origin>/) has no html row in the lock, so CM-LOCK-044 would never check its text.

`cm lint --bot fixtures/lock/CM-LOCK-045` must report CM-LOCK-045 (at least 1) and no other rule, and exit 1.
