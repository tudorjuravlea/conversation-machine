// redact.test.mjs — deterministic redaction at ingestion (SPEC 31.7; D-112; PLAN step 53). Synthetic values only.
//   - an e-mail the user typed and the assistant echoed, a phone in a hand-off payload and in a card's props, a URL not
//     in `links`, and money, a date, a time and a plain number never reach the store; each becomes its typed
//     placeholder; a URL in `links` stays;
//   - a runtime placeholder ([email#1]) becomes the typed one; every digest and token hash is dropped;
//   - ids in payloads (an option id, a state, a content key) are kept, so the store still replays;
//   - the same transcript gives the same bytes twice, and each batch records the engine version and the profiles' hash;
//   - a transcript under a lock missing from the history is counted as unknown_lock and not stored.
import test from 'node:test';
import assert from 'node:assert/strict';
import { redact, ingest, ENGINE_VERSION } from '../../scripts/lib/analytics.mjs';
import { canonicalize } from '../../scripts/lib/canonical.mjs';
import { deskLock, lockHashOf, transcript, historyOf } from './lib.mjs';

const lock = deskLock();
const hash = lockHashOf(lock);
const DIGEST = 'c'.repeat(64);

function planted() {
  return transcript('r1', hash, [
    ['a', 'Hello. What would you like to know?', { route: 'canned', keys: ['disclosure.ai', 'opener.scope'] }],
    ['u', 'Write to me at sam.lee@example.net or call +32 470 12 34 56. My other address is [email#1].', { redacted: [{ shape: 'email', span: [70, 79], digest: DIGEST }] }],
    ['a', 'I will write to sam.lee@example.net. See https://other.example.com/page or https://desk.example.org/rooms.'],
    ['u', 'We are 3 people on 14 March at 10:00 and can pay 40.00 EUR.'],
    ['a', 'I can pass your question to a person at the desk.', { components: [{ instanceId: 'c-1', component: 'handoff_card', input: { lead: 'Call +32 470 12 34 56' }, props: { note: 'sam.lee@example.net' }, a11y: { label: 'Pass your question to a person', role: 'dialog' }, bindings: {}, actions: [{ id: 'send', label: 'Send to the desk', tokenHash: DIGEST }] }] }],
    ['e', { kind: 'gesture', componentId: 'handoff_card', instanceId: 'c-1', action: 'send', payload: { contact: '+32 470 12 34 56', choice: 'tools' }, tokenHash: DIGEST, redacted: [{ field: 'contact', placeholder: '[phone#1]', digest: DIGEST }] }],
    ['e', { kind: 'handoff', channel: 'desk', payload: { intent: 'ask_topic', reason: 'call +32 470 12 34 56', language: 'en', contact: '[phone#1]' } }],
  ]);
}

test('no raw e-mail, phone, URL or figure reaches the store; the echo is replaced as well', () => {
  const r = redact(planted(), lock);
  // Turn times (`at`) and the session start are structural and kept; everything else is scanned.
  const bytes = JSON.stringify(r.turns.map(({ at, ...x }) => x));
  for (const raw of ['sam.lee', 'example.net', '470', '34 56', 'other.example.com', '40.00', '14 March', '10:00', DIGEST]) assert.ok(!bytes.includes(raw), raw);
  assert.equal(r.turns[1].text, 'Write to me at <EMAIL> or call <PHONE>. My other address is <EMAIL>.');
  assert.equal(r.turns[2].text, 'I will write to <EMAIL>. See <URL> or https://desk.example.org/rooms.');
  assert.equal(r.turns[3].text, 'We are <NUM> people on <DATE> at <TIME> and can pay <MONEY>.');
  assert.equal(r.turns[4].components[0].input.lead, 'Call <PHONE>');
  assert.equal(r.turns[4].components[0].props.note, '<EMAIL>');
  assert.equal(r.turns[5].payload.contact, '<PHONE>');
  assert.equal(r.turns[6].payload.reason, 'call <PHONE>');
  assert.equal(r.turns[6].payload.contact, '<PHONE>');
});

test('runtime placeholders become typed; digests and token hashes are dropped; ids are kept', () => {
  const r = redact(planted(), lock);
  assert.deepEqual(r.turns[1].redacted, [{ shape: 'email', span: [15, 22] }]);
  assert.deepEqual(r.turns[5].redacted, [{ field: 'contact', placeholder: '<PHONE>' }]);
  assert.equal(r.turns[5].tokenHash, undefined);
  assert.equal(r.turns[4].components[0].actions[0].tokenHash, undefined);
  assert.equal(r.turns[5].payload.choice, 'tools');
  assert.equal(r.turns[6].payload.intent, 'ask_topic');
  assert.deepEqual(r.turns[0].contentKeys, ['disclosure.ai', 'opener.scope']);
  assert.equal(r.lockHash, hash);
  assert.equal(r.turns[1].at, planted().turns[1].at);
});

