// fact-cards.test.mjs — D-320 (SPEC 11.2, CM-LOCK-049): a fact names the records it is about, and facts_lookup gives the
// model the exact show call beside the fact. The clean base is fixtures/bases/cards (the club members fact and the host's
// profile card); the manifest rows CM-LOCK-049, CM-LOCK-049-record and CM-LOCK-049-kind (fixtures/lock/build.mjs) plant
// the same faults for cm negatives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { factsLookup, serverRows, selectFacts, factCards, factsLookupOutputSchema, FACTS_LOOKUP_OUTPUT_SCHEMA } from '../../scripts/lib/facts.mjs';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = (b) => join(ROOT, 'fixtures', 'bases', b);
const LOCK = (b = 'cards') => parseStrict(readFileSync(join(BASE(b), 'conversation-lock.json')));
const DATE = '2026-12-03';
const withCards = (l, cards = [{ component: 'host_card', record: 'host.sam' }]) => { l.facts.find((f) => f.id === 'fact.club.members').cards = cards; return l; };

function g0(edit, base = 'cards') {
  const dir = tempDir('cm-fact-cards-');
  for (const d of ['sources', 'capture']) cpSync(join(BASE(base), d), join(dir, d), { recursive: true });
  const l = LOCK(base);
  edit(l);
  const bytes = canonicalBytes(l);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings.filter((f) => f.level === 'ERROR');
}
const only = (fs, rule, pointer) => {
  assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));
  assert.equal(fs[0].pointer, pointer);
};

test('a lock without fact cards: outputs and the output schema are as before (no cards key)', () => {
  const l = LOCK();
  assert.equal(factsLookupOutputSchema(l), FACTS_LOOKUP_OUTPUT_SCHEMA);
  assert.equal('cards' in factsLookup(l, { topic: 'club' }, 'en', DATE), false);
  assert.equal('cards' in serverRows(l, { topics: ['club'] }, 'en', DATE), false);
  assert.deepEqual(factCards(l, factsLookup(l, { topic: 'club' }, 'en', DATE).facts), []);
});

test('a fact with cards: facts_lookup, serverRows and selectFacts give the show call beside the rows', () => {
  const l = withCards(LOCK());
  const want = [{ fact: 'fact.club.members', tool: 'show_host_card', selected: 'host.sam' }];
  assert.deepEqual(factsLookup(l, { topic: 'club' }, 'en', DATE).cards, want);
  assert.deepEqual(serverRows(l, { topics: ['club'] }, 'en', DATE).cards, want);
  // Rows without the carded fact carry no cards key.
  assert.equal('cards' in factsLookup(l, { topic: 'hours' }, 'en', DATE), false);
  const sel = selectFacts(l, { userText: '', state: 'free', previousTopics: ['club'], language: 'en', date: DATE });
  assert.deepEqual(sel.cards, want);
  // The schema lists cards only now, and the output validates against it in shape.
  assert.ok(factsLookupOutputSchema(l).properties.cards);
  assert.equal(FACTS_LOOKUP_OUTPUT_SCHEMA.properties.cards, undefined);
});

test('a card is given once, in row order, even when two facts name it', () => {
  const l = withCards(LOCK());
  l.facts.find((f) => f.id === 'fact.club.place').cards = [{ component: 'host_card', record: 'host.sam' }, { component: 'club_cover', record: 'cover.club' }];
  assert.deepEqual(factsLookup(l, { topic: 'club' }, 'en', DATE).cards.map((c) => [c.fact, c.tool, c.selected]), [
    ['fact.club.members', 'show_host_card', 'host.sam'], ['fact.club.place', 'show_club_cover', 'cover.club']]);
});

test('G0: the cards base with a valid fact card is clean', () => {
  assert.deepEqual(g0((l) => withCards(l)).map((f) => [f.rule, f.pointer, f.detail]), []);
});

test('CM-LOCK-049: an undeclared component, a record the component does not list, a many-record kind', () => {
  only(g0((l) => withCards(l, [{ component: 'host_cards', record: 'host.sam' }])), 'CM-LOCK-049', '/facts/1/cards/0/component');
  only(g0((l) => withCards(l, [{ component: 'host_card', record: 'cover.club' }])), 'CM-LOCK-049', '/facts/1/cards/0/record');
  only(g0((l) => withCards(l, [{ component: 'covers', record: 'cover.club' }]), 'carousel'), 'CM-LOCK-049', '/facts/1/cards/0/component');
});
