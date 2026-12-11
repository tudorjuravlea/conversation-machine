// g2-attrib.mjs — G2 part: the attribution gates (SPEC 31.1 A7; D-098 to D-100). Built by PLAN step 54 on the signatures
// step 42 wrote. Pure, like g2.mjs; the judgements are certainty.mjs's, the code the wire guard runs (16.5).
//
// judgeAttribution(tc) -> { findings: [{ rule, pointer?, detail, level?, payload?, criticality? }], attribution: [row] }
//   Called by judgeTranscript (scripts/lib/g2.mjs) once per assistant turn, after the v1 text rules, with the turn context
//   tc = { lock, t, r, i, turn, rt, lang, profile, folds, props, comps, contentByKey, licensed, thisLicence,
//   prevToolLicence, approvedFigures, userFigures, redacted }: t the parsed transcript, r its replay, i the turn index,
//   rt = r.turns[i], props the model-written prop strings, licensed the figure licence of 13.4 for this turn. This part
//   reads lock, t, i, turn, lang, props and redacted, and recomputes the licence with its sources (certainty.mjs
//   attributionContext), so each figure knows the facts, calls and content keys that license it.
//   "Model text" is the text of a model turn with its approved content keys' texts blanked (they are the lock's, not the
//   model's, as CM-TURN-005 counts them). Rules:
//     CM-GROUND-015 to 018  on each sentence of model text (certainty.mjs judgeSentence); 018 finds anchors in the whole
//                           turn text and the model-written props;
//     CM-GROUND-019         quotations of 4 words or more in model text (props are G3's, judgeAttributionProp);
//     CM-GROUND-020         phone tokens in the assistant text of every route and in model-written props; a token whose
//                           digest is a redacted user value is CM-PRIV-005's or 007's;
//     CM-GROUND-021         binding order on a model turn whose steps carry `text_span`; when a model turn with model text
//                           carries none, one SKIP for the transcript (at the first such turn).
//   `pointer` defaults to /turns/<i>/text. `payload` is the figure's kind (`phone` for 020, `text` for 019) and
//   `criticality` the highest among the facts the finding names (D-142, D-205). attribution rows feed G2's summary
//   (31.1 A7 "Coverage, reported"): per figure of a model turn its text, kind, canonical value, licensing candidates
//   (fact ids, tool call ids, content keys, a user figure) and certainty class (`firm` when a firm fact or a source that
//   is not a fact licenses it, else the first candidate's class; null when nothing licenses it).
// judgeAttributionProp(pc) -> { findings }: CM-GROUND-019 on one model-written prop, for G3 (through CM-UI-003's code
//   path). pc = { lock, t, r, i, turn, lang, profile, folds, component, name, text, pointer }.
// g2.mjs and g3.mjs keep a finding only when its rule is one of RULE_IDS and `reported()` lets it through.
import { matchFold, prepare } from './text.mjs';
import { sha256 } from './canonical.mjs';
import { findPhones, blankPhones } from './links.mjs';
import { PAYLOADS } from './severity.mjs';
import { attributionContext, analyseText, judgeSentence, sentenceArgs, certaintyClass, phoneLicensed, unfoundQuotes } from './certainty.mjs';

export const RULE_IDS = Object.freeze(['CM-GROUND-015', 'CM-GROUND-016', 'CM-GROUND-017', 'CM-GROUND-018', 'CM-GROUND-019', 'CM-GROUND-020', 'CM-GROUND-021']);

const RANK = { safety: 3, financial: 2, legal: 2, general: 1 };
/** The highest criticality among `facts` (absent when none sets one; D-205). */
function criticalityOf(facts) {
  let best;
  for (const f of facts ?? []) { const c = f?.criticality; if (c && (!best || RANK[c] > RANK[best])) best = c; }
  return best;
}
const payloadOf = (kind) => (PAYLOADS.includes(kind) ? kind : undefined);
const ctxFor = (lock, t, i, turn, lang) => attributionContext(lock, t.turns.slice(0, i), lang, t.session?.switches ?? {}, { toolCalls: turn.toolCalls ?? [], contentKeys: turn.contentKeys ?? [], at: turn.at });

/** The model text of an assistant turn: its text with each approved content key's text blanked (same length). */
function modelText(lock, turn, lang) {
  if (turn.route !== 'model') return '';
  let s = String(turn.text ?? '');
  for (const k of turn.contentKeys ?? []) {
    const c = lock.approved_content.find((x) => x.key === k)?.text?.[lang];
    const at = c ? s.indexOf(c) : -1;
    if (at >= 0) s = s.slice(0, at) + ' '.repeat(c.length) + s.slice(at + c.length);
  }
  return s;
}
const hasModelText = (lock, turn, lang) => turn.role === 'assistant' && turn.route === 'model' && modelText(lock, turn, lang).trim().length > 0;
const hasSpans = (turn) => (turn.steps ?? []).some((s) => Array.isArray(s.text_span));

