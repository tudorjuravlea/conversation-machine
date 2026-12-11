# CM-COMMIT-008 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: a condition compares enum slot "topic" with "kitchens", which is not one of its values.

`cm lint --bot fixtures/lock/CM-COMMIT-008` must report CM-COMMIT-008 (at least 1) and no other rule, and exit 1.
