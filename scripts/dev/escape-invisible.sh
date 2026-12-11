#!/bin/sh
# escape-invisible.sh — rewrite raw invisible characters (Cf, Zl, Zp, C1 controls, no-break spaces)
# in .mjs and .json files as \uXXXX escapes. Guard for docs/FAILURES.md F-001: an editor or tool
# that decodes escapes can leave a raw U+2028 inside a regex literal, which is a syntax error.
# Usage: sh scripts/dev/escape-invisible.sh <file>...
perl -CSD -i -pe 's/([\p{Cf}\p{Zl}\p{Zp}\x{80}-\x{9f}\x{a0}\x{202f}\x{2007}])/sprintf("\\u%04x",ord($1))/ge' "$@"
