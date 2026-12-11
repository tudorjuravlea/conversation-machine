// negatives.test.mjs — PLAN step 20: `cm negatives` (SPEC 19, CM-META-001 and CM-META-002).
//
//   - on the engine's fixtures it exits 0: every v1 rule with a fixture, every fixture firing;
//   - CM-META-007: every G0 fixture's ERROR has a fix.text, and every fix.patch removes its finding and adds none;
//   - removing one manifest row (in a temp copy of fixtures/) makes it exit 1 and name the rule (CM-META-001);
//   - a row that names another rule than the one its fixture fires exits 1 and names the fixture (CM-META-002);
//   - an alias or later rule without a fixture is not missing; a row naming an id the registry lacks is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempCopy, removeTempDir } from '../lib/tmp.mjs';
import { coverage, checkFixes } from '../../scripts/negatives.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { finding } from '../../scripts/lib/findings.mjs';
import { RULES } from '../../scripts/lib/rules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const negatives = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'negatives', ...a], { encoding: 'utf8' });

/** Run `cm negatives` on a temp copy of fixtures/ after `edit(dir)`; the copy is removed afterwards. */
function onCopy(edit) {
  const dir = tempCopy(join(ROOT, 'fixtures'), 'cm-neg-test-');
  try {
    edit(dir);
    return negatives('--fixtures', dir);
  } finally {
    removeTempDir(dir);
  }
}
const editManifest = (dir, area, fn) => {
  const p = join(dir, area, 'manifest.json');
  const m = JSON.parse(readFileSync(p, 'utf8'));
  fn(m);
  writeFileSync(p, JSON.stringify(m, null, 2));
};

const V1 = RULES.filter((r) => r.status === 'v1').length;

test('cm negatives on the engine fixtures: every v1 rule with a fixture, all fire (exit 0)', () => {
  const r = negatives();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`RESULT: PASS — ${V1} rules, \\d+ fixtures, all fire`));
  const n = Number(/(\d+) fixtures/.exec(r.stdout)[1]);
  assert.ok(n >= V1, `${n} fixtures`);
});

// CM-META-007 (SPEC 9.3, D-055): fixes on the G0 fixtures.
const LOCKS = join(ROOT, 'fixtures', 'lock');
const lockRows = () => JSON.parse(readFileSync(join(LOCKS, 'manifest.json'), 'utf8')).fixtures;

test('CM-META-007: every G0 negative fixture\'s ERROR has a non-empty fix.text, and every fix.patch holds', () => {
  let patches = 0;
  for (const row of lockRows()) {
    const dir = join(LOCKS, row.id);
    const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
    for (const f of r.findings.filter((x) => x.level === 'ERROR')) {
      assert.ok(f.fix?.text?.trim(), `${row.id}: ${f.rule} at ${f.pointer} has no fix.text`);
      if (f.fix.patch) patches++;
    }
    assert.deepEqual(checkFixes({ dir, runG0 }), [], row.id);
  }
  assert.ok(patches >= 1, 'at least one fixture exercises a patch');
});

test('CM-META-007: a planted bad patch, a patch that adds a finding and a missing fix.text all fail', () => {
  const dir = join(LOCKS, 'CM-FLOW-006');
  const plant = (edit) => (paths) => {
    const r = runG0(paths);
    if (paths.candidate) return r;
    return { ...r, findings: r.findings.map((f) => (f.rule === 'CM-FLOW-006' ? finding({ ...f, ...edit(f) }) : f)) };
  };
  const good = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings.find((f) => f.rule === 'CM-FLOW-006');
  assert.ok(good.fix.patch, 'the CM-FLOW-006 fixture carries a mechanical patch');
  // A patch that changes something unrelated leaves the finding.
  const stays = checkFixes({ dir, runG0: plant((f) => ({ fix: { text: f.fix.text, patch: [{ op: 'replace', path: '/meta/name', value: 'Renamed' }] } })) });
  assert.match(stays.join('\n'), /CM-FLOW-006 at \S+: its fix\.patch leaves the finding/);
  // A patch that fixes it but plants another fault adds a finding.
  const adds = checkFixes({ dir, runG0: plant((f) => ({ fix: { text: f.fix.text, patch: [...f.fix.patch, { op: 'replace', path: '/flows/0/start', value: 'nope' }] } })) });
  assert.match(adds.join('\n'), /CM-FLOW-006 at \S+: its fix\.patch adds CM-LOCK-004/);
  // A patch that does not apply.
  const broken = checkFixes({ dir, runG0: plant((f) => ({ fix: { text: f.fix.text, patch: [{ op: 'remove', path: '/nope/0' }] } })) });
  assert.match(broken.join('\n'), /its fix\.patch does not apply/);
  // No fix text at all.
  const bare = checkFixes({ dir, runG0: plant(() => ({ fix: undefined })) });
  assert.match(bare.join('\n'), /CM-FLOW-006 at \S+ has no fix\.text/);
});

test('CM-META-001: removing one manifest row exits 1 and names the rule', () => {
  const r = onCopy((dir) => editManifest(dir, 'lock', (m) => { m.fixtures = m.fixtures.filter((f) => f.rule !== 'CM-FLOW-002'); }));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /\[ERROR\] CM-META-001 — CM-FLOW-002 is a v1 rule with no negative fixture/);
  assert.equal(r.stdout.match(/\[ERROR\]/g).length, 1, r.stdout);
});

test('CM-META-002: a row that names another rule than its fixture fires exits 1 and names the fixture', () => {
  const r = onCopy((dir) => editManifest(dir, 'transcript', (m) => {
    m.fixtures.push({ ...m.fixtures.find((f) => f.rule === 'CM-DISC-001'), rule: 'CM-DISC-002' });
  }));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /CM-META-002 — fixture transcript\/CM-DISC-001 fires \[CM-DISC-001\], not only CM-DISC-002/);
});

test('CM-META-002: a pinned row whose test does not name its rule exits 1', () => {
  const r = onCopy((dir) => editManifest(dir, 'verify', (m) => { m.pinned[0].test = '../harness/cli.test.mjs'; }));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /its test \.\.\/harness\/cli\.test\.mjs does not name CM-APPROVE-001/);
});

test('alias and later rules are exempt from CM-META-001; an unknown id in a row is not', () => {
  const v1 = RULES.filter((r) => r.status === 'v1').map((r) => ({ rule: r.id }));
  assert.deepEqual(coverage(v1), { missing: [], unknown: [] });
  const alias = RULES.find((r) => r.status === 'alias').id;
  const later = RULES.find((r) => r.status === 'later').id;
  assert.deepEqual(coverage([...v1, { rule: alias }, { rule: later }]), { missing: [], unknown: [] });
  const dropped = v1.slice(1);
  assert.deepEqual(coverage(dropped).missing, [v1[0].rule]);
  assert.deepEqual(coverage([...v1, { rule: 'CM-NOPE-001' }]).unknown, ['CM-NOPE-001']);
});

test('cm negatives rejects an unknown flag with exit 2', () => {
  assert.equal(negatives('--nope').status, 2);
});
