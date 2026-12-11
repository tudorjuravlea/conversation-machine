# CM-COMMIT-004 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the high-stakes send_handoff is carried by a fact_card, which is not a confirm point.

`cm lint --bot fixtures/lock/CM-COMMIT-004` must report CM-COMMIT-004 (at least 1) and no other rule, and exit 1.
