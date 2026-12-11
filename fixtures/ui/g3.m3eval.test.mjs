// g3.m3eval.test.mjs — M3-EVAL E3-05: the fallback SPEC 16.4 prescribes (a model ignored the forced show tool, so the
// node's or trigger's approved line is streamed with its component rendered by the server) passes G3. The fixture is
// the pack transcript `ignored-forced` as the runtime wrote it. A component with no show call that is not that
// fallback still fails CM-UI-002.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const fallback = () => parseStrict(readFileSync(join(ROOT, 'fixtures', 'ui', 'fallback', 'ignored-forced.json')));
const run = (t) => judgeUi({ lock, lockHash, file: 'x.json', bytes: Buffer.from(JSON.stringify(t)) });
const errors = (r) => [...r.g2, ...r.g3].filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`);

test('E3-05: the forced-tool fallback (approved line, server-rendered component) passes G2 and G3', () => {
  const r = run(fallback());
  assert.deepEqual(errors(r), [], [...r.g2, ...r.g3].map((f) => f.detail).join('\n'));
});

test('E3-05: a server-rendered component in a model turn without the approved line behind it is still CM-UI-002', () => {
  const t = fallback();
  const turn = t.turns.at(-1);
  turn.contentKeys = [];
  turn.text = 'Here is a card.';
  assert.ok(errors(run(t)).includes(`CM-UI-002@${turn.index}`));
});

test('E3-05: the fallback component must be the one the turn forced', () => {
  const t = fallback();
  const turn = t.turns.at(-1);
  turn.components[0].component = 'start_options'; // allowed in free, but not the component step 0 forced
  assert.ok(errors(run(t)).includes(`CM-UI-002@${turn.index}`));
});
