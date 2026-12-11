# CM-LOCK-049 negative fixture

A copy of `fixtures/bases/carousel` with one planted fault: the club members fact names the carousel covers, which shows many records, not one.

`cm lint --bot fixtures/lock/CM-LOCK-049-kind` must report CM-LOCK-049 (at least 1) and no other rule, and exit 1.
