# CM-LOCK-024 negative fixture

A copy of `fixtures/lock/minimal` with one planted fault: meta.profiles_path names a folder holding an en.json, which would shadow the built-in en profile.

`cm lint --bot fixtures/lock/CM-LOCK-024` must report CM-LOCK-024 (at least 1) and no other rule, and exit 2.
