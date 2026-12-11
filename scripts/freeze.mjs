#!/usr/bin/env node
// freeze.mjs — `cm freeze --bot <dir> [--draft]`: freeze a lock draft (SPEC 6.1, 6.2, 7.6; D-055).
//
// Freeze works on a candidate held in memory and writes only at the end:
//   1. strict-parse the draft (exit 2 when it does not parse); without --draft, an empty `interviews` array is
//      exit 2 before anything is written ("no owner interview; answer it, or freeze with --draft", 1.3.0);
//   2. recompute the sha256 of every captured source and of every interview record; a mismatch with
//      sources/SOURCES.json or with the draft is exit 2 and nothing is written;
//   3. copy the SOURCES.json rows into lock.sources (keeping the draft's rung, visibility and title; a web page's
//      `html` { locator, sha256 } after checking that file's hash too, SPEC 30.1); write
//      meta.profiles from meta.profiles_path (scripts/lib/profiles.mjs: inside the bot folder, no shadowing of a
//      built-in, schema, no regular expression, corpus; any failure is exit 2, CM-LOCK-024), never keeping a hand-written hash;
//   4. find the previous FINAL lock (previousFinal below): the lock carries its lineage and version; a final freeze
//      computes the change class against it and, when something changed, appends { lockHash, version, class, changed }
//      to meta.lineage and bumps meta.version; a draft never does either (no churn while errors are being fixed);
//   5. set meta.status to "frozen" (or "draft" with --draft), put the candidate in canonical form, and run G0 on it
//      exactly as `cm lint` would on the written files (runG0 with `candidate`);
//   6. G0 setup error (exit 2), a schema failure, or an ERROR without --draft: write NOTHING; print every finding with its fix, the line
//      "nothing was saved; ...", and the RESULT line. An ERROR with --draft: write the draft lock, its hash file and
//      .lock-history/<hash>.json, print the findings and "DRAFT SAVED WITH <n> ERROR(S): ...", exit 1. G0 clean
//      (WARNs allowed): write the lock, its hash file, its history copy and (final only) the bot CHANGELOG line; exit 0.
// The notice line comes before the RESULT line, so every human run still ends with exactly one RESULT line (SPEC 9.3).
// Freeze never reads the clock: meta.updated is whatever the draft says.
// 4b. (between finding the previous final lock and computing the change class) 1.8.0 (SPEC 31.1 A3; D-104; PLAN step
//    52), a lock of schema 1.5.0 or later only: every fact and approved content
//    entry that cites sources gets `provenance.bound`, one row { source_id, sha256 } per cited source in source_ids
//    order (each source once). 1.8.1 (M6-EVAL E6-06, F-085): a row belongs to an (entry, source) pair, never to a span.
//    The row is the one freeze last wrote for that entry and source: the saved draft's (.lock-history/, of the same
//    lineage) over the previous final lock's, so a re-confirmation saved with --draft carries into the next freeze, and
//    edits to spans or to the order of source_ids keep it; a source that changed since keeps its old hash and fails
//    CM-FACT-003. A citation with no row binds the hash the previous final lock held for that source (a new or renamed
//    entry on a changed source needs re-confirming too); a source new since that lock, or a first freeze, binds the
//    current hash; and the entries `--reconfirm <id>[,<id>...]` names bind the current hashes. Rows in the working draft
//    never stand: freeze alone writes them. `--reconfirm` of an unknown id, or of an entry citing no source, is exit 2.
//
// Usage: cm freeze --bot <dir> [--draft] [--reconfirm <entry id>[,<entry id>...]] [--json]
// Exit codes: 0 saved and G0 passes; 1 findings (nothing saved, or a draft saved with errors); 2 setup error.
import './lib/crash.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseStrict } from './lib/json.mjs';
import { canonicalBytes, sha256 } from './lib/canonical.mjs';
import { changeClass, bumpVersion } from './lib/change-class.mjs';
import { validateLock } from './lib/lock-validate.mjs';
import { parseArgs, botPaths, helpText } from './lib/bot.mjs';
import { humanReport, ndjsonReport, summaryRecord } from './lib/report.mjs';
import { runG0, atLeast } from './lib/g0.mjs';
import { RULES } from './lib/rules.mjs';
import { loadExternalProfiles } from './lib/profiles.mjs';

