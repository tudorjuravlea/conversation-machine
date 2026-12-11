// fact.mutations.mjs — planted one-line breaks of the fact checks, the repair detector and facts_lookup (CM-META-003;
// PLAN step 52; SPEC 31.1 "Mutations": repair window widened, superseded fact kept in facts_lookup).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make
// node --test 'fixtures/fact/*.test.mjs' fail. `cm mutate --suite fixtures/fact/fact.mutations.mjs` runs them.
export const GATE = 'G0';
export const TESTS = ['fixtures/fact/*.test.mjs'];
const PART = 'scripts/lib/g0-facts.mjs';
const REP = 'scripts/lib/repairs.mjs';
const FACTS = 'scripts/lib/facts.mjs';
const FREEZE = 'scripts/freeze.mjs';
export const MUTATIONS = [
  { id: 'repair-window-widened', file: REP, from: 'const MAX_GAP = 4;', to: 'const MAX_GAP = 6;' },
  { id: 'repair-negation-off', file: REP, from: 'if (!laters.has(i) && rightAfter(P, a.start, negations)) continue;', to: '' },
  { id: 'repair-ambiguity-off', file: REP, from: "const ambiguous = markersIn(P, profile, 'predicates', { start: a.end, end: b.start }).length > 0;", to: 'const ambiguous = false;' },
  { id: 'superseded-kept-in-facts-lookup', file: FACTS, from: " || retired(f, date)) continue;", to: ') continue;' },
  // PLAN step 59 (M6-EVAL E6-11, E6-12, E6-23).
  { id: 'superseded-window-ignored', file: FACTS, from: "f.status === 'superseded' && !(f.valid_to && date && date <= f.valid_to);", to: "f.status === 'superseded';" },
  { id: 'lock025-duplicate-span-off', file: 'scripts/lib/g0.mjs', from: 'if (bound && seen.has(key)) { dup(', to: 'if (false) { dup(' },
  { id: 'repair-noun-phrase-marker', file: REP, from: '.filter((x) => words(x.phrase) > 1 || standsAlone(P, x.end, b.start));', to: ';' },
  { id: 'repair-struck-marker', file: REP, from: '.filter((x) => !strikes.some((st) => x.start >= st.start && x.end <= st.end))', to: '' },
  { id: 'row-certainty-off', file: FACTS, from: "if (certainty !== 'firm') entry.certainty = certainty;", to: '' },
  { id: 'fact001-status-off', file: PART, from: "if (t.status !== 'superseded') push(", to: 'if (false) push(' },
  { id: 'fact001-cycle-off', file: PART, from: 'if (state.get(next) === 1) {', to: 'if (false) {' },
  { id: 'fact002-dates-ignored', file: PART, from: 'if (!(xa <= yb && ya <= xb)) continue;', to: '' },
  { id: 'fact003-patch-always', file: PART, from: '...(quoted ? { patch:', to: '...(true ? { patch:' },
  { id: 'fact004-second-trace-ignored', file: PART, from: "if (!corrected.has(k) || traced.has(k) || seen.has(`${ptr}|${k}`)) return;", to: "if (!corrected.has(k) || seen.has(`${ptr}|${k}`)) return;" },
  { id: 'fact005-decision-ignored', file: PART, from: 'const excused = (f.decision_id && approved.has(f.decision_id)) || scoped.has(f.id);', to: 'const excused = false;' },
  { id: 'fact006-display-off', file: PART, from: 'if (!carries && !holdsRange(display, f.certainty?.range, lang, env)) push(', to: 'if (false) push(' },
  { id: 'fact007-approximators-off', file: PART, from: "const hit = ['approximators', 'hedges', 'evidentials']", to: "const hit = ['hedges', 'evidentials']" },
  { id: 'fact008-companion-fact-off', file: PART, from: "else if (!isPublic(other) || other.deprecated || other.status === 'superseded') push(", to: 'else if (false) push(' },
  { id: 'freeze-bound-always-fresh', file: FREEZE, from: 'sha256: reconfirmIds.has(id) ? hashes.get(sid) : rows.get(', to: 'sha256: true ? hashes.get(sid) : rows.get(' },
  // M6-EVAL E6-06 and F-085 (D-268): a draft's confirmation is dropped; a new citation of a changed source binds fresh.
  { id: 'freeze-draft-rows-ignored', file: FREEZE, from: 'for (const l of [prev?.lock, savedDraft()]) {', to: 'for (const l of [prev?.lock]) {' },
  { id: 'freeze-new-citation-fresh', file: FREEZE, from: '?? prevSources.get(sid) ?? hashes.get(sid)', to: '?? hashes.get(sid)' },
];
