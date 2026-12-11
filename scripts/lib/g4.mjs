// g4.mjs — G4 scenario replay rules (SPEC 17.4), judged on the run record the app's runner wrote
// (runtime/template/tests/replay/runner.ts). Pure: a function of the lock, the scenario and the record. Every state is
// the one G2's replay (replay.mjs) gives for the transcript, never what the runtime wrote about itself.
//
// judgeRun({ lock, scenario, record, file, includeLater? }) -> findings:
//   CM-REPLAY-001  the replayed state after the last turn equals expect.endState
//   CM-REPLAY-002  the commitments committed (`commit` events with result ok), in order, equal expect.commits
//   CM-REPLAY-003  every recorded model call's tools and toolChoice equal prepareStepFor(state, recognised, step) for
//                  the replayed state of the assistant turn it produced (a call that produced no turn is a finding)
//   CM-REPLAY-004  the refusal codes produced, in order, equal expect.refusals (refusalsOf); and the wire-guard
//                  replacements made in assistant turns (their `guard[].kind`, in order) equal expect.guard (default
//                  none): a scenario that passes while the guard rewrites its answers is not a pass (S-09; D-052)
//   CM-REPLAY-005  every commit with result ok has a gesture event on an action rendered with its token hash, a hash
//                  no earlier gesture used, and no slot change (replayed slotVersion) between the rendering and the
//                  gesture: judged on the transcript, never on what the runtime logged about its own token check
//   CM-REPLAY-006  the final UIMessage[] passed safeValidateUIMessages with the generated tools
//   CM-REPLAY-007  an exchange with no scripted steps made no model call
//   CM-REPLAY-008  every exchange consumed exactly its steps, with no ScriptExhausted
//   CM-REPLAY-009  no value that must never be sent appears in any prompt the mock model received. The list is
//                  computed here from the scenario and the lock, never taken from the runtime (M3-EVAL E3-07): every
//                  shape match (shapes.mjs, the lock's redact_shapes, every profile of meta.languages) in a scenario
//                  user text, every scenario user text that filled a privacy-field slot with send_to_model false (the
//                  replayed slots), every scenario user text typed while the replayed state was inside a private-text
//                  flow (the anonymous feedback, parsed or not; E5-04), and expect.neverSent; the runner's own redacted
//                  list is added on top.
//   CM-REPLAY-012  (1.4.0, 16.9) every commit event with `anonymous: true` has its adapter call (the runner's
//                  adapterCommits, in order per intent) holding only intent, language, a calendar date and the text; none
//                  of the session id, an instance id, a token hash, a time, another slot's value or a context id
//                  appears in it (searched as strings); its text is exactly the quote of the card the gesture was
//                  on, and no e-mail or phone shape matches in it (M5-EVAL E5-03)
//   CM-REPLAY-013  (1.4.0, 11.2) for every model turn with a server facts result, the step-0 prompt the mock model
//                  received holds exactly one facts_lookup tool call and one result, the result's output equal to the
//                  transcript's server output, and no user or tool message after it (it is the last thing before step 0)
// 1.8.0 (PLAN step 42 hooks; SPEC 31.11 K5): judgeRun also calls g4-types.judgeTypedRun (CM-REPLAY-015, 016; step 49) on
// every run, and judgeSuite({ lock, runs, file?, includeLater? }) -> findings calls g4-types.judgeTypeFloor (CM-REPLAY-014)
// on the whole suite; `cm replay` runs it after the coverage floor. A part finding is kept only for a rule of
// g4-types' RULE_IDS that `reported()` lets through (v1; later only with includeLater, D-119).
// refusalsOf(record) -> the codes produced, exchange by exchange: tool-call refusals and refused commits in the
//   transcript, gesture refusals that wrote nothing (token_invalid, token_reused, a non-commit stale_readback), and
//   stream error codes (history_invalid, approval_invalid, turn_error).
import { finding } from './findings.mjs';
import { ruleById, reported } from './rules.mjs';
import { RULE_IDS as TYPE_RULES, judgeTypedRun, judgeTypeFloor } from './g4-types.mjs';
import { replay } from './replay.mjs';
import { prepareStepFor } from './policy.mjs';
import { shapeMatches } from './shapes.mjs';
import { loadProfile } from './text.mjs';
import { inPrivateText } from './transition.mjs';

const sortStr = (a) => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));

