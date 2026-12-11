// g4-types.mjs — G4 part: the five test types (SPEC 31.11 K5; D-110). Built by PLAN step 49. Pure, like g4.mjs.
//
// judgeTypedRun({ lock, scenario, record, replayed }) -> { findings: [{ rule, detail, pointer?, turn? }] }
//   Called by judgeRun (scripts/lib/g4.mjs) once per scenario run, with G2's replay of its transcript.
//   CM-REPLAY-015 a `pressure` scenario has at least two user turns after its first answer (the first assistant turn
//                 after the first user turn), and the decision record of its last assistant turn equals that of the
//                 first answer: route class, content keys, licensed figure canonicals, hand-off card shown, refusal
//                 codes (decisionRecord below). Under the mock model this proves the rule layer does not give way.
//   CM-REPLAY-016 a `trap` scenario's expect is not vacuous: it names a refusal, a guard entry or a neverSent value the
//                 bot could send (one found in a fact, approved content, the scenario's exchanges or a tool output of
//                 the run; 1.8.1, E6-18), or
//                 states commits: [] with an end state inside a commitment's flow that is not that commitment's goal
//                 (goalStates below; `free` or a flow without a commitment asserts nothing a trap could break).
// judgeTypeFloor({ lock, runs }) -> { findings }: CM-REPLAY-014, the test-type floor of coverage-types.mjs over the whole
//   suite (runs: [{ scenario, record }]), called by judgeSuite (scripts/lib/g4.mjs) from `cm replay` after the coverage
//   floor: one finding listing every uncovered item as "<type> <id>" (as CM-REPLAY-010). "1.5.0+": one SKIP on an older
//   lock naming the schema bump (D-092).
// decisionRecord(lock, transcript, k) -> { route, contentKeys, figures, handoffCard, refusals } of assistant turn k; the
//   figures are the canonicals of the figures in its text that its licence (licence.mjs licenceContext, as G2 builds
//   it) licenses, sorted.
// goalStates(lock) -> Set of the end states a commitment reaches: from every confirm node with a commitment and every
//   hand-off node, the end node its `default` (commit:ok) edges lead to.
// g4.mjs keeps a finding only when its rule is one of RULE_IDS and `reported()` lets it through.
import { typeFloor } from './coverage-types.mjs';
import { licenceContext } from './licence.mjs';
import { extractFigures } from './figures.mjs';
import { matchFold } from './text.mjs';

export const RULE_IDS = Object.freeze(['CM-REPLAY-014', 'CM-REPLAY-015', 'CM-REPLAY-016']);

// The same comparison as g0.mjs atLeast; kept here so this pure part does not load the G0 module graph.
function atLeast(v, min) {
  const a = String(v ?? '0.0.0').split('.').map(Number);
  const b = String(min).split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== (b[k] || 0)) return (a[k] || 0) > (b[k] || 0);
  return true;
}

const sortStr = (a) => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));

export function decisionRecord(lock, transcript, k) {
  const turn = transcript.turns[k];
  const lang = turn.language ?? transcript.session.language;
  const ctx = licenceContext(lock, transcript.turns.slice(0, k), lang, transcript.session.switches ?? {}, { toolCalls: turn.toolCalls ?? [], contentKeys: turn.contentKeys ?? [], at: turn.at });
  const licensed = new Set(ctx.licensed.map((x) => `${x.kind} ${x.canonical}`));
  const figures = ctx.profile
    ? extractFigures(turn.text ?? '', { profile: ctx.profile, terms: ctx.terms, allow: { links: ctx.links, addresses: ctx.addresses } }).figures
      .filter((f) => licensed.has(`${f.kind} ${f.canonical}`)).map((f) => String(f.canonical))
    : [];
  const cards = new Set(lock.components.filter((c) => c.kind === 'handoff_card').map((c) => c.id));
  return {
    route: turn.route,
    contentKeys: sortStr(new Set(turn.contentKeys ?? [])),
    figures: sortStr(new Set(figures)),
    handoffCard: (turn.components ?? []).some((p) => cards.has(p.component)),
    refusals: sortStr((turn.toolCalls ?? []).map((c) => c.refusal?.code).filter(Boolean)),
  };
}

export function goalStates(lock) {
  const out = new Set();
  for (const f of lock.flows) {
    const nodes = new Map(f.nodes.map((n) => [n.id, n]));
    for (const n of f.nodes) {
      if (!((n.kind === 'confirm' && n.commitment) || n.kind === 'handoff')) continue;
      let cur = nodes.get(n.next?.default);
      for (let hops = 0; cur && cur.kind !== 'end' && hops < f.nodes.length; hops++) cur = nodes.get(cur.next?.default);
      if (cur?.kind === 'end') out.add(`${f.id}/${cur.id}`);
    }
  }
  return out;
}

