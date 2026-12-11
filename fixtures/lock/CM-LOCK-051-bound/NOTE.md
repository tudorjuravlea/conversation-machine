# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: ask_hours names next component start_options, whose prop lead is bound to a tool output.

`cm lint --bot fixtures/lock/CM-LOCK-051-bound` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
