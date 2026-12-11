// ci.test.mjs — PLAN step 24: the CI workflow keeps its promises (RELEASING.md item 9, D-047). Line-based on purpose:
// the engine carries no YAML parser.
//   - least privilege: the only permission is `contents: read`, and the checkout keeps no credentials;
//   - Linux and Node 24; every action is pinned to a full commit SHA;
//   - no secret and no ban file: the release check runs its generic sweep and must exit 6;
//   - every gate command of RELEASING.md runs, with the test glob quoted, and the twin must exit 1 with 18 errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ci = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
const lines = ci.split('\n');

test('least privilege: contents read only, no persisted credentials, no secret, no ban file', () => {
  const perms = lines.findIndex((l) => l === 'permissions:');
  assert.ok(perms >= 0, 'a top-level permissions block');
  assert.equal(lines[perms + 1], '  contents: read');
  assert.ok(!/^\s{2}\S/.test(lines[perms + 2] ?? ''), 'no second permission');
  assert.equal(ci.match(/^\s*permissions:/gm).length, 1, 'no job widens the permissions');
  assert.match(ci, /persist-credentials: false/);
  assert.doesNotMatch(ci, /secrets\./);
  assert.doesNotMatch(ci, /--ban-file/);
  assert.doesNotMatch(ci, /pull_request_target/);
});

test('Linux, Node 24, and every action pinned to a full commit SHA', () => {
  assert.match(ci, /runs-on: ubuntu-\d/);
  assert.match(ci, /node-version: 24\n/);
  const uses = lines.filter((l) => /^\s*-?\s*uses:/.test(l));
  assert.ok(uses.length >= 2);
  for (const u of uses) assert.match(u, /uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d/, u);
});

test('every gate command runs, with the test glob quoted and the expected exits', () => {
  for (const cmd of [
    'npm ci', 'node bin/cm.mjs setup-check', 'node bin/cm.mjs contract-guard', "node --test 'fixtures/**/*.test.mjs'",
    'node bin/cm.mjs negatives', 'node bin/cm.mjs mutate', 'node bin/cm.mjs generate --bot examples/makerspace',
    'node bin/cm.mjs verify --bot examples/makerspace\n', 'node bin/cm.mjs verify --bot examples/makerspace-broken',
    'node bin/cm.mjs release-check\n', 'npx vitest run',
  ]) assert.ok(ci.includes(cmd), cmd.trim());
  assert.match(ci, /if \[ "\$code" -ne 6 \]/, 'release-check must exit 6 (generic sweep clean)');
  assert.match(ci, /if \[ "\$code" -ne 1 \]/, 'the twin must exit 1');
  assert.match(ci, /RESULT: FAIL — 18 error\(s\)/);
  assert.doesNotMatch(ci, /node --test fixtures/, 'an unquoted glob is read as a directory by Node 24');
});
