// transition.test.mjs — PLAN step 5: the node outcome table and the turn-state rules (SPEC 6.4.15, 12.2, 16.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { eventsFor, nodeEvent, newSession, applyUser, applyGesture, applyCommit, applyToolResult } from '../../scripts/lib/transition.mjs';
import { syntheticLock } from './synthetic.mjs';

const syn = syntheticLock();

// For every node kind, every event of the outcome table and the edge it must take.
const TABLE = {
  start: { ok: 'pick', empty: 'none', error: 'human' },
  none: { done: 'human' },
  pick: { filled: 'name' },
  name: { filled: 'info' },
  info: { done: 'prep' },
  prep: { ok: 'confirm', 'refused:full': 'pick', error: 'human' },
  confirm: { 'commit:ok': 'done', 'commit:error': 'human', 'commit:refused:stale_readback': 'confirm', 'action:change': 'pick' },
  human: { 'commit:ok': 'handed', 'commit:error': 'failed', 'action:dismiss': 'pick' },
  done: {},
};

test('eventsFor lists exactly the outcome-table events of each node', () => {
  for (const [node, edges] of Object.entries(TABLE)) {
    assert.deepEqual(eventsFor(syn, 'shop', node).sort(), Object.keys(edges).sort(), node);
  }
});

test('every event of the outcome table moves to its edge', () => {
  for (const [node, edges] of Object.entries(TABLE)) {
    for (const [event, to] of Object.entries(edges)) {
      const r = nodeEvent(syn, `shop/${node}`, event, {});
      assert.equal(r.ok, true, `${node} ${event}`);
      assert.equal(r.to, `shop/${to}`, `${node} ${event}`);
    }
  }
});

test('an event the table does not list is refused with a code', () => {
  for (const [node, event] of [['pick', 'action:nope'], ['prep', 'empty'], ['done', 'done'], ['info', 'action:x'], ['confirm', 'filled']]) {
    const r = nodeEvent(syn, `shop/${node}`, event, {});
    assert.equal(r.ok, false, `${node} ${event}`);
    assert.equal(r.code, 'event-not-allowed');
  }
});

function walkToName() {
  let s = newSession(syn, { language: 'en', switches: {} });
  s = applyUser(syn, s, { text: 'I want to buy an item.', language: 'en' });
  assert.equal(s.state, 'shop/start');
  assert.equal(s.pending.awaitTool, 'list_items');
  s = applyToolResult(syn, s, { tool: 'list_items', by: 'flow', input: {}, status: 'output-available', output: { items: [{ id: 'a', label: 'Red box' }, { id: 'b', label: 'Blue box' }] } });
  assert.equal(s.state, 'shop/pick');
  assert.equal(s.pending.route, 'model');
  assert.equal(s.pending.forced, 'show_item_picker');
  s = applyUser(syn, s, { text: 'red box', language: 'en' });
  assert.equal(s.state, 'shop/name');
  assert.equal(s.slots.item, 'a');
  return s;
}

test('a full walk through the shop flow: tool, ask by label, ask by name, show, tool, confirm, commit, end', () => {
  let s = walkToName();
  s = applyUser(syn, s, { text: 'Sam', language: 'en' });
  assert.equal(s.slots.first_name, 'Sam');
  assert.equal(s.state, 'shop/prep');
  assert.deepEqual(s.pending.contentKeys, []);
  s = applyToolResult(syn, s, { tool: 'prepare', by: 'flow', input: { item: 'a' }, status: 'output-available', output: { ok: true } });
  assert.equal(s.state, 'shop/confirm');
  assert.deepEqual(s.pending.contentKeys, ['shop.confirm']);
  s = applyGesture(syn, s, { componentId: 'summary_card', instanceId: 'c-1', action: 'confirm', payload: {} });
  assert.equal(s.state, 'shop/confirm');
  s = applyCommit(syn, s, { commitment: 'buy', result: 'ok' });
  assert.equal(s.state, 'shop/done');
  assert.deepEqual(s.pending.contentKeys, ['shop.done']);
  assert.equal(s.pending.route, 'approved');
});

test('an end node hands the next user turn to free', () => {
  let s = walkToName();
  s = applyUser(syn, s, { text: 'Sam', language: 'en' });
  s = applyToolResult(syn, s, { tool: 'prepare', by: 'flow', input: { item: 'a' }, status: 'output-available', output: { ok: true } });
  s = applyCommit(syn, applyGesture(syn, s, { componentId: 'summary_card', instanceId: 'c-1', action: 'confirm', payload: {} }), { commitment: 'buy', result: 'ok' });
  s = applyUser(syn, s, { text: 'thanks', language: 'en' });
  assert.equal(s.userState, 'free');
  assert.equal(s.state, 'free');
  assert.equal(s.pending.route, 'model');
});

test('"how long is it?" at a name node is routed as a question, not a name', () => {
  let s = walkToName();
  s = applyUser(syn, s, { text: 'how long is it?', language: 'en' });
  assert.equal(s.state, 'shop/name');
  assert.equal(s.slots.first_name, undefined);
  assert.equal(s.pending.route, 'model');
  assert.equal(s.pending.nodeTurn, false);
});

test('a refused tool result follows its refused edge; a person request at an ask node goes to the human node', () => {
  let s = walkToName();
  s = applyUser(syn, s, { text: 'Sam', language: 'en' });
  s = applyToolResult(syn, s, { tool: 'prepare', by: 'flow', input: { item: 'a' }, status: 'output-available', output: { ok: false, refusal: 'full' } });
  assert.equal(s.state, 'shop/pick');
  s = applyUser(syn, s, { text: 'Can I talk to a person?', language: 'en' });
  assert.equal(s.state, 'shop/human');
  assert.deepEqual(s.pending.contentKeys, ['handoff.offer']);
});

test('the repair ladder climbs on no match and leaves through on_exhausted', () => {
  let s = walkToName();
  s = applyUser(syn, s, { text: 'Sam', language: 'en' });
  s = applyToolResult(syn, s, { tool: 'prepare', by: 'flow', input: { item: 'a' }, status: 'output-available', output: { ok: false, refusal: 'full' } });
  s = applyUser(syn, s, { text: 'purple', language: 'en' });
  assert.deepEqual([s.state, s.pending.contentKeys], ['shop/pick', ['repair.nm1']]);
  s = applyUser(syn, s, { text: 'green', language: 'en' });
  assert.deepEqual([s.state, s.pending.contentKeys], ['shop/pick', ['repair.nm2']]);
  s = applyUser(syn, s, { text: 'orange', language: 'en' });
  assert.equal(s.state, 'pick_topic/human');
});