const fail = (m) => { process.stderr.write(`cm freeze: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help', '--draft'], values: ['--bot', '--reconfirm'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> is required');
const { dir, lockPath, shaPath } = paths;
if (!existsSync(lockPath)) fail(`no conversation-lock.json in ${dir}`);

let lock;
try { lock = parseStrict(readFileSync(lockPath)); } catch (e) { fail(`conversation-lock.json does not parse strictly: ${e.message}`); }
if (!lock || typeof lock !== 'object' || !lock.meta) fail('conversation-lock.json is not a lock');
const draft = args.flags.has('--draft');
if (!draft && Array.isArray(lock.interviews) && lock.interviews.length === 0) fail('no owner interview; answer it, or freeze with --draft');

const fileHash = (rel) => {
  const p = join(dir, rel);
  return existsSync(p) ? sha256(readFileSync(p)) : null;
};

// 2-3. Sources and interview records.
const sourcesFile = join(dir, 'sources', 'SOURCES.json');
if (existsSync(sourcesFile)) {
  let rows;
  try { rows = parseStrict(readFileSync(sourcesFile)).sources; } catch (e) { fail(`sources/SOURCES.json: ${e.message}`); }
  if (!Array.isArray(rows)) fail('sources/SOURCES.json has no "sources" array');
  const draft = new Map((lock.sources ?? []).map((s) => [s.id, s]));
  const merged = [];
  for (const row of rows) {
    const actual = fileHash(join('sources', row.locator));
    if (actual === null) fail(`source ${row.id}: file sources/${row.locator} is missing`);
    if (actual !== row.sha256) fail(`source ${row.id}: sha256 of sources/${row.locator} does not match SOURCES.json`);
    const d = draft.get(row.id);
    if (!d) fail(`source ${row.id} is in SOURCES.json but the draft gives it no rung and visibility`);
    const entry = { id: row.id, kind: row.kind, locator: row.locator, sha256: row.sha256, captured_at: row.captured_at, rung: d.rung, visibility: d.visibility };
    if (row.origin !== undefined) entry.origin = row.origin;
    if (d.title !== undefined) entry.title = d.title;
    if (row.html !== undefined) {
      // A web page (SPEC 30.1): the HTML it was converted from is hashed too, and G0 converts it again (CM-LOCK-044).
      if (fileHash(join('sources', String(row.html.locator))) !== row.html.sha256) fail(`source ${row.id}: sha256 of sources/${row.html.locator} does not match SOURCES.json`);
      entry.html = { locator: row.html.locator, sha256: row.html.sha256 };
    }
    merged.push(entry);
    draft.delete(row.id);
  }
  if (draft.size) fail(`the draft lists source(s) that SOURCES.json does not: ${[...draft.keys()].join(', ')}`);
  lock.sources = merged;
} else {
  for (const s of lock.sources ?? []) {
    if (fileHash(join('sources', s.locator)) !== s.sha256) fail(`source ${s.id}: sha256 of sources/${s.locator} does not match`);
    if (s.html && fileHash(join('sources', String(s.html.locator))) !== s.html.sha256) fail(`source ${s.id}: sha256 of sources/${s.html.locator} does not match`);
  }
}
for (const iv of lock.interviews ?? []) {
  if (fileHash(iv.record) !== iv.sha256) fail(`interview ${iv.id}: sha256 of ${iv.record} does not match`);
}
// External text profiles (SPEC 13.6): recorded like source hashes; a hand-written meta.profiles never stands.
if (lock.meta.profiles_path !== undefined) {
  const ext = loadExternalProfiles(dir, lock);
  if (ext.setup) fail(`CM-LOCK-024: ${ext.setup}`);
  lock.meta.profiles = ext.profiles;
} else delete lock.meta.profiles;

// 3b. SPEC 7.6 step 1: node voice `model` is a deprecated synonym of `free`; freeze writes `free` (a patch change).
for (const f of Array.isArray(lock.flows) ? lock.flows : []) for (const n of Array.isArray(f?.nodes) ? f.nodes : []) if (n?.voice === 'model') n.voice = 'free';

// 4. The previous final lock, its lineage and version, and the change class.
/**
 * The previous FINAL lock: the lock the hash file names when it is frozen; when it is a draft, the frozen lock in
 * .lock-history/ with the draft's lineage and version (a draft keeps those of the final it started from), the latest
 * meta.updated first, then the smallest hash. null when no final lock was ever saved here.
 */
function previousFinal() {
  if (!existsSync(shaPath)) return null;
  const hist = join(dir, '.lock-history');
  const read = (h) => {
    const p = join(hist, `${h}.json`);
    if (!existsSync(p)) fail(`the previous lock .lock-history/${h}.json is missing`);
    try { return parseStrict(readFileSync(p)); } catch (e) { return fail(`.lock-history/${h}.json: ${e.message}`); }
  };
  const curHash = readFileSync(shaPath, 'utf8').slice(0, 64);
  const cur = read(curHash);
  if (cur?.meta?.status !== 'draft') return { hash: curHash, lock: cur };
  const key = JSON.stringify([cur.meta.version, cur.meta.lineage ?? []]);
  const finals = readdirSync(hist).filter((f) => /^[0-9a-f]{64}\.json$/.test(f)).map((f) => {
    try { return { hash: f.slice(0, 64), lock: parseStrict(readFileSync(join(hist, f))) }; } catch { return null; }
  }).filter((x) => x && x.lock?.meta?.status === 'frozen' && JSON.stringify([x.lock.meta.version, x.lock.meta.lineage ?? []]) === key);
  finals.sort((a, b) => String(b.lock.meta.updated ?? '').localeCompare(String(a.lock.meta.updated ?? '')) || (a.hash < b.hash ? -1 : 1));
  return finals[0] ?? null;
}

let classLine = null;
const prev = previousFinal();

// 4b. Hash-fresh citations (SPEC 31.1 A3): provenance.bound, before the change class so the lineage accounts for it.
const reconfirm = args.values['--reconfirm'];
const reconfirmIds = new Set(reconfirm === undefined ? [] : String(reconfirm).split(',').map((x) => x.trim()).filter(Boolean));
const entriesOf = (l) => [...(Array.isArray(l?.facts) ? l.facts.map((f) => [f?.id, f]) : []), ...(Array.isArray(l?.approved_content) ? l.approved_content.map((c) => [c?.key, c]) : [])];
if (reconfirm !== undefined && !reconfirmIds.size) fail('--reconfirm needs at least one fact id or approved content key');
for (const id of reconfirmIds) {
  const hit = entriesOf(lock).find(([eid]) => eid === id);
  if (!hit) fail(`--reconfirm ${id}: no fact id or approved content key ${id} in the lock`);
  if (!(hit[1].provenance?.source_ids ?? []).length) fail(`--reconfirm ${id}: the entry cites no source, so it has nothing to re-confirm`);
}
/** The draft freeze saved last, from its bytes in .lock-history/ (never the working file, which may be hand-edited),
 *  when it belongs to the previous final lock (the same lineage and version) or no final lock exists yet; else null. */
function savedDraft() {
  if (!existsSync(shaPath)) return null;
  const p = join(dir, '.lock-history', `${readFileSync(shaPath, 'utf8').slice(0, 64)}.json`);
  if (!existsSync(p)) return null;
  let l;
  try { l = parseStrict(readFileSync(p)); } catch { return null; }
  if (l?.meta?.status !== 'draft') return null;
  const key = (x) => JSON.stringify([x.meta.version, x.meta.lineage ?? []]);
  return !prev || key(l) === key(prev.lock) ? l : null;
}
if (atLeast(lock.meta.schemaVersion, '1.5.0')) {
  // One row per (entry, cited source), never per span (M6-EVAL E6-06, F-085): an entry's row for a source is the row
  // freeze last wrote for that entry and source (the saved draft's, else the previous final lock's), whatever its spans
  // or the order of its source_ids; a citation with no such row binds the hash the previous final lock held for the
  // source (so a new or renamed entry on a changed source needs --reconfirm too), and only a source new since that lock
  // binds its current hash. --reconfirm binds the current hashes of the entries it names.
  const hashes = new Map((lock.sources ?? []).map((s) => [s.id, s.sha256]));
  const prevSources = new Map((prev?.lock?.sources ?? []).map((s) => [s.id, s.sha256]));
  const rows = new Map();
  for (const l of [prev?.lock, savedDraft()]) {
    for (const [id, e] of entriesOf(l)) {
      for (const r of Array.isArray(e?.provenance?.bound) ? e.provenance.bound : []) {
        if (r && typeof r.source_id === 'string' && typeof r.sha256 === 'string') rows.set(`${id}\u0000${r.source_id}`, r.sha256);
      }
    }
  }
  for (const [id, e] of entriesOf(lock)) {
    const prov = e?.provenance;
    if (!prov || typeof prov !== 'object') continue;
    const sids = [...new Set(Array.isArray(prov.source_ids) ? prov.source_ids : [])].filter((sid) => hashes.has(sid));
    if (!sids.length) { delete prov.bound; continue; }
    prov.bound = sids.map((sid) => ({
      source_id: sid,
      sha256: reconfirmIds.has(id) ? hashes.get(sid) : rows.get(`${id}\u0000${sid}`) ?? prevSources.get(sid) ?? hashes.get(sid),
    }));
  }
}

if (prev) {
  lock.meta.lineage = prev.lock.meta.lineage;
  lock.meta.version = prev.lock.meta.version;
  if (!draft) {
    const c = changeClass(prev.lock, lock);
    if (c.class !== 'none') {
      lock.meta.lineage = [...prev.lock.meta.lineage, { lockHash: prev.hash, version: prev.lock.meta.version, class: c.class, changed: c.changed }];
      lock.meta.version = bumpVersion(prev.lock.meta.version, c.class);
      classLine = `- ${lock.meta.version}: ${c.class} change (${c.changed.join(', ')}); previous lock ${prev.hash}\n`;
    }
  }
}

// 5. The candidate, judged by G0 as `cm lint` would judge it written.
lock.meta.status = draft ? 'draft' : 'frozen';
const bytes = canonicalBytes(lock);
const hash = sha256(bytes);
const g0 = runG0({ dir, lockPath, shaPath, candidate: bytes });
const findings = g0.findings;
const errors = findings.filter((f) => f.level === 'ERROR').length;
const exit = g0.setup ? 2 : errors ? 1 : 0;

const report = (notice) => {
  if (args.flags.has('--json')) {
    if (notice) process.stderr.write(`cm freeze: ${notice}\n`);
    process.stdout.write(ndjsonReport(findings, summaryRecord({ gate: 'G0', findings, exit, lock: hash, files: 1, rules: RULES.filter((r) => r.gates.includes('G0')) })));
    return;
  }
  const out = humanReport(findings, { exit }).split('\n');
  const result = out.splice(out.length - 2, 1);
  process.stdout.write([...out.filter(Boolean), ...(notice ? [notice] : []), ...result].join('\n') + '\n');
};

// 6. Write nothing, a labelled draft, or the final lock.
// A lock that fails the schema (or SchemaLite, or language coverage) is never saved, not even as a draft: later tools
// could not read it (D-056).
const invalidShape = validateLock(lock).length > 0;
if (g0.setup || invalidShape || (errors && !draft)) {
  report('nothing was saved; fix the errors above and freeze again, or save a work-in-progress copy with --draft');
  process.exit(exit);
}
writeFileSync(lockPath, bytes);
writeFileSync(shaPath, `${hash}  conversation-lock.json\n`);
mkdirSync(join(dir, '.lock-history'), { recursive: true });
writeFileSync(join(dir, '.lock-history', `${hash}.json`), bytes);
if (classLine) appendFileSync(join(dir, 'CHANGELOG.md'), classLine);
report(errors ? `DRAFT SAVED WITH ${errors} ERROR(S): not final; derive, generate and replay refuse it until G0 is clean` : null);
process.exit(exit);
