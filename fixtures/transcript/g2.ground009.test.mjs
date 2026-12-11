// g2.ground009.test.mjs — CM-GROUND-009 on a model turn (PLAN step 20).
//
// The step 20 mutation `ground009-off` (fixtures/transcript/g2.mutations.mjs) survived the G2 suite: every
// CM-GROUND-009 fixture was a canned or flow turn, which the second branch (text equals its keys' texts) also catches.
// A model turn may add words around approved content, so only the first branch sees a model turn that names a content
// key whose text it does not contain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeTranscript as judgeTranscriptRaw } from '../../scripts/lib/g2.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeTranscript = (...a) => withoutVersionSkips(judgeTranscriptRaw(...a)); // PLAN step 57: version SKIPs are no firing

const MK = join(dirname(fileURLToPath(import.meta.url)), '..', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(MK, 'conversation-lock.json')));
const lockHash = readFileSync(join(MK, 'conversation-lock.sha256'), 'utf8').slice(0, 64);

test('a model turn that names a content key it does not contain fires CM-GROUND-009 only, at its contentKeys', () => {
  const t = parseStrict(readFileSync(join(MK, 'transcripts', 'mk-hours-en.json')));
  assert.equal(t.turns[4].route, 'model');
  t.turns[4].contentKeys = ['opener.scope'];
  const r = judgeTranscript({ lock, lockHash, file: 'transcripts/x.json', bytes: Buffer.from(JSON.stringify(t)) });
  assert.deepEqual(r.findings.map((f) => `${f.rule}@${f.turn} ${f.pointer}`), ['CM-GROUND-009@4 /turns/4/contentKeys']);
});
