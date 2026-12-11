#!/usr/bin/env node
// make.mjs — writes the PLAN step 48 fixtures (fixtures/closing/) from lib.mjs, so every folder is reproducible:
//   base/                       the closing lock (lib.mjs closingLock) as a bot folder; the G2 rows are judged on it;
//   CM-FLOW-007-*/              one-fault G0 folders (a copy of base with one planted fault);
//   CM-TURN-008-*/, CM-REPAIR-008-*/  one-fault G2 transcripts on base (or on their own lock where the row says so);
//   good/*.json                 clean transcripts the test judges: no finding of any rule.
// The transcripts are built by playing user messages through transition.mjs, the module the runtime and the replay use:
// a canned turn is its content keys' texts joined by one space (and, for a closing, the closing's parts), a model turn
// has the steps prepareStepFor gives. `node fixtures/closing/make.mjs` rewrites them; the test checks they are current.
import { writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closingLock, writeBot } from './lib.mjs';
import { newSession, applyUser, closingParts } from '../../scripts/lib/transition.mjs';
import { prepareStepFor, nodeAt } from '../../scripts/lib/policy.mjs';
import { contentText } from '../../scripts/lib/facts.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const at = (k) => `2026-03-07T10:00:${String(k).padStart(2, '0')}Z`;

/** A hand-off card payload as the runtime records it (the instance and token hashes are fixed test values). */
function cardPayload(lock, index, toolCallId, input) {
  const say = (k) => contentText(lock, k, 'en');
  return {
    instanceId: `c-${index}-1`, component: 'handoff_card', ...(toolCallId ? { toolCallId } : {}), input,
    props: { channel: say('label.channel_desk'), lead: say('handoff.offer'), ...input },
    a11y: { label: say('label.handoff_card'), role: 'dialog' }, bindings: {},
    actions: [{ id: 'send', label: say('label.send'), tokenHash: 'a'.repeat(64) }, { id: 'dismiss', label: say('label.dismiss'), tokenHash: 'b'.repeat(64) }],
  };
}

/** Play `messages` (strings) through the transition and write the transcript the runtime would. */
export function play(lock, lockHash, id, messages) {
  let ctx = newSession(lock, { language: 'en', switches: {} });
  const turns = [];
  const push = (t) => { turns.push({ index: turns.length, at: at(turns.length), ...t }); return turns.at(-1); };
  const assistant = () => {
    const p = ctx.pending;
    const base = { role: 'assistant', state: ctx.state, language: 'en' };
    if (p.route === 'model') {
      const forced = (p.recognised ?? []).some((h) => h.kind === 'trigger' && h.action === 'offer-handoff');
      const steps = [0, 1].map((k) => prepareStepFor(lock, ctx.state, p.recognised, k, { nodeTurn: p.nodeTurn }));
      const index = turns.length;
      const input = { reason: 'user-request' };
      const call = { id: `tc-${index}-1`, tool: 'show_handoff_card', by: 'model', step: 0, input, status: 'output-available', output: { shown: true, props: cardPayload(lock, index, null, input).props } };
      return push({ ...base, route: 'model', text: '', contentKeys: [], steps: forced ? steps : steps.slice(1), toolCalls: forced ? [call] : [], components: forced ? [cardPayload(lock, index, call.id, input)] : [], guard: [] });
    }
    const keys = [...p.contentKeys];
    const parts = p.closing ? closingParts(lock, p.closing, 'en') : null;
    const texts = keys.map((k) => contentText(lock, k, 'en'));
    if (parts?.linkText) texts.splice(keys.length - 1, 0, parts.linkText);
    const at0 = nodeAt(lock, ctx.state);
    // A node's own card is rendered by the server (only the hand-off card occurs in these fixtures).
    const card = p.component === 'handoff_card' && at0?.node.component === 'handoff_card' ? [cardPayload(lock, turns.length, null, {})] : [];
    return push({ ...base, route: at0 && at0.node.kind !== 'end' ? 'flow' : 'canned', text: texts.join(' '), ...(p.closing ? { closing: p.closing } : {}), contentKeys: keys, steps: [], toolCalls: [], components: card, guard: [] });
  };
  assistant();
  for (const m of messages) {
    ctx = applyUser(lock, ctx, { text: m, language: 'en' });
    push({ role: 'user', state: ctx.userState, language: 'en', text: m });
    assistant();
  }
  return { transcriptVersion: '1.3.0', id, bot: lock.meta.id, lockHash, engine: { version: '0.1.0' }, origin: 'hand-written',
    session: { language: 'en', channel: 'web', startedAt: at(0), switches: {} }, turns };
}

