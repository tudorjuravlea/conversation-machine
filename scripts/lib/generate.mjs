// generate.mjs — instantiation of the runtime template for one bot (SPEC 11.1, 16, 20 `cm generate`). Pure apart from
// reading the engine's own files: the same lock, derived files and engine give the same bytes.
//
//   ENGINE_ENTRIES                the engine modules the runtime imports; engineModules() adds every module they import
//   engineModules()               the sorted closure of ENGINE_ENTRIES over relative `./x.mjs` imports
//   runtimeLock(lock)             the lock the app carries: no sources, interviews, decisions, provenance or
//                                 meta.lineage (F-035), and no internal fact (CM-DERIVE-008); the runtime reads nothing else
//   generatedFiles({ lock, lockHash, derived, profiles })
//                                 -> Map<'generated/<path>', Buffer>: every derived file (MANIFEST.json included), the
//                                 engine copies and scripts/lib/profiles/ under generated/engine/, generated/seed.json
//                                 (the bot's scenarios/seed/default.json: the memory adapter's backend), the lock's external
//                                 profiles under generated/engine/profiles-external/<lang>.json, and generated/bundle.json
//                                 (lock hash, runtime lock, copy and prompts per language, the external profiles by language)
//   templateFiles(templateDir)    -> Map<path, Buffer> of the template minus TEMPLATE_ONLY paths, node_modules, .next and
//                                 .fixture (operating-system metadata is never copied)
//   RAILWAY_IGNORE                the app's .railwayignore (docs/components/deploy.md): what `railway up` never uploads
//                                 (node_modules, .next, .report, local .env files). Written by the generator, not kept in
//                                 the template, so the engine repository holds no host-specific dotfile.
//   loadTheme(botDir)             -> { files: Map<'public/theme/<path>', Buffer> } or { setup }: the bot's brand theme
//                                 (PLAN step 60, D-306; docs/components/theme.md). No theme/ folder: an empty map.
//                                 theme/theme.css plus theme/fonts/*.{woff2,woff,txt}; anything else, a symlink, a file
//                                 over 1 MiB, a font without its magic bytes, an @import, a CSS escape, or a url() that is
//                                 not fonts/<a font file present> is a setup error (`cm generate` exit 2).
//   appFiles({ ..., templateDir, theme }) -> the whole app tree: template files, .railwayignore, generated files, the
//                                 theme files, and generated/app-manifest.json { generator, lockHash, packageLockSha256,
//                                 files: [{ path, sha256 }], theme: true only with a theme } over every other file. Its
//                                 sha256 is the transcript's `app.manifestHash`.
//   manifestHashOf(files)         sha256 of generated/app-manifest.json
import { readFileSync, readdirSync, existsSync, lstatSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalBytes, sha256 } from './canonical.mjs';
import { isPublic } from './facts.mjs';
import { GENERATOR } from './derive/manifest.mjs';

const LIB = dirname(fileURLToPath(import.meta.url));
export const ENGINE_ROOT = join(LIB, '..', '..');
export const TEMPLATE_DIR = join(ENGINE_ROOT, 'runtime', 'template');

// 1.4.0 (PLAN step 34): cards.mjs (record-fed card props), brief.mjs (the hand-off brief), replay.mjs (the replayed
// session the brief reads) and component-schema.mjs (each kind's contract, its own nesting depth included), so the
// runtime and G2/G3 compute them with one copy (SPEC 11.1).
// 1.8.0 (PLAN step 42): markers.mjs, certainty.mjs and repairs.mjs (SPEC 31.1, 31.2), so the wire guard and the gates
// share the marker lists, the certainty checks and the repair detector (stubs until steps 43, 54 and 52 build them).
export const ENGINE_ENTRIES = ['json', 'text', 'figures', 'recognise', 'slots', 'transition', 'policy', 'facts', 'canonical', 'claims', 'textrules', 'links', 'licence', 'guard', 'fold', 'shapes', 'cards', 'brief', 'replay', 'component-schema', 'markers', 'certainty', 'repairs', 'presets'];

