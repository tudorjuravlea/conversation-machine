#!/usr/bin/env node
// analyse.mjs — `cm analyse` (SPEC 31.7; D-111, D-112; PLAN step 53): offline conversation analytics over recorded
// transcripts. A measurement channel: no gate reads its output (CM-META-009), and it never exits 1.
//
// It reads every *.json transcript with origin recorded-live under the --logs folder (recursively, in path order; a file
// that is not a valid transcript, or of another origin, is skipped with a note) and redacts each one, before anything
// else reads it, into one batch of <bot>/.analytics/store/ (gitignored): typed placeholders for e-mails, phones, URLs
// not in `links`, figures and runtime placeholders, echoed values included; digests dropped. A transcript whose lock is
// not in .lock-history/ (nor the current lock) is counted as unknown_lock and not stored. Before redaction, each
// transcript's facts (state, understood or not, intents and triggers fired, slot filled, route) are noted on its raw
// text in memory and stored beside the redacted copy; raw text is never written (D-217, decreed by the owner). Then the
// whole store (a transcript id once, the first batch in name order winning) is measured from those facts. It writes:
//   .report/analytics.json         the metrics with their units (analytics.schema.json)
//   .report/refinement-queue.json  { queueVersion, thresholds, high, rows }: colliding pairs, then intents by
//                                  (1 − success) × sessions, then no-match n-gram groups; the high-* reasons
//   .report/release-diff.json      the metrics by lock version, each version against the previous one
// Containment is always printed next to abandonment.
//
// --prune deletes the store batches older than their turns_days (it runs first; without --logs it only prunes).
// Retention (--turns-days, default 30; --aggregates-days, default 365) is recorded with each new batch; the thresholds
// (--no-match-after 0.2, --rephrase 0.15, --escalation 0.3) are recorded in every output.
//
// Usage:
//   cm analyse --bot <dir> --logs <dir> [--json] [--prune] [--turns-days <n>] [--aggregates-days <n>]
//              [--no-match-after <x>] [--rephrase <x>] [--escalation <x>]
//   cm analyse --bot <dir> --prune
//
// Exit codes: 0 a report (or a prune); 2 setup or usage error; 6 no transcript was ingested.
import './lib/crash.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs, helpText, botPaths } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { canonicalize, sha256 } from './lib/canonical.mjs';
import { setExternalProfiles } from './lib/text.mjs';
import { loadExternalProfiles } from './lib/profiles.mjs';
import { validateTranscript } from './lib/transcript-validate.mjs';
import { ingest, metrics, refinementQueue, highReasons, releaseDiff, expiredBatch, storeEntries, DEFAULT_THRESHOLDS, DEFAULT_RETENTION } from './lib/analytics.mjs';

