// verify.mjs — `cm verify`: every gate in order, approvals, report and status (SPEC 9.1, 9.2, 18, 19.4).
//
// Usage:
//   cm verify --bot <dir> [--json]
// Spawns each gate as a CLI through bin/cm.mjs and never imports one. Order and short-circuit (SPEC 9.1):
//   lock         G0  `cm lint --json`; anything but exit 0 stops every later gate (`--`).
//   derived      G1  `cm derive --check --json`.
//   <transcript> G2, G3  `cm ui-check --transcripts transcripts/<file> --json`, one transcript at a time, so a G2
//                    failure on one transcript does not stop another. A transcript whose `app.manifestHash` differs
//                    from the app manifest G1 just checked (app/generated/app-manifest.json) was produced by another
//                    build: it is stale and not judged (one SKIP under CM-TRACE-001). A transcript G2 finds stale by
//                    lock lineage is shown the same way. SKIP never changes the exit; only when every transcript is
//                    stale does the transcript group count as exit 6 (nothing judged).
//   replay       G4 (then G2 and G3 on its transcripts)  `cm replay --json`; needs G1. No scenarios/*.json is exit 6
//                    (nothing judged); no app/ is a SKIP (`cm generate` first) that keeps the status blocked.
//   approvals    CM-APPROVE-001 on transcripts/approvals.json (scripts/lib/approvals.mjs).
// One line per artefact (`PASS  lock         G0=ok`), the findings sorted by severity (critical first), a STATUS block
// (blocked | concept-ready | production-ready, with reasons or the clearances still owed, and the self-attestation
// notice), the INFORMATION block when a report channel has files, the SEVERITY and NOT CHECKED lines, then exactly one
// RESULT line. --json prints NDJSON: every finding in the gates' order, then one summary record that carries the status,
// the artefact lines, coverage, manual review, the declared blind spots, the severity counts and the channels. The
// report is always written to <bot>/.report/verify.json and <bot>/.report/verify.txt; verify.txt opens with one
// `VERDICT:` line (the verdict first, PLAN step 44, D-144), then the human report.
// Report channels (SPEC 18, 31.9, 31.10, 31.11 K4): `observations` (open observations without a rule,
// evals/observations.json), `measurements` (the latest live report) and `advisory` (advisories with kappa). They are
// read after the exit and the status are computed, by report.mjs's readChannels, and nothing reads them back: they
// never change the verdict or the status (CM-META-009).
//
// Exit codes: 0 pass; 1 finding; 2 setup or usage error; 6 nothing judged. Precedence 2 > 1 > 6 (SPEC 9.2).
// The status is `blocked` whenever any gate exits 1, 2 or 6, or G4 did not run.
import './lib/crash.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from './lib/json.mjs';
import { sha256 } from './lib/canonical.mjs';
import { finding } from './lib/findings.mjs';
import { humanLine, resultLine, summaryRecord, ndjsonReport, bySeverity, severityLines, readChannels, channelLines, RESULT_WORD } from './lib/report.mjs';
import { combineExit } from './lib/exit.mjs';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { checkApprovals, coverageOf, computeStatus } from './lib/approvals.mjs';

