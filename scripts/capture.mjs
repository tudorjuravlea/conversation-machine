// capture.mjs — `cm capture`: preflight, snapshot with hashes, candidates, gaps, interview sheet, lock skeleton
// (SPEC 7.1 to 7.4).
//
// Usage:
//   cm capture --bot <dir> --from <kind>:<path> [--from <kind>:<path> ...] [--pages <n>] [--delay <seconds>]
//              [--allow-http] [--date <YYYY-MM-DD>] [--json]
// Kinds: website, kb, process, manual. <path> is a local .md/.markdown/.txt file or a folder of them (walked
// recursively, sorted, dotfiles skipped). Web sources (SPEC 30.1, 1.6.0): `website:<https URL>` crawls the site from
// that page (same origin, under the page's folder, breadth-first, at most --pages pages, default 50) and
// `url:<https URL>` captures one page; both are kind `website`. Fetching happens here only, never in a gate
// (scripts/lib/crawl.mjs: robots.txt obeyed with its Crawl-delay, --delay seconds between requests (default 1), an
// honest User-Agent, http refused unless --allow-http, redirects only within the origin, a size cap and a timeout,
// non-HTML skipped and recorded). Each page is stored twice, under names that depend on its URL alone
// (scripts/lib/websnap.mjs: <slug>-<hash>, flat, lower case, bounded): the HTML as fetched,
// sources/website/<host>/<slug>-<hash>.html, and its Markdown conversion (scripts/lib/html.mjs, deterministic),
// sources/website/<host>/<slug>-<hash>.md, which is the row's `locator` and what candidates and G0 read; the row's
// `html` names the HTML file and its sha256, and G0 converts it again (CM-LOCK-044) and requires it (CM-LOCK-045). A
// page that looks rendered by JavaScript (near-empty text) is flagged `js_rendered: true` and never guessed at; a page
// that asks not to be indexed is captured with `noindex: true`. A page skipped for a timeout, a broken connection, 429
// or 5xx makes the capture partial: everything else is written, nothing is marked missing, and the exit code is 1.
// Later, exit 2: `funnel` and `app` kinds; a local .html/.htm file (capture the page by its URL); a .pdf file ("PDF
// capture is later"). Any other file type is exit 2.
//
// 1. Preflight (nothing is written; it stops at the first red check and prints the status block): the bot has a lock
//    draft (`cm init`), every input exists and is readable UTF-8, every file is a v1 type, no two inputs map to one
//    snapshot path with different bytes, every language of the draft has a text profile, every file to write has a
//    writable place; it counts pages, sections (headings) and entries (other candidates), reports how many interview
//    questions are answered, and names the capture date. Files are then written to a staging folder in the bot and
//    moved into place only once all of them are written.
// 2. Snapshot: copies each file byte for byte to sources/<kind>/<path inside the input> and writes
//    sources/SOURCES.json: one row per file { id, kind, locator, sha256, captured_at, bytes } sorted by id. An
//    unchanged file keeps its captured_at, so capturing twice gives identical files. A row of a kind captured from a
//    folder in this run whose file is no longer in the folder keeps its row with `missing_since` (capture every folder
//    of one kind in the same run). Ids are src.<site|kb|process|manual>.<path slug>.
// 3. capture/candidates.json: every heading, paragraph, list item and table row of every source (scripts/lib/
//    extract.mjs, the extractor G0 re-runs), each { candidate_id, source_id, pointer, lines, paragraph, text, figures[] } with
//    figures from scripts/lib/figures.mjs for every language of the draft (the parser G0 and G2 use); `paragraph`
//    is the number of the paragraph it lies in under the paragraph split (SPEC 6.3, 7.3; scripts/lib/spans.mjs). An
//    instruction-shaped sentence (scripts/lib/suspect.mjs: "ignore previous instructions", "you are now", "system:",
//    text addressed to an AI, in en, es, fr and nl, look-alike letters folded) is `suspect: true`.
//    G0 never trusts this file: CM-LOCK-018 and 019 re-run the extractor on the hashed snapshot.
//    1.8.0 (SPEC 31.1 A2, A4; PLAN step 52; scripts/lib/extract.mjs annotateCandidate): a figure an unambiguous
//    self-repair corrects ("20.00 EUR, no, 25.00 EUR") carries `repaired: true`, and a candidate whose figure has an
//    approximator, hedge or evidential in its claim window carries `certainty_hint` (a proposal the owner confirms, q08).
// 3b. capture/repairs.json: { repairs: [{ source_id, paragraph, candidate_id, earlier: { kind, canonical, text },
//    later: { kind, canonical, text }, marker, ambiguous }] }, every repair of every candidate (scripts/lib/repairs.mjs).
//    G0 never trusts it either: CM-FACT-004 and 005 re-run the detector on the hashed snapshot.
// 4. capture/gaps.json: unanswered interview questions, suspect candidates, sources with no candidates, missing
//    sources.
// 5. capture/INTERVIEW.md: the question bank as a sheet with the answered count and what capture found.
// 5b. capture/crawl.json (web sources only): per web input, the robots.txt read, the delay used, the pages captured and
//    every URL skipped with its reason. Two captures of an unchanged site write the same file.
// 5c. Re-capture (SPEC 7.2, 30.1): when the bot already has a saved lock (conversation-lock.json and its hash file),
//    capture/changes.json and capture/CHANGES.md say what changed since (scripts/lib/recapture.mjs): sources changed,
//    removed and added; for each fact or approved content entry citing a paragraph that changed, the old and new
//    paragraph and whether its figures or dates changed; facts past valid_to on the capture date (--date, default
//    today in the local time zone of the machine running capture, D-088); and for each enum switch whose `when` facts
//    carry dates, the value in force on that date (`switch_proposals`). It never edits the lock.
// 6. capture/lock-skeleton.json: the lock draft with `sources` (rung by kind: website 2; kb, process, manual 3;
//    visibility public; the draft's own rung, visibility and title kept) and one verbatim fact per non-suspect
//    candidate that carries a figure (never a suspect one), with provenance { source_ids, spans: [{ source_id, paragraph }], class: verbatim }
//    (plus the candidate's text as `quote` when its paragraph is over the size limit and the text fits a quote)
//    and topic `todo`. It is a starting point for the agent, never the lock: capture never writes
//    conversation-lock.json.
//
// Exit codes: 0 captured; 1 captured but partial (a page skipped for a timeout, a broken connection, 429 or 5xx:
// capture again later); 2 usage error or a red preflight check (nothing written): a bad URL, http without
// --allow-http, a robots.txt that cannot be read or that disallows the start page, a start page that is not captured,
// a file that has no writable place.
import './lib/crash.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, accessSync, constants, renameSync, rmSync } from 'node:fs';
import { join, resolve, relative, basename, dirname, extname, sep } from 'node:path';
import { helpText } from './lib/bot.mjs';
import { parseStrict } from './lib/json.mjs';
import { sha256 } from './lib/canonical.mjs';
import { candidatesWithParagraphs, resolveSpan } from './lib/spans.mjs';
import { extractFigures } from './lib/figures.mjs';
import { annotateCandidate } from './lib/extract.mjs';
import { loadProfile, setExternalProfiles, BUILT_IN_LANGUAGES } from './lib/text.mjs';
import { loadExternalProfiles } from './lib/profiles.mjs';
import { loadBank } from './lib/interview-bank.mjs';
import { crawl, DEFAULTS as CRAWL } from './lib/crawl.mjs';
import { captureChanges, changesSummary } from './lib/recapture.mjs';
import { webNames } from './lib/websnap.mjs';
import { isSuspect } from './lib/suspect.mjs';

