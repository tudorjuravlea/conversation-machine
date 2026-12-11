# CM-LOCK-039 negative fixture

A copy of `fixtures/bases/features` with one planted fault: feedback.allow_named is false, but the feedback card still offers the named send (owner decision C-47).

`cm lint --bot fixtures/lock/CM-LOCK-039` must report CM-LOCK-039 (at least 1) and no other rule, and exit 1.
