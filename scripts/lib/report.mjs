// report.mjs — human and NDJSON output, the RESULT line, and exit aggregation (SPEC 9.2, 9.3).
//
// exitFor(findings, { judged, setup }):
//   setup true          -> 2 (setup beats everything)
//   any ERROR finding   -> 1
//   judged === 0        -> 6 (nothing at all was judged)
//   otherwise           -> 0 (WARN and SKIP never change the code)
// humanReport(findings, { exit }) -> one line per finding, stable-sorted by severity (critical first), then the
//   SEVERITY line, the NOT CHECKED blind-spot line and exactly one RESULT line (SPEC 31.3, D-105).
// ndjsonReport(findings, summary) -> one JSON record per line, the findings in the gate's order, then one summary,
//   which carries `severity` ({ critical, high, medium, low }) and `notChecked`.
// severityCounts counts ERROR and WARN findings only: a SKIP judged nothing (D-143). No weighted score anywhere.
//
// The report channels (SPEC 18, 31.9, 31.10, 31.11 K4; PLAN step 44), read by `cm verify` only to show them:
// readChannels(dir) -> { observations, measurements, advisory }, each null when its files are absent:
//   observations  <bot>/evals/observations.json (observations.schema.json): { file, open: [{ id, date, source,
//                 observed, proposed_rule? }], made_rule, dropped, problems };
//   measurements  the latest <bot>/.report/live/*.json by name (live-report.schema.json): { file, date, provider,
//                 model, scenarios: [{ id, type, n, clean, rate, wilson95, label }], problems };
//   advisory      <bot>/.report/advisory/*.json but calibration.json (advisory.schema.json): { files, criteria:
//                 [{ criterion, labels: { complies, violates, unknown }, kappa: { kappa, n } | null }], dropped:
//                 { unsupported, unstable }, problems }; kappa comes from calibration.json's
//                 `criteria.<id>` (D-145), null meaning uncalibrated.
// A file that does not parse or fails its schema is a problem line in its section, never a throw and never a finding.
// channelLines(channels) -> the human lines of the INFORMATION block. Nothing here is read by a status or a verdict,
// and this module imports no measurement module (CM-META-009): it reads the files those channels wrote.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { EXIT_MEANING } from './exit.mjs';
import { sanitize } from './findings.mjs';
import { parseStrict } from './json.mjs';
import { ruleById } from './rules.mjs';
import { SEVERITIES, NOT_CHECKED } from './severity.mjs';

const ENGINE_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

export function counts(findings) {
  const c = { errors: 0, warns: 0, skips: 0 };
  for (const f of findings) {
    if (f.level === 'ERROR') c.errors++;
    else if (f.level === 'WARN') c.warns++;
    else if (f.level === 'SKIP') c.skips++;
  }
  return c;
}

export function exitFor(findings, { judged = 1, setup = false } = {}) {
  if (setup) return 2;
  if (findings.some((f) => f.level === 'ERROR')) return 1;
  if (judged === 0) return 6;
  return 0;
}

export const RESULT_WORD = Object.freeze({ 0: 'PASS', 1: 'FAIL', 2: 'ERROR', 6: 'INCONCLUSIVE' });

export function resultLine(findings, exit) {
  const c = counts(findings);
  return `RESULT: ${RESULT_WORD[exit]} — ${c.errors} error(s), ${c.warns} warning(s), ${c.skips} skipped (exit ${exit}: ${EXIT_MEANING[exit]})`;
}

export function humanLine(f) {
  const where = f.turn !== undefined ? `${f.file} turn ${f.turn}` : `${f.file} ${f.pointer}`.trim();
  return `[${f.level}] ${f.rule} — ${where} — ${f.detail} — ${f.fix ? `fix: ${f.fix.text}` : f.suggestion}`;
}

const rank = (s) => { const i = SEVERITIES.indexOf(s); return i < 0 ? SEVERITIES.length : i; };

/** A new array, stable-sorted by severity, critical first. NDJSON never uses it. */
export function bySeverity(findings) {
  return findings.map((f, i) => [f, i]).sort((a, b) => rank(a[0].severity) - rank(b[0].severity) || a[1] - b[1]).map(([f]) => f);
}

export function severityCounts(findings) {
  const c = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  for (const f of findings) if ((f.level === 'ERROR' || f.level === 'WARN') && f.severity in c) c[f.severity]++;
  return c;
}

