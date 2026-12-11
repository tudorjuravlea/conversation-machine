// trace006.test.mjs — PLAN step 30 (SPEC 11.2, 13.1 step 4): CM-TRACE-006, the server facts result of every model
// turn, recomputed with selectFacts. The makerspace lock is below schema 1.2.0 (no prefetch), so these tests judge its
// clean transcripts against a copy raised to 1.2.0 whose routes are unchanged (default free voice, every flow
// approved, the `pick` node free as before), with a server result added to every model turn as the runtime will.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';
import { selectFacts } from '../../scripts/lib/facts.mjs';
import { replay } from '../../scripts/lib/replay.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EX = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const LOCK = (() => {
  const l = parseStrict(readFileSync(join(EX, 'conversation-lock.json')));
  l.meta.schemaVersion = '1.2.0';
  l.voice = { default: 'free', provenance: { class: 'default', decided: '2026-12-01' } };
  for (const f of l.flows) f.voice = 'approved';
  l.fact_topics = [{ id: 'hours', recogniser: { phrases: { en: ['opening hours', 'open'] },
    corpus: { must_match: { en: ['a', 'b', 'c'] }, must_not_match: { en: ['a', 'b', 'c'] } } }, provenance: { class: 'default', decided: '2026-12-01' } }];
  return l;
})();
const HASH = 'f'.repeat(64);

/** A clean transcript with the server result the runtime would record on every model turn. */
function withPrefetch(name) {
  const t = parseStrict(readFileSync(join(EX, 'transcripts', `${name}.json`)));
  t.lockHash = HASH;
  const r = replay(LOCK, t);
  let prev = [];
  let lastAssistant = -1;
  t.turns.forEach((turn, i) => {
    if (turn.role !== 'assistant') return;
    if (turn.route === 'model' && i !== 0) {
      const u = t.turns.slice(0, i).map((x) => x.role).lastIndexOf('user');
      const s = selectFacts(LOCK, { userText: u > lastAssistant ? t.turns[u].text : '', state: r.turns[i].state, previousTopics: prev, language: turn.language, date: turn.at.slice(0, 10), switches: t.session.switches });
      turn.toolCalls.unshift({ id: `srv-${i}`, tool: 'facts_lookup', by: 'server', input: { topics: s.topics, tags: s.tags, truncated: s.truncated }, status: 'output-available', output: { facts: s.facts } });
      prev = s.topics;
    }
    lastAssistant = i;
  });
  return t;
}
const judge = (t) => judgeTranscript({ lock: LOCK, lockHash: HASH, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }).findings.filter((f) => f.level === 'ERROR');
const modelTurn = (t) => t.turns.findIndex((x, i) => i > 0 && x.role === 'assistant' && x.route === 'model');
const only006 = (t, turn) => {
  const fs = judge(t);
  assert.deepEqual([...new Set(fs.map((f) => f.rule))], ['CM-TRACE-006'], JSON.stringify(fs.map((f) => [f.rule, f.turn, f.detail])));
  assert.ok(fs.some((f) => f.turn === turn));
};

for (const name of ['mk-hours-en', 'mk-book-en', 'mk-prices-en', 'mk-person-en']) {
  test(`${name} with its server results is G2- and G3-clean on a 1.2.0 lock`, () => {
    const t = withPrefetch(name);
    assert.ok(t.turns.some((x) => x.toolCalls?.some((c) => c.by === 'server')), 'a model turn carries a server result');
    assert.deepEqual(judge(t).map((f) => [f.rule, f.turn, f.detail]), []);
    const ui = judgeUi({ lock: LOCK, lockHash: HASH, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) });
    assert.deepEqual([...ui.g2, ...ui.g3].filter((f) => f.level === 'ERROR').map((f) => [f.rule, f.turn, f.detail]), []);
  });
}

test('the hours question selects the hours topic by its recogniser', () => {
  const t = withPrefetch('mk-hours-en');
  const srv = t.turns.flatMap((x) => x.toolCalls ?? []).find((c) => c.by === 'server');
  assert.ok(srv.input.topics.includes('hours'), JSON.stringify(srv.input));
  assert.ok(srv.output.facts.length > 0);
});

test('CM-TRACE-006: a model turn without its server result', () => {
  const t = withPrefetch('mk-hours-en');
  const i = modelTurn(t);
  t.turns[i].toolCalls = t.turns[i].toolCalls.filter((c) => c.by !== 'server');
  only006(t, i);
});

