# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: out_of_scope names next component start_options, but its line fallback.offtopic is a refusal.

`cm lint --bot fixtures/lock/CM-LOCK-051-refusal` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
