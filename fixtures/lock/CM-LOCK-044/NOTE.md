# CM-LOCK-044 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a captured web page's text was edited by hand (10:00 became 9:00), so it is no longer the conversion of its stored HTML.

`cm lint --bot fixtures/lock/CM-LOCK-044` must report CM-LOCK-044 (at least 1) and no other rule, and exit 1.
