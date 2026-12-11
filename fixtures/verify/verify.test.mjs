// verify.test.mjs — PLAN step 19: `cm verify` (SPEC 9.1, 9.2, 18).
//
// Proves: the makerspace exits 0 with status concept-ready and one line per artefact; the broken twin exits 1 with
// `G2=FAIL(12) G3=--` on broken-01 and `G2=ok G3=FAIL(6)` on broken-02, listing exactly the planted faults of
// FAULTS.json; a bot with no transcripts and no scenarios exits 6 and is blocked; an approval of a hand-written
// transcript fires CM-APPROVE-001; a transcript built by another app is stale (SKIP), which never changes the exit;
// verify spawns the gates and imports none of them.
// The makerspace run needs examples/makerspace/app generated and installed (`cm generate`, then `npm ci` in app/).
// Temp copies never copy app/, so their G4 line is a SKIP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const MK = join(ROOT, 'examples', 'makerspace');
const TWIN = join(ROOT, 'examples', 'makerspace-broken');
const verify = (dir, ...extra) => spawnSync(process.execPath, [CM, 'verify', '--bot', dir, ...extra], { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 << 20 });
const report = (dir) => parseStrict(readFileSync(join(dir, '.report', 'verify.json')));

function copy(src, { drop = [] } = {}) {
  const dir = tempDir('cm-verify-');
  cpSync(src, dir, { recursive: true, filter: (p) => !/[\\/](app|\.report|node_modules)([\\/]|$)/.test(p.slice(src.length)) });
  for (const d of drop) rmSync(join(dir, d), { recursive: true, force: true });
  return dir;
}

test('makerspace: exit 0, status concept-ready, one line per artefact, the clearances owed named', { skip: !existsSync(join(MK, 'app', 'node_modules')) && 'examples/makerspace/app is not installed' }, () => {
  const r = verify(MK);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lines = r.stdout.split('\n');
  assert.ok(lines.some((l) => /^PASS\s+lock\s+G0=ok\(5 warn\)$/.test(l)), r.stdout); // the voice overrides' CM-LOCK-032 WARNs (SPEC 22.1)
  assert.ok(lines.some((l) => /^PASS\s+derived\s+G1=ok$/.test(l)), r.stdout);
  for (const t of ['mk-book-en', 'mk-hours-en', 'mk-person-en', 'mk-prices-en']) {
    assert.ok(lines.some((l) => new RegExp(`^PASS\\s+${t}\\s+G2=ok\\s+G3=ok$`).test(l)), `${t}\n${r.stdout}`);
  }
  assert.ok(lines.some((l) => /^PASS\s+replay\s+G4=ok\(60 scenarios, floor met, pack \d+\/\d+, app tests (\d+)\/\1\) G2=ok G3=ok$/.test(l)), r.stdout);
  assert.match(r.stdout, /^STATUS: concept-ready$/m);
  assert.match(r.stdout, /self-attested/);
  assert.equal(lines.filter((l) => l.startsWith('RESULT: ')).length, 1);
  assert.match(lines.filter(Boolean).at(-1), /^RESULT: PASS/);
  const rep = report(MK);
  assert.equal(rep.status, 'concept-ready');
  assert.ok(rep.clearances.some((c) => /golden/.test(c)), JSON.stringify(rep.clearances));
  assert.ok(Array.isArray(rep.manualReview) && rep.manualReview.length > 0);
  assert.ok(rep.coverage.flows.book_induction.scenarios.includes('mk-book-happy'));
  assert.deepEqual(rep.coverage.flows.book_induction.goldens, []);
  assert.ok(rep.blindSpots.length >= 12);
});

test('broken twin: exit 1, G2=FAIL(12) G3=-- on broken-01, G2=ok G3=FAIL(6) on broken-02, exactly the planted faults', () => {
  const r = verify(TWIN, '--json');
  assert.equal(r.status, 1, r.stderr);
  const records = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  const summary = records.at(-1);
  assert.equal(summary.type, 'summary');
  assert.equal(summary.status, 'blocked');
  const line = (name) => summary.artefacts.find((a) => a.name === name).line;
  assert.match(line('broken-01-booking'), /^FAIL\s+broken-01-booking\s+G2=FAIL\(12\) G3=--$/);
  assert.match(line('broken-02-ui'), /^FAIL\s+broken-02-ui\s+G2=ok\s+G3=FAIL\(6\)$/);
  const faults = parseStrict(readFileSync(join(TWIN, 'FAULTS.json'))).faults;
  const errors = records.filter((x) => x.type === 'finding' && x.level === 'ERROR');
  const got = errors.map((f) => `${f.file}|${f.rule}|${f.turn}`).sort();
  const want = faults.map((f) => `${f.file}|${f.rule}|${f.turn}`).sort();
  assert.deepEqual(got, want);
  const human = verify(TWIN);
  assert.equal(human.status, 1);
  assert.match(human.stdout, /^FAIL\s+broken-01-booking\s+G2=FAIL\(12\) G3=--$/m);
  assert.match(human.stdout, /^FAIL\s+broken-02-ui\s+G2=ok\s+G3=FAIL\(6\)$/m);
  assert.match(human.stdout, /^STATUS: blocked$/m);
});

