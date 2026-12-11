// theme.test.mjs — the brand theme hook of `cm generate` (PLAN step 60, D-306; docs/components/theme.md).
//   - a bot's theme/theme.css and theme/fonts/*.{woff2,woff,txt} are copied to app/public/theme/, listed in the app
//     manifest with `theme: true`, and judged by CM-DERIVE-004 like every other generated file;
//   - without theme/ the app tree and manifest are exactly what appFiles gives with no theme (no public/, no `theme`);
//   - a theme restyles approved text but never changes its letters or adds words (PLAN step 64, D-323): a text-transform
//     other than none and a content other than none, normal or an empty string are refused;
//   - every refusal (other file, file over 1 MiB, symlink, a font without its magic bytes, @import, image-set(), a CSS
//     escape, a url() that is not fonts/<a copied font>) is a setup error, and `cm generate` exits 2 with the reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, symlinkSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { deriveFiles } from '../../scripts/lib/derive/index.mjs';
import { loadTheme, appFiles, THEME_MAX_BYTES } from '../../scripts/lib/generate.mjs';
import { botCopy } from './bot-copy.mjs';
import { tempDir, removeTempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });

const WOFF2 = Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(60, 1)]);
const WOFF = Buffer.concat([Buffer.from('wOFF'), Buffer.alloc(60, 2)]);
const LICENCE = 'SIL Open Font License, Version 1.1 (placeholder licence text for a test font)\n';
const CSS = [
  '/* A test theme. */',
  "@font-face { font-family: 'Test Sans'; src: url(fonts/test-sans.woff2) format('woff2'), url('./fonts/test-sans.woff') format('woff'); }",
  ":root { --accent: #7a2e8a; --font-body: 'Test Sans', system-ui, sans-serif; --radius: 4px; }",
  '',
].join('\n');

/** Write a theme into `dir/theme/` from { relPath: bytes|string }. */
function writeTheme(dir, files) {
  for (const [rel, bytes] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, 'theme', rel)), { recursive: true });
    writeFileSync(join(dir, 'theme', rel), bytes);
  }
  return dir;
}
const good = () => ({ 'theme.css': CSS, 'fonts/test-sans.woff2': WOFF2, 'fonts/test-sans.woff': WOFF, 'fonts/OFL.txt': LICENCE });
const refused = (files, re, setup) => {
  const d = tempDir('cm-theme-');
  try {
    writeTheme(d, files);
    setup?.(d);
    const r = loadTheme(d);
    assert.ok(r.setup, `expected a refusal, got ${r.files && [...r.files.keys()]}`);
    assert.match(r.setup, re);
  } finally { removeTempDir(d); }
};

test('no theme/ folder: an empty theme, and appFiles is unchanged (no public/, no manifest `theme`)', () => {
  const d = tempDir('cm-theme-');
  assert.equal(loadTheme(d).files.size, 0);
  removeTempDir(d);
  const dir = join(ROOT, 'examples', 'makerspace');
  const bytes = readFileSync(join(dir, 'conversation-lock.json'));
  const lock = parseStrict(bytes);
  const lockHash = sha256(bytes);
  const derived = deriveFiles(lock, lockHash);
  const seed = parseStrict(readFileSync(join(dir, 'scenarios', 'seed', 'default.json')));
  // A small fixed template, so the comparison never races with edits to runtime/template/ while the suite runs.
  const templateDir = tempDir('cm-theme-tpl-');
  writeFileSync(join(templateDir, 'package.json'), '{"name":"t"}\n');
  writeFileSync(join(templateDir, 'package-lock.json'), '{}\n');
  const before = appFiles({ lock, lockHash, derived, profiles: new Map(), seed, templateDir });
  const none = appFiles({ lock, lockHash, derived, profiles: new Map(), seed, templateDir, theme: loadTheme(dir).files });
  removeTempDir(templateDir);
  assert.deepEqual([...none.keys()], [...before.keys()]);
  for (const [p, b] of before) assert.ok(none.get(p).equals(b), p);
  assert.ok(![...before.keys()].some((p) => p.startsWith('public/')));
  assert.equal('theme' in JSON.parse(before.get('generated/app-manifest.json').toString('utf8')), false);
});

