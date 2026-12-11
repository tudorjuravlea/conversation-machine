// digits.test.mjs — PLAN step 3: the pinned \p{Nd} value table (SPEC 13.4).
// The table's sha256 is recorded in CONTRACT.md; regenerating it on another Unicode version changes
// the hash and fails here, so a digit's value never silently comes from the runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { digitValue, prepare } from '../../scripts/lib/text.mjs';
import { UNICODE_VERSION } from '../../scripts/lib/pins.mjs';

const bytes = readFileSync(new URL('../../scripts/lib/profiles/digits.json', import.meta.url));
const contract = readFileSync(new URL('../../CONTRACT.md', import.meta.url), 'utf8');

test('the digit table hash equals the one in CONTRACT.md and its Unicode version is the pin', () => {
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.match(contract, new RegExp(`digits\\.json\` sha256: \`${hash}\``));
  assert.equal(JSON.parse(bytes).unicode, UNICODE_VERSION);
});

test('other-script digits map to their values', () => {
  assert.equal(digitValue(0x0660), 0);
  assert.equal(digitValue(0x0669), 9);
  assert.equal(digitValue(0x096b), 5);
  assert.equal(digitValue(0x41), -1);
  assert.equal(prepare('٤٠ and ५'), '40 and 5');
});
