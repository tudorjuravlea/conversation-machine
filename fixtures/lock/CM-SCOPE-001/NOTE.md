# CM-SCOPE-001 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: intent ask_hours has an "answer" handler with no topics.

`cm lint --bot fixtures/lock/CM-SCOPE-001` must report CM-SCOPE-001 (at least 1) and no other rule, and exit 1.
