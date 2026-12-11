# CM-LOCK-019 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: fact.hours is "verbatim" but reworded ("between ... and").

`cm lint --bot fixtures/lock/CM-LOCK-019` must report CM-LOCK-019 (at least 1) and no other rule, and exit 1.