const CM = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'cm.mjs');
const fail = (m) => { process.stderr.write(`cm verify: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help'], values: ['--bot'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> is required');
const { dir, lockPath } = paths;
if (!existsSync(dir)) fail(`no bot folder ${dir}`);

// SPEC 19.4, reported on every run.
const BLIND_SPOTS = [
  'Transcript authenticity: a recorded transcript proves consistency with the lock, not that the deployed bot produced it.',
  'Gesture tokens and human intent: a valid token proves that the component rendered, not that a person acted.',
  'Owner approval and provenance: capture/interview.json, owner decisions and approvals.json are files the agent can write; a lock\'s freeze record is checked only where .lock-history/ exists.',
  'Source authenticity: v1 reads local files; an invented page can be placed in sources/.',
  'Recogniser recall beyond the lock\'s and the baseline corpora.',
  'Paraphrased claims outside the lexicons.',
  'Figure words outside the lexicon ("free", "a couple of", "half price", fractions in words).',
  'Content correctness of unscripted answers in words that carry no figure.',
  'Tone, empathy, brand fit, and accessibility in a real browser.',
  'Digest privacy: digests of short personal values can be guessed by dictionary.',
  'External text profiles are as strong as their author-written corpus.',
  'Language detection beyond the corpora; personal data in shapes no profile defines.',
];
const SELF_ATTESTED = 'Approvals and the interview record are self-attested: verify checks their shape, hashes and origins, and cannot prove that a person approved anything (SPEC 19.4).';

function gate(verb, ...extra) {
  const r = spawnSync(process.execPath, [CM, verb, '--bot', dir, ...extra, '--json'], { encoding: 'utf8', maxBuffer: 256 << 20 });
  const records = [];
  for (const line of (r.stdout ?? '').split('\n')) {
    if (!line.trim()) continue;
    try { records.push(JSON.parse(line)); } catch { /* a crash prints a human RESULT line; the exit code says it */ }
  }
  const code = [0, 1, 2, 6].includes(r.status) ? r.status : 2;
  return { code, findings: records.filter((x) => x.type === 'finding'), summary: records.find((x) => x.type === 'summary') ?? null, stderr: (r.stderr ?? '').trim() };
}
const errorsOf = (fs, g) => fs.filter((f) => f.level === 'ERROR' && (!g || f.gate === g)).length;
const okOrFail = (fs, g) => (errorsOf(fs, g) ? `${g}=FAIL(${errorsOf(fs, g)})` : `${g}=ok`);

const findings = [];
const artefacts = [];
const skipped = [];
const notes = [];
const add = (name, verdict, fields, reason) => {
  const line = `${verdict.padEnd(6)}${name.padEnd(12)} ${fields.join(' ')}${reason ? ` (${reason})` : ''}`;
  artefacts.push({ name, verdict, gates: fields, reason, line });
};
const take = (r, { drop = ['G0'] } = {}) => { for (const f of r.findings) if (!drop.includes(f.gate)) findings.push(f); if (r.code === 2 && r.stderr) notes.push(r.stderr); };
const exits = { g0: undefined, g1: undefined, transcripts: 0, g4: undefined, approvals: 0 };

// G0.
const g0 = gate('lint');
take(g0, { drop: [] });
exits.g0 = g0.code;
const g0Warn = g0.findings.filter((f) => f.level === 'WARN').length;
if (g0.code === 0) add('lock', 'PASS', [`G0=ok${g0Warn ? `(${g0Warn} warn)` : ''}`]);
else if (g0.code === 1) add('lock', 'FAIL', [okOrFail(g0.findings, 'G0')]);
else add('lock', 'ERROR', [`G0=error(exit ${g0.code})`]);

let lock = null;
let lockHash = null;
if (g0.code === 0) {
  lock = parseStrict(readFileSync(lockPath));
  lockHash = g0.summary?.lock ?? null;
}

const transcriptFiles = existsSync(join(dir, 'transcripts'))
  ? readdirSync(join(dir, 'transcripts')).filter((f) => f.endsWith('.json') && f !== 'approvals.json' && !f.startsWith('.')).sort()
  : [];
const scenarioFiles = existsSync(join(dir, 'scenarios'))
  ? readdirSync(join(dir, 'scenarios')).filter((f) => f.endsWith('.json') && !f.startsWith('.')).sort()
  : [];
const judgedTranscripts = {};
let replay = null;

if (!lock) {
  const why = 'G0 did not pass';
  add('derived', '--', ['G1=--'], why);
  for (const f of transcriptFiles) add(f.replace(/\.json$/, ''), '--', ['G2=--'.padEnd(11), 'G3=--'], why);
  add('replay', '--', ['G4=--'], why);
  skipped.push({ gate: 'G1', artefact: 'derived', reason: why }, { gate: 'G2', artefact: 'transcripts', reason: why }, { gate: 'G4', artefact: 'replay', reason: why });
} else {
  // G1.
  const g1 = gate('derive', '--check');
  take(g1);
  exits.g1 = g1.code;
  if (g1.code === 0) add('derived', 'PASS', ['G1=ok']);
  else if (g1.code === 1) add('derived', 'FAIL', [okOrFail(g1.findings, 'G1')]);
  else add('derived', 'ERROR', [`G1=error(exit ${g1.code})`]);
  const manifestPath = join(dir, 'app', 'generated', 'app-manifest.json');
  const manifestHash = g1.code === 0 && existsSync(manifestPath) ? sha256(readFileSync(manifestPath)) : null;

  // G2 and G3 on each recorded transcript.
  const tExits = [];
  for (const f of transcriptFiles) {
    const rel = `transcripts/${f}`;
    const name = f.replace(/\.json$/, '');
    let t = null;
    try { t = parseStrict(readFileSync(join(dir, rel))); } catch { /* G2 reports it (CM-TRACE-001) */ }
    const built = t?.app?.manifestHash;
    if (typeof built === 'string' && built !== manifestHash) {
      const why = manifestHash ? `stale: built by app manifest ${built.slice(0, 12)}…, not ${manifestHash.slice(0, 12)}…` : 'stale: built by an app, and no checked app manifest is present';
      findings.push(finding({ level: 'SKIP', rule: 'CM-TRACE-001', gate: 'G2', file: rel, pointer: '/app/manifestHash', detail: `${why}; not judged`, suggestion: 'record the transcript again with the current build' }));
      add(name, 'SKIP', ['G2=--'.padEnd(11), 'G3=--'], 'stale app manifest');
      judgedTranscripts[rel] = { judged: false, clean: false, touched: {} };
      tExits.push(6);
      continue;
    }
    const r = gate('ui-check', '--transcripts', rel);
    take(r);
    const touched = r.summary?.touched?.[rel] ?? {};
    if (r.code === 6) {
      add(name, 'SKIP', ['G2=--'.padEnd(11), 'G3=--'], 'stale lock lineage');
      judgedTranscripts[rel] = { judged: false, clean: false, touched };
    } else if (r.code === 2) {
      add(name, 'ERROR', ['G2=error'.padEnd(11), 'G3=--'], `exit 2`);
      judgedTranscripts[rel] = { judged: false, clean: false, touched };
    } else {
      const g2e = errorsOf(r.findings, 'G2');
      const g3 = g2e ? 'G3=--' : okOrFail(r.findings, 'G3');
      add(name, r.code === 0 ? 'PASS' : 'FAIL', [okOrFail(r.findings, 'G2').padEnd(11), g3]);
      judgedTranscripts[rel] = { judged: true, clean: r.code === 0, touched };
    }
    tExits.push(r.code);
  }
  const judgedAny = tExits.some((c) => c !== 6);
  exits.transcripts = tExits.length === 0 ? 0 : judgedAny ? combineExit(tExits.filter((c) => c !== 6)) : 6;

  // G4.
  if (g1.code !== 0) {
    add('replay', '--', ['G4=--'], 'G1 did not pass');
    skipped.push({ gate: 'G4', artefact: 'replay', reason: 'G1 did not pass' });
  } else if (!scenarioFiles.length) {
    const why = 'no scenarios: nothing for G4 to judge';
    findings.push(finding({ level: 'SKIP', rule: 'CM-REPLAY-010', gate: 'G4', file: 'scenarios/', detail: why, suggestion: 'write the scenario suite (SPEC 17.3) before the flows' }));
    add('replay', 'SKIP', ['G4=--'], 'no scenarios');
    skipped.push({ gate: 'G4', artefact: 'replay', reason: why });
    exits.g4 = 6;
  } else if (!existsSync(join(dir, 'app'))) {
    const why = 'app/ is not generated, so the scenarios were not replayed';
    findings.push(finding({ level: 'SKIP', rule: 'CM-REPLAY-010', gate: 'G4', file: 'app/', detail: why, suggestion: 'run `cm generate --bot <dir>`, install app/ (npm ci), then `cm verify` again' }));
    add('replay', 'SKIP', ['G4=--'], 'app/ not generated');
    skipped.push({ gate: 'G4', artefact: 'replay', reason: why });
  } else {
    const r = gate('replay');
    take(r);
    exits.g4 = r.code;
    replay = r;
    if (r.code === 2) add('replay', 'ERROR', ['G4=error(exit 2)']);
    else if (r.code === 6) { add('replay', 'SKIP', ['G4=--'], 'nothing replayed'); skipped.push({ gate: 'G4', artefact: 'replay', reason: 'nothing replayed' }); }
    else {
      const g4e = errorsOf(r.findings, 'G4');
      const s = r.summary ?? {};
      const g4 = g4e ? `G4=FAIL(${g4e})` : `G4=ok(${[`${s.files} scenarios`, s.floor, s.pack, s.appTests].filter(Boolean).join(', ')})`;
      add('replay', r.code === 0 ? 'PASS' : 'FAIL', [g4, okOrFail(r.findings, 'G2'), okOrFail(r.findings, 'G3')]);
    }
  }
}

// Approvals (CM-APPROVE-001).
let approvalResult = { findings: [], valid: [] };
const approvalsPath = join(dir, 'transcripts', 'approvals.json');
if (lock && existsSync(approvalsPath)) {
  let records = null;
  try { records = parseStrict(readFileSync(approvalsPath)).approvals; } catch (e) { notes.push(`cm verify: transcripts/approvals.json: ${e.message}`); }
  if (!Array.isArray(records)) {
    exits.approvals = 2;
    add('approvals', 'ERROR', ['CM-APPROVE-001=error'], 'transcripts/approvals.json must be { "approvals": [ ... ] } and parse strictly');
  } else {
    const files = {};
    for (const a of records) {
      const rel = typeof a?.file === 'string' ? a.file : '';
      if (!/^transcripts\/[^/\\]+\.json$/.test(rel) || !existsSync(join(dir, rel))) continue;
      const bytes = readFileSync(join(dir, rel));
      let transcript = null;
      try { transcript = parseStrict(bytes); } catch { /* not a transcript: origin check fails */ }
      files[rel] = { bytes, transcript, g2: judgedTranscripts[rel] };
    }
    approvalResult = checkApprovals({ lock, lockHash, approvals: records, files });
    findings.push(...approvalResult.findings);
    const e = approvalResult.findings.filter((f) => f.level === 'ERROR').length;
    const w = approvalResult.findings.filter((f) => f.level === 'WARN').length;
    exits.approvals = e ? 1 : 0;
    add('approvals', e ? 'FAIL' : 'PASS', [e ? `CM-APPROVE-001=FAIL(${e})` : `CM-APPROVE-001=ok(${approvalResult.valid.length} golden${w ? `, ${w} revoked` : ''})`]);
  }
} else if (lock) add('approvals', '--', ['CM-APPROVE-001=--'], 'no transcripts/approvals.json');

// Coverage (information; the verdict on the floor is CM-REPLAY-010) and status.
const coverage = { flows: {}, intents: {}, uncoveredByScenario: { flows: [], intents: [] }, uncoveredByGolden: { flows: [], intents: [] } };
let uncovered = { flows: [], intents: [] };
if (lock) {
  for (const f of lock.flows) coverage.flows[f.id] = { scenarios: [], goldens: [] };
  for (const i of lock.intents) coverage.intents[i.id] = { scenarios: [], goldens: [] };
  const mark = (t, key, id) => {
    const c = coverageOf(lock, t);
    for (const f of c.flows) coverage.flows[f]?.[key].push(id);
    for (const i of c.intents) coverage.intents[i]?.[key].push(id);
  };
  if (replay) for (const s of scenarioFiles) {
    const id = s.replace(/\.json$/, '');
    const p = join(dir, '.report', 'replay', `${id}.json`);
    if (existsSync(p)) { try { mark(parseStrict(readFileSync(p)), 'scenarios', id); } catch { /* replay reported it */ } }
  }
  for (const rel of approvalResult.valid) mark(parseStrict(readFileSync(join(dir, rel))), 'goldens', rel);
  for (const kind of ['flows', 'intents']) {
    coverage.uncoveredByScenario[kind] = Object.keys(coverage[kind]).filter((k) => !coverage[kind][k].scenarios.length);
    coverage.uncoveredByGolden[kind] = Object.keys(coverage[kind]).filter((k) => !coverage[kind][k].goldens.length);
  }
  uncovered = coverage.uncoveredByGolden;
}
const status = computeStatus({
  exits,
  g4Ran: Boolean(replay) && replay.code !== 2 && replay.code !== 6,
  warnRules: findings.filter((f) => f.level === 'WARN').map((f) => f.rule),
  metaStatus: lock?.meta?.status ?? 'missing',
  floorMet: replay?.summary?.floor === 'floor met',
  uncovered,
  approvalWarns: approvalResult.findings.filter((f) => f.level === 'WARN').length,
});
const exit = combineExit(Object.values(exits).filter((c) => c !== undefined));

const manualReview = [
  'Tone, empathy and brand fit of every reply.',
  'Correctness of content in unscripted answers that carry no figure.',
  'Accessibility in a real browser (screen reader, keyboard, contrast).',
  ...(lock?.banned?.behaviours ?? []).filter((b) => b.gateable === false).map((b) => `Banned behaviour "${b.id}": ${b.description}`),
];
const externalProfiles = (lock?.meta?.profiles ?? []).map((p) => p.lang);

// Output.
const statusLines = [`STATUS: ${status.status}`];
for (const r of status.reasons) statusLines.push(`  blocked by: ${r}`);
for (const c of status.clearances) statusLines.push(`  owed: ${c}`);
for (const n of skipped) statusLines.push(`  not run: ${n.gate} on ${n.artefact}: ${n.reason}`);
if (externalProfiles.length) statusLines.push(`  external text profiles in use: ${externalProfiles.join(', ')} (SPEC 19.4 item 11)`);
statusLines.push(`  note: ${SELF_ATTESTED}`);
// The report channels: information only, read after the exit and the status are fixed above.
const channels = readChannels(dir);
const info = channelLines(channels);
const human = [
  ...artefacts.map((a) => a.line), '',
  ...(findings.length ? [...bySeverity(findings).map(humanLine), ''] : []),
  ...statusLines,
  ...(info.length ? ['', ...info] : []),
  ...severityLines(findings),
  resultLine(findings, exit),
].join('\n') + '\n';
const verdictLine = `VERDICT: ${RESULT_WORD[exit]} (exit ${exit}) — status ${status.status}`;

const extra = {
  status: status.status, reasons: status.reasons, clearances: status.clearances,
  artefacts: artefacts.map(({ name, verdict, gates, reason, line }) => ({ name, verdict, gates: gates.map((g) => g.trim()), reason, line })),
  skipped, coverage, sim: replay?.summary?.sim ?? [], manualReview, blindSpots: BLIND_SPOTS, externalProfiles, selfAttested: SELF_ATTESTED,
  ...channels,
};
const summary = { ...summaryRecord({ gate: 'verify', findings, exit, lock: lockHash, files: transcriptFiles.length + scenarioFiles.length }), ...extra };

mkdirSync(join(dir, '.report'), { recursive: true });
writeFileSync(join(dir, '.report', 'verify.json'), `${JSON.stringify({ ...summary, exit, findings }, null, 2)}\n`);
writeFileSync(join(dir, '.report', 'verify.txt'), `${verdictLine}\n${human}`);
for (const n of notes) process.stderr.write(`${n}\n`);
process.stdout.write(args.flags.has('--json') ? ndjsonReport(findings, summary) : human);
process.exit(exit);
