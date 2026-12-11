// lib.mjs — test helper for the analytics fixtures (PLAN step 53; SPEC 31.7). Synthetic only: a desk lock built on the
// minimal fixture lock, four recorded-live sessions with hand-counted metrics, and a bot folder with a lock history.
// Nothing here is a real conversation.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { minimalLock } from '../lib/synthetic.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { tempDir } from '../lib/tmp.mjs';

const P = { class: 'default', decided: '2026-12-01' };
const H = (c) => c.repeat(64);

/** The desk lock: ask_hours (informational, with a negation), ask_topic (flow), book_room (content), a taxonomy. */
export function deskLock({ version = '1.0.0', rename = false } = {}) {
  const l = minimalLock();
  l.meta.version = version;
  l.approved_content.push({ key: 'answer.book', kind: 'answer', text: { en: 'You can book a room at the desk.' }, placement: { where: 'on_demand' }, provenance: P });
  const hours = l.intents.find((i) => i.id === 'ask_hours');
  hours.recogniser = { phrases: { en: ['opening hours', 'when are you open'] }, negations: { en: ['not'] }, corpus: { must_match: { en: [] }, must_not_match: { en: [] } } };
  const room = rename ? 'reserve_room' : 'book_room';
  l.intents.push({ id: room, kind: 'transactional', description: 'Book a room.', recogniser: { phrases: { en: ['book a room', 'room booking'] }, corpus: { must_match: { en: [] }, must_not_match: { en: [] } } }, handler: { kind: 'content', content_ref: 'answer.book' }, provenance: P });
  const paths = { ask_hours: 'desk.info.hours', ask_topic: 'desk.help.topic', [room]: 'desk.help.room' };
  for (const i of l.intents) i.taxonomy = paths[i.id];
  l.intent_taxonomy = {
    nodes: ['desk', 'desk.info', 'desk.info.hours', 'desk.help', 'desk.help.topic', 'desk.help.room'].map((path) => ({ path, description: path })),
    oos_corpus: { en: [] }, provenance: P,
    ...(rename ? { mappings: [{ from: 'book_room', to: ['reserve_room'], relation: 'exactMatch', date: '2026-12-01', change_note: 'Renamed.', decision_id: 'DEC-001' }] } : {}),
  };
  l.links = [{ id: 'desk_site', url: 'https://desk.example.org/rooms', label: { en: 'Rooms' }, provenance: P }];
  return l;
}

export const lockBytes = (lock) => Buffer.from(JSON.stringify(lock, null, 2) + '\n');
export const lockHashOf = (lock) => sha256(lockBytes(lock));

const CARD = (n) => ({ instanceId: `c-${n}`, component: 'handoff_card', input: {}, props: {}, a11y: { label: 'Pass your question to a person', role: 'dialog' }, bindings: {}, actions: [{ id: 'send', label: 'Send to the desk' }, { id: 'dismiss', label: 'Not now' }] });

/**
 * A recorded-live transcript from a compact script: ['u', text], ['a', text, { keys, route, components, closing,
 * fallback }], ['e', { kind, ...fields }]. Indices, times and states are filled in; states are claims (replay ignores them).
 */
export function transcript(id, lockHash, script, { day = '2026-11-30' } = {}) {
  const turns = script.map(([role, x, o = {}], index) => {
    const at = `${day}T10:${String(Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}Z`;
    const base = { index, role: role === 'u' ? 'user' : role === 'a' ? 'assistant' : 'event', at, state: 'free' };
    if (role === 'u') return { ...base, text: x, language: 'en', ...(o.redacted ? { redacted: o.redacted } : {}) };
    if (role === 'a') {
      return { ...base, language: 'en', route: o.route ?? 'model', text: x, contentKeys: o.keys ?? [], steps: [], toolCalls: [],
        components: (o.components ?? []).map((c, k) => (c === 'card' ? CARD(`${index}-${k}`) : c)), guard: [],
        ...(o.closing ? { closing: o.closing } : {}), ...(o.fallback ? { fallback: 'approved' } : {}) };
    }
    return { ...base, ...x };
  });
  return { transcriptVersion: '1.3.0', id, bot: 'minimal-desk', lockHash, engine: { version: '0.1.0' }, app: { manifestHash: H('a') },
    origin: 'recorded-live', session: { language: 'en', channel: 'web', startedAt: `${day}T10:00:00Z`, switches: {} }, turns };
}

