// next-chips.test.mjs — D-328 (SPEC 6.4.13, CM-LOCK-051): an intent may name the option_chips instance the server appends after
// its answer or content turn. The clean base is fixtures/bases/features (its chips start_options, allowed in free, route to
// ask_prices, book_induction and ask_visit); the manifest rows CM-LOCK-051, -kind, -state, -options and -back
// (fixtures/lock/build.mjs) plant the same faults for cm negatives. G3 and the engine side: fixtures/ui/next-chips.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'features');
const intent = (l, id) => l.intents.find((i) => i.id === id);
const l0 = () => parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const chips = (l) => l.components.find((c) => c.id === 'start_options');

function g0(edit, base = BASE) {
  const dir = tempDir('cm-next-chips-');
  for (const d of ['sources', 'capture']) cpSync(join(base, d), join(dir, d), { recursive: true });
  const l = parseStrict(readFileSync(join(base, 'conversation-lock.json')));
  edit(l);
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings.filter((f) => f.level === 'ERROR');
}
const only = (fs, pointer) => {
  assert.deepEqual([...new Set(fs.map((f) => f.rule))], ['CM-LOCK-051'], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));
  assert.equal(fs[0].pointer, pointer);
  assert.ok(fs[0].fix?.text, 'a fix text');
};

// D-330: ask_hours is informational with no recogniser, so it owes chips only when a recogniser selects its topic hours; the
// features base has no fact_topics, so the clean cases give it one.
const hoursTopic = (l) => {
  (l.fact_topics ??= []).push({ id: 'hours', provenance: { class: 'default', decided: '2026-12-01' }, recogniser: { phrases: { en: ['opening hours', 'opening times'] },
    corpus: { must_match: { en: ['What are your opening hours?', 'Opening times, please.', 'Tell me the opening hours.'] }, must_not_match: { en: ['When is the wood workshop open?', 'How much is membership?', 'Can I talk to a person?'] } } } });
};

test('G0: next-step chips on an answer intent, and one with a content case are clean', () => {
  assert.deepEqual(g0((l) => { hoursTopic(l); for (const id of ['ask_hours', 'ask_workshop']) intent(l, id).next = 'start_options'; }).map((f) => [f.rule, f.pointer, f.detail]), []);
});

test('CM-LOCK-051 (D-330, F-132): next on an informational intent that nothing ever answers', () => {
  const at = '/intents/0/next';
  const inert = g0((l) => { intent(l, 'ask_hours').next = 'start_options'; });
  only(inert, at);
  assert.match(inert[0].detail, /nothing ever plays its answer/);
  assert.match(inert[0].fix.text, /fact_topics/);
  // Any one way to reach it makes it clean: a fact topic phrase recogniser, its own recogniser, or chips allowed in free that
  // route to it.
  const clean = (edit) => assert.deepEqual(g0((l) => { intent(l, 'ask_hours').next = 'start_options'; edit(l); }).map((f) => [f.rule, f.detail]), []);
  clean(hoursTopic);
  clean((l) => { hoursTopic(l); intent(l, 'ask_hours').recogniser = l.fact_topics.pop().recogniser; });
  clean((l) => { const c = structuredClone(chips(l)); c.id = 'hours_options'; c.options = [{ id: 'opt.hours', label_ref: 'opt.visit', routes_to: { intent: 'ask_hours' } }]; l.components.push(c); });
  // A recogniser on a topic that is not the intent's does not help.
  const other = g0((l) => { hoursTopic(l); l.fact_topics[0].id = 'pricing'; intent(l, 'ask_hours').next = 'start_options'; });
  only(other, at);
  // E73-01: a routing intent's recogniser that selects the topic does not help either: that intent routes and plays its own
  // answer, so answeredIntent never runs on the turn.
  only(g0((l) => { intent(l, 'ask_hours').next = 'start_options'; intent(l, 'ask_workshop').handler.topics.push('hours'); }), at);
});