const fail = (m) => { process.stderr.write(`cm analyse: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help', '--prune'], values: ['--bot', '--lock', '--logs', '--turns-days', '--aggregates-days', '--no-match-after', '--rephrase', '--escalation'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> or --lock <path> is required');
const JSON_OUT = args.flags.has('--json');
const PRUNE = args.flags.has('--prune');

const days = (flag) => {
  const v = args.values[flag];
  if (v === undefined) return undefined;
  if (!/^[0-9]+$/.test(v) || Number(v) < 1) fail(`${flag} must be a whole number of days, 1 or more (got ${v})`);
  return Number(v);
};
const share = (flag) => {
  const v = args.values[flag];
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!/^[0-9.]+$/.test(v) || !Number.isFinite(n) || n < 0 || n > 1) fail(`${flag} must be a number from 0 to 1 (got ${v})`);
  return n;
};
const retention = { turns_days: days('--turns-days') ?? DEFAULT_RETENTION.turns_days, aggregates_days: days('--aggregates-days') ?? DEFAULT_RETENTION.aggregates_days };
const thresholds = { no_match_after: share('--no-match-after') ?? DEFAULT_THRESHOLDS.no_match_after, rephrase: share('--rephrase') ?? DEFAULT_THRESHOLDS.rephrase, escalation: share('--escalation') ?? DEFAULT_THRESHOLDS.escalation };

const { dir, lockPath } = paths;
let lockBytes;
let lock;
try { lockBytes = readFileSync(lockPath); lock = parseStrict(lockBytes); } catch (e) { fail(`cannot read the lock ${lockPath}: ${e.message}`); }
const ext = loadExternalProfiles(dir, lock);
if (ext.setup) fail(ext.setup);
setExternalProfiles(ext.loaded);

const STORE = join(dir, '.analytics', 'store');
const REPORT = join(dir, '.report');
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const batchFiles = () => (existsSync(STORE) ? readdirSync(STORE).filter((f) => f.endsWith('.json')).sort() : []);
const readBatch = (f) => { try { return parseStrict(readFileSync(join(STORE, f))); } catch (e) { return fail(`cannot read the store batch ${f}: ${e.message}`); } };

// 1. Prune.
let pruned = 0;
if (PRUNE) {
  for (const f of batchFiles()) if (expiredBatch(readBatch(f), today)) { unlinkSync(join(STORE, f)); pruned++; }
  if (!args.values['--logs']) {
    process.stdout.write(JSON_OUT ? JSON.stringify({ pruned }) + '\n' : `ANALYTICS: pruned ${pruned} batch${pruned === 1 ? '' : 'es'} past their turns_days; a measurement; no verdict\n`);
    process.exit(0);
  }
}

// 2. The lock history (each file's name is the sha256 of its bytes; a file that does not match is ignored).
if (!args.values['--logs']) fail('--logs <dir> is required (or --prune alone)');
const history = new Map();
const HIST = join(dir, '.lock-history');
if (existsSync(HIST)) {
  for (const f of readdirSync(HIST).filter((x) => /^[0-9a-f]{64}\.json$/.test(x)).sort()) {
    const bytes = readFileSync(join(HIST, f));
    if (sha256(bytes) !== f.slice(0, 64)) continue;
    try { history.set(f.slice(0, 64), parseStrict(bytes)); } catch { /* an unreadable history file names no lock */ }
  }
}
history.set(sha256(lockBytes), lock);

// 3. Read the logs.
const logs = resolve(args.values['--logs']);
if (!existsSync(logs) || !statSync(logs).isDirectory()) fail(`--logs ${args.values['--logs']} is not a folder`);
const walk = (d) => readdirSync(d).sort().flatMap((n) => {
  const p = join(d, n);
  if (n.startsWith('.')) return [];
  return statSync(p).isDirectory() ? walk(p) : n.endsWith('.json') ? [p] : [];
});
const notes = [];
const transcripts = [];
for (const p of walk(logs)) {
  const rel = relative(logs, p);
  let t;
  try { t = parseStrict(readFileSync(p)); } catch (e) { notes.push(`${rel}: not JSON (${e.message}); skipped`); continue; }
  const errs = validateTranscript(t);
  if (errs.length) { notes.push(`${rel}: not a valid transcript (${errs[0].pointer || '/'} ${errs[0].message}); skipped`); continue; }
  if (t.origin !== 'recorded-live') { notes.push(`${rel}: origin ${t.origin}, not recorded-live; skipped`); continue; }
  transcripts.push(t);
}

// 4. Redact into a batch.
const { batch, unknown_lock } = ingest({ lock, history, transcripts, retention, created: today });
for (const n of notes) process.stderr.write(`cm analyse: ${n}\n`);
if (!batch.transcripts.length) {
  const line = `ANALYTICS: no transcript ingested from ${args.values['--logs']} (${transcripts.length} recorded-live, unknown_lock ${unknown_lock}, ${notes.length} skipped); a measurement; no verdict\n`;
  if (JSON_OUT) process.stderr.write(line); else process.stdout.write(line);
  process.exit(6);
}
mkdirSync(STORE, { recursive: true });
writeFileSync(join(STORE, `${batch.batch}.json`), canonicalize(batch));

// 5. Measure the whole store.
const batches = batchFiles().map(readBatch);
const store = batches.flatMap(storeEntries);
const m = metrics({ lock, store, thresholds, history });
const queue = refinementQueue({ lock, store, metrics: m, history, thresholds });
const high = highReasons(m, thresholds);
const diff = releaseDiff({ history, store });
const ids = new Set(store.filter((e) => history.has(e.transcript.lockHash)).map((e) => e.transcript.id));
const doc = {
  analyticsVersion: '1.0.0', bot: lock.meta.id,
  batches: batches.map((b) => ({ batch: b.batch, redaction: b.redaction, retention: b.retention, transcripts: (b.transcripts ?? []).length })),
  ingested: ids.size, unknown_lock: batches.reduce((a, b) => a + (b.unknown_lock ?? 0), 0), thresholds, ...m,
};
mkdirSync(REPORT, { recursive: true });
writeFileSync(join(REPORT, 'analytics.json'), canonicalize(doc));
writeFileSync(join(REPORT, 'refinement-queue.json'), canonicalize({ queueVersion: '1.0.0', thresholds, high, rows: queue }));
writeFileSync(join(REPORT, 'release-diff.json'), canonicalize(diff));

// 6. Print.
if (JSON_OUT) { process.stdout.write(canonicalize(doc)); process.exit(0); }
const pct = (x) => (x.value === null ? 'n/a' : `${x.numerator}/${x.denominator} (${x.value})`);
const out = [];
out.push(`ANALYTICS: ${doc.bot}: ${doc.ingested} transcript(s) in ${doc.batches.length} batch(es), unknown_lock ${doc.unknown_lock}${pruned ? `, pruned ${pruned} batch(es)` : ''}; a measurement; no verdict`);
out.push(`  containment ${pct(m.metrics.containment)}, abandonment ${pct(m.metrics.abandonment)} (sessions ÷ sessions)`);
out.push(`  fallback ${pct(m.metrics.fallback)} (${m.metrics.fallback.unit})`);
out.push(`  collision ${pct(m.metrics.collision)} (${m.metrics.collision.unit})`);
for (const [st, x] of Object.entries(m.metrics.no_match)) out.push(`  no-match at ${st}: ${pct(x)} (${x.unit})`);
for (const r of m.per_intent) {
  if (!r.outcomes.sessions && !r.veto.denominator) continue;
  const o = r.outcomes;
  out.push(`  intent ${r.intent}: ${o.sessions} session(s): success ${o.success}, failed ${o.failed}, switched ${o.switched}, dropped ${o.dropped}; escalation ${pct(r.escalation)}; rephrase-after-match ${pct(r.rephrase_after_match)}; veto ${pct(r.veto)}`);
}
for (const h of high) out.push(`  ${h.reason}: ${h.ids.join(', ')} ${h.value} (threshold ${h.threshold})`);
if (queue.length) out.push(`  refinement queue (${queue.length} row(s)), first: ${queue.slice(0, 5).map((q) => `${q.kind} ${q.ids.join('+')} ×${q.count} → ${q.proposed_action}`).join('; ')}`);
out.push(`  wrote .report/analytics.json, .report/refinement-queue.json, .report/release-diff.json and .analytics/store/${batch.batch}.json`);
process.stdout.write(out.join('\n') + '\n');
process.exit(0);
