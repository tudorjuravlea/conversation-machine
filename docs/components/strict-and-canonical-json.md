# Strict and canonical JSON (PLAN step 3)

Files: `scripts/lib/json.mjs`, `scripts/lib/canonical.mjs`.

## What it does

`parseStrict` rejects what JSON.parse lets through: invalid UTF-8, a byte order mark, duplicate keys, lone surrogates, anything outside RFC 8259. `getPointer` resolves a JSON Pointer. `canonicalize` writes the lock form of SPEC 6.1 (NFC strings, keys by UTF-16 code unit, two-space indent, LF, trailing LF); `sha256` and `canonicalHash` hash it.

## Inputs

Bytes or a string; any JSON value.

## Outputs

A value or a StrictJsonError; canonical text and its hash.

## Rule ids

CM-LOCK-001, CM-LOCK-003, CM-TRACE-001, CM-TRACE-004

## Tests

`fixtures/lib/json.test.mjs`