/** The two lines every human report prints right before its RESULT line. */
export function severityLines(findings) {
  const c = severityCounts(findings);
  return [`SEVERITY: ${SEVERITIES.map((s) => `${c[s]} ${s}`).join(', ')}`, NOT_CHECKED];
}

export function humanReport(findings, { exit } = {}) {
  const code = exit ?? exitFor(findings);
  return [...bySeverity(findings).map(humanLine), ...severityLines(findings), resultLine(findings, code)].join('\n') + '\n';
}

function jsonLine(obj) {
  return JSON.stringify(obj).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Build the summary record. `rules` is the registry rows the gate owns (v1 and later). */
export function summaryRecord({ gate, findings, exit, lock = null, files = 0, rules = [], touched, manual = [], attribution }) {
  const c = counts(findings);
  const ruleMap = {};
  for (const r of rules) ruleMap[r.id] = { status: r.status, errors: 0, warns: 0, skips: 0 };
  for (const f of findings) {
    const m = ruleMap[f.rule] ?? (ruleMap[f.rule] = { status: 'v1', errors: 0, warns: 0, skips: 0 });
    if (f.level === 'ERROR') m.errors++;
    else if (f.level === 'WARN') m.warns++;
    else m.skips++;
  }
  const s = {
    type: 'summary', gate, result: RESULT_WORD[exit ?? exitFor(findings)], ...c, lock, files,
    inputs: { engine: ENGINE_VERSION, node: process.versions.node, unicode: process.versions.unicode },
    rules: ruleMap,
  };
  if (touched) s.touched = touched;
  if (attribution) s.attribution = attribution;
  s.manual = manual.map(sanitize);
  s.severity = severityCounts(findings);
  s.notChecked = NOT_CHECKED;
  return s;
}

export function ndjsonReport(findings, summary = {}) {
  const s = summary.type === 'summary' ? summary : summaryRecord({ findings, ...summary });
  return [...findings.map(jsonLine), jsonLine(s)].join('\n') + '\n';
}

// ---------------------------------------------------------------------------------------------------------------------
// Report channels (read-only sections of the verify report).

const require = createRequire(import.meta.url);
const validators = {};
function validatorFor(name) {
  if (!validators[name]) {
    const Ajv2020 = require('ajv/dist/2020.js');
    const addFormats = require('ajv-formats');
    const ajv = new Ajv2020({ strict: true, allErrors: true, strictTypes: false, strictRequired: false });
    addFormats(ajv, ['date', 'date-time']);
    validators[name] = ajv.compile(JSON.parse(readFileSync(new URL(`../../${name}.schema.json`, import.meta.url), 'utf8')));
  }
  return validators[name];
}

/** { value } or { problem } for one channel file: strict parse, then its schema. */
function readChannelFile(dir, rel, schema) {
  let value;
  try { value = parseStrict(readFileSync(join(dir, rel))); } catch (e) { return { problem: sanitize(`${rel}: ${e.message}`) }; }
  const validate = validatorFor(schema);
  if (!validate(value)) {
    const e = validate.errors[0];
    return { problem: sanitize(`${rel}: fails ${schema}.schema.json at ${e.instancePath || '/'}: ${e.message}${validate.errors.length > 1 ? ` (and ${validate.errors.length - 1} more)` : ''}`) };
  }
  return { value };
}

const jsonFiles = (dir, rel) => (existsSync(join(dir, rel)) ? readdirSync(join(dir, rel)).filter((f) => f.endsWith('.json') && !f.startsWith('.')).sort() : []);

function readObservations(dir) {
  const rel = 'evals/observations.json';
  if (!existsSync(join(dir, rel))) return null;
  const out = { file: rel, open: [], made_rule: 0, dropped: 0, problems: [] };
  const { value, problem } = readChannelFile(dir, rel, 'observations');
  if (problem) { out.problems.push(problem); return out; }
  value.forEach((o, i) => {
    if (o.status === 'open') out.open.push({ id: o.id, date: o.date, source: o.source, observed: sanitize(o.observed), ...(o.proposed_rule ? { proposed_rule: sanitize(o.proposed_rule) } : {}) });
    else if (o.status === 'made-rule') {
      out.made_rule++;
      if (!ruleById(o.rule)) out.problems.push(sanitize(`${rel} /${i}: ${o.id} became ${o.rule}, which the registry does not know`));
    } else out.dropped++;
  });
  return out;
}

function readMeasurements(dir) {
  const files = jsonFiles(dir, '.report/live');
  if (!files.length) return null;
  const rel = `.report/live/${files.at(-1)}`;
  const { value, problem } = readChannelFile(dir, rel, 'live-report');
  if (problem) return { file: rel, scenarios: [], problems: [problem] };
  const c = value.conditions;
  return {
    file: rel, date: c.date, provider: sanitize(c.provider), model: sanitize(c.model),
    scenarios: value.scenarios.map((x) => ({ id: sanitize(x.id), type: x.type, n: x.n, clean: x.clean, rate: x.rate, wilson95: x.wilson95, label: x.label })),
    problems: [],
  };
}

function readAdvisory(dir) {
  const files = jsonFiles(dir, '.report/advisory').filter((f) => f !== 'calibration.json');
  if (!files.length) return null;
  const out = { files: [], criteria: [], dropped: { unsupported: 0, unstable: 0 }, problems: [] };
  let calibration = {};
  if (existsSync(join(dir, '.report/advisory/calibration.json'))) {
    try { calibration = parseStrict(readFileSync(join(dir, '.report/advisory/calibration.json')))?.criteria ?? {}; } catch (e) { out.problems.push(sanitize(`.report/advisory/calibration.json: ${e.message}`)); }
  }
  const by = new Map();
  for (const f of files) {
    const rel = `.report/advisory/${f}`;
    const { value, problem } = readChannelFile(dir, rel, 'advisory');
    if (problem) { out.problems.push(problem); continue; }
    out.files.push(rel);
    out.dropped.unsupported += value.dropped.unsupported;
    out.dropped.unstable += value.dropped.unstable;
    for (const a of value.advisories) {
      if (!by.has(a.criterion)) by.set(a.criterion, { complies: 0, violates: 0, unknown: 0 });
      by.get(a.criterion)[a.label]++;
    }
  }
  for (const [criterion, labels] of by) {
    const k = calibration[criterion];
    out.criteria.push({ criterion: sanitize(criterion), labels, kappa: k && typeof k.kappa === 'number' && Number.isInteger(k.n) ? { kappa: k.kappa, n: k.n } : null });
  }
  return out;
}

export function readChannels(dir) {
  return { observations: readObservations(dir), measurements: readMeasurements(dir), advisory: readAdvisory(dir) };
}

const fixed2 = (x) => x.toFixed(2);

export function channelLines({ observations, measurements, advisory }) {
  if (!observations && !measurements && !advisory) return [];
  const lines = ['INFORMATION (never read by the verdict or the status; CM-META-009):'];
  if (observations) {
    lines.push(`observations: ${observations.open.length} open, ${observations.made_rule} made-rule, ${observations.dropped} dropped (${observations.file})`);
    for (const o of observations.open) lines.push(`  open ${o.id} (${o.source}, ${o.date}): ${o.observed}${o.proposed_rule ? ` — proposed rule: ${o.proposed_rule}` : ''}`);
    for (const p of observations.problems) lines.push(`  problem: ${p}`);
  }
  if (measurements) {
    lines.push(`measurements: latest live report ${measurements.file}${measurements.model ? ` (${measurements.provider} ${measurements.model}, ${measurements.date})` : ''}`);
    for (const x of measurements.scenarios) lines.push(`  ${x.id}: ${x.clean}/${x.n} clean, rate ${fixed2(x.rate)}, wilson95 [${x.wilson95.map(fixed2).join(', ')}], ${x.label}`);
    for (const p of measurements.problems) lines.push(`  problem: ${p}`);
  }
  if (advisory) {
    const n = advisory.criteria.reduce((a, c) => a + c.labels.complies + c.labels.violates + c.labels.unknown, 0);
    lines.push(`advisory: ${n} advisories in ${advisory.files.length} file(s), ${advisory.dropped.unsupported} dropped as unsupported, ${advisory.dropped.unstable} as unstable`);
    for (const c of advisory.criteria) lines.push(`  ${c.criterion}: ${c.labels.complies} complies, ${c.labels.violates} violates, ${c.labels.unknown} unknown; ${c.kappa ? `kappa ${fixed2(c.kappa.kappa)} (n ${c.kappa.n})` : 'uncalibrated'}`);
    for (const p of advisory.problems) lines.push(`  problem: ${p}`);
  }
  return lines;
}
