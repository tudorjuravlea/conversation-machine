# CM-LOCK-042 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: summary_removable is false, but the send action still takes include_summary.

`cm lint --bot fixtures/lock/CM-LOCK-042` must report CM-LOCK-042 (at least 1) and no other rule, and exit 1.
