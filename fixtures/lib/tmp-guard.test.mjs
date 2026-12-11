// tmp-guard.test.mjs — no test leaves a temp folder behind (docs/FAILURES.md F-025: ~12,000 leaked copies filled the
// disk). Three checks: no file under fixtures/ makes a temp folder without fixtures/lib/tmp.mjs; a representative subset
// of the suite, run with its own TMPDIR, leaves that folder empty; a process that throws still removes its folders.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HELPER = join(ROOT, 'fixtures', 'lib', 'tmp.mjs');
// A child `node --test` under a running test sees NODE_TEST_CONTEXT and reports to its parent instead of running.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_TEST_CONTEXT'));
// Owned by the step-20 meta-gate work and checked there; listed so this guard does not block it.
const NOT_HERE = new Set(['fixtures/meta', 'fixtures/blindspots']);

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const rel = relative(ROOT, p);
    if (n === 'node_modules' || NOT_HERE.has(rel)) continue;
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(mjs|js|ts)$/.test(n)) out.push(p);
  }
  return out;
}

test('no file under fixtures/ calls mkdtempSync except fixtures/lib/tmp.mjs', () => {
  const bad = walk(join(ROOT, 'fixtures')).filter((p) => p !== HELPER && p !== fileURLToPath(import.meta.url) && /\bmkdtemp(Sync)?\(/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(bad.map((p) => relative(ROOT, p)), []);
});

/** Run `args` with TMPDIR pointing at a fresh folder; return what is left in it. */
function leftovers(args) {
  const box = mkdtempSync(join(tmpdir(), 'guard-'));
  try {
    const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', env: { ...ENV, TMPDIR: `${box}/`, TMP: box, TEMP: box } });
    return { status: r.status, out: r.stdout + r.stderr, left: readdirSync(box) };
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
}

test('a representative subset of the engine suite leaves no temp folder behind', () => {
  const files = ['fixtures/freeze/freeze.test.mjs', 'fixtures/derive/g1.m2eval.test.mjs', 'fixtures/lib/r3fold.test.mjs',
    'fixtures/transcript/g2.eval.test.mjs', 'fixtures/capture/capture.test.mjs'];
  const r = leftovers(['--test', ...files]);
  assert.equal(r.status, 0, r.out.slice(-2000));
  assert.deepEqual(r.left, []);
});

test('a process that throws after making temp folders still removes them', () => {
  const code = `import { tempDir, tempCopy } from ${JSON.stringify(HELPER)};
    tempDir('cm-a-'); tempCopy(${JSON.stringify(join(ROOT, 'fixtures', 'lock', 'minimal'))}, 'cm-b-');
    throw new Error('boom');`;
  const r = leftovers(['--input-type=module', '-e', code]);
  assert.notEqual(r.status, 0);
  assert.deepEqual(r.left, []);
});

test('withTempDir removes its folder when the callback throws, sync and async', async () => {
  const { withTempDir } = await import('./tmp.mjs');
  let seen;
  assert.throws(() => withTempDir('cm-w-', (d) => { seen = d; throw new Error('x'); }));
  assert.throws(() => statSync(seen));
  await assert.rejects(withTempDir('cm-w-', async (d) => { seen = d; throw new Error('y'); }));
  assert.throws(() => statSync(seen));
});

// CI-001: the first Linux CI run failed five derive tests that passed on a developer's Mac. The cause was not the
// platform: the tests copied examples/makerspace with whatever app/ the checkout held. A developer's tree had a
// generated app/ (no finding); CI's fresh checkout had none (a CM-DERIVE-004 SKIP the tests did not expect). A bot copy
// for a judging test must not depend on the checkout, so botTreeCopy drops app/ and .report/ whatever is there.
test('CI-001: botTreeCopy never carries a checkout\'s app/ or .report/', async () => {
  const { botTreeCopy, tempDir: td } = await import('./tmp.mjs');
  const { mkdirSync, writeFileSync, existsSync } = await import('node:fs');
  const src = td('cm-ci001-');
  for (const d of ['app/lib', '.report', 'derived', 'scenarios/app']) mkdirSync(join(src, d), { recursive: true });
  for (const f of ['app/lib/x.ts', '.report/g1.ndjson', 'derived/MANIFEST.json', 'scenarios/app/keep.json']) writeFileSync(join(src, f), 'x');
  const c = botTreeCopy(src);
  assert.equal(existsSync(join(c, 'app')), false);
  assert.equal(existsSync(join(c, '.report')), false);
  assert.equal(existsSync(join(c, 'derived', 'MANIFEST.json')), true);
  assert.equal(existsSync(join(c, 'scenarios', 'app', 'keep.json')), true);
});

test('CI-001: no test copies a whole bot folder from examples/ for derive --check without botTreeCopy', () => {
  const offenders = walk(join(ROOT, 'fixtures', 'derive')).filter((p) => p.endsWith('.test.mjs'))
    .filter((p) => /copyTree\([^)]*examples|copyTree\(MK\b/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(offenders.map((p) => relative(ROOT, p)), []);
});