// Template paths that test the template itself inside the engine repository and never go into an app.
export const TEMPLATE_ONLY = [/^tests\/rules\//, /^tests\/zod-roundtrip\.test\.ts$/, /^tests\/support\/global-setup\.ts$/, /^tests\/support\/fixture-bot\.ts$/];
const SKIP_DIRS = new Set(['node_modules', '.next', '.fixture']);

// Files the framework or the developer writes into a generated app when it runs, which CM-DERIVE-004 does not judge
// (S-01, S-11; D-048). An explicit list, never a pattern: each entry names one path and what it may hold. Any other added
// or edited file in app/ still fires CM-DERIVE-004. node_modules/ and .next/ (dependencies, build output and caches,
// including .next/cache/tsconfig.tsbuildinfo) are not walked at all.
//   allow: 'any'          the path may be added with any content (it is not written by `cm generate`)
//   allow: 'content'      the path is written by `cm generate`, and the framework may rewrite its content
//   allow: (bytes) => bool  the path may be added when the test holds for its content
const NEXT_RULES_BLOCK = /^<!-- BEGIN:nextjs-agent-rules -->\n[\s\S]*\n<!-- END:nextjs-agent-rules -->\n?$/;
export const FRAMEWORK_FILES = [
  { path: 'next-env.d.ts', allow: 'content', why: 'Next.js rewrites it on `next dev` and `next build` (the type paths differ between the two)' },
  { path: 'AGENTS.md', allow: (b) => NEXT_RULES_BLOCK.test(b.toString('utf8')) && b.toString('utf8').split('<!-- BEGIN:').length === 2, why: 'Next.js writes its managed agent-rules block when `next dev` runs under a coding agent and `agentRules` is on; only the managed block, nothing else' },
  { path: '.env.local', allow: 'any', why: 'local secrets (CM_MODEL credentials); git-ignored, never generated' },
  { path: '.env.development.local', allow: 'any', why: 'local secrets for `next dev`; git-ignored, never generated' },
  { path: '.env.production.local', allow: 'any', why: 'local secrets for `next start`; git-ignored, never generated' },
];

/** The allow-list entry that excuses `bytes` at `path` in app/ ('extra' or 'differs'), or null. */
export function frameworkAllowance(path, kind, bytes) {
  const e = FRAMEWORK_FILES.find((x) => x.path === path);
  if (!e) return null;
  if (kind === 'differs') return e.allow === 'content' ? e : null;
  if (e.allow === 'any') return e;
  if (typeof e.allow === 'function') return e.allow(bytes) ? e : null;
  return null;
}
const OS_JUNK = /(?:^|\/)(?:\.DS_Store|\._[^/]*|Thumbs\.db|desktop\.ini)$/i;
const SYNC_COPY = /(?:^|\/)[^/]* \d+(?:\.[^/]*)?$/; // "tools 2.ts": synced-folder conflict copies (F-010, F-018)

const sortStr = (xs) => [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

export function engineModules() {
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    const src = readFileSync(join(LIB, `${name}.mjs`), 'utf8');
    for (const m of src.matchAll(/from '\.\/([a-z0-9-]+)\.mjs'/g)) visit(m[1]);
  };
  for (const e of ENGINE_ENTRIES) visit(e);
  return sortStr(seen);
}

export function runtimeLock(lock) {
  const strip = (v) => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'provenance').map(([k, x]) => [k, strip(x)]));
    return v;
  };
  const { sources, interviews, decisions, ...rest } = lock;
  const { lineage, ...meta } = lock.meta; // F-035: the lineage names changed ids, internal facts' included; the runtime never reads it
  return strip({ ...rest, meta, facts: lock.facts.filter(isPublic) });
}

