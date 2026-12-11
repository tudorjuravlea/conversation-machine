# CM-LOCK-048 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating reason wrong reuses the label of the thumbs-up button.

`cm lint --bot fixtures/lock/CM-LOCK-048-reason-thumb` must report CM-LOCK-048 (at least 1) and no other rule, and exit 1.
