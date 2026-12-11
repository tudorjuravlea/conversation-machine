# CM-LOCK-036 negative fixture

A copy of `fixtures/bases/cards` with one planted fault: image link img.host has no alt; the fix patch copies its label.

`cm lint --bot fixtures/lock/CM-LOCK-036-alt` must report CM-LOCK-036 (at least 1) and no other rule, and exit 1.
