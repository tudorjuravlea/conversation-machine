// closing.test.mjs — PLAN step 48 (SPEC 31.11 K2, K3; D-109, D-127, D-128): closings and the refusal route.
//   - the transition: a `close` intent (also an informational one, the reserved dialog.close leaf) and an end node with a
//     closing give a canned turn with the closing's keys and card, state `free` after; a protest yields to every other
//     trigger on the same message; a protest alone in `free` forces the hand-off card;
//   - policy: closingStates and shapedKeys;
//   - G0 CM-FLOW-007 and G2 CM-TURN-008, CM-REPAIR-008 on the one-fault fixtures of manifest.json (judgeFixture with
//     includeLater, D-119), the clean transcripts in good/, the examples (nothing fires), and only with includeLater;
//   - make.mjs reproduces every fixture byte for byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closingLock } from './lib.mjs';
import { makeAll, G0_FAULTS, play } from './make.mjs';
import { tempDir } from '../lib/tmp.mjs';
import { newSession, applyUser, closingParts } from '../../scripts/lib/transition.mjs';
import { closingStates, shapedKeys, forcedToolFor } from '../../scripts/lib/policy.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { checkClosings } from '../../scripts/lib/g0-closings.mjs';
import { judgeFixture, readManifests } from '../../scripts/negatives.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..');
const lock = closingLock();
const user = (l, ctx, text) => applyUser(l, ctx, { text, language: 'en' });
const start = (l = lock) => newSession(l, { language: 'en' });
const firing = (fs) => fs.filter((f) => f.level !== 'SKIP');
const MINE = new Set(['CM-FLOW-007', 'CM-TURN-008', 'CM-REPAIR-008']);

// ---------------------------------------------------------------------------------------------------------------------
// The transition

test('a close intent in free plays its closing: canned, next step then closing line, no card, state free', () => {
  const c = user(lock, start(), "That's all, thanks.");
  assert.equal(c.state, 'free');
  assert.deepEqual({ route: c.pending.route, closing: c.pending.closing, keys: c.pending.contentKeys, component: c.pending.component }, { route: 'approved', closing: 'bye', keys: ['close.next', 'close.line'], component: null });
  // A new message starts again from free.
  const d = user(lock, c, 'When are you open?');
  assert.equal(d.userState, 'free');
  assert.equal(d.pending.closing, undefined);
});

test('an informational close intent (the reserved dialog.close leaf) is recognised too', () => {
  const l = structuredClone(lock);
  l.intents.find((i) => i.id === 'close_chat').kind = 'informational';
  assert.equal(user(l, start(l), 'Goodbye!').pending.closing, 'bye');
  assert.equal(user(l, start(l), 'When are you open?').pending.closing, undefined);
});

test('an end node with a closing plays it after the lines owed before it, and hands over to free on the next message', () => {
  let c = user(lock, start(), 'I need help with a topic.');
  assert.equal(c.state, 'pick_topic/ask');
  c = user(lock, c, 'tools');
  assert.equal(c.state, 'pick_topic/done');
  assert.deepEqual([c.pending.route, c.pending.closing, c.pending.contentKeys], ['approved', 'bye', ['answer.topic', 'close.next', 'close.line']]);
  assert.equal(user(lock, c, 'When are you open?').userState, 'free');
});

test('closingParts renders the link as "<label>: <url>" between the next step and the line', () => {
  const l = structuredClone(lock);
  l.links = [{ id: 'site', url: 'https://desk.example.org/', label: { en: 'Our website' }, provenance: { class: 'default', decided: '2026-12-01' } }];
  l.closings[0].link_ref = 'site';
  const p = closingParts(l, 'bye', 'en');
  assert.deepEqual([p.nextKey, p.linkText, p.lineKey, p.component], ['close.next', 'Our website: https://desk.example.org/', 'close.line', null]);
  assert.equal(closingParts(l, 'nope', 'en'), null);
});

