// transforms.ts — the stream transforms of a model turn (SPEC 16.3 steps 5 and 7, 16.4, 16.5), applied in this order
// to every chunk of the agent's UI message stream:
//   1. inactive-tool code: a `tool-input-error` for a tool outside the step's activeTools gets the error text
//      `tool_not_active` (the SDK's own text never leaves the server) and the call is recorded as output-error with
//      refusal tool_not_active; any other input or execution error becomes `tool_input_invalid` / `tool_error`;
//   2. display fold, with a hold-back per text part: text is released only up to the start of the last sentence of
//      the folded buffer (guard.mjs stableCut), so a split character, figure, URL or phrase is never judged in pieces;
//   3. the wire guard (wireGuard below) on the released sentences, one sentence at a time: a phone that would fail
//      CM-GROUND-020 becomes the link pointer (`phone`); unlicensed figures, unlisted links and completion claims become
//      the approved pointer phrases (guard.mjs, which reads no phone as a figure, D-225); then a sentence that
//      would fail CM-GROUND-015 or 018 becomes the statement of its first licensing fact (`certainty`, `omission`;
//      certainty.mjs, SPEC 31.1 A7, D-099). Each replacement is a `guard` entry of the turn.
// 1.8.0 (transcript schema 1.3.0): each step that wrote model text gets `text_span`, the characters of the turn's text it
// wrote (CM-GROUND-021).
// The same transform records the turn for the transcript writer (steps, tool calls with status and refusal, the
// rendered components), injects one `data-ui` part (labels and action tokens) after each successful show call, and
// on a forced turn holds all text back until the forced show tool has rendered: when it never does (the model ignored
// the forced tool, or its lead was rejected twice), the held text is dropped and the node's approved line, with its
// component rendered by the server, is streamed instead (16.4).
// Nothing the model wrote reaches the client unguarded (M3-EVAL E3-02): reasoning and source chunks are dropped (a
// second line behind toUIMessageStream's sendReasoning: false), tool-input-start and tool-input-delta are dropped, and
// tool-input-available and tool-input-error carry `input: {}` (the renderer reads only the data-ui part; the
// transcript keeps the input for G2).
import type { UIMessageChunk } from 'ai';
import { loadProfile, displayFold, stripEmoji } from '@engine/text.mjs';
import { guardText, stableCut, segments } from '@engine/guard.mjs';
import { attributionContext, guardCertainty, guardPhones } from '@engine/certainty.mjs';
import { licenceContext } from '@engine/licence.mjs';
import { guardTerms } from '@engine/terms.mjs';
import { nodeCheckFailures } from '@engine/textrules.mjs';
import type { Bot } from '@/lib/bot';
import type { SessionStore } from './data';
import type { TurnState, UiPart, Payload } from '@/lib/components';
import { callFor } from './tools';
import type { GuardKind, StepRecord } from '@/lib/transcript';

export type GuardEntry = { kind: GuardKind; original: string; replacedWith: string };
export type Step = StepRecord;
export type Fallback = { text: string; contentKeys: string[]; part?: UiPart; payload?: Payload };
export type TurnRun = TurnState & {
  step: number;
  steps: Step[];
  texts: string[];
  /** The model step that wrote each entry of `texts` (null for approved lines), for `text_span`. */
  textSteps?: (number | null)[];
  guard: GuardEntry[];
  contentKeys: string[];
  forced: string | null;
  forcedShown: boolean;
  usedFallback: boolean;
  errors: string[];
  forcedError?: string;
  /** A free node without a component (16.4): its text is held for the node checks. */
  nodeCheck?: { ask: boolean; briefKey: string } | null;
  /** The node checks failed and the approved line was shown (`fallback: "approved"`). */
  nodeFallback?: boolean;
  /** The session's model shows before this turn and the user-turn count now (policy.mjs shownLogOf; D-327): the repeat
   *  window's input to toolApproval, read from the session transcript, never from the client. */
  shown?: { log: { component: string; at: number }[]; now: number };
};

export function foldFor(bot: Bot, lang: string) {
  const style = bot.lock.style.per_language[lang];
  return (raw: string) => displayFold(style.emoji === 'strip' ? stripEmoji(raw) : raw, style.folds ?? []);
}

