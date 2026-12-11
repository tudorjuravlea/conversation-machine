# CM-HANDOFF-007 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the hand-off context id "intent" repeats a payload field.

`cm lint --bot fixtures/lock/CM-HANDOFF-007` must report CM-HANDOFF-007 (at least 1) and no other rule, and exit 1.
