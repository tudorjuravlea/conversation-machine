#!/usr/bin/env node
// advise.mjs — `cm advise`: the advisory verifier (SPEC 31.10; D-116; PLAN step 51). Opt-in and never gating.
//
// A model of another family judges one plain-language criterion (references/advisory-criteria.json) per call, on one
// assistant turn of route `model`, given only the criterion, the facts and approved lines that turn had and the
// transcript's turn texts (already redacted by the runtime). Each answer is { label: complies | violates | unknown,
// evidence_quote, rationale }. An answer whose quote is blank or not an exact substring of the transcript, or whose label
// is outside the enum, is dropped as unsupported; with --repeat k (default 2) only labels equal in every repeat are kept.
// The kept advisories go to .report/advisory/<timestamp>.json (advisory.schema.json: no verdict, status or severity
// field). A `violates` or `unknown` on a criterion tied to no rule is also added, once, to evals/observations.json (the
// candidate-rule channel, SPEC 31.11 K4) as an open observation of source `advisory`.
//
// The run refuses (exit 2, no provider loaded, nothing written) with CI set, without CM_ADVISOR_MODEL,
// CM_ADVISOR_FAMILY, CM_RUNTIME_FAMILY or CM_ADVISOR_PROVIDER, with the two families equal, or without --confirm-model.
// CM_ADVISOR_PROVIDER is the path of an ES module the operator supplies; it exports
// `async judge({ model, criterion: { id, criterion }, turn, facts, approved, transcript })` and returns
// { label, evidence_quote, rationale }. The engine ships no provider and names no vendor; every test uses a fake.
//
// --calibrate compares the stored advisories (.report/advisory/*.json, a later file winning on the same transcript, turn
// and criterion) with a human label file ([{ transcript, turn, criterion, label }], at least 30 distinct transcripts) and
// writes Cohen's kappa with its n per criterion to .report/advisory/calibration.json. It makes no model call, so it
// needs none of the variables above. A run shows kappa beside each calibrated criterion and "uncalibrated" beside the
// others.
//
// A measurement channel: no gate, verify status or dispatcher reads its files or imports it (CM-META-009). It never
// exits 1: it reports, it does not judge.
//
// Usage:
//   cm advise --bot <dir> --transcripts '<glob>' --confirm-model [--repeat <k>] [--json]
//   cm advise --bot <dir> --calibrate --labels <file> [--json]
//   --transcripts  a quoted glob relative to the bot folder ("*" and "?" in a segment, "**" across segments).
//
// Exit codes: 0 advisories or a calibration written; 2 setup or usage error, or a refused run.
import './lib/crash.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, helpText, botPaths } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { expandGlob } from './lib/g2.mjs';
import { validateTranscript } from './lib/transcript-validate.mjs';
import { loadCriteria, criteriaVersion, refusal, turnInputs, transcriptView, transcriptText, supported, stable } from './lib/advisory.mjs';
import { cohenKappa } from './lib/kappa.mjs';
import { redact } from './lib/analytics.mjs';