const write = (p, v) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`); };
const note = (dir, text) => writeFileSync(join(dir, 'NOTE.md'), `${text}\n`);

/** The G0 faults: each a copy of base with one planted CM-FLOW-007 fault. */
export const G0_FAULTS = {
  'CM-FLOW-007-card-commit': ['a closing whose card has a commit action (the hand-off card, allowed in free)', (l) => { l.closings[0].component = 'handoff_card'; }],
  'CM-FLOW-007-line-kind': ['the closing line is a refusal, not of kind closing', (l) => { l.closings[0].line_ref = 'fallback.offtopic'; }],
  'CM-FLOW-007-end-content': ['the end node with a closing also has a content_ref', (l) => { l.flows[0].nodes.find((n) => n.id === 'done').content_ref = 'close.line'; }],
  'CM-FLOW-007-no-recogniser': ['the close intent has no recogniser phrases', (l) => { const i = l.intents.find((x) => x.id === 'close_chat'); i.kind = 'informational'; delete i.recogniser; }],
  'CM-FLOW-007-unresolved': ['the closing names a link that does not exist', (l) => { l.closings[0].link_ref = 'no_such_link'; }],
};

/** The G2 faults on base, each a transcript with one planted fault; `lock` edits give the row its own lock. */
export const G2_FAULTS = {
  'CM-TURN-008-order': { planted: 'the closing turn 2 says its closing line before its next step', turn: 2, rule: 'CM-TURN-008',
    make: (lock, h) => { const t = play(lock, h, 'fx-cm-turn-008-order', ["That's all, thanks."]); const a = t.turns[2]; a.contentKeys.reverse(); a.text = a.contentKeys.map((k) => contentText(lock, k, 'en')).join(' '); return t; } },
  'CM-TURN-008-question': { planted: 'the closing line asks a question ("Anything else?"), so the closing turn 2 asks one', turn: 2, rule: 'CM-TURN-008',
    lock: (l) => { l.approved_content.find((c) => c.key === 'close.line').text.en = 'Thank you for visiting. Anything else?'; },
    make: (lock, h) => play(lock, h, 'fx-cm-turn-008-question', ["That's all, thanks."]) },
  'CM-REPAIR-008-card': { planted: 'the canned refusal at turn 2 shows the hand-off card at once, with no trigger on the message it answers', turn: 2, rule: 'CM-REPAIR-008',
    make: (lock, h) => { const t = play(lock, h, 'fx-cm-repair-008-card', ['Is there parking?']); t.turns[2].components.push(cardPayload(lock, 2, null, {})); return t; } },
  'CM-REPAIR-008-protest': { planted: 'the user protests at turn 3 after a refusal; turn 4 answers with no hand-off offer', turn: 4, rule: 'CM-REPAIR-008',
    make: (lock, h) => { const t = play(lock, h, 'fx-cm-repair-008-protest', ['Is there parking?', 'This is ridiculous.']); const a = t.turns[4]; a.toolCalls = []; a.components = []; a.text = 'I understand that this is frustrating. What else can I help with?'; return t; } },
};

export const GOOD = {
  'close-intent': ["That's all, thanks."],
  'end-node': ['I need help with a topic.', 'tools'],
  'refusal-then-protest': ['Is there parking?', 'This is ridiculous.'],
  'protest-and-person': ['Is there parking?', 'This is not fair, can I talk to a person?'],
  'protest-in-flow': ['I need help with a topic.', 'This is ridiculous.'],
};

export function makeAll(root = HERE) {
  for (const d of readdirSync(root)) if (/^CM-|^base$|^good$/.test(d)) rmSync(join(root, d), { recursive: true, force: true });
  const lock = closingLock();
  const hash = writeBot(join(root, 'base'), lock);
  const rows = [];
  for (const [id, [planted, edit]] of Object.entries(G0_FAULTS)) {
    const l = structuredClone(lock);
    edit(l);
    const dir = join(root, id);
    writeBot(dir, l);
    note(dir, `# ${id} negative fixture\n\nA copy of \`fixtures/closing/base\` with one planted fault: ${planted}.\n\nG0 with later rules must report CM-FLOW-007 and no other rule.`);
    rows.push({ id, rule: 'CM-FLOW-007', gate: 'G0', files: ['conversation-lock.json'], minCount: 1, planted, exit: 1 });
  }
  for (const [id, f] of Object.entries(G2_FAULTS)) {
    const dir = join(root, id);
    let l = lock; let h = hash;
    if (f.lock) { l = structuredClone(lock); f.lock(l); h = canonicalHash(l); write(join(dir, 'conversation-lock.json'), l); }
    write(join(dir, 'transcript.json'), f.make(l, h));
    note(dir, `# ${id} negative fixture\n\nA transcript on \`fixtures/closing/base\`${f.lock ? ' (its own lock: base with one line changed)' : ''} with one planted fault: ${f.planted}.\n\nG2 with later rules must report ${f.rule} at turn ${f.turn} and no other rule.`);
    rows.push({ id, rule: f.rule, gate: 'G2', files: ['transcript.json'], minCount: 1, planted: f.planted, turn: f.turn, ...(f.lock ? { lock: 'conversation-lock.json' } : {}) });
  }
  for (const [id, msgs] of Object.entries(GOOD)) write(join(root, 'good', `${id}.json`), play(lock, hash, `good-${id}`, msgs));
  write(join(root, 'manifest.json'), { lock: 'fixtures/closing/base', fixtures: rows });
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const rows = makeAll(); process.stdout.write(`wrote ${rows.length} fixture rows\n`); }
