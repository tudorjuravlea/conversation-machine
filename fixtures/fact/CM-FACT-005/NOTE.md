# CM-FACT-005 negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.deposit cites "15.00 EUR, sorry, the deposit is 30.00 EUR", an ambiguous repair, and no decision names it (WARN).

CM-FACT-005 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-005 (at least 1) and no other rule, and exit 0.
