// lib.mjs — PLAN step 48 test helper: the minimal lock (fixtures/lock/minimal) with what SPEC 31.11 K2 and K3 add at
// runtime: a closing `bye` (next step, closing line, no link and no card, so the canned text is exactly its lines),
// played by a `close` handler intent in `free` and by the end node pick_topic/done; a `protest` trigger offering the
// hand-off (D-128); and a content intent whose canned line is a refusal (the "gap line" of the PLAN test).
// The schema version stays 1.0.0, so the "1.5.0+" rules of the other M6 groups write SKIP on it (D-092).
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minimalLock } from '../lib/synthetic.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';

const MINIMAL = fileURLToPath(new URL('../lock/minimal/', import.meta.url));

/** Write `lock` as a bot folder at `dir`: canonical lock, its hash file, and the minimal lock's sources and capture. */
export function writeBot(dir, lock) {
  mkdirSync(dir, { recursive: true });
  for (const sub of ['sources', 'capture']) cpSync(join(MINIMAL, sub), join(dir, sub), { recursive: true });
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  return sha256(bytes);
}

const P = { class: 'default', decided: '2026-12-01' };
const corpus = (yes, no) => ({ must_match: { en: yes }, must_not_match: { en: no } });

export const PROTEST_PHRASES = ['not fair', 'unfair', 'ridiculous', 'makes no sense', 'really annoyed', 'so frustrating', 'useless',
  'no help at all', 'unacceptable', "don't accept that", 'kidding me', 'angry about', 'absurd', 'is a joke', 'furious', 'waste of time', 'seriously',
  'thanks for nothing'];

export function closingLock() {
  const l = minimalLock();
  l.approved_content.push(
    { key: 'close.next', kind: 'answer', text: { en: 'You can come back to the desk with another question at any time.' }, placement: { where: 'on_demand' }, provenance: P },
    { key: 'close.line', kind: 'closing', text: { en: 'Thank you for visiting. Goodbye.' }, placement: { where: 'on_demand' }, provenance: P },
  );
  l.closings = [{ id: 'bye', next_step_ref: 'close.next', line_ref: 'close.line', provenance: P }];
  // The end node of the topic flow closes with it: no content_ref of its own (CM-FLOW-007).
  const done = l.flows[0].nodes.find((n) => n.id === 'done');
  const doneKey = done.content_ref;
  delete done.content_ref;
  done.closing = 'bye';
  const dc = l.approved_content.find((c) => c.key === doneKey);
  dc.placement = { where: 'on_demand' };
  l.intents.push(
    { id: 'close_chat', kind: 'transactional', description: 'The user ends the conversation.',
      recogniser: { phrases: { en: ["that's all", 'goodbye', 'nothing else'] },
        corpus: corpus(["That's all, thanks.", 'Goodbye!', 'Nothing else, thank you.'], ['When are you open?', 'Is that all the topics?', 'Hello there.']) },
      handler: { kind: 'close', closing: 'bye' }, provenance: P },
    { id: 'ask_parking', kind: 'transactional', description: 'Parking near the desk, which the desk does not cover.',
      recogniser: { phrases: { en: ['parking'] }, corpus: corpus(['Is there parking?', 'Where is the parking?', 'Any parking nearby?'], ['When are you open?', 'Hello there.', 'Can I park my questions here?']) },
      handler: { kind: 'content', content_ref: 'fallback.offtopic' }, provenance: P },
  );
  l.scope.in[0].intents.push('close_chat', 'ask_parking');
  const ur = l.escalation.triggers.find((t) => t.kind === 'user-request');
  l.escalation.triggers.push({ id: 'protest', kind: 'protest', action: 'offer-handoff', channel: ur.channel, content_ref: ur.content_ref, before_any_question: false,
    recogniser: { phrases: { en: PROTEST_PHRASES }, negations: { en: ['not annoyed', 'not angry'] },
      corpus: corpus(['This is ridiculous.', "That's not fair.", 'You are useless.'], ['Thanks, that helps.', 'When are you open?', "I'm not annoyed, just asking."]) },
    provenance: P });
  return l;
}
