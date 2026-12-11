# CM-LOCK-048 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: the rating helper line carries the figure 10:00 (traced to the FAQ, so only the rating rule fires).

`cm lint --bot fixtures/lock/CM-LOCK-048-figure` must report CM-LOCK-048 (at least 1) and no other rule, and exit 1.
