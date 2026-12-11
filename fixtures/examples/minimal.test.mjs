// minimal.test.mjs — examples/minimal (S-08 of FINAL-STRANGER-EVAL): the smallest lock that passes G0, so a newcomer has
// a lock to read and freeze that is not the practice bot. Pins the commands of examples/minimal/README.md: lint and
// derive --check pass; with its hash and freeze record removed, `cm freeze` builds it again and lint passes; nothing in
// it carries the practice bot's wording.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { botTreeCopy } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIN = join(ROOT, 'examples', 'minimal');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });

test('examples/minimal: lint and derive --check pass', () => {
  assert.equal(cm('lint', '--bot', MIN).status, 0);
  const d = cm('derive', '--bot', MIN, '--check');
  assert.equal(d.status, 0, d.stdout);
});

test('examples/minimal: freeze builds it from the draft (no hash, no history), and lint passes', () => {
  const dir = botTreeCopy(MIN, 'cm-min-');
  rmSync(join(dir, 'conversation-lock.sha256'));
  rmSync(join(dir, '.lock-history'), { recursive: true });
  const f = cm('freeze', '--bot', dir);
  assert.equal(f.status, 0, f.stdout + f.stderr);
  assert.equal(cm('lint', '--bot', dir).status, 0);
  rmSync(dir, { recursive: true, force: true });
});

test('examples/minimal carries none of the practice bot\'s wording', () => {
  const lock = readFileSync(join(MIN, 'conversation-lock.json'), 'utf8');
  assert.doesNotMatch(lock, /makerspace|induction|membership|day pass/i);
});
