// term.mutations.mjs — planted one-line breaks of the term rules (CM-META-003, PLAN step 45).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make the
// term suite (node --test 'fixtures/term/*.test.mjs') fail. Each switches off one CM-TERM rule's check, or the fold
// they share, so a fixture of fixtures/term stops firing.
export const GATE = 'G0';
const G0T = 'scripts/lib/g0-terms.mjs';
const G2T = 'scripts/lib/g2-terms.mjs';
const T = 'scripts/lib/terms.mjs';
export const MUTATIONS = [
  { id: 'term001-off', file: G0T, from: 'if (prior) {', to: 'if (false) {' },
  { id: 'term002-off', file: G0T, from: "if (reported.has(key) || (names(t, prior.t) && names(prior.t, t))) continue;", to: 'continue;' },
  { id: 'term003-cycle-off', file: G0T, from: 'if (state.get(p) === 1) {', to: 'if (false) {' },
  { id: 'term004-off', file: G0T, from: 'if (isConcept(t) && !t.definition) add(', to: 'if (false) add(' },
  { id: 'term005-off', file: G0T, from: "if (hit) add('CM-TERM-005'", to: "if (false) add('CM-TERM-005'" },
  { id: 'term006-off', file: G0T, from: "if (missing.length) add('CM-TERM-006'", to: "if (false) add('CM-TERM-006'" },
  { id: 'term007-text-off', file: G2T, from: "const hit = firstHit(tc.lock, tc.turn?.text ?? '', tc.lang);", to: 'const hit = null;' },
  { id: 'term007-prop-off', file: G2T, from: "const hit = firstHit(pc.lock, pc.text ?? '', pc.lang);", to: 'const hit = null;' },
  { id: 'labels-no-fold', file: T, from: 'const needle = matchFold(label, folds);', to: 'const needle = label;' },
  // PLAN step 59 (M6-EVAL E6-16): forbidden labels shared with another concept, loose matching, the wire layer.
  { id: 'term002-forbidden-off', file: G0T, from: 'if (!other || other.t.id === t.id) continue;', to: 'continue;' },
  { id: 'labels-strict-dashes', file: T, from: 'if (LOOSE.has(cls) && needle) {', to: 'if (false) {' },
  { id: 'wire-terms-off', file: T, from: "s = s.replace(loosePattern(folded, { cf: true }), (m) => { guard.push({ kind: 'term', original: m, replacedWith: pref }); return pref; });", to: '' },
];
