# CM-TRACE-006 negative fixture

A copy of `fixtures/bases/makerspace-1.3/transcripts/mk-hours-en.json` with one planted fault: a server facts result is added at turn 2, but the makerspace lock (schema 1.0.0) has no facts prefetch (SPEC 11.2, D-059).

G2 on the makerspace lock must report CM-TRACE-006 at turn 2 and no other rule.
