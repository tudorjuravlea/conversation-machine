# CM-LOCK-035 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the lock is schema 1.2.0 (it prefetches facts), and answer intent ask_hours has no recogniser and its topic none.

`cm lint --bot fixtures/lock/CM-LOCK-035` must report CM-LOCK-035 (at least 1) and no other rule, and exit 0.
