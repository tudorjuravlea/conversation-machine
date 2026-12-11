# CM-LOCK-049 negative fixture

A copy of `fixtures/bases/cards` with one planted fault: the club members fact names card component host_cards, which the lock does not declare.

`cm lint --bot fixtures/lock/CM-LOCK-049` must report CM-LOCK-049 (at least 1) and no other rule, and exit 1.
