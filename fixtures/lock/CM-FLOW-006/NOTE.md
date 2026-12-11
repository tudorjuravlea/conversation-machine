# CM-FLOW-006 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the hand-off card does not list pick_topic/human in allowed_states.

`cm lint --bot fixtures/lock/CM-FLOW-006` must report CM-FLOW-006 (at least 1) and no other rule, and exit 1.