test('CM-LOCK-051 (E73-01, E73-02): only a topic phrase recogniser or chips allowed in free make an informational intent reachable', () => {
  const at = '/intents/0/next';
  // A topic that only a tag recogniser selects: answeredIntent rule (b) reads the topic's own phrase recogniser alone.
  const tagOnly = g0((l) => { intent(l, 'ask_hours').next = 'start_options'; hoursTopic(l); const ft = l.fact_topics[0]; ft.tags = [{ id: 'opening', recogniser: ft.recogniser }]; delete ft.recogniser; });
  assert.ok(tagOnly.some((f) => f.rule === 'CM-LOCK-051' && f.pointer === at && /no fact_topics phrase recogniser selects its topics/.test(f.detail)), JSON.stringify(tagOnly.map((f) => [f.rule, f.pointer, f.detail])));
  // Chips that route to it but are allowed only at a flow node: no next-step turn in free can show them.
  const flowChips = g0((l) => { intent(l, 'ask_hours').next = 'start_options'; const c = structuredClone(chips(l)); c.id = 'hours_options'; c.allowed_states = [`${l.flows[0].id}/${l.flows[0].start}`]; c.options = [{ id: 'opt.hours', label_ref: 'opt.visit', routes_to: { intent: 'ask_hours' } }]; l.components.push(c); });
  assert.ok(flowChips.some((f) => f.rule === 'CM-LOCK-051' && f.pointer === at && /no chips allowed in free route to it/.test(f.detail)), JSON.stringify(flowChips.map((f) => [f.rule, f.pointer, f.detail])));
});

test('CM-LOCK-051 (E73-02): a deprecated intent never owes its chips, whatever reaches it', () => {
  const dep = g0((l) => { hoursTopic(l); intent(l, 'ask_hours').next = 'start_options'; intent(l, 'ask_hours').deprecated = true; });
  assert.ok(dep.some((f) => f.rule === 'CM-LOCK-051' && f.pointer === '/intents/0/next' && /is deprecated/.test(f.detail)), JSON.stringify(dep.map((f) => [f.rule, f.pointer, f.detail])));
});

test('CM-LOCK-051 (D-330): an informational intent whose own recogniser leads to no answer', () => {
  // ask_hours with its own recogniser but a content handler: rule (a) claims the turn and owes nothing, since no answer plays.
  const content = g0((l) => { hoursTopic(l); const i = intent(l, 'ask_hours'); i.next = 'start_options'; i.recogniser = l.fact_topics.pop().recogniser; i.handler = { kind: 'content', content_ref: 'book.no_slots' }; });
  assert.ok(content.some((f) => f.rule === 'CM-LOCK-051' && f.pointer === '/intents/0/next' && /its handler plays no answer/.test(f.detail)), JSON.stringify(content.map((f) => [f.rule, f.pointer, f.detail])));
});

test('G0: a lock with no `next` is judged as before (the base is clean)', () => {
  assert.deepEqual(g0(() => {}).map((f) => [f.rule, f.pointer]), []);
});

test('CM-LOCK-051: a component the lock does not declare, one that is not option_chips', () => {
  const at = '/intents/0/next';
  only(g0((l) => { intent(l, 'ask_hours').next = 'start_opts'; }), at);
  only(g0((l) => { intent(l, 'ask_hours').next = 'prices_card'; }), at);
  // A fact card has no options either, so only the message tells the kind check from the options check.
  assert.match(g0((l) => { intent(l, 'ask_hours').next = 'prices_card'; })[0].detail, /is not option_chips/);
});

test('CM-LOCK-051: chips not allowed in free, chips with no options', () => {
  const at = '/intents/0/next';
  // hoursTopic keeps ask_hours reachable (D-330), so only the check under test can fire.
  const state = g0((l) => { hoursTopic(l); intent(l, 'ask_hours').next = 'start_options'; chips(l).allowed_states = ['book_induction/name']; });
  only(state, at);
  assert.match(state[0].detail, /not allowed in state free/);
  only(g0((l) => { hoursTopic(l); intent(l, 'ask_hours').next = 'start_options'; delete chips(l).options; }), at);
});

test('CM-LOCK-051: an option that routes back to the declaring intent; an option to content, or to another intent, is fine', () => {
  const at = '/intents/0/next';
  only(g0((l) => { intent(l, 'ask_hours').next = 'start_options'; chips(l).options.find((o) => o.id === 'opt.visit').routes_to = { intent: 'ask_hours' }; }), at);
  // The same chips on an intent they do not route to: clean.
  assert.deepEqual(g0((l) => { hoursTopic(l); intent(l, 'ask_hours').next = 'start_options'; chips(l).options.find((o) => o.id === 'opt.visit').routes_to = { content_ref: 'fallback.offtopic' }; }).map((f) => f.rule), []);
});

