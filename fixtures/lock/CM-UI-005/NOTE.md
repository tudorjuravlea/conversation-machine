# CM-UI-005 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the ask node shows option chips whose options are not values of its slot, so typed text cannot pick them.

`cm lint --bot fixtures/lock/CM-UI-005` must report CM-UI-005 (at least 1) and no other rule, and exit 1.
