// exit.mjs — the one exit-code table (SPEC 9.2, CONTRACT.md "Exit codes").
//
// Every script exits with one of these codes and nothing else. Codes 3 to 5 are reserved and never
// used in v1. Precedence when several outcomes meet: 2 beats 1, and 1 beats 6. SKIP findings and
// `later` rules never change the code.

export const EXIT = Object.freeze({ PASS: 0, FINDING: 1, SETUP: 2, INCONCLUSIVE: 6 });

export const EXIT_MEANING = Object.freeze({
  0: 'pass',
  1: 'finding',
  2: 'setup or usage error',
  6: 'inconclusive',
});

/** Combine several exit codes with the SPEC 9.2 precedence: 2 > 1 > 6 > 0. */
export function combineExit(codes) {
  const set = new Set(codes);
  if (set.has(2)) return 2;
  if (set.has(1)) return 1;
  if (set.has(6)) return 6;
  return 0;
}

/** A setup or usage error: print one line to stderr and exit 2. */
export function setupError(message) {
  process.stderr.write(`cm: ${message}\n`);
  process.exit(2);
}
