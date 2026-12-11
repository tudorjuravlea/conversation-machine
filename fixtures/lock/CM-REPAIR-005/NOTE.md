# CM-REPAIR-005 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the coaching line ("You can say ...") comes first in no_match, before coach_from 2.

`cm lint --bot fixtures/lock/CM-REPAIR-005` must report CM-REPAIR-005 (at least 1) and no other rule, and exit 1.
