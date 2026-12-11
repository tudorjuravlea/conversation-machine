# CM-LOCK-006 negative fixture

A copy of `fixtures/profiles/external-es` with one planted fault: the use_when guidance of handoff_card has no "es" list.

`cm lint --bot fixtures/lock/CM-LOCK-006-guidance` must report CM-LOCK-006 (at least 1) and no other rule, and exit 1.
