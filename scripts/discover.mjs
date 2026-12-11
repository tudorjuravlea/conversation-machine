#!/usr/bin/env node
// discover.mjs — `cm discover` (SPEC 31.8; D-113, D-114; PLAN step 55): offline, advisory discovery over the analytics
// store. A measurement channel: no gate reads its output (CM-META-009), it never edits the lock and it never exits 1.
//
// It reads only the store cm analyse wrote (<bot>/.analytics/store/*.json, a transcript id once, the first batch in name
// order winning) and the lock (for the must-match seeds). The no-match user turns are those the facts noted at ingestion
// mark (D-217); a batch entry without them is observed from its redacted text. It writes:
//   capture/discovery/proposed-corpus.json   the proposal (corpus-diff.schema.json): n-grams per language, and with
//                                            --cluster the near misses and new clusters as RFC 6902 operations
//   capture/discovery/PROPOSED-CORPUS.md     the same, to read
// Nothing is applied: the owner edits the draft by hand and freezes, and every change passes the same gates as a hand
// edit. Placeholders (<NUM> and the like) are left as typed, so a proposal cannot be frozen unedited.
//
// --cluster        near misses of the routing intents (seeded by their must-match corpora) and new clusters of the
//                  rest (average linkage on token-set Jaccard, no model).
// --name-clusters  implies --cluster; a model names each cluster (one call, up to 10 redacted turns). Only with
//                  CM_DISCOVER_MODEL set to the path of an ES module that exports
//                  `async nameCluster({ lang, turns }) -> { name, description }`; refused (exit 2, nothing called,
//                  nothing written) when CI is set to any value or CM_DISCOVER_MODEL is blank. Its names are labelled
//                  "model-named" (named_by: model) and change no operation.
//
// Usage:
//   cm discover --bot <dir> [--cluster] [--name-clusters] [--json]
//
// Exit codes: 0 proposals written; 2 setup or usage error; 6 no no-match turns in the store (nothing written).
import './lib/crash.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, helpText, botPaths } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { canonicalize, sha256 } from './lib/canonical.mjs';
import { setExternalProfiles } from './lib/text.mjs';
import { loadExternalProfiles } from './lib/profiles.mjs';
import { foldsFor } from './lib/recognise.mjs';
import { stopWords } from './lib/markers.mjs';
import { observe, storeEntries } from './lib/analytics.mjs';
import { ngrams, cluster, proposal } from './lib/discover.mjs';

const fail = (m) => { process.stderr.write(`cm discover: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--json', '--help', '--cluster', '--name-clusters'], values: ['--bot', '--lock'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (args.rest.length) fail(`unexpected argument ${args.rest[0]}`);
const paths = botPaths(args.values);
if (!paths) fail('--bot <dir> or --lock <path> is required');
const JSON_OUT = args.flags.has('--json');
const NAME = args.flags.has('--name-clusters');
const CLUSTER = NAME || args.flags.has('--cluster');

// Naming is refused before anything is read (D-114; CI counts as set with any non-empty value, D-189).
if (NAME && (process.env.CI ?? '') !== '') fail('refused, nothing sent: CI is set; cluster naming never runs in CI');
if (NAME && !(process.env.CM_DISCOVER_MODEL ?? '').trim()) fail('refused, nothing sent: --name-clusters needs CM_DISCOVER_MODEL (the path of the naming module)');

const { dir, lockPath } = paths;
let lock;
let lockBytes;
try { lockBytes = readFileSync(lockPath); lock = parseStrict(lockBytes); } catch (e) { fail(`cannot read the lock ${lockPath}: ${e.message}`); }
const ext = loadExternalProfiles(dir, lock);
if (ext.setup) fail(ext.setup);
setExternalProfiles(ext.loaded);

// 1. The store.
const STORE = join(dir, '.analytics', 'store');
const names = existsSync(STORE) ? readdirSync(STORE).filter((f) => f.endsWith('.json')).sort() : [];
if (!names.length) fail(`no analytics store batch in ${join('.analytics', 'store')}; run cm analyse first`);
const batches = names.map((f) => { try { return parseStrict(readFileSync(join(STORE, f))); } catch (e) { return fail(`cannot read the store batch ${f}: ${e.message}`); } });

// The lock history, for a batch entry stored without its facts (observed from its redacted text, as analytics does).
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

// 2. The no-match user turns, as stored (redacted).
const seen = new Set();
const turns = [];
for (const { batch, transcript, observed } of batches.flatMap(storeEntries)) {
  if (seen.has(transcript.id)) continue;
  seen.add(transcript.id);
  const facts = observed ?? observe(history.get(transcript.lockHash) ?? lock, transcript);
  for (const x of facts.turns) if (x.role === 'user' && x.noMatch) turns.push({ pointer: `${batch}/${transcript.id}#${x.i}`, text: transcript.turns[x.i]?.text ?? '', lang: x.lang });
}
if (!turns.length) {
  const line = `DISCOVERY: ${lock.meta.id}: no no-match turn in ${names.length} store batch(es); nothing written; no verdict\n`;
  if (JSON_OUT) process.stderr.write(line); else process.stdout.write(line);
  process.exit(6);
}

// 3. N-grams per language, then (with --cluster) near misses and clusters.
const langs = [...new Set(turns.map((t) => t.lang))].sort();
const grams = Object.fromEntries(langs.map((lang) => [lang, ngrams({ turns, lang, stopWords: stopWords(lang), folds: foldsFor(lock, lang) })]));
const found = CLUSTER ? cluster({ lock, turns }) : { nearMisses: [], clusters: [] };

// 4. Naming: one call per cluster, the only model call (D-114).
if (NAME && found.clusters.length) {
  let namer;
  try { namer = await import(pathToFileURL(resolve(process.env.CM_DISCOVER_MODEL.trim())).href); } catch (e) { fail(`cannot load the naming module CM_DISCOVER_MODEL: ${e.message}`); }
  if (typeof namer.nameCluster !== 'function') fail('the naming module CM_DISCOVER_MODEL exports no nameCluster function');
  for (const c of found.clusters) {
    let r;
    try { r = await namer.nameCluster({ lang: c.lang, turns: c.turns.slice(0, 10).map((t) => t.text) }); } catch (e) { fail(`the naming module failed on cluster ${c.id}: ${e.message}`); }
    if (typeof r?.name !== 'string' || !r.name.trim() || typeof r?.description !== 'string') fail(`the naming module returned no { name, description } for cluster ${c.id}`);
    c.name = r.name.trim().slice(0, 80);
    c.description = r.description.trim().slice(0, 300);
  }
}

// 5. The proposal (the provenance date is the newest batch's day, so the same store gives the same bytes).
const date = batches.map((b) => b.created).filter((d) => typeof d === 'string').sort().at(-1);
const doc = proposal({ lock, store: batches.map((b) => b.batch), ngrams: grams, clusters: found, date });
const OUT = join(dir, 'capture', 'discovery');
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'proposed-corpus.json'), canonicalize(doc));
writeFileSync(join(OUT, 'PROPOSED-CORPUS.md'), markdown(doc, turns));

