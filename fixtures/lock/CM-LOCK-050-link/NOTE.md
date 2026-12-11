# CM-LOCK-050 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a use_when line of handoff_card carries the domain desk.example.org.

`cm lint --bot fixtures/lock/CM-LOCK-050-link` must report CM-LOCK-050 (at least 1) and no other rule, and exit 1.