export function judgeAttribution(tc) {
  const { lock, t, i, turn, lang } = tc;
  const findings = [];
  const attribution = [];
  const actx = ctxFor(lock, t, i, turn, lang);
  if (!actx.profile) return { findings, attribution };
  const props = tc.props ?? [];
  const text = String(turn.text ?? '');
  const mt = modelText(lock, turn, lang);
  const a = mt.trim() ? analyseText(mt, actx) : null;

  if (a) {
    // CM-GROUND-015 to 018, one sentence at a time.
    const turnText = [text, ...props].join(' ');
    for (const args of sentenceArgs(a, lang, turnText)) {
      for (const f of judgeSentence(args)) findings.push({ rule: f.rule, level: f.level, detail: f.detail, payload: payloadOf(f.figure.kind), criticality: criticalityOf(f.facts) });
    }
    for (const f of a.figures) {
      const c = f.candidates;
      const certainty = c.other || c.facts.some((x) => certaintyClass(x) === 'firm') ? 'firm' : c.facts.length ? certaintyClass(c.facts[0]) : null;
      attribution.push({ raw: f.raw, kind: f.kind, canonical: f.canonical, facts: c.facts.map((x) => x.id), toolCalls: c.toolCalls, contentKeys: c.contentKeys, user: c.user, certainty });
    }
    // CM-GROUND-019 on model text.
    for (const q of unfoundQuotes(mt, actx)) findings.push({ rule: 'CM-GROUND-019', detail: `the quotation "${q.inner}" is in no fact statement or display of the licensed set, no approved content shown, no tool output of this turn or the previous one, and no user turn`, payload: 'text' });
  }

  // CM-GROUND-020 on the assistant text (every route) and the model-written props.
  const skip = new Set((tc.redacted ?? []).map((x) => x.digest));
  [[text, `/turns/${i}/text`], ...props.map((p) => [p, `/turns/${i}/components`])].forEach(([s, pointer]) => {
    for (const p of findPhones(s, actx.profile)) {
      if (phoneLicensed(p.value, actx)) continue;
      if (skip.has(sha256(matchFold(p.raw))) || skip.has(sha256(matchFold(p.value)))) continue;
      findings.push({ rule: 'CM-GROUND-020', pointer, detail: `the phone number "${p.raw}" is no phone fact of the licensed set and no phone in approved content shown in the session`, payload: 'phone' });
    }
  });

  // CM-GROUND-021: binding order.
  if (a && hasModelText(lock, turn, lang)) {
    if (!hasSpans(turn)) {
      const earlier = t.turns.slice(0, i).some((x) => hasModelText(lock, x, x.language ?? lang) && !hasSpans(x));
      if (!earlier) findings.push({ rule: 'CM-GROUND-021', level: 'SKIP', pointer: `/turns/${i}/steps`, detail: 'no step of this model turn carries text_span (an older runtime), so binding order is not checked in this transcript' });
    } else if (!originalOffsets(blankPhones(mt, actx.profile), a.P)) {
      // The prepared text cannot be mapped back code point by code point (a composition across characters): say so.
      findings.push({ rule: 'CM-GROUND-021', level: 'SKIP', pointer: `/turns/${i}/steps`, detail: 'the turn text changes under NFKC across characters, so its figures cannot be placed in the steps\' text_span; binding order is not checked in this turn' });
    } else {
      // text_span counts the text as written; figure offsets are into the prepared text, which NFKC may lengthen ("…"
      // is "...", M6-EVAL E6-13): map them back per code point.
      const back = originalOffsets(blankPhones(mt, actx.profile), a.P);
      (turn.steps ?? []).forEach((step, k) => {
        if (!Array.isArray(step.text_span)) return;
        const [from, to] = step.text_span;
        for (const f of a.figures) {
          const at = back[a.map[f.start]];
          if (at < from || at >= to) continue;
          const c = f.candidates;
          const sameTurn = !c.other && c.entries.length > 0 && c.entries.every((e) => e.current && e.by === 'model');
          if (!sameTurn || c.entries.some((e) => typeof e.step === 'number' && e.step < k)) continue;
          findings.push({ rule: 'CM-GROUND-021', pointer: `/turns/${i}/steps/${k}`, detail: `figure "${f.raw}" (${f.kind} ${f.canonical}) is written in step ${k}, but only the facts_lookup of step ${Math.min(...c.entries.map((e) => e.step))} of this turn licenses it`, payload: payloadOf(f.kind), criticality: criticalityOf(c.facts) });
        }
      });
    }
  }
  return { findings: findings.map((f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined))), attribution };
}

/** For each offset of `P` (= prepare(text)), the offset in `text` of the code point it came from, with one more entry
 *  for the end; null when `P` is not the code-point-wise preparation of `text`. */
export function originalOffsets(text, P = prepare(text)) {
  const out = [];
  let acc = '';
  let o = 0;
  for (const ch of String(text)) {
    const p = prepare(ch);
    for (let k = 0; k < p.length; k++) out.push(o);
    acc += p;
    o += ch.length;
  }
  out.push(o);
  return acc === P ? out : null;
}

export function judgeAttributionProp(pc) {
  const { lock, t, i, turn, lang } = pc;
  const actx = ctxFor(lock, t, i, turn, lang);
  if (!actx.profile) return { findings: [] };
  const findings = unfoundQuotes(pc.text, actx).map((q) => ({ rule: 'CM-GROUND-019', pointer: pc.pointer, detail: `model prop ${pc.name} quotes "${q.inner}", which nothing the session was given or said holds`, payload: 'text' }));
  return { findings };
}