// 6. Print.
if (JSON_OUT) { process.stdout.write(canonicalize(doc)); process.exit(0); }
const out = [`DISCOVERY: ${doc.bot}: ${turns.length} no-match turn(s) from ${names.length} batch(es); a proposal; nothing applied; no verdict`];
for (const lang of langs) for (const n of ['1', '2', '3']) if (doc.ngrams[lang][n].length) out.push(`  ${lang} ${n}-grams: ${doc.ngrams[lang][n].slice(0, 5).map((g) => `"${g.gram}" ×${g.count}`).join(', ')}`);
if (CLUSTER) out.push(`  near misses: ${doc.near_misses.length}; new clusters: ${doc.clusters.length}${NAME ? ' (model-named)' : ''}`);
out.push('  wrote capture/discovery/proposed-corpus.json and capture/discovery/PROPOSED-CORPUS.md');
process.stdout.write(out.join('\n') + '\n');
process.exit(0);

function markdown(d, all) {
  const text = new Map(all.map((t) => [t.pointer, t.text]));
  const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
  const L = [];
  L.push(`# Proposed corpus changes for ${d.bot}`, '');
  L.push('A proposal from `cm discover` (SPEC 31.8): advisory, not applied, no verdict. The operations are in',
    '`proposed-corpus.json` (RFC 6902, in document order; a sentence or node is proposed once, by the first entry that',
    'needs it). Apply what you accept to the draft by hand, rewrite every placeholder (`<NUM>`, `<EMAIL>` and the like),',
    'add the phrases that make the new sentences match, and freeze: the change passes the same gates as any hand edit.',
    'A merge or a split of intents is recorded as an `intent_taxonomy.mappings` row with an approved decision (31.5,',
    'CM-INTENT-008).', '');
  L.push(`Store batches read: ${d.store.join(', ')}.`, '');
  L.push('## N-grams of the no-match turns', '');
  for (const [lang, g] of Object.entries(d.ngrams)) {
    for (const n of ['1', '2', '3']) {
      L.push(`### ${lang}, ${n}-grams (top ${Math.min(10, g[n].length)} of ${g[n].length})`, '');
      if (!g[n].length) L.push('None.');
      for (const x of g[n].slice(0, 10)) L.push(`- ${q(x.gram)}: ${x.count} turn(s)`);
      L.push('');
    }
  }
  L.push('## Near misses', '');
  if (!d.near_misses.length) L.push('None (run with `--cluster` to look for them).');
  for (const n of d.near_misses) {
    L.push(`- ${q(text.get(n.turn))} is a near miss of \`${n.intent}\` (mean Jaccard ${n.jaccard}; ${n.turn}).`);
    for (const o of n.ops) L.push(`  - ${o.op} ${o.path}: ${q(Array.isArray(o.value) ? o.value.join(' | ') : o.value)}`);
  }
  L.push('', '## New clusters', '');
  if (!d.clusters.length) L.push('None.');
  for (const c of d.clusters) {
    L.push(`### ${c.id}: candidate intent \`${c.path}\` (${c.turns.length} turns)`, '');
    if (c.named_by === 'model') L.push(`Name (model-named, a proposal, not checked): ${q(c.name)}. ${c.description}`, '');
    for (const p of c.turns) L.push(`- ${q(text.get(p))} (${p})`);
    L.push('');
  }
  return L.join('\n').replace(/\n+$/, '') + '\n';
}
