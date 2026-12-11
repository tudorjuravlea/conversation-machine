// policy.test.mjs — PLAN step 5: the tool table, per-state tools, forced steps and approvals (SPEC 11.1, 16.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { toolTable, activeToolsFor, prepareStepFor, approvalFor, isCommitShaped } from '../../scripts/lib/policy.mjs';
import { minimalLock, syntheticLock } from './synthetic.mjs';

test('the tool table of the minimal lock lists facts_lookup and one show_<id> per component', () => {
  assert.deepEqual(toolTable(minimalLock()).map((t) => t.id), ['facts_lookup', 'show_handoff_card']);
  const syn = syntheticLock();
  assert.deepEqual(toolTable(syn).map((t) => t.id), ['list_items', 'prepare', 'facts_lookup', 'show_handoff_card', 'show_item_picker', 'show_summary_card', 'show_info_card']);
});

test('per-state model tools: lock tools only in free, flow-only tools never, show tools by allowed_states', () => {
  const syn = syntheticLock();
  assert.deepEqual(activeToolsFor(syn, 'free'), ['list_items', 'facts_lookup', 'show_handoff_card', 'show_info_card']);
  assert.deepEqual(activeToolsFor(syn, 'shop/pick'), ['facts_lookup', 'show_item_picker']);
  for (const st of ['free', 'shop/pick', 'shop/name', 'shop/confirm', 'shop/human']) assert.ok(!activeToolsFor(syn, st).includes('prepare'), st);
});

test('a forced state yields exactly one active tool on step 0, then unforced steps', () => {
  const syn = syntheticLock();
  assert.deepEqual(prepareStepFor(syn, 'shop/pick', [], 0, { nodeTurn: true }), { activeTools: ['show_item_picker'], toolChoice: 'required' });
  assert.deepEqual(prepareStepFor(syn, 'shop/pick', [], 1, { nodeTurn: true }), { activeTools: ['facts_lookup', 'show_item_picker'], toolChoice: 'auto' });
  assert.deepEqual(prepareStepFor(syn, 'shop/pick', [], 0, { nodeTurn: false }), { activeTools: ['facts_lookup', 'show_item_picker'], toolChoice: 'auto' });
  const ur = [{ kind: 'trigger', id: 'user-request', triggerKind: 'user-request', action: 'offer-handoff' }];
  assert.deepEqual(prepareStepFor(minimalLock(), 'free', ur, 0), { activeTools: ['show_handoff_card'], toolChoice: 'required' });
});

test('approvalFor denies a tool not allowed in the state, with a reason, and approves an allowed one', () => {
  const syn = syntheticLock();
  assert.equal(approvalFor(syn, 'free', 'show_info_card').decision, 'approved');
  const d = approvalFor(syn, 'free', 'show_item_picker');
  assert.equal(d.decision, 'denied');
  assert.match(d.reason, /not allowed in state free/);
  assert.equal(approvalFor(syn, 'free', 'prepare').decision, 'denied');
});

test('commit-shaped tool ids', () => {
  const syn = syntheticLock();
  assert.ok(isCommitShaped(syn, 'buy'));
  assert.ok(isCommitShaped(syn, 'book_induction'));
  assert.ok(isCommitShaped(syn, 'send_handoff'));
  assert.ok(!isCommitShaped(syn, 'list_items'));
  assert.ok(!isCommitShaped(syn, 'show_summary_card'));
});