const OPEN = ['a', "I'm an automated assistant for the test help desk. I can answer questions about our hours and topics. What would you like to know?", { route: 'canned', keys: ['disclosure.ai', 'opener.scope'] }];
const TOKEN = H('b');

/** The four hand-counted sessions (see metrics.test.mjs for every expected count). */
export function sessions(hash, room = 'book_room') {
  return [
    transcript('s1', hash, [OPEN,
      ['u', 'What are your opening hours?'],
      ['a', 'We are open from 10:00 to 18:00.'],
      ['u', 'Thanks, I need help with a topic.'],
      ['a', 'Which topic do you need help with, tools or rooms?', { route: 'flow', keys: ['ask.topic'] }],
      ['u', 'tools'],
      ['a', 'Thanks. A person at the desk can help with that topic. Is there anything else I can help with?', { route: 'flow', keys: ['answer.topic', 'closing.done'] }]]),
    transcript('s2', hash, [OPEN,
      ['u', 'I need help with a room booking'],
      ['a', 'Which topic do you need help with, tools or rooms?', { route: 'flow', keys: ['ask.topic'] }],
      ['u', 'the blue one'],
      ['a', "Sorry, I didn't catch that. Tools or rooms?", { route: 'flow', keys: ['repair.nm1'] }]]),
    transcript('s3', hash, [OPEN,
      ['u', 'I am not asking about opening hours. Something else entirely.'],
      ['a', "I can't help with that here, but a person at the desk can.", { route: 'canned', keys: ['fallback.generic'] }],
      ['u', 'Can I book a room?'],
      ['a', 'You can book a room at the desk.', { route: 'canned', keys: ['answer.book'] }],
      ['u', 'I want to talk to a person'],
      ['a', 'I can pass your question to a person at the desk.', { components: ['card'] }],
      ['e', { kind: 'gesture', componentId: 'handoff_card', instanceId: 'c-6-0', action: 'send', payload: {}, tokenHash: TOKEN }],
      ['e', { kind: 'commit', commitment: 'send_handoff', instanceId: 'c-6-0', gestureTurn: 7, result: 'ok' }],
      ['e', { kind: 'handoff', channel: 'desk', payload: { intent: room, reason: 'user-request', language: 'en' } }],
      ['a', 'Your question is with the desk now.', { route: 'canned', keys: ['handoff.done'] }]]),
    transcript('s4', hash, [OPEN,
      ['u', 'Can I book a room?'],
      ['a', 'You can book a room at the desk.', { route: 'canned', keys: ['answer.book'] }],
      ['u', 'Can I book a room please?'],
      ['a', 'You can book a room at the desk.', { route: 'canned', keys: ['answer.book'] }]]),
  ];
}

/** A bot folder with the lock, its sha file and every given lock in .lock-history/; returns { dir, logs }. */
export function makeBot(lock, { history = [lock], transcripts = [] } = {}) {
  const dir = tempDir('cm-analytics-');
  const bytes = lockBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  mkdirSync(join(dir, '.lock-history'), { recursive: true });
  for (const h of history) writeFileSync(join(dir, '.lock-history', `${lockHashOf(h)}.json`), lockBytes(h));
  const logs = join(dir, 'logs');
  mkdirSync(logs, { recursive: true });
  for (const t of transcripts) writeFileSync(join(logs, `${t.id}.json`), JSON.stringify(t, null, 2));
  return { dir, logs };
}

/** A Map of lock hash -> lock, as the CLI builds it from .lock-history/. */
export const historyOf = (...locks) => new Map(locks.map((l) => [lockHashOf(l), l]));
