// intent.mutations.mjs — planted one-line breaks of the intent taxonomy and collision checks (CM-META-003; PLAN step 46).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make
// node --test 'fixtures/intent/*.test.mjs' fail. `cm mutate --suite fixtures/intent/intent.mutations.mjs` runs them.
export const GATE = 'G0';
export const TESTS = ['fixtures/intent/*.test.mjs'];
const PART = 'scripts/lib/g0-intents.mjs';
const COLL = 'scripts/lib/collisions.mjs';
export const MUTATIONS = [
  { id: 'intent-skip-off', file: PART, from: 'if (!ctx.atLeast(SCHEMA)) {', to: 'if (false) {' },
  { id: 'intent001-depth-off', file: PART, from: 'if (n.depth > MAX_DEPTH) push(', to: 'if (false) push(' },
  { id: 'intent004-all-excused', file: PART, from: 'if (p.precedence) continue;', to: 'continue;' },
  { id: 'intent004-winner-order-off', file: COLL, from: 'if (p.winner !== first) problems.push(', to: 'if (false) problems.push(' },
  { id: 'intent004-fold-only-off', file: COLL, from: 'fold_only: flags.every(Boolean)', to: 'fold_only: false' },
  { id: 'intent005-off', file: PART, from: 'if (!want.length || want.some((s) => (held ?? []).includes(s))) continue;', to: 'continue;' },
  { id: 'intent007-hits-off', file: PART, from: 'if (hits.length) push(R,', to: 'if (false) push(R,' },
  { id: 'intent008-narrow-off', file: PART, from: "m.relation === 'narrowMatch' && m.to.length < 2", to: "m.relation === 'narrowMatch' && m.to.length < 1" },
  // PLAN step 59 (M6-EVAL E6-10): a protest phrase counts in a question about a thing, or right after a negation.
  { id: 'protest-question-counts', file: 'scripts/lib/recognise.mjs', from: '&& !(longQuestion && i >= qFrom));', to: ');' },
  { id: 'protest-negation-ignored', file: 'scripts/lib/recognise.mjs', from: '(!negatedAt(f, i, baseNegs) && ', to: '(true && ' },
];
