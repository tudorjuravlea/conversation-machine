# CM-LOCK-027 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a conflict fact is settled by a source rule the FAQ states, and names no approved owner decision (WARN).

`cm lint --bot fixtures/lock/CM-LOCK-027` must report CM-LOCK-027 (at least 1) and no other rule, and exit 0.