test('CM-LOCK-051: no chips after a refusal line: a content intent that refuses, a refusal case of a switch', () => {
  // out_of_scope plays fallback.offtopic (kind refusal); the break case of ask_workshop, made a refusal, is no better.
  const at = (n) => `/intents/${n}/next`;
  const oos = g0((l) => { intent(l, 'out_of_scope').next = 'start_options'; });
  only(oos, at(l0().intents.findIndex((i) => i.id === 'out_of_scope')));
  assert.match(oos[0].detail, /is a refusal/);
  const sw = g0((l) => { intent(l, 'ask_workshop').next = 'start_options'; intent(l, 'ask_workshop').handler.switch_cases[0].content_ref = 'fallback.offtopic'; });
  only(sw, at(l0().intents.findIndex((i) => i.id === 'ask_workshop')));
  assert.match(sw[0].detail, /is a refusal/);
});

test('CM-LOCK-051: no chips on an intent whose handler never plays an answer or a content line (flow, hand-off)', () => {
  for (const id of ['book_induction', 'request_human', 'injury']) {
    const f = g0((l) => { intent(l, id).next = 'start_options'; });
    only(f, `/intents/${l0().intents.findIndex((i) => i.id === id)}/next`);
    assert.match(f[0].detail, /never plays an answer or a content line/);
  }
});

test('CM-LOCK-051: chips with a prop bound to a tool output cannot be rendered by the server', () => {
  const f = g0((l) => { intent(l, 'ask_hours').next = 'start_options'; chips(l).props.lead = { source: 'bound', bind: { tool: 'facts_lookup', pointer: '/facts' }, figure: false }; });
  assert.ok(f.some((x) => x.rule === 'CM-LOCK-051' && /bound to a tool output/.test(x.detail)), JSON.stringify(f.map((x) => [x.rule, x.detail])));
});

test('CM-LOCK-051: no chips after a crisis, wellbeing or hand-off line either (E69-15)', () => {
  for (const [id, key, kind] of [['ask_workshop', 'handoff.closed', 'handoff'], ['ask_workshop', 'crisis.injury', 'crisis']]) {
    const f = g0((l) => { const i = intent(l, id); i.next = 'start_options'; i.handler.switch_cases[0].content_ref = key; });
    only(f, `/intents/${l0().intents.findIndex((i) => i.id === id)}/next`);
    assert.match(f[0].detail, new RegExp(`a ${kind} line`));
  }
});

// D-331: an intent that another always wins. The topic-chips base: how_to_join (index 2) answers joining and pricing, ask_age
// (index 3) joining only, and every fact_topics recogniser carries its corpus.
const TOPIC = join(ROOT, 'fixtures', 'bases', 'topic-chips');
test('CM-LOCK-051 (D-331): next on an intent another intent wins on every sentence of its corpus', () => {
  const both = (l) => { for (const id of ['how_to_join', 'ask_age']) intent(l, id).next = 'start_options'; };
  const fs = g0(both, TOPIC);
  only(fs, '/intents/3/next');
  assert.match(fs[0].detail, /another intent claims the turn \(first how_to_join\)/);
  // ask_age alone declaring chips wins its own sentences; how_to_join is never shadowed by it (earlier in the lock).
  assert.deepEqual(g0((l) => { intent(l, 'ask_age').next = 'start_options'; }, TOPIC).map((f) => [f.rule, f.detail]), []);
  assert.deepEqual(g0((l) => { intent(l, 'how_to_join').next = 'start_options'; }, TOPIC).map((f) => [f.rule, f.detail]), []);
  // Other chips allowed in free with an option to ask_age reach it by a tap: clean.
  const ageChips = (l) => { const c = structuredClone(chips(l)); c.id = 'age_chips'; c.options = [{ id: 'opt.age', label_ref: 'opt.visit', routes_to: { intent: 'ask_age' } }]; l.components.push(c); };
  assert.deepEqual(g0((l) => { both(l); ageChips(l); intent(l, 'ask_hours').next = 'age_chips'; }, TOPIC).map((f) => [f.rule, f.detail]), []);
  // Its own recogniser wins its own corpus (judged on that corpus, not on its topics', which how_to_join wins): clean.
  assert.deepEqual(g0((l) => { both(l); intent(l, 'ask_age').recogniser = { phrases: { en: ['youngest'] }, corpus: { must_match: { en: ['Who is the youngest member allowed?', 'How young is the youngest member?', 'Youngest age to join?'] }, must_not_match: { en: ['When are you open?', 'How much is a day pass?', 'Can I talk to a person?'] } } }; }, TOPIC).map((f) => [f.rule, f.detail]), []);
});
