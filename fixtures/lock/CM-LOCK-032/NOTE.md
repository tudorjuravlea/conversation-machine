# CM-LOCK-032 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: flow pick_topic is set to approved voice (every node has approved content, so only the warning fires).

`cm lint --bot fixtures/lock/CM-LOCK-032` must report CM-LOCK-032 (at least 1) and no other rule, and exit 0.