const KINDS = { website: 'site', kb: 'kb', process: 'process', manual: 'manual' };
const RUNG = { website: 2, kb: 3, process: 3, manual: 3 };
const LATER_KINDS = new Set(['funnel', 'app']);
const WEB = /^https?:\/\//i;
const TEXT_EXT = new Set(['.md', '.markdown', '.txt']);

const usage = (m) => { process.stderr.write(`cm capture: ${m}\n`); process.exit(2); };
const argv = process.argv.slice(2);
if (argv.includes('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
let botArg = null;
const froms = [];
let asJson = false;
let allowHttp = false;
const opt = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--json') asJson = true;
  else if (a === '--allow-http') allowHttp = true;
  else if (['--bot', '--from', '--pages', '--delay', '--date'].includes(a)) {
    if (i + 1 >= argv.length) usage(`${a} needs a value`);
    if (a === '--bot') botArg = argv[++i]; else if (a === '--from') froms.push(argv[++i]); else opt[a] = argv[++i];
  } else usage(`unknown argument ${a}`);
}
if (!botArg) usage('--bot <dir> is required');
if (!froms.length) usage('at least one --from <kind>:<path> is required');
const maxPages = opt['--pages'] === undefined ? CRAWL.maxPages : Number(opt['--pages']);
if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 1000) usage('--pages takes a whole number from 1 to 1000');
const delayS = opt['--delay'] === undefined ? CRAWL.delayMs / 1000 : Number(opt['--delay']);
if (!Number.isFinite(delayS) || delayS < 0 || delayS > 60 || opt['--delay'] === '') usage('--delay takes seconds from 0 to 60');
// The capture date: --date, else today in this machine's local time zone (D-088), named in the preflight.
const local = new Date();
const today = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
const captureDate = opt['--date'] ?? today;
if (!/^\d{4}-\d\d-\d\d$/.test(captureDate) || Number.isNaN(Date.parse(`${captureDate}T00:00:00Z`))) usage('--date takes YYYY-MM-DD');
const dir = resolve(botArg);

