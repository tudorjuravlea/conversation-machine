# CM-LOCK-036 negative fixture

A copy of `fixtures/bases/cards` with one planted fault: image link img.club has a query string.

`cm lint --bot fixtures/lock/CM-LOCK-036` must report CM-LOCK-036 (at least 1) and no other rule, and exit 1.