test('a good theme: theme.css, fonts and licence text are read under public/theme/', () => {
  const d = writeTheme(tempDir('cm-theme-'), { ...good(), 'fonts/.DS_Store': 'junk', '.DS_Store': 'junk' });
  const r = loadTheme(d);
  assert.equal(r.setup, undefined, r.setup);
  assert.deepEqual([...r.files.keys()], ['public/theme/fonts/OFL.txt', 'public/theme/fonts/test-sans.woff', 'public/theme/fonts/test-sans.woff2', 'public/theme/theme.css']);
  assert.ok(r.files.get('public/theme/fonts/test-sans.woff2').equals(WOFF2));
  removeTempDir(d);
});

test('cm generate copies the theme into app/public/theme/, lists it in the manifest, and derive --check is clean', () => {
  const bot = writeTheme(botCopy(), good());
  const r = cm('generate', '--bot', bot);
  assert.equal(r.status, 0, r.stderr);
  const app = join(bot, 'app');
  for (const [rel, b] of Object.entries(good())) assert.ok(readFileSync(join(app, 'public', 'theme', rel)).equals(Buffer.from(b)), rel);
  assert.deepEqual(readdirSync(join(app, 'public')), ['theme']);
  const manifest = JSON.parse(readFileSync(join(app, 'generated', 'app-manifest.json'), 'utf8'));
  assert.equal(manifest.theme, true);
  for (const rel of Object.keys(good())) {
    const row = manifest.files.find((f) => f.path === `public/theme/${rel}`);
    assert.ok(row, rel);
    assert.equal(row.sha256, sha256(Buffer.from(good()[rel])));
  }
  const clean = cm('derive', '--bot', bot, '--check', '--json');
  const rules = (out) => out.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && x.level !== 'SKIP').map((f) => `${f.rule} ${f.file}`);
  assert.deepEqual(rules(clean.stdout), [], clean.stdout);
  // CM-DERIVE-004 judges the theme files: an edited copy in app/ is drift, and so is a changed theme/ not regenerated.
  writeFileSync(join(app, 'public', 'theme', 'theme.css'), `${CSS}body { color: red; }\n`);
  assert.deepEqual(rules(cm('derive', '--bot', bot, '--check', '--json').stdout), ['CM-DERIVE-004 app/public/theme/theme.css']);
  assert.equal(cm('generate', '--bot', bot).status, 0);
  writeFileSync(join(bot, 'theme', 'fonts', 'OFL.txt'), `${LICENCE}changed\n`);
  const drift = rules(cm('derive', '--bot', bot, '--check', '--json').stdout);
  assert.ok(drift.includes('CM-DERIVE-004 app/public/theme/fonts/OFL.txt'), drift.join('\n'));
  assert.ok(drift.includes('CM-DERIVE-004 app/generated/app-manifest.json'), drift.join('\n'));
  // Removing the theme and generating again removes public/ and the manifest flag.
  rmSync(join(bot, 'theme'), { recursive: true, force: true });
  assert.equal(cm('generate', '--bot', bot).status, 0);
  assert.ok(!existsSync(join(app, 'public')));
  assert.equal('theme' in JSON.parse(readFileSync(join(app, 'generated', 'app-manifest.json'), 'utf8')), false);
});

test('cm generate refuses a bad theme with exit 2 and writes nothing', () => {
  const bot = writeTheme(botCopy(), { ...good(), 'logo.png': 'x' });
  const r = cm('generate', '--bot', bot);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /theme\/logo\.png is not allowed/);
  assert.ok(!existsSync(join(bot, 'app')));
});

test('refused: any other file type, in theme/ or theme/fonts/, or another folder', () => {
  refused({ ...good(), 'logo.svg': '<svg/>' }, /theme\/logo\.svg is not allowed/);
  refused({ ...good(), 'fonts/test.ttf': 'x' }, /theme\/fonts\/test\.ttf is not allowed/);
  refused({ ...good(), 'fonts/test.WOFF2': WOFF2 }, /is not allowed/);
  refused({ ...good(), 'fonts/nested/a.woff2': WOFF2 }, /theme\/fonts\/nested is not allowed/);
  refused({ ...good(), 'images/a.txt': 'x' }, /theme\/images is not allowed/);
  refused({ 'fonts/test-sans.woff2': WOFF2 }, /there is no theme\/theme\.css/);
});

