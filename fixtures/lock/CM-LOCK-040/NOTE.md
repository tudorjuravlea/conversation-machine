# CM-LOCK-040 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the contact step is on, and its email field is echo: masked (a contact kept only for the reply is never echoed).

`cm lint --bot fixtures/lock/CM-LOCK-040` must report CM-LOCK-040 (at least 1) and no other rule, and exit 1.