/**
 * The streaming text guard of one text part (layers 2 of SPEC 16.5), pure: push() takes a delta and returns the text
 * it may release now; end() releases the rest. Released text is always guard(fold(text))'s prefix, whatever the
 * split points (tests/rules/guard-split.test.ts proves it on the R2 corpus at every two-way and three-way split).
 */
export function textGuard(fold: (raw: string) => string, profile: unknown, judge: (folded: string) => { text: string; guard: GuardEntry[] }) {
  let raw = '';
  let done = 0;
  const entries: GuardEntry[] = [];
  const take = (final: boolean) => {
    const F = fold(raw);
    const cut = final ? F.length : stableCut(F, profile);
    if (cut <= done) return '';
    const g = judge(F.slice(done, cut));
    done = cut;
    entries.push(...g.guard);
    return g.text;
  };
  return {
    push(delta: string) { raw += delta; return take(false); },
    /** Buffer a delta without releasing anything (a forced turn's text, held until its component renders). */
    hold(delta: string) { raw += delta; },
    peek() { return take(false); },
    end() { return take(true); },
    /** The whole folded text so far (the node checks judge it before anything is released). */
    full() { return fold(raw); },
    entries,
  };
}

type Pointers = { figure: string; link: string; claim: string };
type Guarded = { text: string; guard: GuardEntry[] };

/**
 * The wire guard on released (folded) text, pure: each sentence (guard.mjs segments) goes through the term layer
 * (terms.mjs guardTerms: a forbidden or hidden label becomes the preferred label, 1.8.1), the phone layer, the
 * figure, link and claim layer of guard.mjs, and the certainty and omission layer, in that order, with `before` (the text
 * said earlier in the turn, then each sentence as shown) as CM-GROUND-018's context. Judging one sentence at a time keeps
 * the output and the entries the same at every split of the stream (tests/guard-certainty.test.ts).
 * `ctx` is the turn's licence context (licence.mjs licenceContext), `actx` its attribution context (certainty.mjs).
 */
export function wireGuard(folded: string, g: { lock: unknown; lang: string; ctx: { profile: unknown }; actx: { profile: unknown }; committed: Set<string>; pointers: Pointers; before?: string }): Guarded {
  let said = g.before ?? '';
  const out: string[] = [];
  const guard: GuardEntry[] = [];
  for (const { start, end } of segments(folded, g.ctx.profile) as { start: number; end: number }[]) {
    // The term layer first (1.8.1): a forbidden or hidden label of a concept becomes its preferred label.
    const tm = guardTerms(folded.slice(start, end), g.lock, g.lang) as Guarded;
    const seg = tm.text;
    const ph = guardPhones(seg, g.actx, g.pointers.link) as Guarded;
    // The phones left are licensed; guard.mjs reads no phone as a figure (SPEC 31.1 A7; D-225).
    const fl = guardText(ph.text, { lock: g.lock, lang: g.lang, ctx: g.ctx, committed: g.committed, pointers: g.pointers }) as Guarded;
    const shown = fl.text;
    const body = shown.trimEnd();
    const cert = guardCertainty(body, g.actx, { before: said }) as Guarded;
    const text = cert.text + shown.slice(body.length);
    guard.push(...tm.guard, ...ph.guard, ...fl.guard, ...cert.guard);
    out.push(text);
    said = `${said} ${cert.text}`;
  }
  return { text: out.join(''), guard };
}

/** Set `text_span` on each step that wrote model text: the characters of the turn's text (texts joined by one space). */
export function markSpans(turn: TurnRun) {
  let at = 0;
  let first = true;
  turn.texts.forEach((x, k) => {
    if (!x) return;
    if (!first) at += 1;
    first = false;
    const step = turn.textSteps?.[k];
    if (typeof step === 'number' && turn.steps[step]) {
      const s = turn.steps[step];
      turn.steps[step] = { ...s, text_span: s.text_span ? [s.text_span[0], at + x.length] : [at, at + x.length] };
    }
    at += x.length;
  });
}

