// report.mutations.mjs — planted one-line breaks of `cm report` (SPEC 31.6; PLAN step 56). Each must make
// node --test 'fixtures/report/*.test.mjs' fail: rows in lock order instead of taxonomy order, a stale verify.json used,
// a SKIP counted as an open finding, a precedence record ignored, the thin-corpus floor moved, goldens not read, narrower
// read from the lock instead of derived. `cm mutate --suite fixtures/report/report.mutations.mjs` runs them.
export const GATE = 'report';
export const TESTS = ['fixtures/report/*.test.mjs'];
const SCRIPT = 'scripts/report.mjs';
export const MUTATIONS = [
  { id: 'lock-order', file: SCRIPT, from: 'rows.sort((a, b) => a.at - b.at || a.k - b.k);', to: 'rows.sort((a, b) => a.k - b.k);' },
  { id: 'stale-verify-used', file: SCRIPT, from: 'if (verify?.lock !== lockHash) {', to: 'if (false) {' },
  { id: 'skip-is-open', file: SCRIPT, from: "const open = (findings) => findings.some((f) => f.level === 'ERROR' || f.level === 'WARN');", to: 'const open = (findings) => findings.length > 0;' },
  { id: 'precedence-ignored', file: SCRIPT, from: "if (cols.some((c) => c.precedence === null)) reasons.add('collision');", to: "if (cols.length) reasons.add('collision');" },
  { id: 'thin-floor-moved', file: SCRIPT, from: 'const THIN = 5;', to: 'const THIN = 4;' },
  { id: 'goldens-not-read', file: SCRIPT, from: 'const goldens = verify?.coverage?.intents?.[i.id]?.goldens?.length ?? 0;', to: 'const goldens = 0;' },
  { id: 'narrower-stored', file: SCRIPT, from: 'narrower: narrowerOf(lock, t.id),', to: 'narrower: t.narrower ?? [],' },
];