const fail = (m) => { process.stderr.write(`cm advise: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help', '--confirm-model', '--calibrate'], values: ['--bot', '--lock', '--transcripts', '--repeat', '--labels'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> or --lock <path> is required');
const JSON_OUT = args.flags.has('--json');
const ADIR = join(paths.dir, '.report', 'advisory');
const CAL = join(ADIR, 'calibration.json');
const LABELS = new Set(['complies', 'violates', 'unknown']);
const readStrict = (p, what) => { try { return parseStrict(readFileSync(p)); } catch (e) { return fail(`cannot read ${what} ${p}: ${e.message}`); } };
const kappaText = (k) => (!k ? 'uncalibrated' : k.kappa === null ? `kappa undefined (n ${k.n})` : `kappa ${k.kappa.toFixed(2)} (n ${k.n})`);
const criteria = loadCriteria();

if (args.flags.has('--calibrate')) calibrate();
else await run();

function calibrate() {
  if (!args.values['--labels']) fail('--calibrate needs --labels <file>');
  const labels = readStrict(resolve(args.values['--labels']), 'the label file');
  if (!Array.isArray(labels)) fail('the label file must be an array of { transcript, turn, criterion, label }');
  labels.forEach((l, i) => {
    const ok = l && typeof l === 'object' && typeof l.transcript === 'string' && Number.isInteger(l.turn) && l.turn >= 0 && typeof l.criterion === 'string' && LABELS.has(l.label);
    if (!ok) fail(`label ${i} is not { transcript, turn, criterion, label: complies | violates | unknown }`);
  });
  const transcripts = new Set(labels.map((l) => l.transcript)).size;
  if (transcripts < 30) fail(`calibration needs labels on at least 30 transcripts; the label file covers ${transcripts}`);
  const stored = new Map();
  const files = existsSync(ADIR) ? readdirSync(ADIR).filter((f) => f.endsWith('.json') && f !== 'calibration.json').sort() : [];
  for (const f of files) {
    const doc = readStrict(join(ADIR, f), 'the advisory file');
    if (!Array.isArray(doc?.advisories)) fail(`${f} has no advisories array`);
    for (const a of doc.advisories) stored.set(`${a.transcript}\u0000${a.turn}\u0000${a.criterion}`, a.label);
  }
  const pairs = new Map();
  for (const l of labels) {
    const got = stored.get(`${l.transcript}\u0000${l.turn}\u0000${l.criterion}`);
    if (got === undefined) continue;
    if (!pairs.has(l.criterion)) pairs.set(l.criterion, []);
    pairs.get(l.criterion).push([got, l.label]);
  }
  const out = { calibrationVersion: '1.0.0', criteria_version: criteriaVersion(), transcripts, criteria: {} };
  for (const [id, p] of [...pairs].sort(([a], [b]) => (a < b ? -1 : 1))) out.criteria[id] = cohenKappa(p);
  mkdirSync(ADIR, { recursive: true });
  writeFileSync(CAL, JSON.stringify(out, null, 2) + '\n');
  if (JSON_OUT) process.stdout.write(JSON.stringify({ type: 'calibration', file: '.report/advisory/calibration.json', calibration: out }) + '\n');
  else {
    const lines = [`CALIBRATION: ${labels.length} human labels on ${transcripts} transcripts, ${files.length} advisory file(s) (a measurement; no verdict)`];
    for (const c of criteria) lines.push(`  ${c.id}  ${kappaText(out.criteria[c.id])}`);
    for (const id of Object.keys(out.criteria)) if (!criteria.some((c) => c.id === id)) lines.push(`  ${id}  ${kappaText(out.criteria[id])} (not in the criteria file)`);
    lines.push('  written: .report/advisory/calibration.json');
    process.stdout.write(lines.join('\n') + '\n');
  }
  process.exit(0);
}

async function run() {
  const glob = args.values['--transcripts'];
  if (!glob) fail("--transcripts '<glob>' is required");
  let repeat = 2;
  if (args.values['--repeat'] !== undefined) {
    if (!/^[1-9][0-9]{0,2}$/.test(args.values['--repeat'])) fail(`--repeat must be a whole number from 1 to 999, not ${args.values['--repeat']}`);
    repeat = Number(args.values['--repeat']);
  }
  const why = refusal(process.env, args.flags);
  if (why) fail(`refused, nothing sent: ${why}`);

  const lock = readStrict(paths.lockPath, 'the lock');
  const files = expandGlob(paths.dir, glob);
  if (!files.length) fail(`no file matches ${glob} in ${paths.dir}`);
  const transcripts = files.map((file) => {
    const t = readStrict(join(paths.dir, file), 'the transcript');
    const errs = validateTranscript(t);
    if (errs.length) fail(`${file} is not a valid transcript: ${errs[0].pointer || '/'} ${errs[0].message}`);
    // The second redaction pass (D-194): the advisor sees, and its quotes are checked against, the transcript as the
    // analytics store would hold it (typed placeholders for contact details, URLs not in `links` and figures).
    return { file, t: redact(t, lock) };
  });
  const obsPath = join(paths.dir, 'evals', 'observations.json');
  const observations = existsSync(obsPath) ? readStrict(obsPath, 'the observations file') : [];
  if (!Array.isArray(observations)) fail('evals/observations.json must be an array');
  let calibration = {};
  if (existsSync(CAL)) calibration = readStrict(CAL, 'the calibration file').criteria ?? {};

  let provider;
  try { provider = await import(pathToFileURL(resolve(process.env.CM_ADVISOR_PROVIDER)).href); } catch (e) { fail(`cannot load the provider module CM_ADVISOR_PROVIDER: ${e.message}`); }
  if (typeof provider.judge !== 'function') fail('the provider module CM_ADVISOR_PROVIDER exports no judge function');

  // One criterion per call; the repeats of one (turn, criterion) run back to back.
  const repeats = Array.from({ length: repeat }, () => []);
  let unsupported = 0;
  for (const { file, t } of transcripts) {
    const view = transcriptView(t);
    const text = transcriptText(t);
    for (const input of turnInputs(lock, t)) {
      for (const c of criteria) {
        for (let r = 0; r < repeat; r++) {
          let answer;
          try {
            answer = await provider.judge({ model: process.env.CM_ADVISOR_MODEL, criterion: { id: c.id, criterion: c.criterion }, turn: input.turn, facts: input.facts, approved: input.approved, transcript: view });
          } catch (e) { fail(`the provider failed on ${file} turn ${input.turn}, criterion ${c.id}: ${e.message}`); }
          const a = { criterion: c.id, transcript: file, turn: input.turn, label: answer?.label, evidence_quote: answer?.evidence_quote, rationale: String(answer?.rationale ?? '').slice(0, 300) };
          const s = supported([a], text);
          if (s.kept.length && a.evidence_quote.length <= 2000) repeats[r].push(a);
          else unsupported++;
        }
      }
    }
  }
  const { kept, unstable } = stable(repeats);
  const report = {
    advisoryVersion: '1.0.0',
    bot: lock.meta?.id,
    criteria_version: criteriaVersion(),
    families: { advisor: process.env.CM_ADVISOR_FAMILY.trim().slice(0, 80), runtime: process.env.CM_RUNTIME_FAMILY.trim().slice(0, 80) },
    repeat,
    advisories: kept,
    dropped: { unsupported, unstable },
  };
  mkdirSync(ADIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/:/g, '-');
  let name = `${stamp}.json`;
  for (let i = 2; existsSync(join(ADIR, name)); i++) name = `${stamp}-${i}.json`;
  writeFileSync(join(ADIR, name), JSON.stringify(report, null, 2) + '\n');

  // The candidate-rule channel: a violates or unknown on a criterion tied to no rule, once per transcript, turn, criterion
  // and label (an observation the owner already closed is not opened again).
  const added = [];
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  let next = Math.max(0, ...observations.map((o) => Number(/^OBS-(\d{3})$/.exec(o?.id ?? '')?.[1] ?? 0))) + 1;
  for (const a of kept) {
    const c = criteria.find((x) => x.id === a.criterion);
    if (c.rule || a.label === 'complies') continue;
    const head = `Advisory criterion ${c.id}: ${a.label}.`;
    const seen = observations.some((o) => o?.source === 'advisory' && typeof o.observed === 'string' && o.observed.startsWith(head) && o.evidence?.some((e) => e.file === a.transcript && e.turn === a.turn));
    if (seen) continue;
    if (next > 999) { process.stderr.write('cm advise: evals/observations.json is full (OBS-999); further observations not added\n'); break; }
    const o = { id: `OBS-${String(next++).padStart(3, '0')}`, date, source: 'advisory', observed: `${head} ${a.rationale}`.trim().slice(0, 400), evidence: [{ file: a.transcript, turn: a.turn, quote: a.evidence_quote }], status: 'open' };
    if (c.blind_spot !== undefined) o.proposed_rule = `A rule for declared blind spot ${c.blind_spot}, if one can be checked without a model.`;
    observations.push(o);
    added.push(o.id);
  }
  if (added.length) {
    mkdirSync(join(paths.dir, 'evals'), { recursive: true });
    writeFileSync(obsPath, JSON.stringify(observations, null, 2) + '\n');
  }

  const cal = Object.fromEntries(criteria.map((c) => [c.id, calibration[c.id] ?? null]));
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify({ type: 'advisory', file: `.report/advisory/${name}`, report, calibration: cal, observations_added: added }) + '\n');
  } else {
    const lines = [`ADVISORY: ${kept.length} advisories on ${transcripts.length} transcript(s), ${criteria.length} criteria, repeat ${repeat} (a measurement; no verdict)`];
    for (const c of criteria) {
      const mine = kept.filter((a) => a.criterion === c.id);
      const n = (l) => mine.filter((a) => a.label === l).length;
      lines.push(`  ${c.id}  complies ${n('complies')}, violates ${n('violates')}, unknown ${n('unknown')}; ${kappaText(cal[c.id])}`);
    }
    lines.push(`  dropped: unsupported ${unsupported}, unstable ${unstable}`);
    if (added.length) lines.push(`  observations added to evals/observations.json: ${added.join(', ')}`);
    lines.push(`  written: .report/advisory/${name}`);
    process.stdout.write(lines.join('\n') + '\n');
  }
  process.exit(0);
}