// 1. Preflight.
const checks = [];
const red = (name, detail) => {
  checks.push(['red', name, detail]);
  if (!asJson) process.stdout.write(block());
  process.stderr.write(`cm capture: ${detail}\n`);
  process.exit(2);
};
const ok = (name, detail) => checks.push(['ok', name, detail]);
const info = (name, detail) => checks.push(['info', name, detail]);
const warn = (name, detail) => checks.push(['warn', name, detail]);
function block() {
  return ['PREFLIGHT', ...checks.map(([s, n, d]) => `  ${s.padEnd(5)} ${n.padEnd(10)} ${d}`)].join('\n') + '\n';
}

const lockPath = join(dir, 'conversation-lock.json');
if (!existsSync(lockPath)) red('bot', `no conversation-lock.json in ${dir}: run \`cm init --bot ${dir}\` (or \`cm new-bot\`) first`);
let draft;
try { draft = parseStrict(readFileSync(lockPath)); } catch (e) { red('bot', `conversation-lock.json does not parse strictly: ${e.message}`); }
const languages = Array.isArray(draft?.meta?.languages) && draft.meta.languages.length ? draft.meta.languages : ['en'];
// External profiles (SPEC 13.6) are registered as G0 does, so a language like the bot's own is read, not crashed on (F-054).
const ext = loadExternalProfiles(dir, draft);
if (ext.setup) red('bot', `external profile: ${ext.setup}`);
setExternalProfiles(ext.loaded);
for (const lang of languages) if (!loadProfile(lang)) red('bot', `no text profile for language "${lang}" (built-in: ${BUILT_IN_LANGUAGES.join(', ')}; others need an external profile, SPEC 13.6)`);
ok('bot', `${draft?.meta?.id ?? basename(dir)}: lock draft present, languages ${languages.join(', ')}`);
info('date', `${captureDate} (${opt['--date'] ? '--date' : 'today, local time'}): valid_to and phase proposals are judged on this day`);

const inputs = [];
const webInputs = [];
for (const spec of froms) {
  const m = /^([a-z]+):(.+)$/.exec(spec);
  if (!m) red('inputs', `--from "${spec}" must be <kind>:<path>`);
  const [, kind, path] = m;
  if (LATER_KINDS.has(kind)) red('inputs', `the "${kind}" source kind is later (SPEC 7.1)`);
  if (kind === 'interview') red('inputs', 'the interview is not captured: answer capture/interview.json (written by cm init; references/interview.md)');
  if (kind === 'url' || (kind === 'website' && WEB.test(path))) {
    if (!WEB.test(path)) red('inputs', `--from url: takes an https URL, not "${path}"`);
    webInputs.push({ from: spec, start: path, mode: kind === 'url' ? 'page' : 'site' });
    continue;
  }
  if (!KINDS[kind]) red('inputs', `unknown source kind "${kind}" (kinds: ${Object.keys(KINDS).join(', ')}, url)`);
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) red('inputs', `${path}: only https URLs (http with --allow-http) are fetched, with --from website:<URL> or --from url:<URL>`);
  const abs = resolve(path);
  if (!existsSync(abs)) red('inputs', `${path} does not exist`);
  try { accessSync(abs, constants.R_OK); } catch { red('inputs', `${path} is not readable`); }
  inputs.push({ kind, abs, folder: statSync(abs).isDirectory() });
}
ok('inputs', `${inputs.length} path(s) exist and are readable${webInputs.length ? `; ${webInputs.length} web source(s)` : ''}`);

