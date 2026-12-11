# CM-LOCK-020 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: meta.languages is ["el"], a language with no engine text profile.

`cm lint --bot fixtures/lock/CM-LOCK-020` must report CM-LOCK-020 (at least 1) and no other rule, and exit 2.