test('an echo the shape scan alone would miss: a value redacted from a user turn is replaced wherever it recurs', () => {
  const t = planted();
  // The assistant spells the address back as "sam.lee at example.net": the link finder takes only the domain there
  // (a spoken "at" needs a spoken dot too), so the local part would survive without the echo pass.
  t.turns[1].text = 'Write to sam.lee@example.net please.';
  t.turns[2].text = 'Noted: sam.lee at example.net.';
  const r = redact(t, lock);
  assert.equal(r.turns[1].text, 'Write to <EMAIL> please.');
  assert.equal(r.turns[2].text, 'Noted: <EMAIL> at <URL>.');
});

test('redaction is deterministic and each batch records its engine and profiles', () => {
  assert.equal(canonicalize(redact(planted(), lock)), canonicalize(redact(planted(), lock)));
  const a = ingest({ lock, history: historyOf(lock), transcripts: [planted()], created: '2026-12-01' });
  const b = ingest({ lock, history: historyOf(lock), transcripts: [planted()], created: '2026-12-01' });
  assert.equal(canonicalize(a), canonicalize(b));
  assert.equal(a.batch.redaction.engine_version, ENGINE_VERSION);
  assert.match(a.batch.redaction.profiles_sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(a.batch.retention, { turns_days: 30, aggregates_days: 365 });
  assert.match(a.batch.batch, /^2026-12-01-[0-9a-f]{12}$/);
  assert.ok(!JSON.stringify(a).includes('sam.lee'));
});

test('a transcript whose lock is not in the history is counted as unknown_lock and not stored', () => {
  const stray = { ...planted(), id: 'r2', lockHash: 'f'.repeat(64) };
  const r = ingest({ lock, history: historyOf(lock), transcripts: [planted(), stray], created: '2026-12-01', retention: { turns_days: 7, aggregates_days: 90 } });
  assert.equal(r.unknown_lock, 1);
  assert.equal(r.batch.unknown_lock, 1);
  assert.deepEqual(r.batch.transcripts.map((t) => t.id), ['r1']);
  assert.deepEqual(r.batch.retention, { turns_days: 7, aggregates_days: 90 });
  assert.ok(!JSON.stringify(r).includes('sam.lee'));
});

test('a privacy-field value still replays from the store: the entry keeps a span on its typed placeholder (F-077)', async () => {
  // The practice bot's booking transcript types a name and an e-mail at the flow's ask nodes; the runtime stored
  // placeholders with field entries. Read-only use of examples/: the lock and the transcript are not changed.
  const { readFileSync } = await import('node:fs');
  const { parseStrict } = await import('../../scripts/lib/json.mjs');
  const { replay } = await import('../../scripts/lib/replay.mjs');
  const { metrics } = await import('../../scripts/lib/analytics.mjs');
  const root = new URL('../../examples/makerspace/', import.meta.url);
  const mk = parseStrict(readFileSync(new URL('conversation-lock.json', root)));
  const t = { ...parseStrict(readFileSync(new URL('transcripts/mk-book-en.json', root))), origin: 'recorded-live' };
  const r = redact(t, mk);
  const fielded = r.turns.filter((x) => x.role === 'user' && (x.redacted ?? []).some((e) => e.field));
  assert.ok(fielded.length >= 1);
  for (const x of fielded) for (const e of x.redacted) assert.match(x.text.slice(e.span[0], e.span[1]), /^<[A-Z]+>$/);
  assert.deepEqual(replay(mk, r).errors, []);
  const m = metrics({ lock: mk, store: [{ batch: 'b', transcript: r }], history: new Map([[t.lockHash, mk]]) });
  assert.equal(m.per_intent.find((x) => x.intent === 'book_induction').outcomes.success, 1);
});

test('M6-EVAL E6-17: a spelled-out address is redacted whole, and a figure inside a word takes the whole word', () => {
  const r = redact(transcript('r17', hash, [
    ['a', 'Hello. What would you like to know?', { route: 'canned', keys: ['disclosure.ai', 'opener.scope'] }],
    ['u', 'My email is jane dot doe at example dot com and my password hunter2 works.'],
  ]), lock);
  assert.equal(r.turns[1].text, 'My email is <EMAIL> and my password <NUM> works.');
  for (const raw of ['jane', 'doe', 'hunter']) assert.ok(!r.turns[1].text.includes(raw), raw);
});
