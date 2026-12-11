# CM-LOCK-051 negative fixture

A copy of `fixtures/bases/features` with one planted fault: ask_hours names next component prices_card, a fact card and not option_chips.

`cm lint --bot fixtures/lock/CM-LOCK-051-kind` must report CM-LOCK-051 (at least 1) and no other rule, and exit 1.
