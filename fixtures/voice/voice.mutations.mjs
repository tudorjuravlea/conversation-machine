// voice.mutations.mjs — planted one-line breaks of the K1 and K3 checks (CM-META-003; PLAN step 47).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make
// fixtures/voice/*.test.mjs fail. Each switches off one check, so its one-fault fixture or prompt test stops passing.
export const GATE = 'G0';
const V = 'scripts/lib/g0-voice.mjs';
const PR = 'scripts/lib/derive/prompt.mjs';
const IX = 'scripts/lib/derive/index.mjs';
export const MUTATIONS = [
  // D-321: side questions in a flow (fixtures/voice/side-questions.test.mjs).
  { id: 'side-questions-off', file: 'scripts/lib/transition.mjs', from: "if (node.kind === 'ask' && flow.side_questions === 'answer' && sideQuestion(", to: "if (false && sideQuestion(" },
  { id: 'persona008-figure-off', file: V, from: 'else if (profile && extractFigures(', to: 'else if (false && extractFigures(' },
  { id: 'persona008-test-type-off', file: V, from: "if (!r.test_type) F(", to: 'if (false) F(' },
  { id: 'lock046-general-off', file: V, from: "if (!d || d.status !== 'approved') F(", to: 'if (!d) F(' },
  { id: 'lock046-protest-off', file: V, from: 'if (handoffRoutes.length) {', to: 'if (false) {' },
  { id: 'lock046-state-off', file: V, from: 'if (!personReachable(lock, st)) F(', to: 'if (false) F(' },
  { id: 'prompt-figure-line-off', file: PR, from: 'answer.push(g.figureDisplay);', to: '' },
  { id: 'derive009-order-off', file: IX, from: 'const at = four.indexOf(t, from);', to: 'const at = four.indexOf(t);' },
];
