# CM-SCOPE-006 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a tool node calls list_rooms, which only the model may call.

`cm lint --bot fixtures/lock/CM-SCOPE-006` must report CM-SCOPE-006 (at least 1) and no other rule, and exit 1.