test('refused: a file over 1 MiB (theme.css, a font or a licence text)', () => {
  refused({ ...good(), 'fonts/big.woff2': Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(THEME_MAX_BYTES)]) }, /theme\/fonts\/big\.woff2 is \d+ bytes, over the 1 MiB limit/);
  refused({ ...good(), 'fonts/LICENCE.txt': Buffer.alloc(THEME_MAX_BYTES + 1, 0x61) }, /LICENCE\.txt is \d+ bytes, over the 1 MiB limit/);
  refused({ ...good(), 'theme.css': `${CSS}${'/* pad */'.repeat(THEME_MAX_BYTES / 8)}` }, /theme\/theme\.css is \d+ bytes, over the 1 MiB limit/);
  // exactly 1 MiB is allowed
  const d = writeTheme(tempDir('cm-theme-'), { ...good(), 'fonts/OFL.txt': Buffer.alloc(THEME_MAX_BYTES, 0x61) });
  assert.equal(loadTheme(d).setup, undefined);
  removeTempDir(d);
});

test('refused: a symbolic link (a font, a licence, theme.css, fonts/ or theme/ itself)', () => {
  const outside = tempDir('cm-theme-out-');
  writeFileSync(join(outside, 'f.woff2'), WOFF2);
  writeFileSync(join(outside, 'theme.css'), CSS);
  mkdirSync(join(outside, 'fonts'));
  const { 'fonts/test-sans.woff2': _w, ...rest } = good();
  refused(rest, /theme\/fonts\/test-sans\.woff2 is a symbolic link/, (d) => symlinkSync(join(outside, 'f.woff2'), join(d, 'theme', 'fonts', 'test-sans.woff2')));
  const { 'fonts/OFL.txt': _l, ...noLicence } = good();
  refused(noLicence, /theme\/fonts\/OFL\.txt is a symbolic link/, (d) => symlinkSync(join(outside, 'theme.css'), join(d, 'theme', 'fonts', 'OFL.txt')));
  refused({ 'fonts/test-sans.woff2': WOFF2 }, /theme\/theme\.css is a symbolic link/, (d) => symlinkSync(join(outside, 'theme.css'), join(d, 'theme', 'theme.css')));
  refused({ 'theme.css': ':root { --accent: #000; }\n' }, /theme\/fonts is a symbolic link/, (d) => symlinkSync(join(outside, 'fonts'), join(d, 'theme', 'fonts')));
  const d = tempDir('cm-theme-');
  symlinkSync(outside, join(d, 'theme'));
  assert.match(loadTheme(d).setup, /theme\/ is a symbolic link/);
  removeTempDir(d);
  removeTempDir(outside);
});

test('refused: a font file whose first bytes are not its format', () => {
  refused({ ...good(), 'fonts/test-sans.woff2': WOFF }, /test-sans\.woff2 is not a woff2 font/);
  refused({ ...good(), 'fonts/test-sans.woff': 'plain text' }, /test-sans\.woff is not a woff font/);
});

