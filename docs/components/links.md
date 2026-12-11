# Link recognition (PLAN step 3)

Files: `scripts/lib/links.mjs`.

## What it does

Finds URLs, e-mail addresses and bare domains, plain and spoken ("desk at example dot org", "makerspace punto example punto net", "name[.]tld"), from a pinned TLD list. `isAllowedLink` applies the allow-list: a `links[].url`, an escalation address, or the host of a link.

## Inputs

Text and a profile; the lock's links and addresses.

## Outputs

Link tokens with normalised values; allowed or not.

## Rule ids

CM-GROUND-014, CM-PRIV-005 (e-mail tokens)

## Tests

`fixtures/lib/figures.test.mjs`

## M2 fixes (E2-05, D-040)

Any `scheme://` (ftp, a defanged `hxxps`), a scheme-relative `//host` (read as https), a domain right after `/`, and a
masked e-mail (`x***@host`, `masked: true`) are recognised. `isAllowedLink` allows a masked e-mail whose domain is an
escalation address's, or any masked e-mail when `maskedOk`. The pinned TLD list is a declared blind spot (E-014).

## Step 37 (M5 evaluation; D-067)

The ideographic full stop (U+3002, and U+FF61 which NFKC maps to it) is a domain dot (E5-10). `plainImageHost(url)`
says whether an image link's host may stand in the content security policy: https, no credentials or port, and two or
more LDH labels with a letter TLD (E5-07; used by CM-LOCK-036 and `imageHosts`).

## 1.8.1 (PLAN step 59; D-293)

`findPhones` excludes day-first and month-first dates, year ranges, two short numbers around a spaced dash and digits
grouped in threes by spaces; the `en` phone shape accepts `.` and `/` separators. An ISBN still reads as a phone.
