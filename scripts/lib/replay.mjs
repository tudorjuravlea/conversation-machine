// replay.mjs — re-derives what the lock says happened in a transcript (SPEC 13.1 step 2, CM-TRACE-002).
//
// replay(lock, transcript) -> { turns: [{ state, pending?, ctx }], errors: [{ turn, message }] }
// Starting at `free` with empty slots and the session's language and switches, every user turn,
// gesture, commit and flag event and every lock-tool result is fed to transition.mjs, the module the
// runtime uses. For each turn:
//   user       state = the state the message was handled in (an end node hands over to `free`);
//   event      state = the state after the event was applied (hand-off and state events change nothing);
//   assistant  its `by: flow` and lock-tool results are applied first; state = where that leaves the
//              flow; `pending` = what the lock requires of this turn (route, content keys, forced tool);
//              `flowCalls` = for each `by: flow` call, the tool and arguments the flow expected then.
// Under `language_policy.reply: match_user` (1.3.0) each user turn is handled in the language detectLanguage gives
// for its (redacted) text with the language in force as fallback; the turn records `detected` and `inForce` (the
// language before it), so G2 can place the `flag` events with `by: detect` (CM-PERSONA-007).
// After an assistant turn its requirement is spent: a second assistant turn in a row is judged as an
// unprompted model turn. `errors` collects what transition() refused (an undeclared action, a flow call
// outside its tool node), each with the index of the turn that caused it; G2 reports every one as
// CM-TRACE-002, so it never silently skips one. Nothing here reads the turn's own `state`.
// 1.7.0 (PLAN step 62, D-310): a demo preset is applied by the user turn whose text fires it (transition.mjs applyUser),
// as the runtime applies it, so every later turn's ctx carries the preset's date (ctx.demo) and switches. Its `preset`
// event ({ role: event, kind: preset, preset: <id> }) is the record: it must follow that user turn (only events between
// them) and name that preset, no preset event may stand anywhere else, and the next assistant turn must carry the
// preset's approved line. Each breach is an error of the turn it concerns (CM-TRACE-002).
import { canonicalize } from './canonical.mjs';
import { newSession, applyUser, applyGesture, applyCommit, applyToolResult, applyFlag } from './transition.mjs';
import { detectLanguage } from './text.mjs';

export function replay(lock, transcript) {
  let ctx = newSession(lock, { language: transcript.session.language, switches: transcript.session.switches });
  const turns = [];
  const errors = [];
  const lockTools = new Set(lock.tools.map((t) => t.id));
  const take = (c, i) => { for (const e of c.errors.splice(0)) errors.push({ turn: i, message: e }); return c; };
  // A demo preset the last user turn fired, until its event is seen (owed) and until the next assistant turn (confirm).
  let owed = null;
  let confirm = null;
  const unrecorded = () => { if (owed) errors.push({ turn: owed.turn, message: `the user turn fires demo preset ${owed.id}, but no preset event records it right after` }); owed = null; };
  transcript.turns.forEach((turn, i) => {
    if (turn.role !== 'event') unrecorded();
    if (turn.role === 'event' && turn.kind === 'preset') {
      if (!owed || owed.id !== turn.preset) errors.push({ turn: i, message: `a preset event for ${JSON.stringify(turn.preset)}, but no user turn right before it fires that preset` });
      owed = null;
    }
    if (turn.role === 'user') {
      const inForce = ctx.language;
      let detected = null;
      if (lock.meta.language_policy?.reply === 'match_user') {
        detected = detectLanguage(turn.text, inForce, lock);
        ctx = { ...ctx, language: detected };
      }
      ctx = take(applyUser(lock, ctx, turn), i);
      turns.push({ state: ctx.userState, ctx, inForce, detected });
      const fired = ctx.pending.preset ? (lock.demo_presets ?? []).find((x) => x.id === ctx.pending.preset) : null;
      owed = fired ? { id: fired.id, turn: i } : null;
      confirm = fired ? { id: fired.id, key: fired.content_ref } : null;
    } else if (turn.role === 'event') {
      if (turn.kind === 'gesture') ctx = applyGesture(lock, ctx, turn);
      else if (turn.kind === 'commit') ctx = applyCommit(lock, ctx, turn);
      else if (turn.kind === 'flag') ctx = applyFlag(lock, ctx, turn);
      ctx = take(ctx, i);
      turns.push({ state: ctx.state, ctx });
    } else {
      if (confirm && !(turn.contentKeys ?? []).includes(confirm.key)) errors.push({ turn: i, message: `the turn answers demo preset ${confirm.id} without its approved line ${confirm.key}` });
      confirm = null;
      const flowCalls = [];
      (turn.toolCalls ?? []).forEach((call, k) => {
        if (call.by === 'flow') {
          const expectedTool = ctx.pending.awaitTool;
          const expectedArgs = ctx.pending.awaitArgs;
          flowCalls.push({ index: k, ok: expectedTool === call.tool && canonicalize(expectedArgs ?? {}) === canonicalize(call.input ?? {}), expectedTool, expectedArgs });
        }
        if (lockTools.has(call.tool)) ctx = take(applyToolResult(lock, ctx, call), i);
      });
      const pending = ctx.pending;
      turns.push({ state: ctx.state, pending, flowCalls, ctx });
      ctx = { ...ctx, pending: { route: 'model', contentKeys: [], nodeTurn: false, forced: null, recognised: [], reason: 'unprompted', component: null, awaitTool: null } };
    }
  });
  unrecorded();
  return { turns, errors };
}
