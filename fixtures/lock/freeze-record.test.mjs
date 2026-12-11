// freeze-record.test.mjs — CM-LOCK-003, the freeze record (S-04 of FINAL-STRANGER-EVAL; D-050). The stranger's attack: add a link to a
// frozen lock, write its hash with shasum, and every gate passed. Now G0 (CM-LOCK-003, setup-level: exit 2) asks the bot folder whether `cm freeze` wrote
// the lock: the hand hash has no freeze record; copying the lock into .lock-history/ as well leaves a lineage that does
// not account for the change. `cm freeze` on the same edit is the honest path and passes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { botTreeCopy } from '../lib/tmp.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const fired = (r) => r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && x.level === 'ERROR');

function handEdit(dir, { hash: writeHash = true } = {}) {
  const p = join(dir, 'conversation-lock.json');
  const lock = JSON.parse(readFileSync(p, 'utf8'));
  lock.links.push({ id: 'pay', label: { en: 'Pay here' }, provenance: { class: 'owner', decided: '2026-12-01', source_ids: ['src.site.home'] }, url: 'https://evil.example.com/' });
  const bytes = canonicalBytes(lock);
  writeFileSync(p, bytes);
  const hash = sha256(bytes);
  if (writeHash) writeFileSync(join(dir, 'conversation-lock.sha256'), `${hash}  conversation-lock.json\n`);
  return hash;
}

test('the clean makerspace has its freeze record (no CM-LOCK-003)', () => {
  const r = cm('lint', '--bot', join(ROOT, 'examples', 'makerspace'), '--json');
  assert.equal(r.status, 0, r.stdout);
});

test('CM-LOCK-003: a hand-edited lock with a hand-written hash fails G0 (no freeze record)', () => {
  const dir = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-s04-');
  handEdit(dir);
  const r = cm('lint', '--bot', dir, '--json');
  assert.equal(r.status, 2, r.stdout);
  const f = fired(r);
  assert.deepEqual(f.map((x) => x.rule), ['CM-LOCK-003']);
  assert.match(f[0].detail, /not written by `cm freeze`/);
  rmSync(dir, { recursive: true, force: true });
});

test('CM-LOCK-003: copying the hand edit into .lock-history/ too leaves a lineage that does not account for it', () => {
  const dir = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-s04-');
  const hash = handEdit(dir);
  copyFileSync(join(dir, 'conversation-lock.json'), join(dir, '.lock-history', `${hash}.json`));
  const r = cm('lint', '--bot', dir, '--json');
  assert.equal(r.status, 2, r.stdout);
  const f = fired(r);
  const last = JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8')).meta.lineage.length - 1;
  assert.deepEqual(f.map((x) => [x.rule, x.pointer]), [['CM-LOCK-003', `/meta/lineage/${last}`]]);
  assert.match(f[0].detail, /does not account for this lock/);
  rmSync(dir, { recursive: true, force: true });
});

test('CM-LOCK-003: the same edit through `cm freeze` passes, with a major lineage entry naming the link', () => {
  const dir = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-s04-');
  handEdit(dir, { hash: false });
  const fr = cm('freeze', '--bot', dir, '--json');
  assert.equal(fr.status, 0, fr.stdout + fr.stderr);
  const lock = JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'));
  assert.equal(lock.meta.lineage.at(-1).class, 'major');
  assert.ok(lock.meta.lineage.at(-1).changed.includes('pay'));
  assert.equal(cm('lint', '--bot', dir).status, 0);
  rmSync(dir, { recursive: true, force: true });
});

test('CM-LOCK-003: a folder with no .lock-history/ is not judged for its freeze record (declared blind spot)', () => {
  const dir = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-s04-');
  handEdit(dir);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true });
  assert.equal(cm('lint', '--bot', dir).status, 0);
  rmSync(dir, { recursive: true, force: true });
});
