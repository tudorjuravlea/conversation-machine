// licence-guard.test.mjs — the licence and guard branches the M3 mutation run found untested (M3-EVAL section 3:
// E03, E05 to E08). Each test is the wire guard on one sentence with a turn history built by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { guardText } from '../../scripts/lib/guard.mjs';
import { licenceContext } from '../../scripts/lib/licence.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lock = parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'conversation-lock.json')));
const P = { figure: 'FIGURE', link: 'LINK', claim: 'CLAIM' };
const AT = '2026-03-07T10:00:02Z';
const topic = lock.facts.find((f) => f.id === 'fact.price.monthly').topic;
const lookup = (status = 'output-available') => ({ id: 'tc-x', tool: 'facts_lookup', by: 'model', step: 0, input: { topic }, status, ...(status === 'output-available' ? { output: {} } : { error: 'tool_error' }) });
const guard = (text, turns = [], current = {}) => guardText(text, { lock, lang: 'en', ctx: licenceContext(lock, turns, 'en', { bookings_open: true }, { toolCalls: [], contentKeys: [], at: AT, ...current }), committed: new Set(), pointers: P });
const PRICE = 'Full membership costs 40.00 EUR per month.';

test('a figure licensed by this turn\'s successful facts_lookup passes', () => {
  assert.equal(guard(PRICE, [], { toolCalls: [lookup()] }).text, PRICE);
});

test('E05: the previous assistant turn\'s tool licence still licenses the figure', () => {
  const prev = { index: 2, role: 'assistant', at: AT, state: 'free', language: 'en', route: 'model', text: '', contentKeys: [], toolCalls: [lookup()] };
  const user = { index: 3, role: 'user', at: AT, state: 'free', language: 'en', text: 'Thanks. And per month?' };
  assert.equal(guard(PRICE, [prev, user]).text, PRICE);
  assert.equal(guard(PRICE).text, 'Full membership costs FIGURE per month.');
});

test('E06: a figure of a kind the bot holds no data for, typed by the user, licenses the same figure', () => {
  const user = { index: 1, role: 'user', at: AT, state: 'free', language: 'en', text: 'Is there a 10% discount?' };
  assert.equal(guard('There is no 10% discount here.', [user]).text, 'There is no 10% discount here.');
  assert.equal(guard('There is no 10% discount here.').text, 'There is no FIGURE discount here.');
});

test('E07: a masked e-mail address is allowed only after the user gave a masked-echo e-mail field', () => {
  const text = 'We will write to s***@example.net.';
  assert.equal(guard(text).text, 'We will write to LINK.');
  const user = { index: 1, role: 'user', at: AT, state: 'book_induction/email', language: 'en', text: '[email#1]', redacted: [{ field: 'email', span: [0, 9], digest: 'a'.repeat(64) }] };
  assert.equal(guard(text, [user]).text, text);
});

test('E08: a failed tool call licenses nothing', () => {
  assert.equal(guard(PRICE, [], { toolCalls: [lookup('output-error')] }).text, 'Full membership costs FIGURE per month.');
});

test('E03: a sentence whose prepared text differs in length becomes the pointer as a whole; the next sentence stays', () => {
  const r = guard('It costs 4\u200B5 EUR a month. What would you like to know?');
  assert.equal(r.text, 'FIGURE What would you like to know?');
  assert.deepEqual(r.guard.map((g) => g.kind), ['figure']);
});