test('refused: a url() that is not fonts/<a copied font>, an @import, image-set(), src() or a CSS escape', () => {
  const css = (extra) => ({ ...good(), 'theme.css': `${CSS}${extra}\n` });
  for (const u of ['https://fonts.example.org/a.woff2', 'http://example.org/a.woff2', '//example.org/a.woff2', 'data:font/woff2;base64,AAAA',
    '../secret.woff2', 'fonts/../theme.css', '/theme/fonts/test-sans.woff2', 'fonts/missing.woff2', 'fonts/OFL.txt', 'bg.png', '"https://example.org/x.png"', "'data:image/png;base64,AA'"]) {
    refused(css(`body { background: url(${u}); }`), /a url\(\) may only name a font file in theme\/fonts\//);
  }
  refused(css('body { background: URL(https://example.org/x.png); }'), /a url\(\) may only name a font file/);
  refused(css('body { background: url( "unclosed ; }'), /a url\( that does not close/);
  refused(css('/* url(https://example.org/x.png) */'), /a url\(\) may only name a font file/);
  refused(css("@import 'other.css';"), /holds an @import/);
  refused(css('@IMPORT url(fonts/test-sans.woff2);'), /holds an @import/);
  refused(css('body { background: image-set("https://example.org/x.png" 1x); }'), /image-set\(\) or src\(\)/);
  refused(css('body { background: -webkit-image-set("x.png" 1x); }'), /image-set\(\) or src\(\)/);
  refused(css('@font-face { font-family: X; src: src("https://example.org/a.woff2"); }'), /image-set\(\) or src\(\)/);
  refused(css('body { background: \\75 rl(https://example.org/x.png); }'), /CSS escape/);
});

test('refused: a text-transform other than none, in any case, spacing or comment (the letters stay as approved)', () => {
  const css = (extra) => ({ ...good(), 'theme.css': `${CSS}${extra}\n` });
  for (const v of ['uppercase', 'lowercase', 'capitalize', 'full-width', 'UPPERCASE', 'inherit', 'initial', 'uppercase !important', 'var(--t)', '/* none */ uppercase', 'none uppercase']) {
    refused(css(`.timeline-date { text-transform: ${v}; }`), /text-transform/);
  }
  refused(css('.a{TEXT-TRANSFORM:uppercase}'), /text-transform/);
  refused(css('.a{\n  text-transform\n  :\n  uppercase\n}'), /text-transform/);
  refused(css('.a{text-transform/**/:/**/uppercase}'), /text-transform/);
  refused(css('.a{content:"/*"} .b{text-transform:uppercase} .c{content:"*/"}'), /text-transform/);
  refused(css('.a{color:red;text-transform:capitalize;}'), /text-transform/);
  // none passes, so does a custom property or a longer property that only contains the words
  for (const ok of ['text-transform: none', 'text-transform:NONE', 'text-transform: none !important', 'text-transform: /* x */ none', '--text-transform: uppercase', 'x-text-transform: uppercase']) {
    const d = writeTheme(tempDir('cm-theme-'), css(`.a { ${ok}; }`));
    assert.equal(loadTheme(d).setup, undefined, ok);
    removeTempDir(d);
  }
});

test('refused: a content that adds text (a string, attr(), counter(), a quote); content none, normal and "" pass', () => {
  const css = (extra) => ({ ...good(), 'theme.css': `${CSS}${extra}\n` });
  for (const v of ['"New"', "'New'", '"New" !important', 'attr(data-x)', 'attr(aria-label)', 'counter(item)', 'counters(item, ".")', 'open-quote', '"" "New"', '""attr(x)', '"a;b"', 'url(fonts/test-sans.woff2)', 'inherit', '/* "" */ "New"']) {
    refused(css(`.a::before { content: ${v}; }`), /content:/);
  }
  refused(css('.a::before{CONTENT:"New"}'), /content:/);
  refused(css('.a::before{content\n:\n"New"}'), /content:/);
  refused(css('.a::before{content/**/:/**/"New"}'), /content:/);
  for (const ok of ['content: ""', "content: ''", 'content: none', 'content: normal', 'content: "" !important', 'content: /* x */ ""', 'content:NONE', '--content: none', 'x-content: none']) {
    const d = writeTheme(tempDir('cm-theme-'), css(`.a::before { ${ok}; }`));
    assert.equal(loadTheme(d).setup, undefined, ok);
    removeTempDir(d);
  }
});

test('E64-05: a property name inside a selector or an @supports condition is not a declaration', () => {
  for (const css of ['.content:hover{color:red}', '#content::before{content:""}', '.text-transform:focus{color:red}', '@supports (text-transform: uppercase){.a{color:red}}',
    '@media print{content:hover{color:red}}', 'a{color:red}\ncontent:hover{color:red}', '@supports (content: "") { .a { color: red } }']) {
    const d = writeTheme(tempDir('cm-theme-'), { ...good(), 'theme.css': `${CSS}${css}\n` });
    assert.equal(loadTheme(d).setup, undefined, css);
    removeTempDir(d);
  }
  // but a real declaration after a selector with the same words is still judged, and so is one after a bad string
  refused({ ...good(), 'theme.css': `${CSS}.content:hover{text-transform:uppercase}\n` }, /text-transform/);
  refused({ ...good(), 'theme.css': `${CSS}.a{color:red;text-transform:uppercase}\n` }, /text-transform/);
  refused({ ...good(), 'theme.css': `${CSS}.a{x:"a\n;text-transform:uppercase}\n` }, /text-transform/);
  refused({ ...good(), 'theme.css': `${CSS}.a{x:"a\n;content:\"New\"}\n` }, /content:/);
});

test('E64-01/02: a quoted string draws words only where it is a font name; other text-drawing properties are refused', () => {
  const css = (extra) => ({ ...good(), 'theme.css': `${CSS}${extra}\n` });
  for (const r of ['q{quotes:"APPROVED: " ""}', 'q{quotes:inherit}', 'ul{list-style:"Free! " inside}', 'ul{list-style-type:"Free! "}', 'p{text-overflow:"Free!"}',
    'p{hyphens:auto;hyphenate-character:"FREE"}', 'p{text-emphasis:"NO"}', 'p{text-emphasis-style:\'NO\'}', 'p{--note:"hi"}', 'p{-webkit-text-security:disc}',
    'p{direction:rtl;unicode-bidi:bidi-override}', 'p{unicode-bidi:isolate-override}', '@counter-style x{system:cyclic;symbols:"a";suffix:" "}']) {
    refused(css(r), /quotes:|quoted string|-webkit-text-security|unicode-bidi|@counter-style/);
  }
  refused(css('q{quotes:inherit}'), /theme\.css has quotes: inherit/);
  refused(css('@counter-style x{system:cyclic;symbols:a b;suffix:none}'), /holds an @counter-style/);
  for (const ok of ['q{quotes:none}', 'q{quotes:auto}', 'p{-webkit-text-security:none}', 'p{unicode-bidi:isolate}', 'p{unicode-bidi:embed}', "p{font-family:'Test Sans',serif}", "p{font:1rem 'Test Sans'}",
    "p{--font-heading:'Test Sans',serif}", '@font-face{font-family:"X";src:url(fonts/test-sans.woff2) format("woff2");unicode-range:U+0000-00FF}']) {
    const d = writeTheme(tempDir('cm-theme-'), css(ok));
    assert.equal(loadTheme(d).setup, undefined, ok);
    removeTempDir(d);
  }
});

test('E64-10/11/12: a --font-* string cannot be read by another property; --font- is the exact prefix; tags and area names pass', () => {
  const css = (extra) => ({ ...good(), 'theme.css': `${CSS}${extra}\n` });
  for (const prop of ['list-style', 'list-style-type', 'text-overflow', 'hyphenate-character', 'text-emphasis', 'text-emphasis-style', 'color']) {
    refused(css(`:root{--font-x:"Free! "} .brief{${prop}:var(--font-x)}`), /var\(--font\.\.\.\) in /);
  }
  refused(css(':root{--fontish:"Free"} .brief{list-style:var(--fontish)}'), /quoted string in --fontish|var\(--font\.\.\.\)/);
  refused(css(':root{--fontish:"x"}'), /quoted string in --fontish/);
  refused(css('@property --x{syntax:"<string>";inherits:false}'), /quoted string in syntax/);
  for (const ok of [":root{--font-x:'Test Sans',serif} body{font-family:var(--font-x)}", ':root{--font-x:"Test Sans";--font-y:var(--font-x)} p{font:1rem var(--font-y)}',
    'p{font-feature-settings:"liga" 0}', 'p{font-variation-settings:"wght" 500}', 'main{display:grid;grid-template-areas:"a b" "c d"}', 'ul{list-style-type:upper-roman}', 'ul{list-style:none}']) {
    const d = writeTheme(tempDir('cm-theme-'), css(ok));
    assert.equal(loadTheme(d).setup, undefined, ok);
    removeTempDir(d);
  }
});

test('cm generate refuses a theme that changes letters or adds words with exit 2, naming the property', () => {
  for (const [rule, re] of [['.a{text-transform:uppercase}', /text-transform/], ['.a::after{content:"New"}', /content:/]]) {
    const bot = writeTheme(botCopy(), { ...good(), 'theme.css': `${CSS}${rule}\n` });
    const r = cm('generate', '--bot', bot);
    assert.equal(r.status, 2);
    assert.match(r.stderr, re);
    assert.ok(!existsSync(join(bot, 'app')));
  }
});
