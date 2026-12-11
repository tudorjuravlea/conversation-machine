# CM-LOCK-038 negative fixture

A copy of `fixtures/bases/cards` with one planted fault: the person record host.sam has a figure in its bio.

`cm lint --bot fixtures/lock/CM-LOCK-038` must report CM-LOCK-038 (at least 1) and no other rule, and exit 1.