test('D-128: a protest alone forces the hand-off card in free; with a request for a person, the request takes the handling', () => {
  const c = user(lock, user(lock, start(), 'Is there parking?'), 'This is ridiculous.');
  assert.equal(c.pending.trigger.id, 'protest');
  assert.equal(c.pending.route, 'model');
  assert.equal(forcedToolFor(lock, c.state, c.pending.recognised), 'show_handoff_card');
  const both = user(lock, start(), 'This is not fair, can I talk to a person?');
  assert.deepEqual(both.pending.recognised.filter((h) => h.kind === 'trigger').map((h) => h.id).sort(), ['protest', 'user-request']);
  assert.equal(both.pending.trigger.id, 'user-request');
  // The protest trigger listed first in the lock still yields.
  const first = structuredClone(lock);
  first.escalation.triggers.sort((a, b) => (a.kind === 'protest' ? -1 : b.kind === 'protest' ? 1 : 0));
  assert.equal(user(first, start(first), 'This is not fair, can I talk to a person?').pending.trigger.id, 'user-request');
  // At a flow node with a human route, a protest goes to the human node.
  const flow = user(lock, user(lock, start(), 'I need help with a topic.'), 'This is ridiculous.');
  assert.equal(flow.state, 'pick_topic/human');
});

test('a canned refusal in free carries no card of its own', () => {
  const c = user(lock, start(), 'Is there parking?');
  assert.deepEqual([c.pending.route, c.pending.contentKeys, c.pending.component, c.pending.trigger], ['approved', ['fallback.offtopic'], null, undefined]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Policy

test('closingStates: free for a close handler, the end node for a node', () => {
  assert.deepEqual(closingStates(lock, 'bye'), ['free', 'pick_topic/done']);
  assert.deepEqual(closingStates(lock, 'nope'), []);
});

test('shapedKeys: refusal and fallback kinds, gap, off-topic, refusal codes and repair.fallback; never a hand-off line', () => {
  const s = shapedKeys(lock);
  for (const k of ['fallback.offtopic', 'fallback.generic', 'handoff.failed']) assert.ok(s.has(k), k);
  for (const k of ['handoff.offer', 'close.line', 'answer.topic', 'crisis.line']) assert.ok(!s.has(k), k);
});

// ---------------------------------------------------------------------------------------------------------------------
// G0: CM-FLOW-007

test('CM-FLOW-007: the base is clean, and each one-fault lock fires it (v1 since PLAN step 57)', () => {
  assert.deepEqual(checkClosings(lock, {}).findings, []);
  const g0 = (dir, includeLater) => runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }, { includeLater });
  const base = firing(g0(join(HERE, 'base'), true).findings);
  assert.deepEqual(base.map((f) => `${f.rule}: ${f.detail}`), []);
  for (const id of Object.keys(G0_FAULTS)) {
    const fs = firing(g0(join(HERE, id), true).findings);
    assert.ok(fs.some((f) => f.rule === 'CM-FLOW-007'), id);
    assert.deepEqual(fs.filter((f) => f.rule !== 'CM-FLOW-007').map((f) => `${f.rule}: ${f.detail}`), [], id);
    assert.ok(fs.filter((f) => f.rule === 'CM-FLOW-007').every((f) => f.fix?.text), `${id}: every finding has a fix`);
    assert.ok(g0(join(HERE, id), false).findings.some((f) => f.rule === 'CM-FLOW-007'), `${id}: a v1 rule reports without includeLater`);
  }
});

test('CM-FLOW-007: the card must be allowed where the closing plays; the close handler must name a closing', () => {
  const l = structuredClone(lock);
  l.components.push({ ...structuredClone(l.components[0]), id: 'link_card', actions: [], allowed_states: ['free'] });
  l.closings[0].component = 'link_card';
  assert.deepEqual(checkClosings(l, {}).findings.map((f) => f.detail), ['closing bye: its card link_card is not allowed in pick_topic/done, where the closing plays']);
  l.components.at(-1).allowed_states.push('pick_topic/done');
  assert.deepEqual(checkClosings(l, {}).findings, []);
  l.intents.find((i) => i.id === 'close_chat').handler.closing = 'nope';
  l.flows[0].nodes.find((n) => n.id === 'done').closing = 'nope';
  assert.deepEqual(checkClosings(l, {}).findings.map((f) => f.pointer), ['/intents/2/handler/closing', '/flows/0/nodes/2/closing']);
});

// ---------------------------------------------------------------------------------------------------------------------
// G2: CM-TURN-008, CM-REPAIR-008

const hash = canonicalHash(lock);
const judge = (t, l = lock, h = hash, includeLater = true) => judgeTranscript({ lock: l, lockHash: h, file: 't.json', bytes: Buffer.from(JSON.stringify(t)), includeLater }).findings;

test('the clean transcripts (a close intent, an end node, a refusal then a protest, a protest with a person request, a protest in a flow) fire nothing', () => {
  for (const f of readdirSync(join(HERE, 'good'))) {
    const t = JSON.parse(readFileSync(join(HERE, 'good', f), 'utf8'));
    assert.deepEqual(firing(judge(t)).map((x) => `${x.rule}@${x.turn}: ${x.detail}`), [], f);
  }
});

test('every manifest row fires exactly its rule (judgeFixture with includeLater)', async () => {
  const rows = readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'closing');
  assert.equal(rows.length, Object.keys(G0_FAULTS).length + 4);
  for (const r of rows) {
    assert.ok(MINE.has(r.rule), r.id);
    const why = await judgeFixture(r, { includeLater: true });
    assert.equal(why, null, `${r.id}: ${why}`);
  }
});

