#!/usr/bin/env node
/**
 * release-check.mjs: the publish-readiness sweep (SPEC 19.1, rule CM-META-005).
 *
 * Reads the repository file set (tracked, plus untracked files that git does not ignore) and fails on
 * private terms, private paths, secrets, absolute home paths, third-party project names in the wrong
 * place, file types outside the allowlist, and oversize files. It writes nothing.
 *
 * The private terms live in a file OUTSIDE the repository, passed with --ban-file. A path that resolves
 * inside the tree is refused. A term is never printed: a finding names the file, the line, and the
 * line number of the term in the ban file. A file whose own path contains a term is shown redacted.
 *
 * Exit codes (SPEC 9.2): 0 pass, 1 finding, 2 usage or setup error, 6 no ban file (generic sweep only).
 * Precedence: 2 beats 1, and 1 beats 6.
 *
 * This file is self-contained on purpose. Shapes below are assembled from fragments so the file does
 * not trip its own sweep.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RULE = 'CM-META-005';
const MAX_FILE_BYTES = 1024 * 1024;

const ALLOWED_EXT = new Set(['.mjs', '.cjs', '.js', '.ts', '.tsx', '.json', '.md', '.css', '.html', '.yml', '.yaml', '.svg', '.png', '.sha256']);
// Types the SPEC requires only in one place: captured text sources (SPEC 7.2, 22) and the engine's dev scripts.
const ALLOWED_IN = [{ ext: '.txt', where: (rel) => /(^|\/)sources\//.test(rel) }, { ext: '.sh', where: (rel) => rel.startsWith('scripts/dev/') }];
const BINARY_EXT = new Set(['.png']);
const ALLOWED_BASENAMES = new Set(['LICENSE', 'NOTICE', '.gitignore', '.npmignore', '.nvmrc', '.gitkeep', '.env.example']);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Third-party project names (and owners) may appear only in these places (SPEC C-25). Fragments joined at run time.
const j = (...parts) => parts.join('');
const THIRD_PARTY = [
  j('copilot', 'kit'), j('open', 'intelligent', 'ui'), j('open', 'ui'), j('a2', 'ui'), j('tam', 'bo'),
  j('genui', '-sdk'), j('project', 'ana'), j('chatbot', '-flow-editor'), j('enum', 'ura1'), j('kansho', '-ui'),
  j('dmitri', 'zzle'), j('wlad', '1slav'), j('vibe', 'conf'), j('lex', 'io'), j('renu', 'mics'),
  j('chatbot', '_hub'), j('bdee', 'kshith066'), j('now', 'floats'), j('thesys', 'dev'), j('open', 'tiny'),
  j('joey', 'vansommeren'),
];
const THIRD_PARTY_OK = (rel) => rel.startsWith('docs/research/') || rel === 'docs/CREDITS.md'
  || rel === 'docs/GENUI-SYNTHESIS.md' || rel === 'NOTICE';

const HOME = j('Us', 'ers');
const SHAPES = [
  { kind: 'credential', re: /(?<![A-Za-z0-9])gh[pousr]_[A-Za-z0-9]{20,}/ },
  { kind: 'credential', re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { kind: 'credential', re: /xox[abeprs]-[0-9A-Za-z-]{10,}/ },
  { kind: 'credential', re: /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/ },
  { kind: 'credential', re: /(?<![A-Za-z0-9])A[SK]IA[0-9A-Z]{16}(?![A-Za-z0-9])/ },
  { kind: 'credential', re: /AIza[0-9A-Za-z_-]{35}/ },
  { kind: 'credential', re: /npm_[A-Za-z0-9]{30,}/ },
  { kind: 'credential', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: 'credential', re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/ },
  { kind: 'credential', re: /\bBearer\s+[A-Za-z0-9._~+/-]{24,}/ },
  { kind: 'credential', re: /(?:api[_-]?key|secret|passw(?:or)?d|token)["']?\s*[:=]\s*["'][A-Za-z0-9/+_=-]{16,}["']/i },
  { kind: 'home path', re: new RegExp(`(?<![\\w.:/-])/(?:${HOME}|home)/[A-Za-z0-9._-]+`) },
  { kind: 'home path', re: new RegExp(`[A-Za-z]:\\\\{1,2}${HOME}\\\\{1,2}[^\\s\\\\]+`) },
];
const PRIVATE_MENTION = /(?<![\w.-])private\/[\w.-]/;

const HELP = `release-check.mjs: publish-readiness sweep (SPEC 19.1, ${RULE})

Usage:
  node scripts/release-check.mjs --ban-file <path> [--json] [--root <dir>]
  node scripts/release-check.mjs --help

  --ban-file <path>  newline-delimited private terms (blank lines and # comments skipped). The file must be
                     OUTSIDE the repository. A path inside the tree is refused with exit 2. Terms are never printed.
  --json             NDJSON: one record per finding, then one summary record.
  --root <dir>       repository to sweep (default: the parent of scripts/). Meant for tests.

Without --ban-file only the generic sweep runs and the exit code is 6 when it finds nothing.
Exit codes: 0 pass, 1 finding, 2 usage or setup error, 6 private-term sweep did not run.`;

// ---------- helpers ----------
// The match fold (SPEC 13.2): NFKC, format characters (zero-width, soft hyphen, joiners) removed, case and
// diacritics folded, whitespace collapsed, so a term split by an invisible character is still the term.
const fold = (s) => s.normalize('NFKC').replace(/\p{Cf}/gu, '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\s+/g, ' ');
const sanitise = (s) => String(s).replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
const usage = (msg) => { console.error(`release-check: ${msg}`); process.exit(2); };

function parseArgs(argv) {
  const o = { json: false, banFile: null, root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
    else if (a === '--json') o.json = true;
    else if (a === '--ban-file' || a === '--root') {
      if (!argv[i + 1]) usage(`${a} needs a value`);
      o[a === '--ban-file' ? 'banFile' : 'root'] = argv[++i];
    } else usage(`unknown argument: ${a}\n\n${HELP}`);
  }
  return o;
}

function loadTerms(banFile, realRoot) {
  let real;
  try { real = realpathSync(path.resolve(banFile)); } catch { usage('--ban-file not found or unreadable'); }
  const rel = path.relative(realRoot, real);
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
    usage('--ban-file is inside the repository tree; keep the ban file outside the repository (SPEC 19.1)');
  }
  let text;
  try { if (!statSync(real).isFile()) throw new Error('not a file'); text = readFileSync(real, 'utf8'); } catch { usage('--ban-file is not a readable file'); }
  const terms = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const t = raw.trim();
    if (!t || t.startsWith('#')) return;
    const f = fold(t);
    if (!f) return;
    const short = /^[a-z0-9]{1,4}$/.test(f);
    const re = short ? new RegExp(`(?<![\\p{L}\\p{N}])${f}(?![\\p{L}\\p{N}])`, 'u') : null;
    terms.push({ line: i + 1, test: (s) => (re ? re.test(s) : s.includes(f)) });
  });
  if (!terms.length) usage('--ban-file holds no terms');
  return terms;
}

function listFiles(root) {
  try {
    const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, maxBuffer: 1 << 28 });
    return [...new Set(out.toString('utf8').split('\0').filter(Boolean))].sort();
  } catch { return usage(`could not list files with git in ${root}`); }
}

// ---------- main ----------
const opts = parseArgs(process.argv.slice(2));
if (!existsSync(opts.root) || !statSync(opts.root).isDirectory()) usage('--root is not a directory');
const root = realpathSync(opts.root);
const terms = opts.banFile ? loadTerms(opts.banFile, root) : [];
const files = listFiles(root).filter((rel) => { try { lstatSync(path.join(root, rel)); return true; } catch { return false; } });

const findings = [];
const add = (level, kind, file, line, detail, suggestion, extra = {}) => findings.push({ level, kind, file, line, detail, suggestion, ...extra });

// A path that holds a term is never printed; it shows as its position in the sorted file list.
const redacted = new Set();
const fileIndex = new Map(files.map((f, i) => [f, i + 1]));
for (const rel of files) {
  const f = fold(rel);
  for (const t of terms) {
    if (t.test(f)) {
      redacted.add(rel);
      add('ERROR', 'private term in path', rel, null, `a private term (ban-file line ${t.line}) is in the file path`, 'rename or remove the file', { banFileLine: t.line });
    }
  }
}
const shown = (rel) => (redacted.has(rel) ? `<path redacted #${fileIndex.get(rel)}>` : rel);

for (const rel of files) {
  const abs = path.join(root, rel);
  const base = path.basename(rel);
  const ext = path.extname(rel).toLowerCase();
  const st = lstatSync(abs);
  const fail = (kind, detail, suggestion, line = null) => add('ERROR', kind, rel, line, detail, suggestion);

  if (st.isSymbolicLink()) { fail('symlink', 'symlink in the release tree', 'replace it with the real file or delete it'); continue; }
  if (!st.isFile()) continue;

  if (rel.startsWith('private/')) fail('private path', 'file under private/ would be released', 'move it out of the repository or gitignore it');
  if (/^\.env(\..+)?$/.test(base) && !/\.(example|sample|template)$/.test(base)) fail('env file', 'an environment file is in the release tree', 'remove it and keep a .env.example instead');
  const lb = base.toLowerCase();
  if (lb.includes('banned-terms') || (/(?<![a-z])ban(?:ned|s)?(?![a-z])/.test(lb) && lb.includes('list'))) {
    fail('ban list file', 'a file named like a ban list is in the release tree', 'keep the ban list outside the repository');
  }
  if (!ALLOWED_BASENAMES.has(base) && !ALLOWED_EXT.has(ext) && !ALLOWED_IN.some((a) => a.ext === ext && a.where(rel))) fail('file type', `file type ${ext || '(none)'} is not allowed`, 'delete it, or add the type to the allowlist in release-check.mjs on purpose');
  if (st.size > MAX_FILE_BYTES) fail('size', `file is ${(st.size / 1024).toFixed(0)} KiB, over the ${MAX_FILE_BYTES / 1024} KiB size limit`, 'shrink or remove it');

  if (st.size > 8 * MAX_FILE_BYTES) continue;
  const buf = readFileSync(abs);
  if (ext === '.png') {
    if (!buf.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) fail('file type', 'a .png without the PNG signature', 'replace it with a real PNG or delete it');
    continue;
  }
  // Only allowlisted binary types skip the text sweep. A NUL byte in any other file is reported, and the text is
  // still swept with NULs read as spaces, so one NUL cannot hide a term.
  if (BINARY_EXT.has(ext)) continue;
  if (buf.includes(0)) fail('NUL byte', 'a text-type file holds a NUL byte', 'remove the NUL byte, or keep binary data out of the release tree');
  // SPEC 19.1's allowed exception: docs/SPEC.md may name the private folder inside section 19.1 only.
  let in191 = false;
  buf.toString('utf8').replace(/\u0000/g, ' ').split(/\r?\n/).forEach((text, i) => {
    if (rel === 'docs/SPEC.md' && /^#{1,6} /.test(text)) in191 = /^### 19\.1 /.test(text);
    const line = i + 1;
    const f = fold(text);
    for (const t of terms) {
      if (t.test(f)) add('ERROR', 'private term', rel, line, `a private term (ban-file line ${t.line}) is on this line`, 'rewrite the line without the term', { banFileLine: t.line });
    }
    for (const s of SHAPES) {
      if (s.re.test(text)) fail(s.kind, `${s.kind} shape on this line (value not shown)`, s.kind === 'credential' ? 'remove the secret and rotate it' : 'use a relative or placeholder path', line);
    }
    if (base !== '.gitignore' && !in191 && PRIVATE_MENTION.test(text)) fail('private path', 'text names a private/ path', 'remove the reference to the private folder', line);
    if (!THIRD_PARTY_OK(rel)) {
      const name = THIRD_PARTY.find((n) => new RegExp(`(?<![a-z0-9_])${n.replace(/[-_]/g, '[-_]')}(?![a-z0-9_])`).test(f));
      if (name) fail('third-party name', `third-party project name "${name}" outside docs/research, docs/CREDITS.md, docs/GENUI-SYNTHESIS.md and NOTICE`, 'move the credit to docs/CREDITS.md and describe the idea in plain words', line);
    }
  });
}
if (!opts.banFile) add('SKIP', 'private sweep', '(repository)', null, 'the private-term sweep did not run: no --ban-file given', 'pass --ban-file <path outside the repository>');

findings.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : (a.line ?? 0) - (b.line ?? 0)));

const errors = findings.filter((f) => f.level === 'ERROR').length;
const skips = findings.filter((f) => f.level === 'SKIP').length;
const code = errors ? 1 : (opts.banFile ? 0 : 6);
const result = code === 0 ? 'PASS' : code === 1 ? 'FAIL' : 'INCONCLUSIVE';
const meaning = { 0: 'pass', 1: 'finding', 6: 'inconclusive' }[code];

const out = [];
for (const f of findings) {
  const file = sanitise(shown(f.file));
  if (opts.json) {
    out.push(JSON.stringify({ type: 'finding', level: f.level, rule: RULE, group: 'META', gate: 'meta', kind: f.kind, file, line: f.line, ...(f.banFileLine ? { banFileLine: f.banFileLine } : {}), detail: sanitise(f.detail), suggestion: sanitise(f.suggestion) }));
  } else {
    out.push(`[${f.level}] ${RULE} — ${file}${f.line ? `:${f.line}` : ''} — ${sanitise(f.detail)} — ${sanitise(f.suggestion)}`);
  }
}
if (opts.json) out.push(JSON.stringify({ type: 'summary', gate: 'meta', rule: RULE, result, errors, warns: 0, skips, files: files.length, privateSweep: Boolean(opts.banFile), terms: terms.length }));
else out.push(`RESULT: ${result} — ${errors} error(s), 0 warning(s), ${skips} skipped (exit ${code}: ${meaning})`);
const LINE_SEPARATORS = new RegExp('[' + String.fromCharCode(0x2028, 0x2029, 0x85) + ']', 'g');
console.log(out.join('\n').replace(LINE_SEPARATORS, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
process.exit(code);
