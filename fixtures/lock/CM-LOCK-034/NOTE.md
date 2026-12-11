# CM-LOCK-034 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: fact_topics names topic "parking", which holds no fact.

`cm lint --bot fixtures/lock/CM-LOCK-034` must report CM-LOCK-034 (at least 1) and no other rule, and exit 1.
