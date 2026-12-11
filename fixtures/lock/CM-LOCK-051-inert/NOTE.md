# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: ask_hours names next component start_options, but it is informational, no chip routes to it and no recogniser selects its topic hours.

`cm lint --bot fixtures/lock/CM-LOCK-051-inert` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
