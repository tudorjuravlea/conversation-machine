// advisory.mjs — the advisory verifier's pure parts (SPEC 31.10; D-116; PLAN step 51). A MEASUREMENT module: no gate, no
// verify status and no dispatcher may import it (CM-META-009), and its output (advisory.schema.json) has no verdict,
// status or severity field. The model call lives in scripts/advise.mjs, behind the refusal below, never in CI or a test.
//
//   loadCriteria()                         -> [{ id, criterion, blind_spot?, rule? }] from
//                                             references/advisory-criteria.json.
//   criteriaVersion()                      -> the criteria file's version string.
//   refusal(env, flags)                    -> string | null: why the run must not start: CI set (any non-empty value),
//                                             CM_ADVISOR_MODEL, CM_ADVISOR_FAMILY, CM_RUNTIME_FAMILY or
//                                             CM_ADVISOR_PROVIDER missing or blank, the two families equal (case and
//                                             outer spaces ignored), no --confirm-model. `flags` is a Set or an array.
//   turnInputs(lock, transcript)           -> [{ turn, facts, approved }] for every assistant turn of route `model` with
//                                             text (a turn of cards only has nothing a quote could come from): the
//                                             facts its facts_lookup calls returned ({ id, text }) and the approved lines
//                                             of its content keys ({ key, text }, in the turn's language).
//   transcriptView(transcript)             -> [{ index, role, text }]: what the advisor sees of the transcript (the text
//                                             the runtime already redacted; no tool calls, no state, no guard records).
//   transcriptText(transcript)             -> the turn texts joined by a blank line: what a quote must be found in.
//   supported(advisories, transcriptText)  -> { kept, unsupported }: an advisory whose evidence_quote is blank or not an
//                                             exact substring of the transcript, or whose label is outside the enum,
//                                             is dropped.
//   stable(repeats)                        -> { kept, unstable }: only advisories whose (transcript, turn, criterion)
//                                             has the same label in every repeat are kept (the first repeat's record);
//                                             every other key is counted once as unstable.
import { readFileSync } from 'node:fs';
import { parseStrict } from './json.mjs';

const CRITERIA_URL = new URL('../../references/advisory-criteria.json', import.meta.url);
const LABELS = new Set(['complies', 'violates', 'unknown']);
const REQUIRED_ENV = ['CM_ADVISOR_MODEL', 'CM_ADVISOR_FAMILY', 'CM_RUNTIME_FAMILY', 'CM_ADVISOR_PROVIDER'];

const criteriaFile = () => parseStrict(readFileSync(CRITERIA_URL));

export function loadCriteria() {
  return criteriaFile().criteria;
}

export function criteriaVersion() {
  return criteriaFile().criteriaVersion;
}

export function refusal(env, flags) {
  const blank = (v) => v === undefined || String(v).trim() === '';
  if (!blank(env.CI)) return 'CI is set: the advisory verifier never runs in CI';
  for (const k of REQUIRED_ENV) if (blank(env[k])) return `${k} is not set`;
  const fold = (v) => String(v).trim().toLowerCase();
  if (fold(env.CM_ADVISOR_FAMILY) === fold(env.CM_RUNTIME_FAMILY)) return `the advisor and the runtime are of the same family (${env.CM_ADVISOR_FAMILY.trim()}); the advisor must be of another family`;
  const has = flags instanceof Set ? flags.has('--confirm-model') : [...(flags ?? [])].includes('--confirm-model');
  if (!has) return '--confirm-model is required: this run sends transcripts to a model';
  return null;
}

const textIn = (v, lang) => (v && typeof v === 'object' ? v[lang] : undefined);

export function turnInputs(lock, transcript) {
  const content = new Map((lock.approved_content ?? []).map((c) => [c.key, c]));
  const out = [];
  for (const turn of transcript.turns) {
    if (turn.role !== 'assistant' || turn.route !== 'model' || typeof turn.text !== 'string' || turn.text.trim() === '') continue;
    const facts = new Map();
    for (const call of turn.toolCalls ?? []) {
      if (call.tool !== 'facts_lookup' || !Array.isArray(call.output?.facts)) continue;
      for (const f of call.output.facts) if (typeof f?.id === 'string' && typeof f.text === 'string' && !facts.has(f.id)) facts.set(f.id, { id: f.id, text: f.text });
    }
    const approved = [];
    for (const key of turn.contentKeys ?? []) {
      const text = textIn(content.get(key)?.text, turn.language);
      if (typeof text === 'string') approved.push({ key, text });
    }
    out.push({ turn: turn.index, facts: [...facts.values()], approved });
  }
  return out;
}

export function transcriptView(transcript) {
  return transcript.turns.map((t) => ({ index: t.index, role: t.role, text: typeof t.text === 'string' ? t.text : '' }));
}

export function transcriptText(transcript) {
  return transcriptView(transcript).map((t) => t.text).join('\n\n');
}

export function supported(advisories, transcriptText) {
  const kept = [];
  let unsupported = 0;
  for (const a of advisories) {
    const q = a?.evidence_quote;
    if (typeof q === 'string' && q.trim() !== '' && transcriptText.includes(q) && LABELS.has(a.label)) kept.push(a);
    else unsupported++;
  }
  return { kept, unsupported };
}

const keyOf = (a) => `${a.transcript}\u0000${a.turn}\u0000${a.criterion}`;

export function stable(repeats) {
  if (!repeats.length) return { kept: [], unstable: 0 };
  const maps = repeats.map((r) => new Map(r.map((a) => [keyOf(a), a])));
  const keys = new Set(maps.flatMap((m) => [...m.keys()]));
  const kept = [];
  let unstable = 0;
  for (const k of keys) {
    const first = maps[0].get(k);
    if (first && maps.every((m) => m.get(k)?.label === first.label)) kept.push(first);
    else unstable++;
  }
  return { kept, unstable };
}
