# CM-LOCK-030 negative fixture

A copy of `fixtures/profiles/external-es` with one planted fault: the en detection corpus holds "Hola, ¿qué tal?", which detects as es (through the bot's external es profile).

`cm lint --bot fixtures/lock/CM-LOCK-030` must report CM-LOCK-030 (at least 1) and no other rule, and exit 1.
