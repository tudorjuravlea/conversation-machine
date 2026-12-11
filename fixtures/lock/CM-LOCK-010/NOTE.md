# CM-LOCK-010 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: approved content "closing.done" ends with "!", which the en display fold changes.

`cm lint --bot fixtures/lock/CM-LOCK-010` must report CM-LOCK-010 (at least 1) and no other rule, and exit 1.
