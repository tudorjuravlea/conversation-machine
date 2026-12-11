# CM-LOCK-049 negative fixture

A copy of `fixtures/bases/cards` with one planted fault: the club members fact names record cover.club on host_card, which lists only host.sam.

`cm lint --bot fixtures/lock/CM-LOCK-049-record` must report CM-LOCK-049 (at least 1) and no other rule, and exit 1.