export function turnTransform(args: {
  bot: Bot; store: SessionStore; turn: TurnRun; messageId: string;
  fallback: () => Fallback;
  /** What a turn that would show nothing shows instead (S-03): the lock's fallback line and a next move. */
  empty?: () => Fallback;
  append: { text: string; contentKeys: string[] } | null;
  /** Approved content the lock puts before the model's turn (a refusal's line before a voice: model node; D-033). */
  prefix?: { text: string; contentKeys: string[] } | null;
  pointers: { figure: string; link: string; claim: string };
  /** D-328: the next-step chips the turn owes (handle-turn.ts nextChips), appended last with no model call. */
  next?: () => { part: UiPart; payload: Payload } | null;
}): TransformStream<UIMessageChunk, UIMessageChunk> {
  const { bot, store, turn } = args;
  const lock = bot.lock;
  const profile = loadProfile(turn.lang);
  const fold = foldFor(bot, turn.lang);
  const priorTurns = [...(store.transcript?.turns ?? [])];
  let observedStep = -1;
  let denialReason: Record<string, string> = {};
  const texts = new Map<string, { g: ReturnType<typeof textGuard>; out: string; ended: boolean; closed: boolean }>();
  const order: string[] = [];
  const holding = () => (turn.forced !== null && !turn.forcedShown) || Boolean(turn.nodeCheck);
  let finished = false;
  let forcedError: string | null = null;
  // A `turn_error` (a provider failure, or the offline model meeting a forced tool choice) is held: if the turn showed
  // nothing, the user gets the lock's approved fallback line (`repair.fallback`) instead of silence (S-03).
  let heldError: string | null = null;
  let settled = false;
  let sawApproval = false;

  // The deployment's switches (session.switches): a demo preset event among the prior turns sets the view (D-310).
  const gctx = () => licenceContext(lock, priorTurns, turn.lang, (store.transcript?.session.switches ?? store.ctx.switches), { toolCalls: turn.calls, contentKeys: turn.contentKeys, at: turn.at });
  const actx = () => attributionContext(lock, priorTurns, turn.lang, (store.transcript?.session.switches ?? store.ctx.switches), { toolCalls: turn.calls, contentKeys: turn.contentKeys, at: turn.at });
  // What the turn has said so far (the approved lead, then each released sentence as shown): CM-GROUND-018's context.
  let said = '';
  const judge = (folded: string) => {
    const r = wireGuard(folded, { lock, lang: turn.lang, ctx: gctx(), actx: actx(), committed: turn.committed, pointers: args.pointers, before: said });
    said = `${said} ${r.text}`;
    return r;
  };
  // The model step that opened each text part, and the step of each entry of turn.texts (text_span).
  const partStep = new Map<string, number>();
  turn.textSteps = turn.textSteps ?? [];
  const put = (text: string, step: number | null = null) => { turn.texts.push(text); turn.textSteps!.push(step); };
  const putPart = (id: string) => put(texts.get(id)!.out, partStep.get(id) ?? null);
  const release = (id: string, final: boolean, c: TransformStreamDefaultController<UIMessageChunk>) => {
    const s = texts.get(id)!;
    const n = s.g.entries.length;
    const text = final ? s.g.end() : s.g.peek();
    turn.guard.push(...s.g.entries.slice(n));
    s.out += text;
    if (text) c.enqueue({ type: 'text-delta', id, delta: text });
  };
  const close = (id: string, c: TransformStreamDefaultController<UIMessageChunk>) => {
    const s = texts.get(id)!;
    if (s.closed) return;
    release(id, true, c);
    s.closed = true;
    c.enqueue({ type: 'text-end', id });
  };
  const emitText = (id: string, text: string, c: TransformStreamDefaultController<UIMessageChunk>) => {
    if (!text) return;
    c.enqueue({ type: 'text-start', id });
    c.enqueue({ type: 'text-delta', id, delta: text });
    c.enqueue({ type: 'text-end', id });
  };

  const shownNothing = () => !turn.texts.some(Boolean) && !turn.components.length && ![...texts.values()].some((x) => x.out);
  // Settle the turn's end: a turn that would show nothing at all (no text, no component, no approval request, no ask
  // line to append) shows the lock's approved fallback line instead (S-03: the offline model, a provider error, or a
  // model that returned an empty turn); a held turn_error is dropped then, and sent as before otherwise.
  const settleError = (c: TransformStreamDefaultController<UIMessageChunk>) => {
    if (settled) return;
    settled = true;
    const fb = shownNothing() && !sawApproval && !(args.append && !heldError) ? args.empty?.() : undefined;
    if (fb?.text) {
      emitText(`${args.messageId}-fallback`, fb.text, c);
      put(fb.text);
      turn.contentKeys.push(...fb.contentKeys);
      if (fb.part) { c.enqueue({ type: 'data-ui', id: fb.part.instanceId, data: fb.part } as UIMessageChunk); turn.components.push(fb.payload!); }
      turn.usedFallback = true;
      return;
    }
    if (!heldError) return;
    turn.errors.push(heldError);
    c.enqueue({ type: 'error', errorText: heldError } as UIMessageChunk);
  };

  // D-328: the intent's next-step chips, after everything else of the turn and before its finish.
  const appendNext = (c: TransformStreamDefaultController<UIMessageChunk>) => {
    // A turn that errored with nothing else to show is not recorded; the chips would make it look produced.
    if (turn.errors.length && shownNothing()) return;
    const nx = args.next?.();
    if (!nx) return;
    c.enqueue({ type: 'data-ui', id: nx.part.instanceId, data: nx.part } as UIMessageChunk);
    turn.components.push(nx.payload);
  };

  const transformer: Transformer<UIMessageChunk, UIMessageChunk> = {
    transform(chunk, c) {
      const ch = chunk as UIMessageChunk & Record<string, unknown>;
      switch (ch.type) {
        case 'start':
          c.enqueue(chunk);
          if (args.prefix?.text) {
            emitText(`${args.messageId}-lead`, args.prefix.text, c);
            put(args.prefix.text);
            said = args.prefix.text;
            turn.contentKeys.push(...args.prefix.contentKeys);
          }
          return;
        case 'start-step':
          observedStep++;
          c.enqueue(chunk);
          return;
        case 'tool-input-available': {
          const call = callFor(store, turn, String(ch.toolCallId), String(ch.toolName), 'model', observedStep);
          call.input = ch.input;
          c.enqueue({ ...ch, input: {} } as UIMessageChunk);
          return;
        }
        case 'tool-input-start':
        case 'tool-input-delta':
          return;
        case 'tool-input-error': {
          const name = String(ch.toolName);
          const call = callFor(store, turn, String(ch.toolCallId), name, 'model', observedStep);
          call.input = ch.input ?? {};
          call.status = 'output-error';
          const active = turn.steps[call.step ?? observedStep]?.activeTools.includes(name);
          if (!active) { call.error = 'tool_not_active'; call.refusal = { code: 'tool_not_active' }; } else call.error = 'tool_input_invalid';
          c.enqueue({ ...ch, input: {}, errorText: call.error } as UIMessageChunk);
          return;
        }
        case 'tool-approval-response':
          if (ch.approved === false) denialReason[String(ch.approvalId)] = String(ch.reason ?? 'tool_not_allowed');
          c.enqueue(chunk);
          return;
        case 'tool-approval-request':
          sawApproval = true;
          denialReason = { ...denialReason, [`call:${String(ch.toolCallId)}`]: String(ch.approvalId) };
          c.enqueue(chunk);
          return;
        case 'tool-output-denied': {
          const call = turn.calls.find((x) => x.sdkId === ch.toolCallId);
          if (call) {
            call.status = 'output-denied';
            const reason = denialReason[denialReason[`call:${String(ch.toolCallId)}`] ?? ''] ?? 'tool_not_allowed';
            call.refusal = { code: reason };
          }
          c.enqueue(chunk);
          return;
        }
        case 'tool-output-error': {
          const call = turn.calls.find((x) => x.sdkId === ch.toolCallId);
          if (call) { call.status = 'output-error'; call.error = 'tool_error'; }
          c.enqueue({ ...ch, errorText: 'tool_error' } as UIMessageChunk);
          return;
        }
        case 'tool-output-available': {
          c.enqueue(chunk);
          const sdkId = String(ch.toolCallId);
          const part = turn.parts.get(sdkId);
          if (part) c.enqueue({ type: 'data-ui', id: part.instanceId, data: part } as UIMessageChunk);
          const call = turn.calls.find((x) => x.sdkId === sdkId);
          if (call && call.tool === turn.forced && part && !turn.forcedShown) {
            turn.forcedShown = true;
            for (const id of order) { const s = texts.get(id)!; if (s.ended) close(id, c); else release(id, false, c); }
          }
          return;
        }
        case 'text-start':
          texts.set(String(ch.id), { g: textGuard(fold, profile, judge), out: '', ended: false, closed: false });
          if (observedStep >= 0) partStep.set(String(ch.id), observedStep);
          order.push(String(ch.id));
          c.enqueue(chunk);
          return;
        case 'text-delta': {
          const s = texts.get(String(ch.id));
          if (!s) return;
          s.g.hold(String(ch.delta ?? ''));
          if (!holding()) release(String(ch.id), false, c);
          return;
        }
        case 'text-end': {
          const s = texts.get(String(ch.id));
          if (!s) return;
          s.ended = true;
          if (!holding()) close(String(ch.id), c);
          return;
        }
        case 'error':
          // A forced turn whose forced tool never rendered falls back (16.4), whatever the model did instead,
          // including a toolChoice violation the SDK reports as an error.
          if (holding()) { forcedError = String(ch.errorText ?? 'turn_error'); return; }
          if (String(ch.errorText ?? 'turn_error') === 'turn_error') { heldError = 'turn_error'; return; }
          turn.errors.push(String(ch.errorText ?? 'turn_error'));
          c.enqueue(chunk);
          return;
        case 'finish': {
          finished = true;
          if (turn.nodeCheck) {
            // 16.4: the held text shows only when the node checks pass; else the node's approved line.
            const held = order.map((id) => texts.get(id)!.g.full()).filter(Boolean).join(' ');
            const ctx = licenceContext(lock, priorTurns, turn.lang, (store.transcript?.session.switches ?? store.ctx.switches), { toolCalls: turn.calls, contentKeys: [turn.nodeCheck.briefKey], at: turn.at });
            const failed = nodeCheckFailures(lock, held, { lang: turn.lang, ctx, committed: turn.committed, ask: turn.nodeCheck.ask }) as string[];
            turn.nodeCheck = null;
            if (!failed.length) {
              for (const id of order) close(id, c);
              for (const id of order) putPart(id);
            } else {
              for (const id of order) { const s = texts.get(id)!; if (!s.closed) { s.closed = true; s.out = ''; c.enqueue({ type: 'text-end', id }); } }
              const fb = args.fallback();
              turn.nodeFallback = true;
              turn.usedFallback = true;
              turn.contentKeys.push(...fb.contentKeys);
              emitText(`${args.messageId}-fallback`, fb.text, c);
              put(fb.text);
            }
            settleError(c);
            if (args.append && !turn.errors.length) {
              emitText(`${args.messageId}-ask`, args.append.text, c);
              put(args.append.text);
              turn.contentKeys.push(...args.append.contentKeys);
            }
            appendNext(c);
            markSpans(turn);
            c.enqueue(chunk);
            return;
          }
          if (holding()) {
            for (const id of order) { const s = texts.get(id)!; if (!s.closed) { s.closed = true; s.out = ''; c.enqueue({ type: 'text-end', id }); } }
            for (const id of order) texts.get(id)!.out = '';
            const fb = args.fallback();
            turn.usedFallback = true;
            turn.contentKeys.push(...fb.contentKeys);
            emitText(`${args.messageId}-fallback`, fb.text, c);
            put(fb.text);
            if (fb.part) { c.enqueue({ type: 'data-ui', id: fb.part.instanceId, data: fb.part } as UIMessageChunk); turn.components.push(fb.payload!); }
          } else {
            for (const id of order) close(id, c);
            for (const id of order) putPart(id);
          }
          settleError(c);
          if (args.append && !turn.errors.length) {
            emitText(`${args.messageId}-ask`, args.append.text, c);
            put(args.append.text);
            turn.contentKeys.push(...args.append.contentKeys);
          }
          appendNext(c);
          markSpans(turn);
          c.enqueue(chunk);
          return;
        }
        default:
          if (/^(reasoning|source)-/.test(String(ch.type))) return;
          c.enqueue(chunk);
      }
    },
    flush(c) {
      // The stream ended without a finish (an error): a held forced turn still falls back; anything else ends here.
      if (!finished && holding()) {
        if (forcedError) turn.forcedError = forcedError;
        transformer.transform!({ type: 'finish' } as UIMessageChunk, c);
      }
      if (!finished) {
        for (const id of order) close(id, c);
        if (heldError && !settled) { for (const id of order) putPart(id); settleError(c); }
        markSpans(turn);
      }
    },
  };
  return new TransformStream<UIMessageChunk, UIMessageChunk>(transformer);
}
