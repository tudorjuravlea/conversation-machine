# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: ask_workshop names next component start_options, but its break case plays handoff.closed, a hand-off line.

`cm lint --bot fixtures/lock/CM-LOCK-051-handoff-line` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
