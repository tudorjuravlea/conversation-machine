// g2.mutations.mjs — planted one-line breaks of the G2 gate (CM-META-003, PLAN step 20).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make
// the G2 suite (node --test 'fixtures/transcript/*.test.mjs') fail. `cm mutate --suite
// fixtures/transcript/g2.mutations.mjs` runs them, one temp copy at a time; `cm mutate` runs every suite.
export const GATE = 'G2';
const G2 = 'scripts/lib/g2.mjs';
export const MUTATIONS = [
  // D-322: a self-claim right after a negation is no claim (fixtures/transcript/self-claims.test.mjs).
  { id: 'selfclaim-negation-off', file: 'scripts/lib/text.mjs', from: 'findPhrase(f, p).some((i) => !negatedAt(f, i, negs))', to: 'findPhrase(f, p).length > 0' },
  // D-330: the prefetch after a chip tap holds the tapped intent's topics (fixtures/transcript/trace006.test.mjs).
  { id: 'trace006-tapped-off', file: G2, from: 'tapped: rt.pending?.tapped, ', to: '' },
  { id: 'prefetch-tapped-off', file: 'scripts/lib/facts.mjs', from: 'if (tappedIntent) answerTopics(tappedIntent);', to: '' },
  { id: 'disc001-off', file: G2, from: "if (i !== 0 || turn.route !== 'canned' || !opens) {", to: 'if (false) {' },
  { id: 'trace003-off', file: G2, from: "if (i !== firstAssistant && turn.route === 'model' && rt.pending.route === 'approved') F('CM-TRACE-003'", to: "if (false) F('CM-TRACE-003'" },
  { id: 'ground009-off', file: G2, from: "if (missing.length) F('CM-GROUND-009'", to: "if (false) F('CM-GROUND-009'" },
  { id: 'persona002-off', file: G2, from: "if (bannedHit) F('CM-PERSONA-002'", to: "if (false) F('CM-PERSONA-002'" },
  { id: 'trace004-off', file: G2, from: "if (canonicalize(again) !== canonicalize(c.output ?? null)) F('CM-TRACE-004'", to: "if (false) F('CM-TRACE-004'" },
  { id: 'scope007-off', file: G2, from: "if (!same) F('CM-SCOPE-007'", to: "if (false) F('CM-SCOPE-007'" },
  { id: 'commit010-off', file: G2, from: 'const c = findClaim(lock, s, lang, committed);', to: 'const c = null;' },
  // PLAN step 62 (schema 1.7.0, D-310): demo time presets in the replay, G2 and the floor (fixtures/transcript/presets.test.mjs).
  { id: 'trace004-preset-date-off', file: G2, from: 'date: factDate(r.turns[i].ctx, turn.at.slice(0, 10))', to: 'date: turn.at.slice(0, 10)' },
  { id: 'trace004-preset-switches-off', file: G2, from: 'switches: r.turns[i].ctx.switches ?? t.session.switches', to: 'switches: t.session.switches' },
  { id: 'replay-preset-stray-off', file: 'scripts/lib/replay.mjs', from: 'if (!owed || owed.id !== turn.preset) errors.push(', to: 'if (false) errors.push(' },
  { id: 'replay-preset-unrecorded-off', file: 'scripts/lib/replay.mjs', from: 'const unrecorded = () => { if (owed) errors.push(', to: 'const unrecorded = () => { if (false) errors.push(' },
  { id: 'replay-preset-confirm-off', file: 'scripts/lib/replay.mjs', from: 'if (confirm && !(turn.contentKeys ?? []).includes(confirm.key)) errors.push(', to: 'if (false) errors.push(' },
  { id: 'transition-preset-crisis-first-off', file: 'scripts/lib/transition.mjs', from: 'const preset = crisis || inPrivateText(lock, ctx.state) ? null', to: 'const preset = inPrivateText(lock, ctx.state) ? null' },
  { id: 'transition-preset-private-off', file: 'scripts/lib/transition.mjs', from: 'const preset = crisis || inPrivateText(lock, ctx.state) ? null : presetHit', to: 'const preset = crisis ? null : presetHit' },
  { id: 'presets-reset-off', file: 'scripts/lib/presets.mjs', from: '  if (isReset(preset)) {\n    ctx.switches = { ...base };', to: '  if (false) {\n    ctx.switches = { ...base };' },
  { id: 'coverage-preset-off', file: 'scripts/lib/coverage.mjs', from: "if (turn.role === 'user' && p.preset) got.add(", to: 'if (false) got.add(' },
];
