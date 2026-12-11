// flows.mjs — `flows.json` and `policy.json` (SPEC 11.1), both computed by the pure lock modules the gates
// call directly (policy.mjs, recognise.mjs, claims.mjs). The gates never read these files.
//
// flowsFor(lock) -> { flows: [flow with nodes[].derived = { state, allowedTools, forcedTool, ladder }] }
// policyFor(lock) -> {
//   states: { <state>: { modelTools, forcedTool, components, approvals: { <tool>: "approved" | "denied" } } },
//   recognisers: { <lang>: { intents, triggers, forbidden, claims: { <id>: { phrases, negations } } } },
//   refusalCodes: { tools: { <id>: [code] }, commitments: { <id>: [code] }, engine: [code] } }
// States are `free` then every flow node in lock order. Recogniser phrases are match-folded.
import { toolTable, activeToolsFor, forcedToolFor, approvalFor } from '../policy.mjs';
import { matchFold } from '../text.mjs';
import { foldsFor } from '../recognise.mjs';
import { claimRecogniser } from '../claims.mjs';

export const ENGINE_CODES = ['approval_invalid', 'history_invalid', 'stale_readback', 'tool_not_active', 'tool_not_allowed', 'turn_error'];

export function statesOf(lock) {
  return ['free', ...lock.flows.flatMap((f) => f.nodes.map((n) => `${f.id}/${n.id}`))];
}

export function flowsFor(lock) {
  const ladders = new Map(lock.repair.ladders.map((l) => [l.id, l]));
  return {
    flows: lock.flows.map((f) => ({
      ...f,
      nodes: f.nodes.map((n) => {
        const state = `${f.id}/${n.id}`;
        return { ...n, derived: { state, allowedTools: activeToolsFor(lock, state), forcedTool: forcedToolFor(lock, state, [], { nodeTurn: true }), ladder: n.repair ? ladders.get(n.repair) ?? null : null } };
      }),
    })),
  };
}

export function policyFor(lock) {
  const table = toolTable(lock);
  const states = {};
  for (const state of statesOf(lock)) {
    states[state] = {
      modelTools: activeToolsFor(lock, state),
      forcedTool: forcedToolFor(lock, state, [], { nodeTurn: true }),
      components: lock.components.filter((c) => c.allowed_states.includes(state)).map((c) => c.id),
      approvals: Object.fromEntries(table.map((t) => [t.id, approvalFor(lock, state, t.id).decision])),
    };
  }
  const fold = (rec, lang) => ({
    phrases: (rec?.phrases?.[lang] ?? []).map((p) => matchFold(p, foldsFor(lock, lang))),
    negations: (rec?.negations?.[lang] ?? []).map((p) => matchFold(p, foldsFor(lock, lang))),
  });
  const recognisers = {};
  for (const lang of lock.meta.languages) {
    recognisers[lang] = {
      intents: Object.fromEntries(lock.intents.filter((i) => i.recogniser).map((i) => [i.id, fold(i.recogniser, lang)])),
      triggers: Object.fromEntries(lock.escalation.triggers.filter((t) => t.recogniser).map((t) => [t.id, fold(t.recogniser, lang)])),
      forbidden: Object.fromEntries(lock.scope.forbidden_topics.map((x) => [x.id, fold(x.recogniser, lang)])),
      claims: Object.fromEntries(lock.commitments.map((c) => [c.id, fold(claimRecogniser(c.claim, [lang]), lang)])),
    };
  }
  return {
    states,
    recognisers,
    refusalCodes: {
      tools: Object.fromEntries(lock.tools.filter((t) => t.refusal).map((t) => [t.id, t.refusal.codes.map((c) => c.code)])),
      commitments: Object.fromEntries(lock.commitments.map((c) => [c.id, c.refusal_codes.map((r) => r.code)])),
      engine: ENGINE_CODES,
    },
  };
}
