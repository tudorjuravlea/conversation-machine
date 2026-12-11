# CM-FACT-004 negative fixture

A copy of `fixtures/fact/base` with one planted fault: fact.fee states 20.00 EUR, the figure "20.00 EUR, no, 25.00 EUR" corrects.

CM-FACT-004 is a later rule until PLAN step 57: `fixtures/fact/fact.test.mjs` judges this folder with later rules included, and it must report CM-FACT-004 (at least 1) and no other rule, and exit 1.
