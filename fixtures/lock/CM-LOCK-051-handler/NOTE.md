# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: request_human names next component start_options, but a hand-off intent never plays an answer or a content line.

`cm lint --bot fixtures/lock/CM-LOCK-051-handler` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
