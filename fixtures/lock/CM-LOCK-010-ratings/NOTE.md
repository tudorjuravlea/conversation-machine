# CM-LOCK-010 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating helper line ends with "!", which the en display fold changes.

`cm lint --bot fixtures/lock/CM-LOCK-010-ratings` must report CM-LOCK-010 (at least 1) and no other rule, and exit 1.