test('CM-TURN-008: a closing turn that does not name the closing the replay requires fails', () => {
  const t = play(lock, hash, 't', ["That's all, thanks."]);
  delete t.turns[2].closing;
  assert.deepEqual(firing(judge(t)).map((f) => f.rule), ['CM-TURN-008']);
  // The same under the default (v1 only) judge: v1 since PLAN step 57.
  assert.deepEqual(firing(judge(t, lock, hash, false)).map((f) => f.rule), ['CM-TURN-008']);
});

test('CM-TURN-008: with a link, the link must stand between the next step and the closing line', () => {
  const l = structuredClone(lock);
  l.links = [{ id: 'site', url: 'https://desk.example.org/', label: { en: 'Our website' }, provenance: { class: 'default', decided: '2026-12-01' } }];
  l.closings[0].link_ref = 'site';
  const h = canonicalHash(l);
  const good = play(l, h, 't', ["That's all, thanks."]);
  assert.equal(good.turns[2].text, 'You can come back to the desk with another question at any time. Our website: https://desk.example.org/ Thank you for visiting. Goodbye.');
  // CM-GROUND-009 compares a closing turn with its composition, the rendered link included (D-171).
  assert.deepEqual(firing(judge(good, l, h)).map((f) => f.rule), []);
  const bad = structuredClone(good);
  bad.turns[2].text = 'Our website: https://desk.example.org/ You can come back to the desk with another question at any time. Thank you for visiting. Goodbye.';
  assert.deepEqual(firing(judge(bad, l, h)).map((f) => f.rule).filter((r) => r !== 'CM-GROUND-009'), ['CM-TURN-008']);
});

test('the examples and the features base: no CM-FLOW-007, CM-TURN-008 or CM-REPAIR-008 finding', () => {
  for (const bot of ['examples/makerspace', 'examples/makerspace-broken', 'fixtures/bases/features']) {
    const dir = join(ROOT, bot);
    const g0 = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }, { includeLater: true });
    assert.deepEqual(g0.findings.filter((f) => MINE.has(f.rule)), [], bot);
    const l = JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'));
    const h = readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
    let tdir;
    try { tdir = readdirSync(join(dir, 'transcripts')).filter((f) => f.endsWith('.json')); } catch { continue; }
    for (const f of tdir) {
      const fs = judgeTranscript({ lock: l, lockHash: h, file: f, bytes: readFileSync(join(dir, 'transcripts', f)), includeLater: true }).findings;
      assert.deepEqual(fs.filter((x) => MINE.has(x.rule)).map((x) => `${x.rule}@${x.turn}`), [], `${bot}/${f}`);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The fixtures are current

test('make.mjs reproduces every fixture file byte for byte', () => {
  const tmp = tempDir('cm-closing-');
  makeAll(tmp);
  const files = (d) => readdirSync(d, { recursive: true }).filter((f) => statSync(join(d, f)).isFile()).map((f) => relative(d, join(d, f))).sort();
  const want = files(tmp);
  const have = files(HERE).filter((f) => /^(CM-|base|good|manifest\.json)/.test(f));
  assert.deepEqual(have, want);
  for (const f of want) assert.ok(readFileSync(join(HERE, f)).equals(readFileSync(join(tmp, f))), f);
});
