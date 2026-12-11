// analytics.mutations.mjs — planted one-line breaks of offline analytics (SPEC 31.7; PLAN step 53; D-210, D-217). Each
// must make node --test 'fixtures/analytics/*.test.mjs' fail: facts noted after redaction instead of before, the stored
// facts ignored, the echo pass off, figures left unredacted. `cm mutate --suite fixtures/analytics/analytics.mutations.mjs`
// runs them.
export const GATE = 'measurement';
export const TESTS = ['fixtures/analytics/*.test.mjs'];
const LIB = 'scripts/lib/analytics.mjs';
export const MUTATIONS = [
  { id: 'facts-noted-after-redaction', file: LIB, from: 'observed.push(observe(l, t));', to: 'observed.push(observe(l, redact(t, l)));' },
  { id: 'stored-facts-ignored', file: LIB, from: 'observed: noted.get(transcript.id) }', to: 'observed: undefined }' },
  { id: 'echo-pass-off', file: LIB, from: 'const turns = echoes.length ? first.map((turn) => walkTurn(turn, (s) => applyEcho(s, echoes))) : first;', to: 'const turns = first;' },
  { id: 'figures-not-redacted', file: LIB, from: "for (const f of figures) add(...word(map[f.start], map[f.end]), FIGURE[f.kind] ?? '<NUM>');", to: '' },
  // PLAN step 59 (M6-EVAL E6-17): the spelled local part and the word around a figure are kept.
  { id: 'spelled-local-part-kept', file: LIB, from: "add(l.start - (spelled.exec(s.slice(0, l.start))?.[0].length ?? 0), l.end, '<EMAIL>');", to: "add(l.start, l.end, '<EMAIL>');" },
  { id: 'figure-word-kept', file: LIB, from: "for (const f of figures) add(...word(map[f.start], map[f.end])", to: "for (const f of figures) add(map[f.start], map[f.end]" },
];
