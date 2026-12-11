// types.mutations.mjs — planted one-line breaks of the test-type floor (CM-META-003; PLAN step 59, M6-EVAL E6-18). Each
// must make node --test 'fixtures/types/*.test.mjs' fail: a scenario counted for every target it names, a trap's
// neverSent value counted wherever it comes from. `cm mutate --suite fixtures/types/types.mutations.mjs` runs them.
export const GATE = 'G4';
export const TESTS = ['fixtures/types/*.test.mjs'];
const COV = 'scripts/lib/coverage-types.mjs';
const G4T = 'scripts/lib/g4-types.mjs';
export const MUTATIONS = [
  { id: 'floor-scenario-counts-every-target', file: COV, from: 'return new Set(owner.keys());', to: 'return new Set(cand.flat());' },
  { id: 'trap-any-never-sent', file: G4T, from: 'reachableNeverSent(lock, scenario, record).length) return;', to: '(exp.neverSent ?? []).length) return;' },
  { id: 'hedge-any-intent', file: COV, from: "const i = type === 'hedge' && tg.intent !== undefined ? lock.intents.find((x) => x.id === tg.intent) : null;", to: "const i = type === 'hedge' ? lock.intents.find((x) => nonFirmFacts(lock, x).includes(tg.fact)) : null;" },
];
