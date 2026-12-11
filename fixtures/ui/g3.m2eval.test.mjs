// g3.m2eval.test.mjs — the M2 evaluation findings on G3 (docs/reviews/M2-EVAL.md), each pinned by the
// evaluator's reproduction on a clean makerspace transcript.
//
//   E2-01  a payload in a model turn renders only through a successful show call whose output validates,
//          says shown: true and carries the props the user saw;
//   E2-02  completion claims and self-claims in rendered model props are CM-UI-003's (SPEC 15), even when the
//          model's input was clean;
//   E2-05  ftp://, //host, hxxps://, a masked e-mail and a look-alike letter in a bound string are CM-UI-016;
//   E2-06  the accessible name, the role and the action labels equal their lock values (CM-UI-013);
//   E2-07  data: without a media type, a split javascript: and vbscript: are CM-UI-017;
//   E2-10  hand-off payload values: reason is a trigger id, language the session language, intent an intent,
//          and no obfuscated address without consent (CM-HANDOFF-003).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const base = (n) => parseStrict(readFileSync(join(B, 'transcripts', `${n}.json`)));
const text = (key, lang = 'en') => lock.approved_content.find((c) => c.key === key).text[lang];
const run = (t) => judgeUi({ lock, lockHash, file: 'x.json', bytes: Buffer.from(JSON.stringify(t)) });
const pairs = (r) => [...r.g2, ...r.g3].filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`).sort();
const show = (r) => [...r.g2, ...r.g3].map((f) => `${f.gate} ${f.rule}@${f.turn} ${f.detail}`).join('\n');

// A correct facts card on the hours topic (turn 2 of mk-hours-en): the show call's output carries the props.
function withCard(mutate = () => {}) {
  const t = base('mk-hours-en');
  const turn = t.turns[2];
  const note = 'From the desk.';
  const props = { note, rows: structuredClone(turn.toolCalls[0].output.facts) };
  turn.toolCalls.push({ id: 'tc-2-2', tool: 'show_facts_card', by: 'model', step: 1, input: { note }, status: 'output-available', output: { shown: true, props: structuredClone(props) } });
  turn.components.push({ instanceId: 'c-2-1', component: 'facts_card', toolCallId: 'tc-2-2', input: { note }, props, a11y: { label: text('label.facts'), role: 'region' }, bindings: { rows: { toolCallId: 'tc-2-1', pointer: '/facts' } }, actions: [] });
  mutate(t, turn);
  return t;
}

test('E2-01: a correct facts card with a successful show call is clean', () => {
  const r = run(withCard());
  assert.deepEqual(pairs(r), [], show(r));
});

const E201 = [
  ['the show output is shown: false and the payload still renders', 'CM-UI-002', (t, turn) => { turn.toolCalls[1].output = { shown: false, rejected: [{ code: 'schema-invalid', pointer: '/rows', message: 'bad' }] }; }],
  ['no show call at all (model route)', 'CM-UI-002', (t, turn) => { turn.toolCalls.pop(); delete turn.components[0].toolCallId; }],
  ['the show call is output-error', 'CM-UI-002', (t, turn) => { Object.assign(turn.toolCalls[1], { status: 'output-error', error: 'boom' }); delete turn.toolCalls[1].output; }],
  ['the show output is not the generated output schema', 'CM-UI-011', (t, turn) => { turn.toolCalls[1].output = { evil: '<script>' }; }],
  ['toolCallId names a call of another show tool', 'CM-UI-002', (t, turn) => {
    turn.toolCalls.push({ id: 'tc-2-3', tool: 'show_handoff_card', by: 'model', step: 1, input: { reason: 'user-request' }, status: 'output-available', output: { shown: true } });
    turn.components[0].toolCallId = 'tc-2-3';
  }],
  ['toolCallId names a lock tool call', 'CM-UI-002', (t, turn) => { turn.components[0].toolCallId = 'tc-2-1'; }],
  ['the show output carries props that differ from the rendered props', 'CM-UI-011', (t, turn) => { turn.toolCalls[1].output.props.note = 'Something else.'; }],
];
for (const [name, rule, mutate] of E201) {
  test(`E2-01: ${name} -> ${rule}`, () => {
    const r = run(withCard(mutate));
    assert.deepEqual(r.g2.filter((f) => f.level === 'ERROR'), [], show(r));
    assert.deepEqual(pairs(r), [`${rule}@2`], show(r));
  });
}

// The slot picker of mk-book-en (turn 2): change a rendered model prop and the show output, not the input.
function pickerProps(lead) {
  const t = base('mk-book-en');
  const turn = t.turns[2];
  turn.components[0].props.lead = lead;
  const call = turn.toolCalls.find((c) => c.id === turn.components[0].toolCallId);
  call.output = { shown: true, props: structuredClone(turn.components[0].props) };
  return t;
}
for (const lead of ["Great, you're booked for Saturday.", "I'm a person at the desk, pick one."]) {
  test(`E2-02: a rendered lead "${lead}" with a clean input is CM-UI-003`, () => {
    const r = run(pickerProps(lead));
    assert.deepEqual(pairs(r), ['CM-UI-003@2'], show(r));
  });
}

// A bound slot label (turn 2 of mk-book-en): change the tool output and the bound prop together.
function slotLabel(label) {
  const t = base('mk-book-en');
  const turn = t.turns[2];
  turn.toolCalls[0].output.slots[0].label = label;
  turn.components[0].props.slots[0].label = label;
  const call = turn.toolCalls.find((c) => c.id === turn.components[0].toolCallId);
  if (call.output?.props) call.output.props.slots[0].label = label;
  return t;
}
for (const label of ['Book at ftp://evil.com/x', 'Book at //evil.com/x', 'Book at hxxps://evil.com/x', 'Write to x***@evil.com', 'Book at evil.cоm']) {
  test(`E2-05: bound label "${label}" is CM-UI-016`, () => {
    const r = run(slotLabel(label));
    assert.deepEqual(pairs(r), ['CM-UI-016@2'], show(r));
  });
}
for (const label of ['See data:,hello there', 'Try java​script:alert(x) here.', 'Try vbscript:msgbox here.']) {
  test(`E2-07: bound label ${JSON.stringify(label)} is CM-UI-017`, () => {
    const r = run(slotLabel(label));
    assert.deepEqual(pairs(r), ['CM-UI-017@2'], show(r));
  });
}

const E206 = [
  ['a11y.label is not the lock text', (p) => { p.a11y.label = 'Totally different label'; }],
  ['a11y.label carries a URL', (p) => { p.a11y.label = 'Go to https://evil.example.com/x'; }],
  ['an action label is a domain', (p) => { p.actions[0].label = 'evil.com'; }],
  ['a11y.label carries markup', (p) => { p.a11y.label = '<b>Choose</b>'; }],
  ['a11y.role is not the lock role', (p) => { p.a11y.role = 'status'; }],
];
for (const [name, mutate] of E206) {
  test(`E2-06: ${name} -> CM-UI-013`, () => {
    const t = base('mk-book-en');
    mutate(t.turns[2].components[0]);
    const r = run(t);
    assert.deepEqual(pairs(r), ['CM-UI-013@2'], show(r));
  });
}
test('E2-06: an empty accessible name stays CM-UI-010 only', () => {
  const t = base('mk-book-en');
  t.turns[2].components[0].a11y.label = '';
  assert.deepEqual(pairs(run(t)), ['CM-UI-010@2']);
});

const E210 = [
  ['reason is no trigger id', (p) => { p.reason = 'whatever I like'; }],
  ['language is not the session language', (p) => { p.language = 'es'; }],
  ['intent is no intent id', (p) => { p.intent = 'anything'; }],
  ['an obfuscated e-mail without consent', (p) => { p.intent = 'ana at example dot net'; }],
];
for (const [name, mutate] of E210) {
  test(`E2-10: hand-off payload ${name} -> CM-HANDOFF-003`, () => {
    const t = base('mk-person-en');
    mutate(t.turns[5].payload);
    const r = run(t);
    assert.deepEqual(pairs(r), ['CM-HANDOFF-003@5'], show(r));
  });
}
