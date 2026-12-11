# CM-LOCK-050 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: an avoid_when line of handoff_card names show_rooms, which is not a component of the lock.

`cm lint --bot fixtures/lock/CM-LOCK-050-show` must report CM-LOCK-050 (at least 1) and no other rule, and exit 1.