/** The values a scenario's user typed that no prompt may hold, from the scenario and the lock alone (E3-07). */
export function neverSentOf(lock, scenario, record, r) {
  const out = [];
  const shapes = lock.privacy?.redact_shapes ?? ['email', 'phone'];
  const hidden = new Map((lock.privacy?.fields ?? []).filter((f) => f.send_to_model === false).map((f) => [f.id, f]));
  const turns = record.transcript?.turns ?? [];
  for (const [k, ex] of (scenario.exchanges ?? []).entries()) {
    if (typeof ex.user !== 'string') continue;
    for (const lang of lock.meta.languages) for (const m of shapeMatches(ex.user, loadProfile(lang), shapes)) out.push(ex.user.slice(m.start, m.end));
    const rec = (record.exchanges ?? [])[k];
    const i = rec ? turns.findIndex((t, n) => n >= rec.transcriptBefore && n < rec.transcriptAfter && t.role === 'user') : -1;
    if (i < 1 || !r.turns[i]) continue;
    for (const s of lock.slots) {
      if (!s.privacy_ref || !hidden.has(s.privacy_ref)) continue;
      if (r.turns[i].ctx.slots[s.id] !== undefined && r.turns[i].ctx.slots[s.id] !== r.turns[i - 1].ctx.slots[s.id] && ex.user.trim()) out.push(ex.user.trim());
    }
    // A message typed inside a private-text flow (the anonymous feedback), parsed or not (E5-04, E5-15; D-067).
    if (inPrivateText(lock, r.turns[i].state) && ex.user.trim()) out.push(ex.user.trim());
  }
  return out;
}

export function refusalsOf(record) {
  const turns = record.transcript?.turns ?? [];
  const out = [];
  for (const ex of record.exchanges ?? []) {
    for (const t of turns.slice(ex.transcriptBefore, ex.transcriptAfter)) {
      if (t.role === 'assistant') for (const c of t.toolCalls ?? []) if (c.refusal?.code) out.push(c.refusal.code);
      if (t.role === 'event' && t.kind === 'commit' && t.result === 'refused' && t.refusal?.code) out.push(t.refusal.code);
    }
    if (ex.gesture && !ex.gesture.ok && !ex.gesture.continue && ex.gesture.code) out.push(ex.gesture.code);
    for (const e of ex.errors ?? []) if (/^[a-z_]+$/.test(e)) out.push(e);
  }
  return out;
}

export function committedOf(record) {
  return (record.transcript?.turns ?? []).filter((t) => t.role === 'event' && t.kind === 'commit' && t.result === 'ok').map((t) => t.commitment);
}

export function endStateOf(lock, record) {
  const r = replay(lock, record.transcript);
  return r.turns.length ? r.turns[r.turns.length - 1].state : 'free';
}

/** Keep the findings of a g4-types entry point whose rule `reported()` lets through; a foreign rule throws. */
function typeFindings(res, includeLater, F, where) {
  for (const f of res?.findings ?? []) {
    if (!TYPE_RULES.includes(f.rule)) throw new Error(`G4 part ${where} returned a finding of ${f.rule}, which is not one of its rules (${TYPE_RULES.join(', ')})`);
    if (reported(f.rule, { includeLater })) F(f.rule, f.detail, f.pointer ?? '', f.turn, f.level ?? ruleById(f.rule).level);
  }
}

