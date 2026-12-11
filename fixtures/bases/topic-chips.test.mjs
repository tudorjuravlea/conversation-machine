// topic-chips.test.mjs — PLAN step 73, D-330 (SPEC 6.4.13, 14.2; CM-LOCK-051, CM-UI-025): next-step chips on an informational
// intent that the facts answer. The clean base fixtures/bases/topic-chips (topic-chips.build.mjs: the makerspace with
// ask_hours declaring start_options) passes G0, G2 and G3; its transcript shows the chips after a facts-answered turn, a tap
// that routes to an informational intent answered with that intent's topics prefetched, and an answer whose intent declares
// none. Each negative plants one fault in a copy of the clean transcript. The fixtures CM-UI-025-topic and -topic-twice
// (fixtures/ui/build.mjs) plant the same for cm negatives; fixtures/ui/next-chips.test.mjs holds the engine's rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';
import { runG0 as runG0Raw } from '../../scripts/lib/g0.mjs';
import { judgeUi as judgeUiRaw } from '../../scripts/lib/g3.mjs';
import { covered } from '../../scripts/lib/coverage.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';

const runG0 = (...a) => withoutVersionSkips(runG0Raw(...a));
const judgeUi = (...a) => withoutVersionSkips(judgeUiRaw(...a));
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'topic-chips');
const paths = { dir: B, lockPath: join(B, 'conversation-lock.json'), shaPath: join(B, 'conversation-lock.sha256') };
const transcript = () => parseStrict(readFileSync(join(B, 'transcripts', 'tc-hours-en.json')));

/** G2 and G3 errors on the transcript after `edit`, against the base lock patched by `declare`. */
function judge({ declare, edit } = {}) {
  const { lock } = runG0(paths);
  declare?.(lock);
  const t = transcript();
  t.lockHash = canonicalHash(lock);
  edit?.(t);
  const r = judgeUi({ lock, lockHash: t.lockHash, file: 'tc-hours-en.json', bytes: Buffer.from(JSON.stringify(t)) });
  return [...r.g2, ...r.g3].filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`);
}

test('the topic-chips base passes G0 with no error, and its transcript passes G2 and G3', () => {
  const r = runG0(paths);
  assert.equal(r.setup, undefined);
  assert.deepEqual(r.findings.filter((f) => f.level === 'ERROR').map((f) => `${f.rule} ${f.pointer} ${f.detail}`), []);
  assert.deepEqual(judge(), []);
});

test('the transcript shows the chips after the facts-answered turn only, and the tap prefetches the tapped intent\'s topic', () => {
  const t = transcript();
  const shown = t.turns.filter((x) => x.role === 'assistant').map((x) => [x.index, x.components.map((c) => c.component)]);
  assert.deepEqual(shown, [[0, []], [2, ['start_options']], [4, []], [6, []]]);
  assert.equal(t.turns[2].components[0].toolCallId, undefined, 'a server render: no show call');
  assert.equal(t.turns[3].kind, 'gesture');
  assert.deepEqual(t.turns[4].toolCalls[0].input.topics, ['pricing'], 'after the tap: ask_prices\' answer topic');
  const { lock } = runG0(paths);
  const r = replay(lock, t);
  assert.equal(r.turns[2].pending.next, 'start_options');
  assert.equal(r.turns[4].pending.reason, 'intent:ask_prices');
  assert.equal(r.turns[4].pending.tapped, 'ask_prices');
  assert.equal(r.turns[6].pending.next, undefined);
});

test('coverage counts the server-appended chips as exercising the component', () => {
  const { lock } = runG0(paths);
  const got = covered(lock, [{ scenario: { language: 'en' }, record: { transcript: transcript() } }]);
  assert.ok(got.has('component:start_options'));
  assert.ok(got.has('intent:ask_prices'));
});

test('CM-UI-025: the chips missing after the facts-answered turn', () => {
  assert.deepEqual(judge({ edit: (t) => { t.turns[2].components = []; } }), ['CM-UI-025@2']);
});

test('CM-UI-025: the chips twice after the facts-answered turn', () => {
  const twice = (t) => { t.turns[2].components.push({ ...structuredClone(t.turns[2].components[0]), instanceId: 'c-2-1' }); };
  assert.ok(judge({ edit: twice }).includes('CM-UI-025@2'));
});

test('chips where none are owed fail: on an answer whose intent declares none (CM-UI-002 in a model turn), and when ask_hours declares none', () => {
  const chips = (t) => structuredClone(t.turns[2].components[0]);
  assert.deepEqual(judge({ edit: (t) => { t.turns[6].components.push({ ...chips(t), instanceId: 'c-6-0' }); } }), ['CM-UI-002@6']);
  const undeclared = judge({ declare: (l) => { delete l.intents.find((i) => i.id === 'ask_hours').next; } });
  assert.ok(undeclared.includes('CM-UI-002@2') || undeclared.includes('CM-UI-025@2'), undeclared.join());
});

test('CM-TRACE-006: a tap turn whose prefetch leaves out the tapped intent\'s topics', () => {
  const carried = (t) => { t.turns[4].toolCalls[0].input.topics = ['hours']; };
  assert.ok(judge({ edit: carried }).includes('CM-TRACE-006@4'));
});