export function generatedFiles({ lock, lockHash, derived, profiles = new Map(), seed = {} }) {
  const out = new Map();
  for (const [p, bytes] of derived) out.set(`generated/${p}`, bytes);
  for (const m of engineModules()) out.set(`generated/engine/${m}.mjs`, readFileSync(join(LIB, `${m}.mjs`)));
  for (const f of sortStr(readdirSync(join(LIB, 'profiles')))) {
    if (OS_JUNK.test(f) || SYNC_COPY.test(f) || !f.endsWith('.json')) continue;
    out.set(`generated/engine/profiles/${f}`, readFileSync(join(LIB, 'profiles', f)));
  }
  for (const [lang, profile] of profiles) out.set(`generated/engine/profiles-external/${lang}.json`, canonicalBytes(profile));
  out.set('generated/seed.json', canonicalBytes(seed));
  const text = (p) => derived.get(p)?.toString('utf8');
  const copy = {};
  const prompts = {};
  for (const lang of lock.meta.languages) {
    copy[lang] = JSON.parse(text(`copy.${lang}.json`) ?? '{}');
    prompts[lang] = text(`system-prompt.${lang}.md`) ?? '';
  }
  out.set('generated/bundle.json', canonicalBytes({ lockHash, lock: runtimeLock(lock), copy, prompts, externalProfiles: Object.fromEntries(sortStr(profiles.keys()).map((l) => [l, profiles.get(l)])) }));
  return out;
}

export function templateFiles(templateDir = TEMPLATE_DIR) {
  const out = new Map();
  const walk = (d) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const abs = join(d, n.name);
      const rel = relative(templateDir, abs).split(sep).join('/');
      if (SKIP_DIRS.has(n.name)) continue; // also when node_modules is a link (a template copy links it)
      if (n.isDirectory()) { walk(abs); continue; }
      if (OS_JUNK.test(rel) || SYNC_COPY.test(rel) || TEMPLATE_ONLY.some((re) => re.test(rel))) continue;
      out.set(rel, readFileSync(abs));
    }
  };
  if (existsSync(templateDir)) walk(templateDir);
  return out;
}

export const RAILWAY_IGNORE = [
  '# Files `railway up` never uploads from this app (written by `cm generate`). The platform installs the dependencies',
  '# from package-lock.json and builds; local installs, builds, reports and secrets stay on this machine.',
  'node_modules',
  '.next',
  '.report',
  '.env*',
  '*.tsbuildinfo',
  '.DS_Store',
  '',
].join('\n');

