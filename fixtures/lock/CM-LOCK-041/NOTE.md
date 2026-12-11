# CM-LOCK-041 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a slack_webhook channel names no env, so its URL could only live in the lock.

`cm lint --bot fixtures/lock/CM-LOCK-041` must report CM-LOCK-041 (at least 1) and no other rule, and exit 1.
