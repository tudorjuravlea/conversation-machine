// Tests for scripts/release-check.mjs (SPEC 19.1, PLAN step 21).
// Every banned term here is synthetic and built at run time. Every test tree and ban file lives in a temp folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../lib/tmp.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../scripts/release-check.mjs');
const TERM_A = ['zzqx', 'marker'].join('-'); // synthetic private term
const TERM_B = ['qvw', 'plinth'].join('-');
const THIRD_PARTY = ['tam', 'bo'].join(''); // a third-party project name, assembled
const HOME_PATH = ['', 'Users', 'someone', 'work'].join('/');
const PRIV = ['priv', 'ate/'].join(''); // the private folder prefix, assembled so this file passes its own sweep
const TOKEN = ['gh', 'p_'].join('') + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6';

const made = [];
function tmp(prefix) {
  const d = realpathSync(tempDir(`rc-${prefix}-`));
  made.push(d);
  return d;
}
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

/** A clean git tree. `files` maps path to content; `track` lists paths to `git add` (default: all). */
function makeTree(files = {}, { track } = {}) {
  const root = tmp('tree');
  execFileSync('git', ['init', '-q'], { cwd: root });
  const base = { 'README.md': '# Clean\n\nNothing to see.\n', '.gitignore': 'node_modules/\nprivate/\nignored/\n', ...files };
  for (const [rel, body] of Object.entries(base)) {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  const toAdd = track ?? Object.keys(base);
  if (toAdd.length) execFileSync('git', ['add', '-f', '--', ...toAdd], { cwd: root });
  return root;
}

function banFile(lines) {
  const d = tmp('ban');
  const f = path.join(d, 'banned-terms.txt');
  writeFileSync(f, lines.join('\n') + '\n');
  return f;
}

function run(root, args = []) {
  const r = spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr, stdout: r.stdout, stderr: r.stderr };
}

/** The run must have reached the checker, never leaked a term, and (unless usage error) ended in one RESULT line. */
function check(r, { result = true } = {}) {
  assert.ok(!r.out.includes('Cannot find module'), `script missing or broken: ${r.out.slice(0, 200)}`);
  for (const t of [TERM_A, TERM_B]) assert.ok(!r.out.toLowerCase().includes(t), 'a banned term was printed');
  if (result) assert.equal(r.out.split('\n').filter((l) => l.startsWith('RESULT:')).length, 1, `one RESULT line expected:\n${r.out}`);
  return r;
}

