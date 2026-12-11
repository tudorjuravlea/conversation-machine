# CM-TERM-002 fixture

A copy of `fixtures/term/base` with one planted fault: term room forbids the label "equipment", which term tool uses as an alternative label (M6-EVAL E6-16).

G0 with the later rules must report CM-TERM-002 (at least 1) and no other rule, and exit 1.
