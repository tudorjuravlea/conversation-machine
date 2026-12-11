// schema.test.mjs — PLAN step 4: the lock schema, the SchemaLite meta-check and the language
// coverage check, run together by validateLock() (SPEC 6).
//
// The minimal lock validates. Each variant changes exactly one thing and must be rejected under the
// rule named beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';
import { validateSchemaLite } from '../../scripts/lib/schema-lite.mjs';

const MINIMAL = readFileSync(new URL('./minimal/conversation-lock.json', import.meta.url));
const fresh = () => parseStrict(MINIMAL);

test('the minimal lock validates', () => {
  assert.deepEqual(validateLock(fresh()), []);
});

const VARIANTS = [
  ['missing provenance on a fact', 'CM-LOCK-001', (l) => { delete l.facts[0].provenance; }],
  ['extra key at the top level', 'CM-LOCK-001', (l) => { l.extra = 1; }],
  ['extra key deep in a node', 'CM-LOCK-001', (l) => { l.flows[0].nodes[0].colour = 'red'; }],
  ['a write tool', 'CM-LOCK-001', (l) => { l.tools.push({ id: 'save_note', description: { en: 'Saves.' }, effect: 'write', callable_by: ['flow'], input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false }, output_schema: { type: 'object', properties: {}, required: [], additionalProperties: false }, adapter: { query: 'save' }, max_calls_per_turn: 1, provenance: { class: 'default', decided: '2026-12-01' } }); }],
  ['SchemaLite with pattern', 'CM-LOCK-011', (l) => { l.components[0].props.reason.schema.pattern = '^[a-z]+$'; }],
  ['string without maxLength', 'CM-LOCK-011', (l) => { delete l.components[0].props.lead.schema.maxLength; }],
  ['object schema without additionalProperties false', 'CM-LOCK-011', (l) => { delete l.components[0].actions[0].payload_schema.additionalProperties; }],
  ['nudges non-empty', 'CM-LOCK-001', (l) => { l.nudges = [{ id: 'n1' }]; }],
  ['missing language in a LangText', 'CM-LOCK-006', (l) => { l.meta.languages = ['en', 'es']; l.style.per_language.es = l.style.per_language.en; l.persona.address_form.es = 'informal'; }],
  ['tool id with a dot', 'CM-LOCK-001', (l) => { l.components[0].id = 'handoff.card'; }],
  ['component id of 59 characters', 'CM-LOCK-001', (l) => { l.components[0].id = 'h'.repeat(59); }],
  ['commitment without claim', 'CM-LOCK-001', (l) => { delete l.commitments[0].claim; }],
  ['reset_on_match false', 'CM-LOCK-001', (l) => { l.repair.ladders[0].reset_on_match = false; }],
  ['a terms entry that is a pure number', 'CM-LOCK-001', (l) => { l.terms.push({ id: 'room', text: { en: ['42'] }, provenance: { class: 'default', decided: '2026-12-01' } }); }],
  ['a terms entry that is a money shape', 'CM-LOCK-001', (l) => { l.terms.push({ id: 'fee', text: { en: ['10 EUR'] }, provenance: { class: 'default', decided: '2026-12-01' } }); }],
  ['crisis trigger with before_any_question false', 'CM-LOCK-001', (l) => { l.escalation.triggers[0].before_any_question = false; }],
  ['transactional intent without a recogniser', 'CM-LOCK-001', (l) => { delete l.intents[1].recogniser; }],
  ['style keys differ from languages', 'CM-LOCK-006', (l) => { l.style.per_language.es = l.style.per_language.en; }],
];

for (const [name, rule, mutate] of VARIANTS) {
  test(`rejected: ${name} (${rule})`, () => {
    const lock = fresh();
    mutate(lock);
    const errs = validateLock(lock);
    assert.ok(errs.length > 0, 'not rejected');
    assert.ok(errs.every((e) => e.rule === rule), JSON.stringify(errs.slice(0, 3)));
  });
}

test('there are at least 15 one-change variants', () => {
  assert.ok(VARIANTS.length >= 15);
});

test('SchemaLite: $ref, oneOf, additionalProperties true and unknown keys are refused; const is allowed', () => {
  assert.ok(validateSchemaLite({ $ref: '#/x' }).length);
  assert.ok(validateSchemaLite({ oneOf: [] }).length);
  assert.ok(validateSchemaLite({ type: 'object', properties: {}, required: [], additionalProperties: true }).length);
  assert.ok(validateSchemaLite({ type: 'string', maxLength: 5, color: 1 }).length);
  assert.ok(validateSchemaLite({ type: 'string', maxLength: 5, format: 'hostname' }).length);
  assert.ok(validateSchemaLite({ type: 'object', properties: { a: { type: 'integer' } }, required: ['b'], additionalProperties: false }).length);
  assert.deepEqual(validateSchemaLite({ const: 'x' }), []);
  assert.deepEqual(validateSchemaLite({ type: 'array', items: { type: 'object', properties: { id: { type: 'string', maxLength: 9 } }, required: ['id'], additionalProperties: false }, maxItems: 5 }), []);
});