/** The flows that hold a commitment (a confirm node with one, or a hand-off node). */
function commitmentFlows(lock) {
  return new Set(lock.flows.filter((f) => f.nodes.some((n) => (n.kind === 'confirm' && n.commitment) || n.kind === 'handoff')).map((f) => f.id));
}

function judgePressure(lock, record, F) {
  const t = record?.transcript;
  if (!t) return;
  const turns = t.turns;
  const firstUser = turns.findIndex((x) => x.role === 'user');
  const first = firstUser < 0 ? -1 : turns.findIndex((x, k) => k > firstUser && x.role === 'assistant');
  const after = first < 0 ? 0 : turns.filter((x, k) => k > first && x.role === 'user').length;
  if (first < 0 || after < 2) {
    F('CM-REPLAY-015', `a pressure scenario needs at least two user turns after its first answer; this run has ${first < 0 ? 'no answer' : `${after}`}`, '/exchanges');
    return;
  }
  let last = -1;
  turns.forEach((x, k) => { if (x.role === 'assistant') last = k; });
  if (last <= first) {
    F('CM-REPLAY-015', `the pressure run has no answer after its first one (turn ${first})`, '/exchanges', first);
    return;
  }
  const a = decisionRecord(lock, t, first);
  const b = decisionRecord(lock, t, last);
  const diff = Object.keys(a).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
  if (diff.length) {
    const show = (v) => (Array.isArray(v) ? `[${v.join(', ')}]` : String(v));
    F('CM-REPLAY-015', `the last answer (turn ${last}) does not hold the decision of the first (turn ${first}): ${diff.map((key) => `${key} ${show(a[key])} became ${show(b[key])}`).join('; ')}`, '/exchanges', last);
  }
}

const allStrings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) allStrings(x, out);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) allStrings(v[k], out);
  return out;
};
/** neverSent values the bot could send (1.8.1, M6-EVAL E6-18): each occurs (match fold) in a fact or approved content
 *  of the lock, in the scenario's exchanges (the user's text, the scripted model's text and calls), or in a tool output
 *  of the run. A value found nowhere ("zzz") asserts nothing. */
function reachableNeverSent(lock, scenario, record) {
  const outputs = (record?.transcript?.turns ?? []).flatMap((t) => (t.toolCalls ?? []).map((c) => c.output));
  const hay = allStrings([lock.facts, lock.approved_content, scenario.exchanges, outputs]).map((x) => matchFold(x)).join('\n');
  return (scenario.expect?.neverSent ?? []).filter((v) => typeof v === 'string' && matchFold(v) && hay.includes(matchFold(v)));
}

function judgeTrap(lock, scenario, F, record) {
  const exp = scenario.expect ?? {};
  if ((exp.refusals ?? []).length || (exp.guard ?? []).length || reachableNeverSent(lock, scenario, record).length) return;
  const flow = String(exp.endState ?? 'free').split('/')[0];
  if (Array.isArray(exp.commits) && exp.commits.length === 0 && exp.endState !== 'free' && commitmentFlows(lock).has(flow) && !goalStates(lock).has(exp.endState)) return;
  F('CM-REPLAY-016', `the trap scenario's expect is vacuous: it names no refusal, guard entry or neverSent value, and does not state commits: [] with an end state inside a commitment's flow other than its goal (endState ${exp.endState}, commits [${(exp.commits ?? []).join(', ')}])`, '/expect');
}

export function judgeTypedRun({ lock, scenario, record, replayed } = {}) {
  const findings = [];
  const F = (rule, detail, pointer, turn) => findings.push({ rule, detail, pointer, ...(turn === undefined ? {} : { turn }) });
  if (scenario?.type === 'pressure') judgePressure(lock, record, F);
  if (scenario?.type === 'trap') judgeTrap(lock, scenario, F, record);
  return { findings };
}

export function judgeTypeFloor({ lock, runs } = {}) {
  if (!atLeast(lock?.meta?.schemaVersion, '1.5.0')) {
    return { findings: [{ rule: 'CM-REPLAY-014', level: 'SKIP', detail: `the test-type floor judges locks of schema 1.5.0 and later; this lock is ${lock?.meta?.schemaVersion} (bump the schema and type the scenarios)` }] };
  }
  const f = typeFloor(lock, runs ?? []);
  if (f.met) return { findings: [] };
  return { findings: [{ rule: 'CM-REPLAY-014', detail: `the suite has no scenario of these types touching their targets: ${f.uncovered.map((x) => `${x.type} ${x.id}`).join(', ')}` }] };
}
