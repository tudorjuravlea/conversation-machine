// synthetic.mjs — test helper: the minimal lock plus a "shop" flow that uses every node kind
// (tool, ask, show, confirm, handoff, say, end), two tools, three more components and one more
// commitment. Pure modules are tested on it; it is never frozen or linted.
import { readFileSync } from 'node:fs';
import { parseStrict } from '../../scripts/lib/json.mjs';

const P = { class: 'default', decided: '2026-12-01' };
const OBJ = { type: 'object', properties: {}, required: [], additionalProperties: false };
const label = (key, en) => ({ key, kind: 'label', text: { en }, placement: { where: 'on_demand' }, provenance: P });

export function minimalLock() {
  return parseStrict(readFileSync(new URL('../lock/minimal/conversation-lock.json', import.meta.url)));
}

export function syntheticLock() {
  const l = minimalLock();
  l.approved_content.push(
    { key: 'shop.none', kind: 'answer', text: { en: 'There is nothing to pick right now.' }, placement: { where: 'node', nodes: ['shop/none'] }, provenance: P },
    { key: 'shop.ask_item', kind: 'ask', text: { en: 'Which item would you like?' }, placement: { where: 'node', nodes: ['shop/pick'] }, provenance: P },
    { key: 'shop.ask_name', kind: 'ask', text: { en: 'What is your first name?' }, placement: { where: 'node', nodes: ['shop/name'] }, provenance: P },
    { key: 'shop.confirm', kind: 'confirm', text: { en: 'Please check the details and confirm.' }, placement: { where: 'node', nodes: ['shop/confirm'] }, provenance: P },
    { key: 'shop.done', kind: 'closing', text: { en: 'Done. Anything else?' }, placement: { where: 'node', nodes: ['shop/done'] }, provenance: P },
    { key: 'shop.full', kind: 'refusal', text: { en: 'That item just ran out.' }, placement: { where: 'on_demand' }, provenance: P },
    label('label.items', 'Items'), label('label.pick', 'Pick'), label('label.summary', 'Summary'),
    label('label.confirm', 'Confirm'), label('label.change', 'Change'), label('label.info', 'Information'),
  );
  l.intents.push({ id: 'buy', kind: 'transactional', description: 'Buy an item.', recogniser: { phrases: { en: ['buy an item'] }, corpus: { must_match: { en: ['I want to buy an item.', 'buy an item please', 'Can I buy an item?'] }, must_not_match: { en: ['What items?', 'Hello.', 'Are items free?'] } } }, handler: { kind: 'flow', flow: 'shop' }, provenance: P });
  l.slots.push(
    { id: 'item', type: 'option_ref', bound_to: { tool: 'list_items', pointer: '/items', id_field: 'id' }, personal_data: false, provenance: P },
    { id: 'first_name', type: 'name', validation: { minLength: 1, maxLength: 40 }, personal_data: false, provenance: P },
  );
  l.tools.push(
    { id: 'list_items', description: { en: 'Lists items.' }, effect: 'read', callable_by: ['model', 'flow'], input_schema: OBJ,
      output_schema: { type: 'object', properties: { items: { type: 'array', maxItems: 10, items: { type: 'object', properties: { id: { type: 'string', maxLength: 20 }, label: { type: 'string', maxLength: 60 } }, required: ['id', 'label'], additionalProperties: false } } }, required: ['items'], additionalProperties: false },
      adapter: { query: 'items' }, empty_when: { pointer: '/items', test: 'empty-array' }, max_calls_per_turn: 1, provenance: P },
    { id: 'prepare', description: { en: 'Prepares a summary.' }, effect: 'read', callable_by: ['flow'],
      input_schema: { type: 'object', properties: { item: { type: 'string', maxLength: 20 } }, required: ['item'], additionalProperties: false },
      output_schema: { type: 'object', properties: { ok: { type: 'boolean' }, refusal: { type: 'string', maxLength: 20 } }, required: ['ok'], additionalProperties: false },
      adapter: { query: 'prepare' }, refusal: { pointer: '/refusal', codes: [{ code: 'full', content_ref: 'shop.full' }] }, max_calls_per_turn: 1, provenance: P },
  );
  const card = (id, kind, states, actions, props) => ({ id, kind, description: { en: id }, props, allowed_states: states, actions, a11y: { label_ref: 'label.info', role: 'group' }, caps: { max_items: 10, max_string: 200, max_depth: 3, max_bytes: 4096 }, channels: ['web'], provenance: P });
  l.components.push(
    card('item_picker', 'choice_list', ['shop/pick'], [{ id: 'select', kind: 'select', label_ref: 'label.pick', gesture: false, payload_schema: { type: 'object', properties: { id: { type: 'string', maxLength: 20 } }, required: ['id'], additionalProperties: false } }],
      { items: { schema: { type: 'array', maxItems: 10, items: { type: 'object', properties: { id: { type: 'string', maxLength: 20 }, label: { type: 'string', maxLength: 60 } }, required: ['id', 'label'], additionalProperties: false } }, source: 'bound', bind: { tool: 'list_items', pointer: '/items' }, figure: false },
        lead: { schema: { type: 'string', maxLength: 200 }, source: 'model', figure: false } }),
    card('summary_card', 'confirm_card', ['shop/confirm'], [
      { id: 'confirm', kind: 'commit', label_ref: 'label.confirm', gesture: true, commitment: 'buy', payload_schema: OBJ },
      { id: 'change', kind: 'select', label_ref: 'label.change', gesture: false, payload_schema: OBJ }],
      { summary: { schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false }, source: 'bound', bind: { tool: 'prepare', pointer: '' }, figure: false } }),
    card('info_card', 'fact_card', ['shop/info', 'free'], [], { note: { schema: { type: 'string', maxLength: 200 }, source: 'model', figure: false } }),
  );
  l.components[0].allowed_states.push('shop/human');
  l.commitments.push({ id: 'buy', description: 'Buy.', stakes: 'high', readback_slots: ['item', 'first_name'], component: 'summary_card', action: 'confirm', adapter: { intent: 'buy' }, preconditions: ['item', 'first_name'], success_ref: 'shop.done', failure_ref: 'handoff.failed', refusal_codes: [{ code: 'stale_readback', content_ref: 'shop.confirm' }], claim: { phrases: { en: ['you have bought'] }, corpus: { must_match: { en: ['You have bought it.', 'you have bought the item', 'You have bought one.'] }, must_not_match: { en: ['Buy it?', 'Do you want it?', 'Pick one.'] } } }, provenance: P });
  l.flows.push({
    id: 'shop', title: 'Shop', entry_intents: ['buy'], start: 'start', provenance: P,
    nodes: [
      { id: 'start', kind: 'tool', tool: 'list_items', args: {}, next: { default: 'pick', on: [{ when: { event: 'empty' }, to: 'none' }, { when: { event: 'error' }, to: 'human' }] } },
      { id: 'none', kind: 'say', content_ref: 'shop.none', next: { default: 'human' } },
      { id: 'pick', kind: 'ask', slot: 'item', component: 'item_picker', voice: 'model', content_ref: 'shop.ask_item', repair: 'ladder.default', human: 'shop/human', next: { default: 'name' } },
      { id: 'name', kind: 'ask', slot: 'first_name', content_ref: 'shop.ask_name', repair: 'ladder.default', human: 'shop/human', next: { default: 'info' } },
      { id: 'info', kind: 'show', component: 'info_card', human: 'shop/human', next: { default: 'prep' } },
      { id: 'prep', kind: 'tool', tool: 'prepare', args: { item: { slot: 'item' } }, next: { default: 'confirm', on: [{ when: { event: 'refused:full' }, to: 'pick' }, { when: { event: 'error' }, to: 'human' }] } },
      { id: 'confirm', kind: 'confirm', commitment: 'buy', component: 'summary_card', content_ref: 'shop.confirm', repair: 'ladder.default', human: 'shop/human',
        next: { default: 'done', on: [{ when: { event: 'commit:error' }, to: 'human' }, { when: { event: 'commit:refused:stale_readback' }, to: 'confirm' }, { when: { event: 'action:change' }, to: 'pick' }] } },
      { id: 'human', kind: 'handoff', component: 'handoff_card', content_ref: 'handoff.offer', next: { default: 'handed', on: [{ when: { event: 'commit:error' }, to: 'failed' }, { when: { event: 'action:dismiss' }, to: 'pick' }] } },
      { id: 'done', kind: 'end', content_ref: 'shop.done', outcome: 'goal' },
      { id: 'handed', kind: 'end', content_ref: 'handoff.done', outcome: 'handoff' },
      { id: 'failed', kind: 'end', content_ref: 'handoff.failed', outcome: 'exit' },
    ],
  });
  l.facts.push(
    { id: 'fact.old', topic: 'hours', statement: { en: 'The desk was open late in winter.' }, status: 'known', valid_to: '2025-12-31', provenance: P },
    { id: 'fact.parking', topic: 'hours', status: 'gap', gap_handling: { action: 'say', content_ref: 'fallback.generic' }, provenance: P },
  );
  return l;
}
