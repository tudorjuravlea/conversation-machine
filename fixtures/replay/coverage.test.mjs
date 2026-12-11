// coverage.test.mjs — the coverage floor (PLAN step 17; SPEC 17.4 CM-REPLAY-010), computed from the lock.
//   - the floor items of the makerspace are exactly its intents, end nodes, commitments, refusal codes, triggers with a
//     recogniser and languages;
//   - a suite of one trivial scenario fails CM-REPLAY-010 and lists every item it does not exercise, by id.
import { templateTest as test } from './harness.mjs'; // skipped with a clear message when the template is not installed (S-07)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { floorItems } from '../../scripts/lib/coverage.mjs';
import { ROOT, makeBot, replay, cleanup } from './harness.mjs';

const lock = parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'conversation-lock.json')));

test('the makerspace floor, item by item', () => {
  const ids = floorItems(lock).map((x) => `${x.kind} ${x.id}`);
  assert.deepEqual(ids, [
    ...lock.intents.map((i) => `intent ${i.id}`),
    'end book_induction/done', 'end book_induction/handed_off', 'end book_induction/failed',
    'end feedback/done', 'end feedback/dropped', 'end feedback/failed',
    'commitment book_induction', 'commitment send_handoff', 'commitment send_feedback',
    'refusal slot_full', 'refusal stale_readback',
    'trigger user-request', 'trigger crisis', 'trigger wellbeing', 'trigger protest', // protest since PLAN step 57 (D-128)
    'language en',
    // 1.4.0 (SPEC 17.4, PLAN step 35): anonymous feedback, every component, every link-out, every fact topic, the brief.
    'anonymous send', 'anonymous crisis',
    ...lock.components.map((c) => `component ${c.id}`),
    'navigate host_card/open_link', 'navigate evening_cover/open_link', 'navigate forum_card/join', 'navigate events_card/open_link',
    ...['hours', 'pricing', 'inductions', 'joining', 'visiting', 'contact', 'community', 'events'].map((t) => `topic ${t}`),
    'brief summary', 'brief no_summary', 'contact typed',
  ]);
});

test('one trivial scenario fails CM-REPLAY-010 and names every uncovered item', () => {
  const trivial = { scenarioVersion: '1.0.0', id: 'trivial', sim: [], language: 'en', clock: '2026-03-07T10:00:00Z', switches: { bookings_open: true }, backend: 'seed/default.json',
    exchanges: [{ user: 'Hello there.', model: [{ text: 'Hello. What would you like to know?', finish: 'stop' }] }], expect: { endState: 'free', commits: [], refusals: [], neverSent: [] } };
  const bot = makeBot({ trivial });
  const r = replay(bot);
  assert.equal(r.status, 1);
  const f = r.findings.filter((x) => x.rule === 'CM-REPLAY-010');
  assert.equal(f.length, 1, r.stdout);
  const listed = f[0].detail.replace(/^the suite does not exercise: /, '').split(', ');
  const want = floorItems(lock).map((x) => `${x.kind} ${x.id}`).filter((x) => x !== 'language en');
  assert.deepEqual(listed, want);
  assert.match(r.stdout, /"floor":"floor not met: /);
  cleanup(bot);
});
