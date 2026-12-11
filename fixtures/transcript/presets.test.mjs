// presets.test.mjs — PLAN step 62 (lock schema 1.7.0, transcript 1.4.0, D-310; SPEC 6.4.28): demo time presets in the
// replay, G2 and the coverage floor, on fixtures/bases/presets and its transcript presets-en.json (clock 2026-03-07,
// season term; the preset after_signup sets 2027-01-15, season break and bookings closed; today resets).
//   - the clean transcript passes G2 and G3; the replay carries the preset's date and switches until the reset;
//   - G2 recomputes facts under the preset's date and switches (CM-TRACE-004), and the workshop answer under its switch
//     (CM-TRACE-003);
//   - a missing, stray or wrong preset event, and a confirmation without the preset's line, are CM-TRACE-002;
//   - crisis triggers win, and a preset never fires inside the anonymous feedback text;
//   - the licence view (presets.mjs startView, viewAfter) follows the events; the floor owes every preset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { judgeUi as judgeUiRaw } from '../../scripts/lib/g3.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';
import { factsLookup } from '../../scripts/lib/facts.mjs';
import { startView, viewAfter, viewDate, factDate, presetHit } from '../../scripts/lib/presets.mjs';
import { floorItems, covered } from '../../scripts/lib/coverage.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'presets');
const { lock, lockHash } = runG0({ dir: B, lockPath: join(B, 'conversation-lock.json'), shaPath: join(B, 'conversation-lock.sha256') });
const T = parseStrict(readFileSync(join(B, 'transcripts', 'presets-en.json')));
const judge = (t) => withoutVersionSkips(judgeUiRaw({ lock, lockHash, file: 'presets-en.json', bytes: Buffer.from(JSON.stringify(t)) }));
const errors = (t) => { const r = judge(t); return [...r.g2, ...r.g3].filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`); };
const edit = (fn) => { const t = structuredClone(T); fn(t); return t; };
/** Remove turn k and renumber the rest. */
const drop = (t, k) => { t.turns.splice(k, 1); t.turns.forEach((x, i) => { x.index = i; }); };

test('the presets transcript passes G2 and G3', () => {
  const r = judge(T);
  assert.equal(r.ran, true);
  assert.deepEqual([...r.g2, ...r.g3].map((f) => `${f.level} ${f.rule}@${f.turn} ${f.detail}`), []);
});

test('the replay carries the preset date and switches from the preset turn to the reset', () => {
  const r = replay(lock, T);
  assert.deepEqual(r.errors, []);
  assert.equal(r.turns[1].ctx.pending.preset, 'after_signup');
  assert.equal(r.turns[1].ctx.pending.reason, 'preset:after_signup');
  assert.deepEqual(r.turns[1].ctx.pending.contentKeys, ['preset.after_signup']);
  assert.deepEqual(r.turns[5].ctx.demo, { preset: 'after_signup', date: '2027-01-15', base: { bookings_open: true, season: 'term' } });
  assert.deepEqual(r.turns[5].ctx.switches, { bookings_open: false, season: 'break' });
  assert.equal(factDate(r.turns[5].ctx, '2026-03-07'), '2027-01-15');
  assert.deepEqual(r.turns[6].ctx.pending.contentKeys, ['workshop.closed']);
  assert.equal(r.turns[8].ctx.pending.preset, 'today');
  assert.equal(r.turns[12].ctx.demo, undefined);
  assert.deepEqual(r.turns[12].ctx.switches, { bookings_open: true, season: 'term' });
  assert.equal(factDate(r.turns[12].ctx, '2026-03-07'), '2026-03-07');
});

test('CM-TRACE-004: facts under a preset are recomputed at its date and switches, and at the clock date after the reset', () => {
  const today = factsLookup(lock, { topic: 'mentoring' }, 'en', '2026-03-07', { bookings_open: true, season: 'term' });
  const then = factsLookup(lock, { topic: 'mentoring' }, 'en', '2027-01-15', { bookings_open: false, season: 'break' });
  assert.deepEqual([today.facts.map((f) => f.id), then.facts.map((f) => f.id)], [['fact.mentor.open'], ['fact.mentor.closed']]);
  assert.deepEqual(errors(edit((t) => { t.turns[5].toolCalls[0].output = today; })), ['CM-TRACE-004@5']);
  assert.deepEqual(errors(edit((t) => { t.turns[12].toolCalls[0].output = then; })), ['CM-TRACE-004@12']);
  // The workshop lookup of the same turns follows the preset's season switch, then the deployment's again.
  const term = factsLookup(lock, { topic: 'workshop' }, 'en', '2027-01-15', { bookings_open: true, season: 'term' });
  assert.deepEqual(T.turns[5].toolCalls[1].output.facts.map((f) => f.id), ['fact.workshop.break']);
  assert.deepEqual(errors(edit((t) => { t.turns[5].toolCalls[1].output = term; })), ['CM-TRACE-004@5']);
  assert.deepEqual(errors(edit((t) => { t.turns[12].toolCalls[1].output = T.turns[5].toolCalls[1].output; })), ['CM-TRACE-004@12']);
});

test('CM-TRACE-003: the preset switch makes the workshop answer canned; the confirmation is never a model turn', () => {
  assert.deepEqual(errors(edit((t) => { Object.assign(t.turns[7], { route: 'model', steps: [{ activeTools: t.turns[5].steps[0].activeTools, toolChoice: 'auto', text_span: [0, t.turns[7].text.length] }] }); })), ['CM-TRACE-003@7']);
  assert.ok(errors(edit((t) => { Object.assign(t.turns[3], { route: 'model', contentKeys: [], text: 'Sure. Anything else?', steps: [{ activeTools: t.turns[5].steps[0].activeTools, toolChoice: 'auto', text_span: [0, 20] }] }); })).includes('CM-TRACE-003@3'));
});

test('CM-TRACE-002: a missing, stray or wrong preset event, and a confirmation without the preset line', () => {
  assert.deepEqual(errors(edit((t) => drop(t, 2))), ['CM-TRACE-002@1']);
  assert.deepEqual(errors(edit((t) => { t.turns[2].preset = 'today'; })), ['CM-TRACE-002@2']);
  assert.deepEqual(errors(edit((t) => { t.turns.splice(5, 0, { index: 0, role: 'event', at: t.turns[4].at, state: 'free', kind: 'preset', preset: 'after_signup' }); t.turns.forEach((x, i) => { x.index = i; }); })), ['CM-TRACE-002@5']);
  assert.deepEqual(errors(edit((t) => { t.turns[10].contentKeys = ['preset.after_signup']; t.turns[10].text = 'OK. From now on I answer as if the mentor sign-up had just closed.'; })), ['CM-TRACE-002@10']);
});

test('crisis triggers win over a preset; inside the feedback text a preset phrase is the feedback', () => {
  const ctx = newSession(lock, { language: 'en', switches: { bookings_open: true, season: 'term' } });
  const c = applyUser(lock, ctx, { text: 'Pretend the sign-up has closed, someone is hurt.' });
  assert.equal(c.pending.crisisTurn, true);
  assert.equal(c.pending.preset, undefined);
  assert.equal(c.demo, undefined);
  assert.deepEqual(c.switches, { bookings_open: true, season: 'term' });
  const f = applyUser(lock, ctx, { text: 'I want to give anonymous feedback.' });
  assert.match(f.state, /^feedback\//);
  const g = applyUser(lock, f, { text: 'Pretend the sign-up has closed.' });
  assert.equal(g.pending.preset, undefined);
  assert.equal(g.demo, undefined);
});

test('a preset leaves a flow; presets do not stack; the reset restores the deployment switches', () => {
  let ctx = newSession(lock, { language: 'en', switches: { bookings_open: true, season: 'term' } });
  ctx = applyUser(lock, ctx, { text: 'Can I book an induction?' });
  assert.notEqual(ctx.state, 'free');
  ctx = applyUser(lock, ctx, { text: 'Pretend the sign-up has closed.' });
  assert.equal(ctx.state, 'free');
  ctx = applyUser(lock, ctx, { text: 'Pretend the sign-up has closed.' });
  assert.deepEqual(ctx.demo.base, { bookings_open: true, season: 'term' });
  ctx = applyUser(lock, ctx, { text: 'Go back to the real date.' });
  assert.deepEqual([ctx.demo, ctx.switches], [undefined, { bookings_open: true, season: 'term' }]);
  assert.equal(presetHit(lock, 'Is mentor sign-up still open?', 'en'), null);
  assert.equal(presetHit({ ...lock, demo_presets: undefined }, 'Pretend the sign-up has closed.', 'en'), null);
});

test('the licence view follows the preset events of a transcript', () => {
  let v = startView(T.session.switches);
  const seen = [];
  for (const turn of T.turns) { v = viewAfter(lock, v, turn); seen.push([viewDate(v, turn.at), v.switches.season]); }
  assert.deepEqual(seen[5], ['2027-01-15', 'break']);
  assert.deepEqual(seen[12], ['2026-03-07', 'term']);
  assert.deepEqual(seen[0], ['2026-03-07', 'term']);
});

test('the coverage floor owes every preset; a run that fires them covers them', () => {
  const items = floorItems(lock).filter((x) => x.kind === 'preset').map((x) => x.id);
  assert.deepEqual(items, ['after_signup', 'today']);
  const got = covered(lock, [{ scenario: { language: 'en' }, record: { transcript: T, exchanges: [] } }]);
  assert.ok(got.has('preset:after_signup') && got.has('preset:today'));
  const none = covered(lock, [{ scenario: { language: 'en' }, record: { transcript: edit((t) => { t.turns = t.turns.slice(0, 1); }), exchanges: [] } }]);
  assert.ok(!none.has('preset:after_signup'));
  assert.equal(floorItems({ ...lock, demo_presets: undefined }).some((x) => x.kind === 'preset'), false);
});
