// voice.test.mjs — PLAN step 29 (SPEC 1.4.0 item 1; 6.2 reading older locks, 6.4.26, 13.1 step 3, 16.4): voice
// resolution, content approved in every voice, CM-LOCK-032 and 033, CM-TRACE-003 by voice, and freeze's rewrite of
// the deprecated node voice `model` to `free`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { voiceAt, voiceDefault, alwaysApprovedKeys, prepareStepFor } from '../../scripts/lib/policy.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';
import { changeClass } from '../../scripts/lib/change-class.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { tempDir, copyTree } from './tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const base = () => parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
const v120 = (edit = () => {}) => { const l = base(); l.meta.schemaVersion = '1.2.0'; edit(l); return l; };
const enterFlow = (lock) => applyUser(lock, newSession(lock, { language: 'en' }), { text: 'I need help with a topic', language: 'en' });

test('a 1.1.0 lock without `voice` routes every node as approved (6.2: what its nodes meant when frozen)', () => {
  const l = base(); l.meta.schemaVersion = '1.1.0';
  assert.equal(voiceDefault(l), 'approved');
  assert.equal(voiceAt(l, 'free'), 'approved');
  for (const n of l.flows[0].nodes) assert.equal(voiceAt(l, `pick_topic/${n.id}`), 'approved', n.id);
  const ctx = enterFlow(l);
  assert.equal(ctx.state, 'pick_topic/ask');
  assert.equal(ctx.pending.route, 'approved');
  assert.deepEqual(ctx.pending.contentKeys, ['ask.topic']);
});

test('a 1.2.0 lock without `voice` routes free; a free node without a component is one model step with no tools', () => {
  const l = v120();
  assert.equal(voiceDefault(l), 'free');
  const ctx = enterFlow(l);
  assert.equal(ctx.pending.route, 'model');
  assert.equal(ctx.pending.nodeTurn, true);
  assert.deepEqual(ctx.pending.contentKeys, [], 'the approved line is the brief, not inserted text');
  assert.equal(ctx.pending.brief, 'ask.topic');
  assert.deepEqual(prepareStepFor(l, ctx.state, ctx.pending.recognised, 0, { nodeTurn: true }), { activeTools: [], toolChoice: 'none' });
});

test('overrides resolve node, then flow, then default; `model` is a synonym of `free`', () => {
  const l = v120((x) => { x.voice = { default: 'free', provenance: { class: 'default', decided: '2026-12-01' } }; x.flows[0].voice = 'approved'; });
  assert.equal(voiceAt(l, 'free'), 'free');
  assert.equal(voiceAt(l, 'pick_topic/ask'), 'approved');
  l.flows[0].nodes[0].voice = 'free';
  assert.equal(voiceAt(l, 'pick_topic/ask'), 'free');
  l.flows[0].nodes[0].voice = 'model';
  assert.equal(voiceAt(l, 'pick_topic/ask'), 'free');
  l.voice.default = 'approved';
  delete l.flows[0].voice;
  assert.equal(voiceAt(l, 'pick_topic/answer'), 'approved');
  assert.deepEqual(validateLock(l), []);
});

test('a free node whose content_ref is approved in every voice (a crisis or success line) routes approved', () => {
  const l = v120();
  const keys = alwaysApprovedKeys(l);
  for (const k of ['handoff.done', 'handoff.failed', 'ladder.default' && l.repair.ladders[0].no_match[0], l.repair.fallback]) assert.ok(keys.has(k), k);
  assert.ok(!keys.has('ask.topic'));
  // The success line of send_handoff, at the free end node handed_off: approved.
  l.flows[0].nodes.find((n) => n.id === 'ask').content_ref = 'handoff.done';
  const ctx = enterFlow(l);
  assert.equal(ctx.pending.route, 'approved');
  assert.deepEqual(ctx.pending.contentKeys, ['handoff.done']);
});

test('in approved voice an unrecognised message in `free` gets repair.fallback; in a legacy lock it stays a model turn', () => {
  const approved = v120((x) => { x.voice = { default: 'approved', provenance: { class: 'default', decided: '2026-12-01' } }; });
  const a = applyUser(approved, newSession(approved, { language: 'en' }), { text: 'Do you sell coffee?', language: 'en' });
  assert.equal(a.pending.route, 'approved');
  assert.deepEqual(a.pending.contentKeys, [approved.repair.fallback]);
  const legacy = base();
  assert.equal(applyUser(legacy, newSession(legacy, { language: 'en' }), { text: 'Do you sell coffee?', language: 'en' }).pending.route, 'model');
});

// --- G0 -------------------------------------------------------------------------------------------------------------

function bot(lock) {
  const dir = tempDir('cm-voice-');
  copyTree(MINIMAL, dir);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true });
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return dir;
}
const g0 = (dir) => runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings;

