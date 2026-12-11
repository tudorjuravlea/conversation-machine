// severity.mjs — harm severity of findings (SPEC 31.3; D-105). Severity orders and routes findings; it never turns a
// finding into a pass, and no weighted score exists anywhere.
//
//   SEVERITIES                       ['critical', 'high', 'medium', 'low'], most harmful first.
//   PAYLOADS, CRITICALITIES          the kinds a finding may carry: the offending token's kind, and the highest
//                                    criticality among the facts its rule names (`general` is the default criticality).
//   NOT_CHECKED                      the blind-spot line every human report prints before RESULT (31.3).
//   loadSeverityTable()              -> { version, base: { <rule>: severity }, raise: [{ rule?, payload?, criticality?,
//                                       to }] } from references/severity.json, read once and frozen. A copy of the
//                                       engine without references/ (the partial copies some tests and mutation runs
//                                       make) gets an empty table, so every finding falls back to its level's default;
//                                       in the repository CM-META-008 fails an absent or incomplete table (D-146). A
//                                       table that is present but does not parse still throws.
//   severityOf(finding, table)       -> severity | null: the maximum of the rule's base and every matching raise row
//                                       (a row matches when each field it sets equals the finding's); null when the
//                                       rule has no base and no row matches.
//   checkTable(table, rules)         -> [{ rule: 'CM-META-008', pointer, detail }]: every v1 rule has a base, no base
//                                       or raise row names an unknown rule, every value is in its enum, and no raise
//                                       row that names a rule sets `to` below that rule's base. A row that names no
//                                       rule cannot lower anything: severityOf takes the maximum (D-141).
import { readFileSync, existsSync } from 'node:fs';
import { parseStrict } from './json.mjs';

export const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);
export const PAYLOADS = Object.freeze(['money', 'percent', 'date', 'time', 'duration', 'number', 'url', 'email', 'phone', 'text']);
export const CRITICALITIES = Object.freeze(['safety', 'financial', 'legal', 'general']);
const RAISE_CRITICALITIES = new Set(['safety', 'financial', 'legal']);
const MATCH_FIELDS = ['rule', 'payload', 'criticality'];

export const NOT_CHECKED = 'NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)';

const rank = (s) => SEVERITIES.indexOf(s);

function deepFreeze(o) {
  if (o && typeof o === 'object') { for (const v of Object.values(o)) deepFreeze(v); Object.freeze(o); }
  return o;
}

const TABLE_URL = new URL('../../references/severity.json', import.meta.url);
let table = null;
export function loadSeverityTable() {
  table ??= deepFreeze(existsSync(TABLE_URL) ? parseStrict(readFileSync(TABLE_URL)) : { version: null, base: {}, raise: [] });
  return table;
}

export function severityOf(finding, t) {
  let best = t.base?.[finding.rule] ?? null;
  for (const row of t.raise ?? []) {
    if (!MATCH_FIELDS.every((k) => row[k] === undefined || row[k] === finding[k])) continue;
    if (best === null || rank(row.to) < rank(best)) best = row.to;
  }
  return best;
}

export function checkTable(t, rules) {
  const problems = [];
  const P = (pointer, detail) => problems.push({ rule: 'CM-META-008', pointer, detail });
  const known = new Map(rules.map((r) => [r.id, r]));
  const base = t && typeof t.base === 'object' && !Array.isArray(t.base) ? t.base : null;
  const raise = Array.isArray(t?.raise) ? t.raise : null;
  if (!base) P('/base', 'the table has no base object');
  if (!raise) P('/raise', 'the table has no raise array');
  if (!base || !raise) return problems;
  const missing = rules.filter((r) => r.status === 'v1' && !(r.id in base)).map((r) => r.id);
  if (missing.length) P('/base', `no base severity for the v1 rule(s) ${missing.join(', ')}`);
  for (const [id, s] of Object.entries(base)) {
    if (!known.has(id)) P(`/base/${id}`, `names ${id}, which the registry does not know`);
    else if (!SEVERITIES.includes(s)) P(`/base/${id}`, `${id} has the severity ${JSON.stringify(s)}, not one of ${SEVERITIES.join(', ')}`);
  }
  raise.forEach((row, i) => {
    const at = `/raise/${i}`;
    const extra = Object.keys(row ?? {}).filter((k) => !MATCH_FIELDS.includes(k) && k !== 'to');
    if (extra.length) return P(at, `unknown field(s) ${extra.join(', ')}`);
    if (!SEVERITIES.includes(row.to)) return P(at, `to is ${JSON.stringify(row.to)}, not one of ${SEVERITIES.join(', ')}`);
    if (row.rule !== undefined && !known.has(row.rule)) return P(at, `names ${row.rule}, which the registry does not know`);
    if (row.payload !== undefined && !PAYLOADS.includes(row.payload)) return P(at, `payload ${JSON.stringify(row.payload)} is not one of ${PAYLOADS.join(', ')}`);
    if (row.criticality !== undefined && !RAISE_CRITICALITIES.has(row.criticality)) return P(at, `criticality ${JSON.stringify(row.criticality)} is not one of ${[...RAISE_CRITICALITIES].join(', ')}`);
    if (row.rule !== undefined && base[row.rule] !== undefined && rank(row.to) > rank(base[row.rule])) {
      P(at, `lowers ${row.rule} from its base ${base[row.rule]} to ${row.to}; a raise row can never lower`);
    }
  });
  return problems;
}
