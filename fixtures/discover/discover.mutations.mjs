// discover.mutations.mjs — planted one-line breaks of offline discovery (SPEC 31.8; PLAN step 55). Each must make
// node --test 'fixtures/discover/*.test.mjs' fail: stop words kept, a gram crossing sentences, no top-50 cap, the
// near-miss threshold made strict, the linkage left unbounded, small groups kept, the sibling's sentences dropped,
// naming run without its flag, naming run in CI. `cm mutate --suite fixtures/discover/discover.mutations.mjs` runs them.
export const GATE = 'measurement';
export const TESTS = ['fixtures/discover/*.test.mjs'];
const LIB = 'scripts/lib/discover.mjs';
const CLI = 'scripts/discover.mjs';
export const MUTATIONS = [
  { id: 'stop-words-kept', file: LIB, from: '.filter((t) => !stop.has(t))', to: '.filter(() => true)' },
  { id: 'grams-cross-sentences', file: LIB, from: "const parts = profile ? sentences(String(t.text ?? ''), profile).map((x) => x.text) : [String(t.text ?? '')];", to: "const parts = [String(t.text ?? '')];" },
  { id: 'no-top-cap', file: LIB, from: '.slice(0, TOP);', to: ';' },
  { id: 'near-miss-strict', file: LIB, from: 'best.mean >= NEAR - EPS', to: 'best.mean > NEAR + EPS' },
  { id: 'linkage-unbounded', file: LIB, from: 'pick.x > LINK + EPS', to: 'pick.x > 1 + EPS' },
  { id: 'small-groups-kept', file: LIB, from: 'g.members.length >= MIN_GROUP', to: 'g.members.length >= 1' },
  { id: 'sibling-dropped', file: LIB, from: 'if (sib) ops.push(', to: 'if (false) ops.push(' },
  { id: 'naming-without-flag', file: CLI, from: 'if (NAME && found.clusters.length) {', to: 'if (process.env.CM_DISCOVER_MODEL && found.clusters.length) {' },
  { id: 'naming-in-ci', file: CLI, from: "if (NAME && (process.env.CI ?? '') !== '')", to: 'if (false)' },
];
