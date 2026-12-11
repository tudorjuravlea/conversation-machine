# CM-LOCK-037 negative fixture

A copy of `fixtures/bases/cards` with one planted fault: the kanban card programme carries a navigate action (a kanban card is read-only).

`cm lint --bot fixtures/lock/CM-LOCK-037` must report CM-LOCK-037 (at least 1) and no other rule, and exit 1.
