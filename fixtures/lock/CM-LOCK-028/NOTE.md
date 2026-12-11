# CM-LOCK-028 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: an internal fact states "Is there anything else I can help with?", which approved content closing.done says to users.

`cm lint --bot fixtures/lock/CM-LOCK-028` must report CM-LOCK-028 (at least 1) and no other rule, and exit 1.