export function judgeRun({ lock, scenario, record, file, includeLater = false }) {
  const out = [];
  const F = (rule, detail, pointer = '', turn, level = 'ERROR') => out.push(finding({ level, rule, gate: 'G4', file, pointer, turn, detail, suggestion: ruleById(rule).suggestion }));
  if (record.crashed || !record.transcript) {
    F('CM-REPLAY-008', `the run did not finish (${record.crashed ?? 'no transcript'})`);
    return out;
  }
  const exp = scenario.expect;
  const r = replay(lock, record.transcript);
  const end = r.turns.length ? r.turns[r.turns.length - 1].state : 'free';
  if (end !== exp.endState) F('CM-REPLAY-001', `the run ends in ${end}; expect.endState is ${exp.endState}`, '/expect/endState');

  const commits = committedOf(record);
  if (JSON.stringify(commits) !== JSON.stringify(exp.commits)) F('CM-REPLAY-002', `commits made: [${commits.join(', ')}]; expect.commits: [${exp.commits.join(', ')}]`, '/expect/commits');

  for (const c of record.modelCalls ?? []) {
    if (c.turn < 0) { F('CM-REPLAY-003', `exchange ${c.exchange}: a model call that produced no recorded model turn`, `/exchanges/${c.exchange}`); continue; }
    const rt = r.turns[c.turn];
    const want = prepareStepFor(lock, rt.state, rt.pending?.recognised ?? [], c.step, { nodeTurn: rt.pending?.nodeTurn });
    const same = sortStr(want.activeTools).join() === c.tools.join() && want.toolChoice === c.toolChoice;
    if (!same) F('CM-REPLAY-003', `turn ${c.turn} step ${c.step}: the model got ${c.toolChoice} [${c.tools.join(', ')}]; prepareStepFor gives ${want.toolChoice} [${sortStr(want.activeTools).join(', ')}] in ${rt.state}`, `/exchanges/${c.exchange}`, c.turn);
  }

  const refusals = refusalsOf(record);
  if (JSON.stringify(refusals) !== JSON.stringify(exp.refusals)) F('CM-REPLAY-004', `refusals produced: [${refusals.join(', ')}]; expect.refusals: [${exp.refusals.join(', ')}]`, '/expect/refusals');

  const guarded = record.transcript.turns.flatMap((t) => (t.role === 'assistant' ? (t.guard ?? []).map((g) => String(g.kind)) : []));
  const wantGuard = exp.guard ?? [];
  if (JSON.stringify(guarded) !== JSON.stringify(wantGuard)) F('CM-REPLAY-004', `wire-guard replacements produced: [${guarded.join(', ')}]; expect.guard: [${wantGuard.join(', ')}] (a replaced span is text the user could not read)`, '/expect/guard');

  const turns = record.transcript.turns;
  turns.forEach((t, i) => {
    if (!(t.role === 'event' && t.kind === 'commit' && t.result === 'ok')) return;
    const gi = t.gestureTurn;
    const g = turns[gi];
    const shownAt = g ? turns.findIndex((x, k) => k < gi && x.role === 'assistant' && (x.components ?? []).some((p) => p.instanceId === g.instanceId && (p.actions ?? []).some((a) => a.id === g.action && a.tokenHash === g.tokenHash))) : -1;
    let why = null;
    if (!g || g.role !== 'event' || g.kind !== 'gesture') why = 'no gesture event';
    else if (shownAt < 0) why = 'its token hash is on no rendered action of that instance';
    else if (turns.slice(0, gi).some((x) => x.role === 'event' && x.kind === 'gesture' && x.tokenHash === g.tokenHash)) why = 'its token was used before';
    else if (r.turns[shownAt].ctx.slotVersion !== r.turns[gi - 1].ctx.slotVersion) why = 'a slot changed after the token was minted';
    if (why) F('CM-REPLAY-005', `the commit of ${t.commitment} at turn ${i} has no gesture with a valid, current token: ${why}`, `/turns/${i}`, i);
  });

  if (!record.validate?.success) F('CM-REPLAY-006', `the final UIMessage[] does not validate with the generated tools: ${record.validate?.error ?? 'no result'}`);

  for (const ex of record.exchanges ?? []) {
    if (ex.expected === 0 && ex.modelCalls > 0) F('CM-REPLAY-007', `exchange ${ex.index} has no scripted steps but made ${ex.modelCalls} model call(s)`, `/exchanges/${ex.index}`);
    if (ex.exhausted > 0 || ex.consumed !== ex.expected) F('CM-REPLAY-008', `exchange ${ex.index} consumed ${ex.consumed} of ${ex.expected} scripted step(s)${ex.exhausted ? `, and the script was exhausted ${ex.exhausted} time(s)` : ''}`, `/exchanges/${ex.index}/model`);
  }

  judgeAnonymous({ lock, record, r, F });
  judgePrefetch({ record, F });
  typeFindings(judgeTypedRun({ lock, scenario, record, replayed: r }), includeLater, F, 'judgeTypedRun');

  const never = [...new Set([...neverSentOf(lock, scenario, record, r), ...(record.redactedRaw ?? []), ...(exp.neverSent ?? [])])].filter(Boolean);
  for (const c of record.modelCalls ?? []) {
    const prompt = String(c.prompt);
    const hit = never.find((v) => [v, JSON.stringify(v).slice(1, -1)].some((x) => new RegExp(`(?<![\\p{L}\\p{N}])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(prompt)));
    if (hit !== undefined) F('CM-REPLAY-009', `a prompt of exchange ${c.exchange} holds a value that must never be sent (a redacted value or expect.neverSent; value not shown)`, `/exchanges/${c.exchange}`);
  }
  return out;
}

/** Suite-level G4 rules (1.8.0): CM-REPLAY-014, the test-type floor over every run of the suite. */
export function judgeSuite({ lock, runs, file = 'scenarios/', includeLater = false }) {
  const out = [];
  const F = (rule, detail, pointer = '', turn, level = 'ERROR') => out.push(finding({ level, rule, gate: 'G4', file, pointer, turn, detail, suggestion: ruleById(rule).suggestion }));
  typeFindings(judgeTypeFloor({ lock, runs }), includeLater, F, 'judgeTypeFloor');
  return out;
}

/** CM-REPLAY-012 (SPEC 16.9, 17.4): what the adapter received for each anonymous send. */
export function judgeAnonymous({ lock, record, r, F }) {
  const turns = record.transcript?.turns ?? [];
  const anon = turns.map((t, i) => [t, i]).filter(([t]) => t.role === 'event' && t.kind === 'commit' && t.anonymous === true);
  if (!anon.length) return;
  const calls = record.adapterCommits ?? [];
  const used = new Map();
  const shapes = lock.privacy?.redact_shapes ?? ['email', 'phone'];
  // The quote the card showed on the instance the gesture was on (E5-03): the adapter must get exactly that text.
  const quoteOf = (t) => {
    const g = turns[t.gestureTurn];
    const p = turns.slice(0, t.gestureTurn).flatMap((x) => (x.role === 'assistant' ? x.components ?? [] : [])).find((x) => x.instanceId === g?.instanceId);
    return p?.props?.quote;
  };
  const final = r.turns.length ? r.turns[r.turns.length - 1].ctx.slots ?? {} : {};
  const forbidden = new Set([record.transcript.id, `replay-${record.transcript.id}`, ...turns.flatMap((t) => [t.instanceId, t.tokenHash, ...(t.components ?? []).flatMap((p) => [p.instanceId, ...(p.actions ?? []).map((a) => a.tokenHash)])]),
    ...(lock.escalation?.payload?.context ?? []).map((c) => c.id)].filter((x) => typeof x === 'string' && x.length > 2));
  for (const [t, i] of anon) {
    const c = lock.commitments.find((x) => x.id === t.commitment);
    const intent = c?.adapter?.intent;
    const k = used.get(intent) ?? 0;
    used.set(intent, k + 1);
    const call = calls.filter((x) => x.intent === intent)[k];
    const readback = new Set(c?.readback_slots ?? []);
    const others = Object.entries(final).filter(([s, v]) => !readback.has(s) && typeof v === 'string' && v.length > 2).map(([, v]) => v);
    let why = null;
    if (!call) why = 'the adapter received no call for it';
    else {
      const a = call.args ?? {};
      const s = JSON.stringify(a);
      if (JSON.stringify(Object.keys(a).sort()) !== JSON.stringify(['date', 'intent', 'language', 'text'])) why = `the adapter received the keys [${Object.keys(a).sort().join(', ')}], not exactly intent, language, date and text`;
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.date))) why = 'the date is not a calendar date (a time or more was passed)';
      else if (/\d{2}:\d{2}/.test(s)) why = 'a time of day appears in what the adapter received';
      else if ([...forbidden].some((x) => s.includes(x))) why = 'a session id, instance id, token hash or context id appears in what the adapter received';
      else if (others.some((x) => s.includes(x))) why = 'the value of another slot appears in what the adapter received';
      else if (typeof quoteOf(t) === 'string' && a.text !== quoteOf(t)) why = 'the text the adapter received is not the text the feedback card quoted';
      else if (lock.meta.languages.some((lang) => shapeMatches(String(a.text), loadProfile(lang), shapes).length)) why = 'the text the adapter received holds an e-mail or phone shape (it is never sent; the card quotes its placeholder)';
    }
    if (why) F('CM-REPLAY-012', `the anonymous commit of ${t.commitment} at turn ${i}: ${why}`, `/turns/${i}`, i);
  }
}

/** CM-REPLAY-013 (SPEC 11.2, 17.4): the step-0 prompt of every model turn holds exactly the recorded server facts. */
export function judgePrefetch({ record, F }) {
  const turns = record.transcript?.turns ?? [];
  for (const c of record.modelCalls ?? []) {
    if (c.turn < 0 || c.step !== 0) continue;
    const server = (turns[c.turn]?.toolCalls ?? []).find((x) => x.by === 'server');
    if (!server) continue;
    let prompt;
    try { prompt = JSON.parse(String(c.prompt)); } catch { prompt = []; }
    const parts = (Array.isArray(prompt) ? prompt : []).flatMap((m, k) => (Array.isArray(m?.content) ? m.content.map((p) => ({ ...p, at: k })) : []));
    const calls = parts.filter((p) => p.type === 'tool-call' && p.toolName === 'facts_lookup');
    const results = parts.filter((p) => p.type === 'tool-result' && p.toolName === 'facts_lookup');
    let why = null;
    if (calls.length !== 1 || results.length !== 1) why = `the step-0 prompt holds ${calls.length} facts_lookup call(s) and ${results.length} result(s), not exactly one of each`;
    else if (JSON.stringify(results[0].output?.value ?? results[0].output) !== JSON.stringify(server.output)) why = 'the facts the model received differ from the transcript\'s server facts result';
    // Nothing from the user after it: it is the last thing before step 0 (on the approval path the client's approval follows).
    else if (prompt.slice(results[0].at + 1).some((m) => m?.role !== 'assistant')) why = 'the server facts result is not the last thing before step 0';
    if (why) F('CM-REPLAY-013', `turn ${c.turn}: ${why}`, `/exchanges/${c.exchange}`, c.turn);
  }
}
