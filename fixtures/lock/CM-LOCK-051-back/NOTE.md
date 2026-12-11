# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: ask_hours names next component start_options, whose option opt.visit routes back to ask_hours.

`cm lint --bot fixtures/lock/CM-LOCK-051-back` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
