# CM-LOCK-033 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the end node pick_topic/done has no content_ref in a lock below schema 1.2.0 (approved voice by default, with no explicit choice to warn about).

`cm lint --bot fixtures/lock/CM-LOCK-033` must report CM-LOCK-033 (at least 1) and no other rule, and exit 1.