test('CM-TRACE-006: two server results in one turn', () => {
  const t = withPrefetch('mk-hours-en');
  const i = modelTurn(t);
  t.turns[i].toolCalls.unshift({ ...t.turns[i].toolCalls[0], id: 'srv-x' });
  only006(t, i);
});

test('CM-TRACE-006: a server result placed after a model step', () => {
  const t = withPrefetch('mk-hours-en');
  const i = t.turns.findIndex((x) => x.role === 'assistant' && x.toolCalls?.some((c) => c.by === 'model') && x.toolCalls.some((c) => c.by === 'server'));
  assert.ok(i > 0);
  const calls = t.turns[i].toolCalls;
  calls.push(calls.shift());
  only006(t, i);
});

test('CM-TRACE-006: an extra row in the server output', () => {
  const t = withPrefetch('mk-hours-en');
  const i = modelTurn(t);
  const srv = t.turns[i].toolCalls[0];
  const extra = LOCK.facts.find((f) => f.topic === 'contact' && f.statement?.en);
  srv.output.facts.push({ id: extra.id, text: extra.statement.en });
  only006(t, i);
});

test('CM-TRACE-006: a wrong topic order', () => {
  const t = withPrefetch('mk-hours-en');
  const i = modelTurn(t);
  const srv = t.turns[i].toolCalls[0];
  srv.input.topics = [...srv.input.topics, 'pricing'].reverse();
  only006(t, i);
});

test('CM-TRACE-006: a server result on a canned turn', () => {
  const t = withPrefetch('mk-book-en');
  const i = t.turns.findIndex((x, k) => k > 0 && x.role === 'assistant' && x.route !== 'model');
  t.turns[i].toolCalls.unshift({ id: 'srv-c', tool: 'facts_lookup', by: 'server', input: { topics: [], tags: [], truncated: false }, status: 'output-available', output: { facts: [] } });
  only006(t, i);
});

test('a server result licenses the figures of its rows for this turn', () => {
  const t = withPrefetch('mk-hours-en');
  const i = t.turns.findIndex((x) => x.role === 'assistant' && x.toolCalls?.some((c) => c.by === 'model' && c.tool === 'facts_lookup'));
  assert.ok(i > 0);
  // Drop the model's own lookup: the server rows still license the hours the turn states.
  t.turns[i].toolCalls = t.turns[i].toolCalls.filter((c) => !(c.by === 'model' && c.tool === 'facts_lookup'));
  t.turns[i].steps = t.turns[i].steps.slice(0, 1);
  const fs = judge(t).filter((f) => f.rule === 'CM-GROUND-001');
  assert.deepEqual(fs, []);
});

// D-330 (PLAN step 73): a chip tap has no text, so the prefetch of the turn it owes holds the tapped intent's answer topics
// (transition.mjs pending.tapped, facts.mjs selectFacts `tapped`), not the carry-over. fixtures/bases/topic-chips: turn 2
// answers hours and shows start_options; the tap on "Prices" (turn 3) routes to ask_prices, topic pricing.
test('CM-TRACE-006 (D-330): after a chip tap the server prefetch holds the tapped intent\'s topics', () => {
  const B = join(ROOT, 'fixtures', 'bases', 'topic-chips');
  const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
  const t = parseStrict(readFileSync(join(B, 'transcripts', 'tc-hours-en.json')));
  const g2 = (x) => judgeTranscript({ lock, lockHash: t.lockHash, file: 'tc-hours-en.json', bytes: Buffer.from(JSON.stringify(x)) }).findings.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`);
  assert.equal(t.turns[3].kind, 'gesture');
  assert.deepEqual(t.turns[4].toolCalls[0].input.topics, ['pricing']);
  assert.deepEqual(g2(t), []);
  const carried = structuredClone(t);
  const want = selectFacts(lock, { userText: '', state: 'free', previousTopics: ['hours'], language: 'en', date: '2026-03-07', switches: t.session.switches });
  carried.turns[4].toolCalls[0].input = { topics: want.topics, tags: want.tags, truncated: want.truncated };
  carried.turns[4].toolCalls[0].output = { facts: want.facts };
  assert.deepEqual(g2(carried), ['CM-TRACE-006@4'], 'the carry-over alone is not what the server selects after a tap');
});
