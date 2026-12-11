// select-facts.test.mjs — PLAN step 30 (SPEC 1.4.0 item 2; 11.2 `selectFacts`): the server's fact selection at the
// start of a model turn. Pure; shared by the runtime and G2 (CM-TRACE-006). A table of cases, each with its expected
// { topics, tags, truncated, facts } (fact ids only, in order).
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectFacts, serverRows } from '../../scripts/lib/facts.mjs';

const P = { class: 'default', decided: '2026-12-01' };
const rec = (match, notMatch = ['The weather is nice.', 'I like turtles.', 'Hello there.'], negations) => ({
  phrases: { en: match }, ...(negations ? { negations: { en: negations } } : {}),
  corpus: { must_match: { en: match.map((m) => `Tell me about ${m}.`) }, must_not_match: { en: notMatch } },
});
const fact = (id, topic, text, extra = {}) => ({ id, topic, status: 'known', statement: { en: text }, provenance: P, ...extra });

const LOCK = {
  meta: { languages: ['en'], defaultLanguage: 'en', schemaVersion: '1.2.0' },
  style: { per_language: { en: { folds: [] } } },
  switches: [{ id: 'phase', type: 'enum', values: ['open', 'closed'], default: 'open' }],
  approved_content: [{ key: 'gap.parking', kind: 'answer', text: { en: 'Ask at the desk about parking.' } }],
  facts: [
    fact('f.hours.week', 'hours', 'Open on weekdays.'),
    fact('f.hours.weekend', 'hours', 'Open on weekends.', { tags: ['weekend'] }),
    fact('f.price.full', 'pricing', 'Full price.'),
    fact('f.price.student', 'pricing', 'Student price.', { tags: ['student'] }),
    fact('f.price.old', 'pricing', 'Old price.', { valid_to: '2026-01-01' }),
    fact('f.price.secret', 'pricing', 'Cost price.', { visibility: 'internal' }),
    fact('f.ind.length', 'inductions', 'An induction is short.'),
    fact('f.ind.size', 'inductions', 'Groups are small.', { tags: ['size'] }),
    fact('f.enrol.open', 'enrolment', 'Enrolment is open.', { when: { switch: 'phase', equals: 'open' }, variant_group: 'g' }),
    fact('f.enrol.closed', 'enrolment', 'Enrolment is closed.', { when: { switch: 'phase', equals: 'closed' }, variant_group: 'g' }),
    { id: 'f.parking', topic: 'parking', status: 'gap', gap_handling: { action: 'say', content_ref: 'gap.parking' }, provenance: P },
    ...Array.from({ length: 10 }, (_, k) => fact(`f.many.${k}`, 'many', `Item ${k}.`)),
  ],
  intents: [
    { id: 'ask_prices', kind: 'informational', handler: { kind: 'answer', topics: ['pricing'] }, recogniser: rec(['how much', 'price']) },
    { id: 'ask_join', kind: 'informational', handler: { kind: 'answer', topics: ['enrolment', 'pricing'] }, recogniser: rec(['join']) },
    { id: 'book', kind: 'transactional', handler: { kind: 'flow', flow: 'book' }, recogniser: rec(['book']) },
  ],
  fact_topics: [
    { id: 'hours', recogniser: rec(['opening hours', 'when are you open'], undefined, ['not asking']), tags: [{ id: 'weekend', recogniser: rec(['weekend', 'saturday']) }], provenance: P },
    { id: 'pricing', tags: [{ id: 'student', recogniser: rec(['student']) }], provenance: P },
    { id: 'parking', recogniser: rec(['parking']), provenance: P },
    { id: 'many', recogniser: rec(['everything']), provenance: P },
  ],
  flows: [{ id: 'book', start: 'pick', nodes: [
    { id: 'pick', kind: 'ask', facts: { topics: ['inductions'], tags: ['size'] } },
    { id: 'name', kind: 'ask', facts: { topics: ['inductions'] } },
    { id: 'end', kind: 'end' },
  ] }],
};
const base = { state: 'free', previousTopics: [], language: 'en', date: '2026-12-01', switches: {} };
const sel = (over, lock = LOCK) => {
  const r = selectFacts(lock, { ...base, ...over });
  return { topics: r.topics, tags: r.tags, truncated: r.truncated, facts: r.facts.map((f) => f.id) };
};
const lockWith = (edit) => { const l = structuredClone(LOCK); edit(l); return l; };