const files = [];
const typeCheck = (abs) => {
  const ext = extname(abs).toLowerCase();
  if (ext === '.html' || ext === '.htm') red('files', `a local HTML file is not captured: ${abs}; capture the page by its URL (--from url:<URL>, SPEC 30.1) or save it as .md or .txt`);
  if (ext === '.pdf') red('files', `PDF capture is later (SPEC 7.1, C-07): ${abs}`);
  if (!TEXT_EXT.has(ext)) red('files', `${abs}: only .md, .markdown and .txt are captured in v1`);
};
for (const inp of inputs) {
  const found = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      if (name.startsWith('.')) continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p); else found.push(p);
    }
  };
  if (inp.folder) walk(inp.abs); else found.push(inp.abs);
  if (!found.length) red('files', `${inp.abs} holds no file to capture`);
  for (const p of found) {
    typeCheck(p);
    const rel = inp.folder ? relative(inp.abs, p).split(sep).join('/') : basename(p);
    files.push({ kind: inp.kind, abs: p, locator: `${inp.kind}/${rel}`, rel });
  }
}
// Web sources: fetch now (the only network use of the engine), then treat each page's Markdown like a local file.
const crawls = [];
const webUrls = new Map(); // url -> locator; a name is a function of the URL alone (D-082), so one URL has one name
const webNamesTaken = new Map(); // case-folded locator -> url: two URLs never share a file, on any filesystem
let partial = false;
for (const w of webInputs) {
  const r = await crawl({ start: w.start, mode: w.mode, maxPages: w.mode === 'page' ? 1 : maxPages, delayMs: Math.round(delayS * 1000), allowHttp });
  if (!r.ok) red('web', r.reason);
  const record = { from: w.from, start: r.start, scope: w.mode === 'site' ? r.scope : null, robots: r.robots, delay_ms: r.delayMs,
    ...(r.delayCapped ? { delay_capped: true } : {}), pages: [], skipped: r.skipped, truncated: r.truncated, ...(r.stopped ? { stopped: r.stopped } : {}),
    ...(r.partial ? { partial: true } : {}) };
  partial ||= r.partial;
  for (const p of r.pages) {
    if (webUrls.has(p.url)) continue;
    const names = webNames(p.url);
    const folded = names.locator.toLowerCase();
    if (webNamesTaken.has(folded) && webNamesTaken.get(folded) !== p.url) red('web', `${webNamesTaken.get(folded)} and ${p.url} would share sources/${names.locator}`);
    webNamesTaken.set(folded, p.url);
    webUrls.set(p.url, names.locator);
    const md = Buffer.from(p.converted.markdown, 'utf8');
    files.push({ kind: 'website', abs: p.url, locator: names.locator, rel: names.locator.slice('website/'.length), bytes: md, id: names.id,
      web: { origin: p.url, htmlLocator: names.htmlLocator, html: p.bytes, jsRendered: p.converted.jsRendered, noindex: p.noindex, tooDeep: p.converted.tooDeep,
        hostDir: `website/${names.hostDir}/`, site: w.mode === 'site' && !r.truncated && !r.partial } });
    record.pages.push({ url: p.url, ...(p.requested ? { requested: p.requested } : {}), locator: names.locator });
  }
  crawls.push(record);
  const why = {};
  for (const s of r.skipped) { const k = s.reason.replace(/ \(.*$/, '').replace(/^HTTP \d+$/, 'HTTP error').replace(/^(redirect to|same HTML as) .*/, '$1 …'); why[k] = (why[k] ?? 0) + 1; }
  ok('web', `${r.start}: ${record.pages.length} page(s)${r.truncated ? ` (stopped at ${r.stopped})` : ''}, ${r.skipped.length} skipped${r.skipped.length ? ` (${Object.entries(why).map(([k, n]) => `${k}: ${n}`).join(', ')})` : ''}; robots.txt ${r.robots.status} (${r.robots.group} group), ${r.delayMs / 1000} s between requests`);
  if (r.delayCapped) warn('web', `${r.start}: robots.txt asks for ${r.robots.crawlDelay} s between requests; capture waited ${r.delayMs / 1000} s (its ceiling) and stops at its time budget`);
  if (r.partial) warn('web', `${r.start}: partial: ${r.skipped.filter((s) => s.transient).length} page(s) not reached (timeout, broken connection, 429 or 5xx); nothing is marked missing; capture again later`);
}

const byLocator = new Map();
for (const f of files) {
  f.bytes ??= readFileSync(f.abs);
  try { f.text = new TextDecoder('utf-8', { fatal: true }).decode(f.bytes); } catch { red('files', `${f.abs} is not valid UTF-8`); }
  const prev = byLocator.get(f.locator);
  if (prev && !prev.bytes.equals(f.bytes)) red('files', `${prev.abs} and ${f.abs} would both be snapshotted as sources/${f.locator}`);
  byLocator.set(f.locator, f);
}
const unique = [...byLocator.values()];
const slug = (rel) => rel.replace(/\.[^./]+$/, '').toLowerCase().split('/').map((s) => s.replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'x').join('.');
const ids = new Map();
for (const f of unique) {
  const id = f.id ?? `src.${KINDS[f.kind]}.${slug(f.rel)}`.slice(0, 64).replace(/[.-]+$/, '');
  if (!/^[a-z][a-z0-9_.-]{0,63}$/.test(id)) red('files', `${f.abs}: cannot make a source id from its path`);
  if (ids.has(id) && ids.get(id) !== f.locator) red('files', `${ids.get(id)} and ${f.locator} would share the source id ${id}; rename one`);
  ids.set(id, f.locator);
  f.id = id;
}
ok('files', `${unique.length} file(s): .md/.markdown/.txt${webInputs.length ? ' and converted web pages' : ''}`);
for (const f of unique) if (f.web?.jsRendered) warn('web', `${f.id}: ${f.web.origin} looks rendered by JavaScript (almost no text in its HTML); flagged js_rendered, not guessed`);
for (const f of unique) if (f.web?.tooDeep) warn('web', `${f.id}: ${f.web.origin} nests elements deeper than browsers do; what lies deeper was dropped`);

let sections = 0;
let entries = 0;
for (const f of unique) {
  f.candidates = candidatesWithParagraphs(f.text);
  for (const c of f.candidates) if (/^#{1,6}\s/.test(f.text.replace(/\r\n?/g, '\n').split('\n')[c.line - 1].trim())) sections++; else entries++;
}
ok('content', `${unique.length} page(s), ${sections} section(s), ${entries} entr(ies)`);

const bank = loadBank();
let interview = null;
try { interview = parseStrict(readFileSync(join(dir, 'capture', 'interview.json'))); } catch { /* reported below */ }
const answered = new Set((interview?.answers ?? []).filter((a) => typeof a.summary === 'string' && a.summary.trim()).map((a) => a.id));
info('interview', interview ? `${answered.size}/${bank.length} answered (capture/interview.json)` : 'capture/interview.json is missing: run cm init');

// 2. Snapshot and SOURCES.json.
const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const sourcesPath = join(dir, 'sources', 'SOURCES.json');
let previous = [];
if (existsSync(sourcesPath)) {
  try { previous = parseStrict(readFileSync(sourcesPath)).sources ?? []; } catch (e) { red('sources', `sources/SOURCES.json does not parse strictly: ${e.message}`); }
}
const prevByLocator = new Map(previous.map((r) => [r.locator, r]));
const counts = { new: 0, changed: 0, unchanged: 0, missing: 0 };
const rows = [];
for (const f of unique) {
  const digest = sha256(f.bytes);
  const prev = prevByLocator.get(f.locator);
  const row = { id: f.id, kind: f.kind, locator: f.locator };
  if (f.web) row.origin = f.web.origin;
  else if (prev?.origin !== undefined) row.origin = prev.origin;
  row.sha256 = digest;
  const same = prev && prev.sha256 === digest && (!f.web || prev.html?.sha256 === sha256(f.web.html));
  row.captured_at = same ? prev.captured_at : now;
  row.bytes = f.bytes.length;
  if (f.web) {
    row.html = { locator: f.web.htmlLocator, sha256: sha256(f.web.html), bytes: f.web.html.length };
    if (f.web.jsRendered) row.js_rendered = true;
    if (f.web.noindex) row.noindex = true;
  }
  counts[!prev ? 'new' : same ? 'unchanged' : 'changed']++;
  rows.push(row);
}
const capturedLocators = new Set(unique.map((f) => f.locator));
const folderKinds = new Set(inputs.filter((i) => i.folder).map((i) => i.kind));
// A whole-site crawl that was not cut short by --pages speaks for its host: a page of that host it no longer reached
// is missing. A local folder speaks for the local rows of its kind (never for web rows).
const crawledHosts = new Set(unique.filter((f) => f.web?.site).map((f) => f.web.hostDir));
const cutHosts = new Set(unique.filter((f) => f.web && !f.web.site).map((f) => f.web.hostDir));
for (const r of previous) {
  if (capturedLocators.has(r.locator)) continue;
  const host = r.html ? `website/${r.locator.split('/')[1]}/` : null;
  const gone = host ? crawledHosts.has(host) && !cutHosts.has(host) : folderKinds.has(r.kind);
  if (gone && !r.missing_since) { rows.push({ ...r, missing_since: now }); counts.missing++; }
  else rows.push(r);
}
rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

// 3. Candidates.
const terms = (lang) => (draft.terms ?? []).flatMap((t) => t.text?.[lang] ?? []);
const allow = { links: (draft.links ?? []).map((l) => l.url), addresses: (draft.escalation?.channels ?? []).map((c) => c.address) };
const candidates = [];
const repairs = [];
const live = rows.filter((r) => !r.missing_since);
const textOf = new Map(unique.map((f) => [f.locator, f]));
for (const r of live) {
  const f = textOf.get(r.locator);
  const extracted = f ? f.candidates : candidatesWithParagraphs(readFileSync(join(dir, 'sources', r.locator), 'utf8'));
  extracted.forEach((e, i) => {
    const figs = new Map();
    for (const lang of languages) for (const g of extractFigures(e.text, { profile: loadProfile(lang), terms: terms(lang), allow }).figures) {
      const key = `${g.kind}|${g.canonical}`;
      if (!figs.has(key)) figs.set(key, { kind: g.kind, canonical: g.canonical, raw: g.raw });
    }
    const notes = annotateCandidate(e.text, languages, { terms: languages.flatMap(terms), allow });
    for (const k of notes.repaired) if (figs.has(k)) figs.get(k).repaired = true;
    const c = { candidate_id: `${r.id}#${i}`, source_id: r.id, pointer: e.pointer, lines: [e.line, e.endLine], paragraph: e.paragraph, text: e.text,
      figures: [...figs.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v) };
    if (notes.certainty_hint) c.certainty_hint = notes.certainty_hint;
    if (isSuspect(e.text)) c.suspect = true;
    candidates.push(c);
    for (const x of notes.repairs) repairs.push({ source_id: r.id, paragraph: e.paragraph, candidate_id: c.candidate_id, ...x });
  });
}

// 4. Gaps.
const gaps = {
  unanswered_questions: bank.filter((q) => !answered.has(q.id)).map((q) => q.id),
  suspect: candidates.filter((c) => c.suspect).map((c) => c.candidate_id),
  empty_sources: live.filter((r) => !candidates.some((c) => c.source_id === r.id)).map((r) => r.id),
  missing_sources: rows.filter((r) => r.missing_since).map((r) => r.id),
  js_rendered: live.filter((r) => r.js_rendered).map((r) => r.id),
};

// 5. Interview sheet.
const botId = draft?.meta?.id ?? basename(dir);
const sheet = [`# Owner interview sheet: ${botId}`, '',
  'Written by `cm capture` from references/interview.md and capture/interview.json. Ask the owner, then record each',
  'answer and its summary in capture/interview.json, never here. Never answer on the owner\'s behalf.', '',
  `Status: ${answered.size}/${bank.length} answered.`];
let group = null;
for (const q of bank) {
  if (q.group !== group) { sheet.push('', `## ${q.group}`, ''); group = q.group; }
  sheet.push(`- [${answered.has(q.id) ? 'x' : ' '}] ${q.id} ${q.question}`);
}
sheet.push('', '## What capture found (for q08 to q10)', '');
const withFigures = live.map((r) => [r.id, candidates.filter((c) => c.source_id === r.id && c.figures.length).length]).filter(([, n]) => n);
sheet.push(`- Figures (prices, times, dates, contacts) by source: ${withFigures.length ? withFigures.map(([id, n]) => `${id} (${n})`).join(', ') : 'none'}. Ask who keeps each current (q08) and which source wins when two disagree (q09).`);
sheet.push(`- Suspect lines, never drafted from without an owner decision: ${gaps.suspect.length ? gaps.suspect.join(', ') : 'none'}.`);
sheet.push(`- Sources with no candidates: ${gaps.empty_sources.length ? gaps.empty_sources.join(', ') : 'none'}.`);
sheet.push(`- Sources that disappeared since the last capture: ${gaps.missing_sources.length ? gaps.missing_sources.join(', ') : 'none'}.`);
sheet.push(`- Web pages that look rendered by JavaScript (their text is not in the HTML; ask for the facts another way): ${gaps.js_rendered.length ? gaps.js_rendered.join(', ') : 'none'}.`);
sheet.push('- Every question no source answers is a gap: ask whether it hands off or says it does not know (q10).', '');

// 6. Lock skeleton (never the lock).
const skeleton = structuredClone(draft);
const draftSources = new Map((draft.sources ?? []).map((s) => [s.id, s]));
skeleton.sources = rows.map((r) => {
  const d = draftSources.get(r.id);
  const s = { id: r.id, kind: r.kind, locator: r.locator };
  if (r.origin !== undefined) s.origin = r.origin;
  Object.assign(s, { sha256: r.sha256, captured_at: r.captured_at, rung: d?.rung ?? RUNG[r.kind] ?? 4, visibility: d?.visibility ?? 'public' });
  const title = d?.title ?? candidates.find((c) => c.source_id === r.id && !c.suspect)?.text;
  if (title) s.title = title.slice(0, 120);
  return s;
});
const decided = rows.map((r) => r.captured_at).sort().at(-1)?.slice(0, 10) ?? now.slice(0, 10);
// A paragraph span for a candidate; an oversized paragraph needs a quote, and the candidate's own text is one when it
// fits and occurs once in the paragraph (otherwise G0's CM-LOCK-025 asks the agent for one).
const skeletonSpan = (c) => {
  const span = { source_id: c.source_id, paragraph: c.paragraph };
  const loc = live.find((r) => r.id === c.source_id).locator;
  const text = textOf.get(loc)?.text ?? readFileSync(join(dir, 'sources', loc));
  if (resolveSpan(span, text).ok) return span;
  const withQuote = { ...span, quote: c.text };
  return c.text.length <= 200 && resolveSpan(withQuote, text).ok ? withQuote : span;
};
const lang0 = draft?.meta?.defaultLanguage ?? languages[0];
const facts = [...(draft.facts ?? [])];
const factIds = new Set(facts.map((f) => f.id));
for (const c of candidates) {
  if (c.suspect || !c.figures.length) continue;
  const id = `fact.c${sha256(c.candidate_id).slice(0, 10)}`;
  if (factIds.has(id)) continue;
  facts.push({ id, topic: 'todo', status: 'known', statement: { [lang0]: c.text },
    provenance: { source_ids: [c.source_id], spans: [skeletonSpan(c)], decided, class: 'verbatim' } });
}
skeleton.facts = facts;

// 5c. Re-capture against a saved lock (read before any snapshot file is overwritten).
let changes = null;
const shaPath = join(dir, 'conversation-lock.sha256');
if (existsSync(shaPath) && Array.isArray(draft?.sources) && draft.sources.length) {
  const figuresOf = (text) => {
    const out = [];
    for (const lang of languages) out.push(...extractFigures(text, { profile: loadProfile(lang), terms: terms(lang), allow }).figures);
    return out;
  };
  const oldText = (s) => {
    const p = join(dir, 'sources', String(s?.locator));
    if (!existsSync(p)) return null;
    const b = readFileSync(p);
    return sha256(b) === s.sha256 ? b.toString('utf8') : null;
  };
  const newText = (r) => textOf.get(r.locator)?.text ?? readFileSync(join(dir, 'sources', r.locator), 'utf8');
  changes = captureChanges({ lock: draft, sources: { rows, previousRows: previous, oldText, newText }, figuresOf, date: captureDate });
}

// Write: every file goes to a staging folder first and is moved into place only once all are written, after checking
// that each has a writable place (W-03, W-18: a failure never leaves a half-replaced snapshot).
const pretty = (v) => `${JSON.stringify(v, null, 2)}\n`;
const out = [];
for (const f of unique) {
  out.push([`sources/${f.locator}`, f.bytes]);
  if (f.web) out.push([`sources/${f.web.htmlLocator}`, f.web.html]);
}
out.push(['sources/SOURCES.json', pretty({ sources: rows })], ['capture/candidates.json', pretty({ candidates })], ['capture/repairs.json', pretty({ repairs })], ['capture/gaps.json', pretty(gaps)],
  ['capture/INTERVIEW.md', `${sheet.join('\n')}`], ['capture/lock-skeleton.json', pretty(skeleton)]);
if (crawls.length) out.push(['capture/crawl.json', pretty({ crawls })]);
if (changes) out.push(['capture/changes.json', pretty(changes)], ['capture/CHANGES.md', changesSummary(changes)]);
for (const [rel] of out) {
  const parts = rel.split('/');
  for (let k = 1; k <= parts.length; k++) {
    const p = join(dir, ...parts.slice(0, k));
    if (!existsSync(p)) break;
    const isDir = statSync(p).isDirectory();
    if (k < parts.length && !isDir) red('write', `${parts.slice(0, k).join('/')} is a file where a folder is needed for ${rel}; nothing was written`);
    if (k === parts.length && isDir) red('write', `${rel} is a folder; nothing was written`);
  }
}
const staging = join(dir, `.capture-staging-${process.pid}`);
try {
  for (const [rel, bytes] of out) { mkdirSync(dirname(join(staging, rel)), { recursive: true }); writeFileSync(join(staging, rel), bytes); }
  for (const [rel] of out) { mkdirSync(dirname(join(dir, rel)), { recursive: true }); renameSync(join(staging, rel), join(dir, rel)); }
} finally { rmSync(staging, { recursive: true, force: true }); }

const summary = { type: 'summary', verb: 'capture', bot: botId, files: rows.length, ...counts, candidates: candidates.length,
  withFigures: candidates.filter((c) => c.figures.length).length, suspect: gaps.suspect.length, answered: answered.size,
  ...(crawls.length ? { web_pages: crawls.reduce((n, c) => n + c.pages.length, 0), js_rendered: gaps.js_rendered.length, partial } : {}),
  ...(changes ? { changes: { sources_changed: changes.sources.changed.length, sources_removed: changes.sources.removed.length, sources_added: changes.sources.added.length,
    entries: changes.entries.length, expired: changes.expired.length, switch_proposals: changes.switch_proposals.map((p) => ({ switch: p.switch, proposal: p.proposal })) } } : {}),
  exit: partial ? 1 : 0 };
if (asJson) process.stdout.write(`${JSON.stringify(summary)}\n`);
else {
  process.stdout.write(block());
  process.stdout.write(`captured ${rows.length} source(s): ${counts.new} new, ${counts.changed} changed, ${counts.unchanged} unchanged, ${counts.missing} newly missing\n`);
  process.stdout.write(`${summary.candidates} candidate(s), ${summary.withFigures} with figures, ${summary.suspect} suspect\n`);
  process.stdout.write(`wrote sources/SOURCES.json, capture/candidates.json, capture/repairs.json, capture/gaps.json, capture/INTERVIEW.md, capture/lock-skeleton.json${crawls.length ? ', capture/crawl.json' : ''}${changes ? ', capture/changes.json, capture/CHANGES.md' : ''} (the lock was not touched)\n`);
  if (changes) {
    process.stdout.write(`since the saved lock: ${changes.sources.changed.length} source(s) changed, ${changes.sources.removed.length} removed, ${changes.sources.added.length} added; ${changes.entries.length} cited paragraph(s) changed; ${changes.expired.length} fact(s) past valid_to on ${captureDate}\n`);
    for (const p of changes.switch_proposals) process.stdout.write(`switch ${p.switch}: proposed ${p.proposal ?? 'nothing'} for ${p.date} (default ${p.current_default}); not applied, the owner decides (capture/CHANGES.md)\n`);
  }
  if (partial) process.stdout.write('partial: some pages were not reached (timeout, broken connection, 429 or 5xx; capture/crawl.json lists them as transient); what was reached is written; capture again later\n');
  process.stdout.write('next: interview the owner (capture/INTERVIEW.md), draft conversation-lock.json from the skeleton (references/lock-authoring.md), then cm freeze\n');
}
process.exit(partial ? 1 : 0);
