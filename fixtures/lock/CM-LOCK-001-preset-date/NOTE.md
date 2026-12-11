# CM-LOCK-001 negative fixture

A copy of `fixtures/bases/presets` with one planted fault: preset after_signup has the date 2027-02-30, which is no calendar date.

`cm lint --bot fixtures/lock/CM-LOCK-001-preset-date` must report CM-LOCK-001 (at least 1) and no other rule, and exit 1.
