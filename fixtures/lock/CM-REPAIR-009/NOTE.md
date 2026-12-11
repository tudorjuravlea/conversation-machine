# CM-REPAIR-009 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the exit end node "failed" shows a line with no human route.

`cm lint --bot fixtures/lock/CM-REPAIR-009` must report CM-REPAIR-009 (at least 1) and no other rule, and exit 1.