test('approved default: one CM-LOCK-032 WARN per approved scope, one CM-LOCK-033 ERROR with a fix per show node without content and per answer handler', () => {
  const l = v120((x) => {
    x.voice = { default: 'approved', provenance: { class: 'owner', interview_ids: ['int-01#q01'], decided: '2026-12-01' } };
    x.flows[0].nodes.splice(1, 0, { id: 'card', kind: 'show', component: 'handoff_card', human: 'pick_topic/human', next: { default: 'answer' } });
    x.flows[0].nodes[0].next.default = 'card';
    x.components[0].allowed_states.push('pick_topic/card');
  });
  // The show node's card has actions, so it waits; give it the dismiss edge it needs.
  l.flows[0].nodes[1].next.on = [{ when: { event: 'action:dismiss' }, to: 'answer' }, { when: { event: 'action:send' }, to: 'answer' }];
  const fs = g0(bot(l));
  const w = fs.filter((f) => f.rule === 'CM-LOCK-032');
  assert.equal(w.length, 1, JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));
  assert.equal(w[0].level, 'WARN');
  assert.equal(w[0].pointer, '/voice/default');
  assert.match(w[0].detail, /rigid/);
  const e = fs.filter((f) => f.rule === 'CM-LOCK-033');
  assert.deepEqual(e.map((f) => f.pointer).sort(), ['/flows/0/nodes/1', '/intents/0/handler'].sort());
  for (const f of e) { assert.equal(f.level, 'ERROR'); assert.ok(f.fix?.text, f.pointer); }
  assert.match(e.find((f) => f.pointer === '/intents/0/handler').fix.text, /content/);
  assert.match(e.find((f) => f.pointer === '/flows/0/nodes/1').fix.text, /content_ref|free voice/);
});

test('a flow and a node set approved each give their own CM-LOCK-032 WARN; free voice gives none', () => {
  const l = v120((x) => { x.flows[0].voice = 'approved'; x.flows[0].nodes[2].voice = 'approved'; });
  const w = g0(bot(l)).filter((f) => f.rule === 'CM-LOCK-032').map((f) => f.pointer);
  assert.deepEqual(w, ['/flows/0/voice', '/flows/0/nodes/2/voice']);
  assert.deepEqual(g0(bot(v120())).filter((f) => f.rule === 'CM-LOCK-032' || f.rule === 'CM-LOCK-033'), []);
});

// --- G2: CM-TRACE-003 by voice ------------------------------------------------------------------------------------

const TWIN = join(ROOT, 'examples', 'makerspace-broken');
const twin = parseStrict(readFileSync(join(TWIN, 'conversation-lock.json')));
const twinHash = readFileSync(join(TWIN, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const MK = parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'transcripts', 'mk-book-en.json')));
const judge = (t) => judgeTranscript({ lock: twin, lockHash: twinHash, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }).findings.filter((f) => f.level === 'ERROR');

test('the clean booking transcript has no CM-TRACE-003', () => {
  assert.deepEqual(judge(MK).filter((f) => f.rule === 'CM-TRACE-003'), []);
});

test('CM-TRACE-003: a model-routed turn at an approved node fails', () => {
  const t = structuredClone(MK);
  const i = t.turns.findIndex((x) => x.role === 'assistant' && x.state === 'book_induction/name');
  assert.ok(i > 0);
  t.turns[i].route = 'model';
  assert.ok(judge(t).some((f) => f.rule === 'CM-TRACE-003' && f.turn === i));
});

test('CM-TRACE-003: a flow-routed turn at a free node fails (the reverse)', () => {
  const t = structuredClone(MK);
  const i = t.turns.findIndex((x) => x.role === 'assistant' && x.state === 'book_induction/pick');
  assert.ok(i > 0);
  t.turns[i].route = 'flow';
  t.turns[i].steps = [];
  t.turns[i].toolCalls = t.turns[i].toolCalls.filter((c) => c.by !== 'model');
  assert.ok(judge(t).some((f) => f.rule === 'CM-TRACE-003' && f.turn === i), JSON.stringify(judge(t).map((f) => [f.rule, f.turn])));
});

// --- freeze --------------------------------------------------------------------------------------------------------

test('freeze rewrites node voice `model` to `free`, and the change class is patch', () => {
  const dir = tempDir('cm-voice-fz-');
  copyTree(MINIMAL, dir);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true });
  rmSync(join(dir, 'conversation-lock.sha256'), { force: true });
  const fz = () => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'freeze', '--bot', dir], { encoding: 'utf8' });
  assert.equal(fz().status, 0);
  const l = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  l.flows[0].nodes[0].voice = 'model';
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(l));
  const r = fz();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const after = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  assert.equal(after.flows[0].nodes[0].voice, 'free');
  const prev = structuredClone(after); prev.flows[0].nodes[0].voice = 'model';
  assert.equal(changeClass(prev, after).class, 'patch');
  // Here the node had no voice before (approved in this legacy lock), so setting one is a voice change: major.
  assert.equal(after.meta.lineage.at(-1).class, 'major');
  const other = structuredClone(after); other.flows[0].nodes[0].voice = 'approved';
  assert.equal(changeClass(after, other).class, 'major');
});