// The brand theme (PLAN step 60, D-306). theme.css may only restyle the page, and everything it loads stays in this app:
// a url() names a font file copied beside it, never a remote, data: or parent path. The CSP (font-src and style-src
// 'self') is the second layer.
export const THEME_MAX_BYTES = 1024 * 1024;
const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(woff2|woff|txt)$/;
const FONT_MAGIC = { woff2: 'wOF2', woff: 'wOFF' };
// PLAN step 64, D-323: a theme restyles approved text, it never changes its letters or adds words. cssDeclarations reads
// the raw text as a small CSS tokenizer (a "/*" inside a string must not hide a rule, a comment between the name and the
// colon is white space, a string ends at a line break as in a browser) and returns only real declarations: what comes
// before a "{" is a selector or an at-rule prelude, never a declaration, so `.content:hover` and
// `@supports (text-transform: uppercase)` are not read as properties. `ctx` is the innermost prelude.
function cssDeclarations(text) {
  const decls = [];
  const preludes = [];
  const stack = [];
  let chunk = '';
  const take = (end) => {
    const c = chunk; chunk = '';
    if (end === '{') { const pre = c.trim().replace(/\s+/g, ' ').toLowerCase(); preludes.push(pre); stack.push(pre); return; }
    const i = c.indexOf(':');
    if (i > 0 && !(end === '}' && !c.trim())) {
      decls.push({ prop: c.slice(0, i).trim().toLowerCase(), value: c.slice(i + 1).replace(/!\s*important\s*$/i, '').trim(), ctx: stack[stack.length - 1] ?? '' });
    }
    if (end === '}') stack.pop();
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); chunk += ' '; i = e < 0 ? text.length : e + 1; }
    else if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== ch && text[j] !== '\n') j++;
      chunk += text.slice(i, text[j] === ch ? j + 1 : j); i = text[j] === ch ? j : j - 1;
    } else if (ch === '{' || ch === '}' || ch === ';') take(ch);
    else chunk += ch;
  }
  take(';');
  return { decls, preludes };
}
// The places a quoted string is a name or a tag, not text to draw: font names, OpenType tags and variation axes, and grid
// area names (never rendered).
const STRING_OK = new Set(['font-family', 'font', 'font-feature-settings', 'font-variation-settings', 'grid-template-areas']);
const BAD_VALUE = {
  'text-transform': [/^none$/i, 'text-transform: %v; a theme restyles the approved text and never changes its letters, so only text-transform: none is allowed'],
  // content: only none, normal or an empty string. A string adds words; attr(), counter(), counters() and a quote add
  // text no one approved; url() is already confined to fonts below.
  content: [/^(none|normal|""|'')$/i, 'content: %v; a theme never adds words, so only content: none, content: normal or an empty string is allowed'],
  quotes: [/^(none|auto)$/i, 'quotes: %v; the quote marks of <q> are drawn text, so only quotes: none or quotes: auto is allowed'],
  '-webkit-text-security': [/^none$/i, '-webkit-text-security: %v; it replaces every letter with a dot, so only none is allowed'],
  'unicode-bidi': [/^(?!.*override)/i, 'unicode-bidi: %v; an override reverses the order of the letters'],
};
function lettersRefusal(text) {
  const { decls, preludes } = cssDeclarations(text);
  if (preludes.some((p) => /^@counter-style\b/.test(p))) return 'theme.css holds an @counter-style; it draws marker text no one approved, so it is not allowed';
  for (const prop of Object.keys(BAD_VALUE)) {
    for (const d of decls) if (d.prop === prop && !BAD_VALUE[prop][0].test(d.value)) return `theme.css has ${BAD_VALUE[prop][1].replace('%v', d.value)}`;
  }
  // One rule for every other property that can draw a string (list-style, text-overflow, hyphenate-character,
  // text-emphasis, ...): a quoted string is allowed only as a font name, in font-family and font, in a --font-* custom
  // property and inside @font-face.
  for (const d of decls) {
    const fontOnly = d.prop === 'font-family' || d.prop === 'font' || /^--font-/.test(d.prop) || d.ctx === '@font-face';
    // var() carries a --font-* string into any property, so it is read only where a font name belongs (E64-10).
    if (!fontOnly && /var\(\s*--font/i.test(d.value)) return `theme.css has var(--font...) in ${d.prop}: ${d.value}; a --font-* property may hold a quoted string, so it is only read in font-family, font and another --font-* property`;
    if (!/["']/.test(d.value) || fontOnly || STRING_OK.has(d.prop) || d.prop === 'content') continue;
    return `theme.css has a quoted string in ${d.prop}: ${d.value}; a string can draw words, so a quoted string is only allowed in font-family, font, font-feature-settings, font-variation-settings, grid-template-areas, a --font-* property and @font-face`;
  }
  return null;
}

export function loadTheme(botDir) {
  const dir = join(botDir, 'theme');
  const files = new Map();
  let st;
  try { st = lstatSync(dir); } catch { return { files }; }
  const bad = (m) => ({ setup: `theme/: ${m}` });
  if (st.isSymbolicLink()) return bad('theme/ is a symbolic link; it must be a real folder');
  if (!st.isDirectory()) return bad('theme is not a folder');
  const read = (abs, rel) => {
    const s = lstatSync(abs);
    if (s.isSymbolicLink()) return bad(`${rel} is a symbolic link; theme files must be real files`);
    if (!s.isFile()) return bad(`${rel} is not a file`);
    if (s.size > THEME_MAX_BYTES) return bad(`${rel} is ${s.size} bytes, over the 1 MiB limit`);
    return { bytes: readFileSync(abs) };
  };
  for (const n of sortStr(readdirSync(dir))) {
    if (OS_JUNK.test(n)) continue;
    const abs = join(dir, n);
    if (n === 'theme.css') {
      const r = read(abs, 'theme/theme.css');
      if (r.setup) return r;
      files.set('public/theme/theme.css', r.bytes);
    } else if (n === 'fonts') {
      const s = lstatSync(abs);
      if (s.isSymbolicLink()) return bad('theme/fonts is a symbolic link; it must be a real folder');
      if (!s.isDirectory()) return bad('theme/fonts is not a folder');
      for (const f of sortStr(readdirSync(abs))) {
        if (OS_JUNK.test(f)) continue;
        const rel = `theme/fonts/${f}`;
        const m = FONT_NAME.exec(f);
        if (!m) return bad(`${rel} is not allowed: theme/fonts/ holds only .woff2, .woff and .txt (licence) files with plain names`);
        const r = read(join(abs, f), rel);
        if (r.setup) return r;
        if (FONT_MAGIC[m[1]] && r.bytes.subarray(0, 4).toString('latin1') !== FONT_MAGIC[m[1]]) return bad(`${rel} is not a ${m[1]} font (its first bytes are not ${FONT_MAGIC[m[1]]})`);
        files.set(`public/${rel}`, r.bytes);
      }
    } else {
      return bad(`theme/${n} is not allowed: a theme holds only theme.css and fonts/`);
    }
  }
  const css = files.get('public/theme/theme.css');
  if (!css) return bad('there is no theme/theme.css; add it, or remove theme/');
  const text = css.toString('utf8'); // comments are judged too: stripping them would misread a "/*" inside a string
  if (text.includes('\\')) return bad('theme.css holds a CSS escape (\\); escapes can hide a url(), so none is allowed');
  if (/@import/i.test(text)) return bad('theme.css holds an @import; a theme loads nothing but its own fonts');
  if (/image-set\(|(?<![-\w])src\(/i.test(text)) return bad('theme.css holds an image-set() or src(); a theme loads nothing but its own fonts, through url(fonts/<name>)');
  for (const u of text.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi)) {
    const ref = u[2].trim().replace(/^\.\//, '');
    const m = /^fonts\/([^/]+)$/.exec(ref);
    if (!m || !/\.(woff2|woff)$/.test(m[1]) || !files.has(`public/theme/${ref}`)) return bad(`theme.css has url(${u[2]}): a url() may only name a font file in theme/fonts/, as fonts/<name>.woff2 or fonts/<name>.woff (no http:, https:, data:, //, .. or other path)`);
  }
  if ((text.match(/url\(/gi) ?? []).length !== [...text.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi)].length) return bad('theme.css has a url( that does not close as url(fonts/<name>)');
  const letters = lettersRefusal(text); // PLAN step 64, D-323
  if (letters) return bad(letters);
  return { files };
}

export function appFiles({ lock, lockHash, derived, profiles, seed, templateDir = TEMPLATE_DIR, theme = new Map() }) {
  const files = new Map([...templateFiles(templateDir), ['.railwayignore', Buffer.from(RAILWAY_IGNORE)], ...generatedFiles({ lock, lockHash, derived, profiles, seed }), ...theme]);
  const lockfile = files.get('package-lock.json');
  const manifest = {
    generator: { name: GENERATOR.name, version: GENERATOR.version },
    lockHash,
    packageLockSha256: lockfile ? sha256(lockfile) : null,
    files: sortStr(files.keys()).map((path) => ({ path, sha256: sha256(files.get(path)) })),
    // The layout's signal to link /theme/theme.css (runtime/template/app/layout.tsx). Absent without a theme, so an app
    // without one is byte-identical to one generated before PLAN step 60.
    ...(theme.size ? { theme: true } : {}),
  };
  files.set('generated/app-manifest.json', canonicalBytes(manifest));
  return new Map(sortStr(files.keys()).map((k) => [k, files.get(k)]));
}

export function manifestHashOf(files) {
  return sha256(files.get('generated/app-manifest.json'));
}
