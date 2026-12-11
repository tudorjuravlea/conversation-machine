// findings.mjs — the one finding() constructor (SPEC 9.3). No rule can skip sanitising.
//
// Input:  { level, rule, gate, file, pointer, turn?, detail, suggestion, fix? }.
// Output: a frozen record { type: "finding", level, rule, group, gate, file, pointer, turn?, detail,
//         suggestion, fix? } whose strings are sanitised: line breaks collapsed to one space, U+2028 and
//         U+2029 written as the escape text "\u2028" / "\u2029", every other Cc and Cf character
//         removed. A transcript string can therefore never start a new output line, so it can never
//         forge a `RESULT:` line in human or NDJSON output.
// `fix` (SPEC 9.3, 1.4.0) is the proposed fix for this one finding: { text, patch? }. `text` is sanitised like
// `detail` and cut to 300 characters; `patch` is an array of RFC 6902 operations on the lock, kept as given (it is
// data, never printed in the human line). A fix with no text is dropped.
// 1.8.0 (SPEC 31.3, PLAN step 44): a rule may pass `payload` (the kind of the offending token) and `criticality` (the
// highest criticality among the facts it names); the record keeps them when given and always gains `severity` (from
// references/severity.json, through severity.mjs: the rule's base raised by every matching row, never lowered) and
// `harm` (the registry row's one line, when the rule is registered). A rule the table does not know falls back to
// medium for an ERROR and low for a WARN or SKIP, the defaults of 31.3 (D-142).
import { ruleById } from './rules.mjs';
import { loadSeverityTable, severityOf, PAYLOADS, CRITICALITIES } from './severity.mjs';

const LEVELS = new Set(['ERROR', 'WARN', 'SKIP']);
const GATES = new Set(['G0', 'G1', 'G2', 'G3', 'G4', 'verify', 'meta']);
const RULE_ID = /^CM-[A-Z]+-\d{3}$/;

export function sanitize(value) {
  return String(value ?? '')
    .replace(/(?:\r\n|[\n\r\u000b\u000c\u0085])+/g, ' ')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/ {2,}/g, ' ');
}

export const FIX_TEXT_MAX = 300;

export function finding({ level, rule, gate, file, pointer = '', turn, detail = '', suggestion = '', fix, payload, criticality }) {
  if (!LEVELS.has(level)) throw new Error(`finding(): bad level ${level}`);
  if (!RULE_ID.test(rule)) throw new Error(`finding(): bad rule id ${rule}`);
  if (!GATES.has(gate)) throw new Error(`finding(): bad gate ${gate}`);
  if (payload !== undefined && !PAYLOADS.includes(payload)) throw new Error(`finding(): bad payload ${payload}`);
  if (criticality !== undefined && !CRITICALITIES.includes(criticality)) throw new Error(`finding(): bad criticality ${criticality}`);
  const f = {
    type: 'finding',
    level,
    rule,
    group: rule.split('-')[1],
    gate,
    file: sanitize(file),
    pointer: sanitize(pointer),
  };
  if (turn !== undefined) f.turn = turn;
  f.detail = sanitize(detail);
  f.suggestion = sanitize(suggestion);
  const text = fix ? sanitize(fix.text).trim().slice(0, FIX_TEXT_MAX) : '';
  if (text) f.fix = Object.freeze(Array.isArray(fix.patch) && fix.patch.length ? { text, patch: fix.patch } : { text });
  if (payload !== undefined) f.payload = payload;
  if (criticality !== undefined) f.criticality = criticality;
  f.severity = severityOf(f, loadSeverityTable()) ?? (level === 'ERROR' ? 'medium' : 'low');
  const harm = ruleById(rule)?.harm;
  if (harm) f.harm = harm;
  return Object.freeze(f);
}