const CASES = [
  ['an answer intent gives its topics, rows in lock order, internal and expired facts left out',
    { userText: 'How much is it?' }, { topics: ['pricing'], tags: [], truncated: false, facts: ['f.price.full', 'f.price.student'] }],
  ['an answer intent with two topics keeps the handler order',
    { userText: 'Can I join?' }, { topics: ['enrolment', 'pricing'], tags: [], truncated: false, facts: ['f.enrol.open', 'f.price.full', 'f.price.student'] }],
  ['a topic recogniser selects its topic',
    { userText: 'What are your opening hours?' }, { topics: ['hours'], tags: [], truncated: false, facts: ['f.hours.week', 'f.hours.weekend'] }],
  ['a tag narrows its topic to the facts that carry it',
    { userText: 'What are your opening hours at the weekend?' }, { topics: ['hours'], tags: ['weekend'], truncated: false, facts: ['f.hours.weekend'] }],
  ['a tag alone selects its topic (a follow-up "and for students?")',
    { userText: 'And for a student?' }, { topics: ['pricing'], tags: ['student'], truncated: false, facts: ['f.price.student'] }],
  ['an intent topic and a tag on it: the tag narrows the intent topic too',
    { userText: 'How much for a student?' }, { topics: ['pricing'], tags: ['student'], truncated: false, facts: ['f.price.student'] }],
  ['node facts are prefetched at their node, with their tags',
    { userText: 'Tuesday please', state: 'book/pick' }, { topics: ['inductions'], tags: ['size'], truncated: false, facts: ['f.ind.size'] }],
  ['node facts without tags give the whole topic',
    { userText: 'Sam', state: 'book/name' }, { topics: ['inductions'], tags: [], truncated: false, facts: ['f.ind.length', 'f.ind.size'] }],
  ['a recognised topic comes before node facts',
    { userText: 'What are your opening hours?', state: 'book/name' }, { topics: ['hours', 'inductions'], tags: [], truncated: false, facts: ['f.hours.week', 'f.hours.weekend', 'f.ind.length', 'f.ind.size'] }],
  ['carry-over: an empty selection reuses the previous result\'s topics',
    { userText: 'Tell me more.', previousTopics: ['hours'] }, { topics: ['hours'], tags: [], truncated: false, facts: ['f.hours.week', 'f.hours.weekend'] }],
  ['carry-over takes only the previous result\'s topics, never older ones',
    { userText: 'Tell me more.', previousTopics: ['pricing'] }, { topics: ['pricing'], tags: [], truncated: false, facts: ['f.price.full', 'f.price.student'] }],
  ['carry-over is not used when something was selected',
    { userText: 'Can I park? parking', previousTopics: ['hours'] }, { topics: ['parking'], tags: [], truncated: false, facts: ['f.parking'] }],
  ['carry-over off: an empty selection stays empty',
    { userText: 'Tell me more.', previousTopics: ['hours'], lock: lockWith((l) => { l.facts_policy = { max_facts: 8, carry_over: false }; }) }, { topics: [], tags: [], truncated: false, facts: [] }],
  ['the cap keeps the first max_facts rows and sets truncated (default 8)',
    { userText: 'Tell me everything.' }, { topics: ['many'], tags: [], truncated: true, facts: Array.from({ length: 8 }, (_, k) => `f.many.${k}`) }],
  ['a lower max_facts cuts earlier',
    { userText: 'Can I join?', lock: lockWith((l) => { l.facts_policy = { max_facts: 2, carry_over: true }; }) }, { topics: ['enrolment', 'pricing'], tags: [], truncated: true, facts: ['f.enrol.open', 'f.price.full'] }],
  ['`when` follows the session switches',
    { userText: 'Can I join?', switches: { phase: 'closed' } }, { topics: ['enrolment', 'pricing'], tags: [], truncated: false, facts: ['f.enrol.closed', 'f.price.full', 'f.price.student'] }],
  ['`valid_to` is honoured against the turn\'s date',
    { userText: 'How much is it?', date: '2025-12-01' }, { topics: ['pricing'], tags: [], truncated: false, facts: ['f.price.full', 'f.price.student', 'f.price.old'] }],
  ['an internal fact is never selected, even when its topic is named',
    { userText: 'What is the price?' }, { topics: ['pricing'], tags: [], truncated: false, facts: ['f.price.full', 'f.price.student'] }],
  ['a gap fact gives its gap line',
    { userText: 'Is there parking?' }, { topics: ['parking'], tags: [], truncated: false, facts: ['f.parking'] }],
  ['a negated phrase selects nothing (same-sentence negation)',
    { userText: 'I am not asking about opening hours.' }, { topics: [], tags: [], truncated: false, facts: [] }],
  ['an empty selection is still a result',
    { userText: 'Hello there.' }, { topics: [], tags: [], truncated: false, facts: [] }],
  ['an after-gesture turn has no text: only node facts and carry-over apply',
    { userText: '', state: 'book/pick', previousTopics: ['hours'] }, { topics: ['inductions'], tags: ['size'], truncated: false, facts: ['f.ind.size'] }],
  ['an after-gesture turn in free with carry-over takes the previous topics',
    { userText: '', previousTopics: ['pricing'] }, { topics: ['pricing'], tags: [], truncated: false, facts: ['f.price.full', 'f.price.student'] }],
  ['a transactional intent selects nothing by itself',
    { userText: 'I want to book.' }, { topics: [], tags: [], truncated: false, facts: [] }],
  ['a fact is not taken twice when two topics would give it',
    { userText: 'How much is it? Can I join?' }, { topics: ['pricing', 'enrolment'], tags: [], truncated: false, facts: ['f.price.full', 'f.price.student', 'f.enrol.open'] }],
];

for (const [name, { lock, ...input }, want] of CASES) {
  test(`selectFacts: ${name}`, () => assert.deepEqual(sel(input, lock ?? LOCK), want));
}

test('there are at least 20 cases', () => assert.ok(CASES.length >= 20));

test('selectFacts returns the facts_lookup rows (text and value in the language) and serverRows recomputes them from the recorded input', () => {
  const r = selectFacts(LOCK, { ...base, userText: 'What are your opening hours at the weekend?' });
  assert.deepEqual(r.facts, [{ id: 'f.hours.weekend', text: 'Open on weekends.' }]);
  assert.deepEqual(serverRows(LOCK, { topics: r.topics, tags: r.tags, truncated: r.truncated }, 'en', '2026-12-01', {}), { facts: r.facts, truncated: false });
  const many = selectFacts(LOCK, { ...base, userText: 'Tell me everything.' });
  assert.deepEqual(serverRows(LOCK, { topics: many.topics, tags: many.tags }, 'en', '2026-12-01', {}), { facts: many.facts, truncated: true });
});
