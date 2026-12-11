# CM-LOCK-048 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating reason unclear reads "wrong answer", the same as reason wrong ("Wrong answer") after the match fold.

`cm lint --bot fixtures/lock/CM-LOCK-048-reason-text` must report CM-LOCK-048 (at least 1) and no other rule, and exit 1.
