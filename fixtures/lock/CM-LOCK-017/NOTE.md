# CM-LOCK-017 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the hand-off card "send" commit action has gesture: false.

`cm lint --bot fixtures/lock/CM-LOCK-017` must report CM-LOCK-017 (at least 1) and no other rule, and exit 1.