test('clean tree with a ban file outside the tree exits 0', () => {
  const root = makeTree();
  const r = check(run(root, ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^RESULT: PASS/m);
});

test('a banned term in docs/SPEC.md fails and shows the ban-file line number, never the term', () => {
  const root = makeTree({ 'docs/SPEC.md': `line one\nline two mentions ${TERM_B} here\n` });
  const r = check(run(root, ['--ban-file', banFile(['# comment', TERM_A, '', TERM_B])]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /docs\/SPEC\.md:2/);
  assert.match(r.out, /ban-file line 4/);
  assert.match(r.out, /^RESULT: FAIL/m);
});

test('matching folds case and diacritics, and a short term matches whole words only', () => {
  const root = makeTree({
    'docs/a.md': 'The CAFÉ-ZQ is open\n',
    'docs/b.md': 'recital and rbx2 are fine\n',
    'docs/c.md': 'the word xq9 stands alone\n',
  });
  const r = check(run(root, ['--ban-file', banFile(['cafe-zq', 'xq9'])]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /docs\/a\.md:1/);
  assert.match(r.out, /docs\/c\.md:1/);
  assert.doesNotMatch(r.out, /docs\/b\.md/);
  assert.doesNotMatch(r.out.toLowerCase(), /cafe-zq|xq9/);
});

test('a banned term in a file name fails and the path is redacted', () => {
  const root = makeTree({ [`docs/${TERM_A}-notes.md`]: 'harmless\n' });
  const r = check(run(root, ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /ban-file line 1/);
  assert.match(r.out, /path redacted/);
});

test('a ban file inside the tree exits 2, gitignored or not, and also through ..', () => {
  const root = makeTree();
  mkdirSync(path.join(root, 'ignored'));
  const inside = path.join(root, 'ignored', 'terms.txt');
  writeFileSync(inside, `${TERM_A}\n`);
  let r = check(run(root, ['--ban-file', inside]), { result: false });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /inside the repository/);
  r = check(run(root, ['--ban-file', path.join(root, 'docs', '..', 'ignored', 'terms.txt')]), { result: false });
  assert.equal(r.code, 2, r.out);
});

test('a ban file reached through a symlink into the tree exits 2', () => {
  const root = makeTree();
  mkdirSync(path.join(root, 'ignored'));
  writeFileSync(path.join(root, 'ignored', 'terms.txt'), `${TERM_A}\n`);
  const link = path.join(tmp('link'), 'link.txt');
  symlinkSync(path.join(root, 'ignored', 'terms.txt'), link);
  const r = check(run(root, ['--ban-file', link]), { result: false });
  assert.equal(r.code, 2, r.out);
});

test('no --ban-file: clean tree exits 6, a generic finding still exits 1', () => {
  let r = check(run(makeTree()));
  assert.equal(r.code, 6, r.out);
  assert.match(r.out, /private-term sweep did not run/);
  r = check(run(makeTree({ 'docs/x.md': `token ${TOKEN}\n` })));
  assert.equal(r.code, 1, r.out);
});

test('missing, empty, or termless ban file exits 2; so do unknown flags and an unknown root', () => {
  const root = makeTree();
  assert.equal(check(run(root, ['--ban-file', '/nonexistent-dir/none.txt']), { result: false }).code, 2);
  assert.equal(check(run(root, ['--ban-file', banFile(['# only a comment', ''])]), { result: false }).code, 2);
  assert.equal(check(run(root, ['--bogus']), { result: false }).code, 2);
  assert.equal(check(run('/nonexistent-dir/root', ['--ban-file', banFile([TERM_A])]), { result: false }).code, 2);
});

test('a tracked file named banned-terms.txt, or with ban and list in its name, fails', () => {
  let r = check(run(makeTree({ 'banned-terms.txt': 'x\n' }), ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /ban list/i);
  r = check(run(makeTree({ 'docs/Ban-List.md': 'x\n' }), ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /ban list/i);
});

test('a third-party project name fails in scripts/ and passes in the allowed files', () => {
  const ban = banFile([TERM_A]);
  let r = check(run(makeTree({ 'scripts/x.mjs': `// adapted from ${THIRD_PARTY}\n` }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /scripts\/x\.mjs:1/);
  const allowed = {
    'docs/CREDITS.md': `${THIRD_PARTY}\n`,
    'docs/research/n.md': `${THIRD_PARTY}\n`,
    'docs/GENUI-SYNTHESIS.md': `${THIRD_PARTY}\n`,
    NOTICE: `${THIRD_PARTY}\n`,
  };
  r = check(run(makeTree(allowed), ['--ban-file', ban]));
  assert.equal(r.code, 0, r.out);
});

test('the third-party name matches whole words only', () => {
  const r = check(run(makeTree({ 'docs/a.md': `${THIRD_PARTY}s and un${THIRD_PARTY}\n` }), ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 0, r.out);
});

test('a tracked or untracked-not-ignored private/ file fails; an ignored one is not scanned', () => {
  const ban = banFile([TERM_A]);
  let r = check(run(makeTree({ [`${PRIV}x.md`]: 'hi\n' }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /priv.{3}\/x\.md/);
  r = check(run(makeTree({ [`${PRIV}x.md`]: `${TERM_A}\n` }, { track: ['README.md', '.gitignore'] }), ['--ban-file', ban]));
  assert.equal(r.code, 0, r.out); // untracked and ignored by .gitignore
  r = check(run(makeTree({ [`${PRIV}x.md`]: 'hi\n', '.gitignore': 'node_modules/\n' }, { track: ['README.md', '.gitignore'] }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out); // untracked, not ignored
});

test('a text mention of a private/ path fails; .gitignore may list it', () => {
  const r = check(run(makeTree({ 'docs/p.md': `see ${PRIV}ledger/notes for more\n` }), ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /docs\/p\.md:1/);
});

test('a tracked .env fails; .env.example is allowed', () => {
  const ban = banFile([TERM_A]);
  let r = check(run(makeTree({ '.env': 'A=1\n' }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /\.env/);
  r = check(run(makeTree({ '.env.local': 'A=1\n' }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  r = check(run(makeTree({ '.env.example': 'A=\n' }), ['--ban-file', ban]));
  assert.equal(r.code, 0, r.out);
});

test('credential shapes fail without echoing the secret', () => {
  const lines = [
    `token ${TOKEN}`,
    `key ${['s', 'k-'].join('')}${'a1B2c3D4e5F6g7H8i9J0'}`,
    `${['AK', 'IA'].join('')}ABCDEFGHIJKLMNOP`,
    `-----BEGIN ${['RSA', 'PRIVATE', 'KEY'].join(' ')}-----`,
  ];
  const r = check(run(makeTree({ 'docs/s.md': lines.join('\n') + '\n' }), ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  for (const n of [1, 2, 3, 4]) assert.match(r.out, new RegExp(`docs/s\\.md:${n}\\b`));
  assert.ok(!r.out.includes('A1b2C3d4E5f6'), 'secret echoed');
});

test('absolute home paths fail on mac, linux and windows shapes', () => {
  const lines = [`cd ${HOME_PATH}`, `cd ${['', 'home', 'dev'].join('/')}`, `cd ${['C:', 'Users', 'dev'].join('\\')}`];
  const r = check(run(makeTree({ 'docs/h.md': lines.join('\n') + '\n' }), ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  for (const n of [1, 2, 3]) assert.match(r.out, new RegExp(`docs/h\\.md:${n}\\b`));
  assert.ok(!r.out.includes('someone'), 'path echoed');
});

test('file types outside the allowlist fail; symlinks fail; oversize files fail', () => {
  const ban = banFile([TERM_A]);
  let r = check(run(makeTree({ 'docs/notes.txt': 'x\n', 'bin/tool.exe': 'x\n' }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /docs\/notes\.txt/);
  assert.match(r.out, /bin\/tool\.exe/);

  const root = makeTree();
  symlinkSync('README.md', path.join(root, 'link.md'));
  execFileSync('git', ['add', 'link.md'], { cwd: root });
  r = check(run(root, ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /symlink/i);

  r = check(run(makeTree({ 'docs/big.json': ' '.repeat(1024 * 1024 + 10) }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /size/i);
});

// D-089 (owner, 2026-12-01): no budget on the whole release tree; the 1 MiB per-file limit stays.
test('the release tree has no total size budget, only the per-file limit', () => {
  const ban = banFile([TERM_A]);
  const files = (n) => Object.fromEntries(Array.from({ length: n }, (_, k) => [`docs/part${k}.json`, ' '.repeat(512 * 1024)]));
  const r = check(run(makeTree(files(20)), ['--ban-file', ban]));
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /budget/);
});

test('a .png is allowed only with the PNG signature', () => {
  const ban = banFile([TERM_A]);
  const good = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)]);
  let r = check(run(makeTree({ 'docs/a.png': good }), ['--ban-file', ban]));
  assert.equal(r.code, 0, r.out);
  r = check(run(makeTree({ 'docs/b.png': 'not a png' }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
});

test('ignored files are never scanned; untracked-not-ignored files are', () => {
  const ban = banFile([TERM_A]);
  let r = check(run(makeTree({ 'ignored/x.md': `${TERM_A}\n` }, { track: ['README.md', '.gitignore'] }), ['--ban-file', ban]));
  assert.equal(r.code, 0, r.out);
  r = check(run(makeTree({ 'docs/new.md': `${TERM_A}\n` }, { track: ['README.md', '.gitignore'] }), ['--ban-file', ban]));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /docs\/new\.md:1/);
});

test('--json prints NDJSON findings then one summary, with no term', () => {
  const root = makeTree({ 'docs/SPEC.md': `x ${TERM_A}\n` });
  const r = check(run(root, ['--json', '--ban-file', banFile([TERM_A])]), { result: false });
  assert.equal(r.code, 1, r.out);
  const recs = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  const last = recs.at(-1);
  assert.equal(last.type, 'summary');
  assert.equal(last.result, 'FAIL');
  assert.equal(last.errors, 1);
  assert.equal(recs.filter((x) => x.type === 'finding').length, 1);
  assert.equal(recs[0].file, 'docs/SPEC.md');
  assert.equal(recs[0].line, 1);
  assert.equal(recs[0].banFileLine, 1);
});

test('control characters in file content cannot forge a RESULT line', () => {
  const root = makeTree({ [`docs/a\nRESULT: PASS.md`]: `${TERM_A}\n` });
  const r = check(run(root, ['--ban-file', banFile([TERM_A])]));
  assert.equal(r.code, 1, r.out);
  assert.doesNotMatch(r.out, /^RESULT: PASS/m);
});

// M1-EVAL E1-08 and E1-09, and the findings' kinds (E1-07: the exit code alone did not pin them).
const kinds = (r) => r.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding').map((x) => x.kind);

test('the SPEC-required types pass: any .sha256, and .txt under a sources/ folder; .txt elsewhere fails', () => {
  const root = makeTree({ 'bot/conversation-lock.sha256': `${'a'.repeat(64)}  conversation-lock.json\n`, 'bot/sources/flyer/flyer.txt': 'Open evening on Thursday.\n' });
  check(run(root, ['--ban-file', banFile([TERM_A])]));
  assert.equal(run(root, ['--ban-file', banFile([TERM_A])]).code, 0);
  const bad = makeTree({ 'notes/todo.txt': 'tidy up\n' });
  const r = check(run(bad, ['--ban-file', banFile([TERM_A]), '--json']), { result: false });
  assert.equal(r.code, 1);
  assert.deepEqual(kinds(r), ['file type']);
});

test('SPEC 19.1 exception: docs/SPEC.md may name the private folder inside section 19.1 only', () => {
  const spec = (where) => `# Spec\n\n## 19. Meta\n\n### 19.1 Release check\n\n${where === 'in' ? `The sweep matches ${PRIV}notes paths.\n` : ''}\n### 19.2 Other\n\n${where === 'out' ? `See ${PRIV}notes here.\n` : ''}`;
  assert.equal(check(run(makeTree({ 'docs/SPEC.md': spec('in') }), ['--ban-file', banFile([TERM_A])])).code, 0);
  const r = check(run(makeTree({ 'docs/SPEC.md': spec('out') }), ['--ban-file', banFile([TERM_A]), '--json']), { result: false });
  assert.equal(r.code, 1);
  assert.deepEqual(kinds(r), ['private path']);
  const other = check(run(makeTree({ 'docs/PLAN.md': spec('in') }), ['--ban-file', banFile([TERM_A]), '--json']), { result: false });
  assert.deepEqual(kinds(other), ['private path']);
});

for (const [label, ch] of [['a zero-width space', '​'], ['a soft hyphen', '­'], ['a zero-width joiner', '‍']]) {
  test(`a term split by ${label} is still found`, () => {
    const r = check(run(makeTree({ 'docs/x.md': `See ${TERM_A.slice(0, 3)}${ch}${TERM_A.slice(3)} here.\n` }), ['--ban-file', banFile([TERM_A]), '--json']), { result: false });
    assert.equal(r.code, 1);
    assert.deepEqual(kinds(r), ['private term']);
  });
}

test('a text-type file holding a NUL byte is reported, and its text is still swept', () => {
  const r = check(run(makeTree({ 'docs/x.md': `\u0000binary? no: ${TERM_A}\n` }), ['--ban-file', banFile([TERM_A]), '--json']), { result: false });
  assert.equal(r.code, 1);
  assert.deepEqual(kinds(r).sort(), ['NUL byte', 'private term']);
});

test('a tracked .env is reported as an env file, not only as a file type (rc-env-off)', () => {
  const r = check(run(makeTree({ '.env': 'X=1\n' }), ['--ban-file', banFile([TERM_A]), '--json']), { result: false });
  assert.ok(kinds(r).includes('env file'), kinds(r).join(','));
});

test('a short term matches whole words only, by kind (rc-short-boundary-off)', () => {
  const short = ['q', 'zx'].join('');
  const ok = check(run(makeTree({ 'docs/x.md': `The ${short}y and ${short}ing words.\n` }), ['--ban-file', banFile([short]), '--json']), { result: false });
  assert.equal(ok.code, 0, ok.stdout);
  const hit = check(run(makeTree({ 'docs/x.md': `The ${short} word.\n` }), ['--ban-file', banFile([short]), '--json']), { result: false });
  assert.deepEqual(kinds(hit), ['private term']);
});

test('the repository itself passes with a synthetic ban file outside it (PLAN step 21 check, E1-08)', () => {
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const r = run(repo, ['--ban-file', banFile([TERM_A, TERM_B])]);
  assert.equal(r.code, 0, r.stdout);
});
