#!/usr/bin/env node
// gen-digits.mjs — generate scripts/lib/profiles/digits.json, the pinned \p{Nd} value table (SPEC 13.4).
//
// Run once per pinned Unicode version. Every decimal digit code point (\p{Nd}) is listed as a range
// [first, last] of ten consecutive digits zero to nine, so a digit's value is (code point - first).
// The gates never ask the runtime for a digit's value; they read this file. The sha256 of the file
// is recorded in CONTRACT.md and checked by fixtures/lib/digits.test.mjs.
//
// Usage: node scripts/dev/gen-digits.mjs   (writes the file; prints its sha256)
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const ranges = [];
let start = -1;
for (let cp = 0; cp <= 0x10ffff; cp++) {
  const isDigit = /\p{Nd}/u.test(String.fromCodePoint(cp));
  if (isDigit && start < 0) start = cp;
  if (!isDigit && start >= 0) {
    for (let s = start; s < cp; s += 10) ranges.push([s, Math.min(s + 9, cp - 1)]);
    start = -1;
  }
}
for (const [a, b] of ranges) if (b - a !== 9) throw new Error(`digit run not a multiple of ten at ${a.toString(16)}`);
const out = JSON.stringify({ unicode: process.versions.unicode, ranges }) + '\n';
writeFileSync(new URL('../lib/profiles/digits.json', import.meta.url), out);
process.stdout.write(createHash('sha256').update(out).digest('hex') + '\n');