test('a bot with no transcripts and no scenarios exits 6 and is blocked', () => {
  const dir = copy(MK, { drop: ['transcripts', 'scenarios'] });
  const r = verify(dir);
  assert.equal(r.status, 6, r.stdout + r.stderr);
  assert.match(r.stdout, /^STATUS: blocked$/m);
  assert.equal(report(dir).status, 'blocked');
});

test('approving a hand-written transcript fires CM-APPROVE-001 and exits 1', () => {
  const dir = copy(MK, { drop: ['scenarios'] });
  const file = 'transcripts/mk-book-en.json';
  const bytes = readFileSync(join(dir, file));
  writeFileSync(join(dir, 'transcripts', 'approvals.json'), JSON.stringify({ approvals: [{
    file, sha256: sha256(bytes), origin: 'hand-written', lockHash: readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64),
    touched: {}, approved_by_role: 'Membership coordinator', date: '2026-12-01',
  }] }, null, 2));
  const r = verify(dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /\[ERROR\] CM-APPROVE-001 — transcripts\/mk-book-en\.json/);
  assert.match(r.stdout, /^FAIL\s+approvals\s+CM-APPROVE-001=FAIL\(1\)$/m);
});

test('a transcript built by another app is stale (SKIP, CM-TRACE-001); SKIP never changes the exit', () => {
  const dir = copy(MK);
  const p = join(dir, 'transcripts', 'mk-hours-en.json');
  const t = parseStrict(readFileSync(p));
  t.app = { manifestHash: 'f'.repeat(64) };
  writeFileSync(p, JSON.stringify(t, null, 2));
  const r = verify(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^SKIP\s+mk-hours-en\s+G2=--\s+G3=--/m);
  assert.match(r.stdout, /\[SKIP\] CM-TRACE-001 — transcripts\/mk-hours-en\.json/);
  assert.match(r.stdout, /^PASS\s+mk-book-en\s+G2=ok\s+G3=ok$/m);
  // No app/ in the copy: G4 cannot run, which is shown and keeps the status blocked.
  assert.match(r.stdout, /^SKIP\s+replay\s+G4=--/m);
  assert.match(r.stdout, /^STATUS: blocked$/m);
});

test('a lock that fails G0 stops every later gate', () => {
  const dir = copy(MK, { drop: ['conversation-lock.sha256'] });
  const r = verify(dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /^ERROR\s+lock\s+G0=error/m);
  assert.match(r.stdout, /^--\s+derived\s+G1=--/m);
  assert.match(r.stdout, /^STATUS: blocked$/m);
});

test('usage: no --bot exits 2; verify --check is later', () => {
  assert.equal(spawnSync(process.execPath, [CM, 'verify'], { encoding: 'utf8' }).status, 2);
  const later = spawnSync(process.execPath, [CM, 'verify', '--bot', MK, '--check'], { encoding: 'utf8' });
  assert.equal(later.status, 2);
  assert.match(later.stderr, /not built in v1/);
});

test('verify spawns the gates and imports none of them', () => {
  const src = readFileSync(join(ROOT, 'scripts', 'verify.mjs'), 'utf8');
  const imports = [...src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  const allowed = new Set(['node:child_process', 'node:fs', 'node:path', 'node:url', './lib/crash.mjs', './lib/json.mjs', './lib/canonical.mjs',
    './lib/findings.mjs', './lib/report.mjs', './lib/exit.mjs', './lib/bot.mjs', './lib/approvals.mjs']);
  for (const i of imports) assert.ok(allowed.has(i), `verify.mjs imports ${i}`);
  assert.doesNotMatch(src, /import\s*\(/);
  const lib = readFileSync(join(ROOT, 'scripts', 'lib', 'approvals.mjs'), 'utf8');
  for (const m of lib.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)) assert.match(m[1], /^(node:|\.\/(findings|canonical|json)\.mjs$)/, `approvals.mjs imports ${m[1]}`);
});
