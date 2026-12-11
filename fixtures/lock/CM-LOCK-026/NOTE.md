# CM-LOCK-026 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a conflict fact (with an approved owner decision) is settled by a source rule whose quote, "the website wins", is not in the cited FAQ.

`cm lint --bot fixtures/lock/CM-LOCK-026` must report CM-LOCK-026 (at least 1) and no other rule, and exit 1.
