# CM-COMMIT-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a read tool with the commit-shaped id "book_room".

`cm lint --bot fixtures/lock/CM-COMMIT-001` must report CM-COMMIT-001 (at least 1) and no other rule, and exit 1.
