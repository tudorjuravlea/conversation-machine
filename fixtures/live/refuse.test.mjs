// refuse.test.mjs — `cm live` refuses before anything runs (PLAN step 50; SPEC 31.9; D-115). Three locks: CM_LIVE=1,
// the flag --confirm-live, and CI unset; then the provider (CM_MODEL and its key). Each refusal is exit 2, names what
// is missing, and happens before the bot folder is read (the bot here does not even exist), so nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const NOBOT = join(ROOT, 'fixtures', 'live', 'no-such-bot');

/** The environment without anything that could unlock a live run. */
function cleanEnv(extra = {}) {
  const env = { ...process.env };
  for (const k of ['CI', 'CM_LIVE', 'CM_LIVE_FAKE', 'CM_MODEL', 'AI_GATEWAY_API_KEY']) delete env[k];
  return { ...env, ...extra };
}
const live = (args, env) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'live', ...args], { encoding: 'utf8', env });
const FULL = ['--bot', NOBOT, '--runs', '3', '--confirm-live'];
const KEYED = { CM_LIVE: '1', CM_MODEL: 'provider/model-x', AI_GATEWAY_API_KEY: 'k e y' };

test('exit 2 without CM_LIVE=1', () => {
  for (const v of [undefined, '0', 'yes', 'true']) {
    const env = cleanEnv(KEYED);
    if (v === undefined) delete env.CM_LIVE; else env.CM_LIVE = v;
    const s = live(FULL, env);
    assert.equal(s.status, 2, `CM_LIVE=${v}`);
    assert.match(s.stderr, /CM_LIVE=1/);
    assert.doesNotMatch(s.stderr, /no-such-bot|not generated|conversation-lock/);
  }
});

test('exit 2 with CI set, whatever else is set', () => {
  for (const ci of ['true', '1', '']) {
    const s = live(FULL, cleanEnv({ ...KEYED, CI: ci }));
    assert.equal(s.status, 2, `CI=${JSON.stringify(ci)}`);
    assert.match(s.stderr, /\bCI\b/);
  }
});

test('exit 2 without --confirm-live', () => {
  const s = live(['--bot', NOBOT, '--runs', '3'], cleanEnv(KEYED));
  assert.equal(s.status, 2);
  assert.match(s.stderr, /--confirm-live/);
});

test('exit 2 without the provider: CM_MODEL or its key missing', () => {
  const noModel = cleanEnv(KEYED);
  delete noModel.CM_MODEL;
  let s = live(FULL, noModel);
  assert.equal(s.status, 2);
  assert.match(s.stderr, /CM_MODEL/);
  const noKey = cleanEnv(KEYED);
  delete noKey.AI_GATEWAY_API_KEY;
  s = live(FULL, noKey);
  assert.equal(s.status, 2);
  assert.match(s.stderr, /AI_GATEWAY_API_KEY/);
});

test('usage errors are exit 2: --bot and a positive integer --runs are required', () => {
  for (const args of [['--runs', '3', '--confirm-live'], ['--bot', NOBOT, '--confirm-live'], ['--bot', NOBOT, '--runs', '0', '--confirm-live'], ['--bot', NOBOT, '--runs', '2.5', '--confirm-live'], ['--bot', NOBOT, '--runs', '3', '--confirm-live', '--nope']]) {
    const s = live(args, cleanEnv(KEYED));
    assert.equal(s.status, 2, args.join(' '));
  }
});

test('with every lock open, it gets as far as the bot folder (then exit 2: no such bot)', () => {
  const s = live(FULL, cleanEnv(KEYED));
  assert.equal(s.status, 2);
  assert.doesNotMatch(s.stderr, /CM_LIVE=1|--confirm-live|AI_GATEWAY_API_KEY/);
});

test('--help prints the usage and exits 0', () => {
  const s = live(['--help'], cleanEnv());
  assert.equal(s.status, 0);
  assert.match(s.stdout, /cm live --bot <dir> --runs <n>/);
});
