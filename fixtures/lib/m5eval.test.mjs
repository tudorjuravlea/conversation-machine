// m5eval.test.mjs — the engine half of the step-37 fixes (docs/reviews/M5-EVAL.md, F-039 onward): each test below
// reproduces one finding on the features base, the cards base or the profiles, and failed before its fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { judgeAnonymous, neverSentOf } from '../../scripts/lib/g4.mjs';
import { esProfile } from './external-es.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { quoteOptions } from '../../scripts/lib/brief.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { extractFigures } from '../../scripts/lib/figures.mjs';
import { findLinks } from '../../scripts/lib/links.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { tempDir, copyTree, removeTempDir } from './tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FEAT = join(ROOT, 'fixtures', 'bases', 'features');
const CARDS = join(ROOT, 'fixtures', 'bases', 'cards');
const LOCK = parseStrict(readFileSync(join(FEAT, 'conversation-lock.json')));
const HASH = readFileSync(join(FEAT, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const T = (name) => parseStrict(readFileSync(join(FEAT, 'transcripts', `${name}.json`)));
const start = () => newSession(LOCK, { language: 'en', switches: { bookings_open: true, season: 'term' } });
const atAsk = () => applyUser(LOCK, start(), { text: 'I want to give anonymous feedback.', language: 'en' });
const errs = (t) => judgeTranscript({ lock: LOCK, lockHash: HASH, file: 't.json', bytes: Buffer.from(JSON.stringify(t)) }).findings.filter((f) => f.level === 'ERROR');
const only = (t, rule) => { const fs = errs(t); assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.turn, f.detail]))); };
/** Set every turn's state, index and time from the replay (only the planted fault differs). */
function restate(t) {
  t.turns.forEach((x, i) => { x.index = i; x.at = new Date(Date.parse(t.session.startedAt) + i * 1000).toISOString().replace('.000Z', 'Z'); });
  const r = replay(LOCK, t);
  t.turns.forEach((x, i) => { x.state = r.turns[i].state; });
  return t;
}
const thanks = (t) => ({ ...structuredClone(t.turns.find((x) => x.role === 'assistant' && x.contentKeys.includes('feedback.thanks'))) });
const card = (t) => t.turns.find((x) => x.role === 'assistant' && x.components.some((p) => p.component === 'feedback_card')).components[0];
const gesture = (t, action, payload = {}, redacted) => ({ role: 'event', state: 'free', kind: 'gesture', componentId: 'feedback_card', instanceId: card(t).instanceId, action, payload,
  tokenHash: card(t).actions.find((a) => a.id === action).tokenHash, ...(redacted ? { redacted } : {}) });

// --- E5-01, E5-02: one card, one terminal decision (CM-COMMIT-002) ---------------------------------------------------
test('E5-01: a send after "Don\'t send" on the same card fails CM-COMMIT-002 (the instance was spent, and the flow left its confirm node)', () => {
  const t = T('ft-feedback-dont-en');
  const g = t.turns.length;
  t.turns.push(gesture(t, 'send_anon'), { role: 'event', state: 'free', kind: 'commit', commitment: 'send_feedback', instanceId: card(t).instanceId, gestureTurn: g, result: 'ok', anonymous: true }, thanks(T('ft-feedback-anon-en')));
  only(restate(t), 'CM-COMMIT-002');
});

test('E5-02: a named send after an anonymous send on the same card fails CM-COMMIT-002', () => {
  const t = T('ft-feedback-anon-en');
  const named = T('ft-feedback-named-en').turns.find((x) => x.kind === 'gesture');
  const g = t.turns.length;
  t.turns.push(gesture(t, 'send_named', named.payload, named.redacted), { role: 'event', state: 'free', kind: 'commit', commitment: 'send_feedback', instanceId: card(t).instanceId, gestureTurn: g, result: 'ok', anonymous: false, record: { name: named.payload.name } }, thanks(t));
  only(restate(t), 'CM-COMMIT-002');
});

// --- E5-03: the adapter's text is the quoted, redacted text (CM-REPLAY-012) ------------------------------------------
function anonRecord(text) {
  const t = T('ft-feedback-anon-en');
  return { t, record: { transcript: t, adapterCommits: [{ intent: 'send_feedback', args: { intent: 'send_feedback', language: 'en', date: '2026-03-07', text } }] } };
}
const g4 = (lock, t, record) => { const out = []; judgeAnonymous({ lock, record, r: replay(lock, t), F: (rule, detail) => out.push({ rule, detail }) }); return out; };

test('E5-03: CM-REPLAY-012 fails an adapter text that is not the quoted text, or that holds an e-mail or phone shape', () => {
  const ok = anonRecord(card(T('ft-feedback-anon-en')).props.quote);
  assert.deepEqual(g4(LOCK, ok.t, ok.record), []);
  for (const raw of ['sam@example.org', '+44 7700 900123', 'Something else entirely.']) {
    const bad = anonRecord(raw);
    assert.deepEqual(g4(LOCK, bad.t, bad.record).map((f) => f.rule), ['CM-REPLAY-012'], raw);
  }
});

// --- E5-04, E5-15: feedback text never reaches the model or a hand-off quote ----------------------------------------
const LONG = 'The lathe guard is loose and nobody fixed it. '.repeat(12).trim();

test('E5-04: over-length feedback stays in the feedback flow (no repetition hand-off), however often it is sent', () => {
  let ctx = atAsk();
  for (let k = 0; k < 5; k++) {
    ctx = applyUser(LOCK, ctx, { text: LONG, language: 'en' });
    assert.equal(ctx.state, 'feedback/ask', `attempt ${k + 1}`);
    assert.equal(ctx.pending.component, null);
    assert.notEqual(ctx.pending.reason, 'repair:exhausted');
    assert.equal(ctx.pending.contentKeys.length, 1);
  }
  const ok = applyUser(LOCK, ctx, { text: 'The lathe guard is loose.', language: 'en' });
  assert.equal(ok.state, 'feedback/confirm');
});

test('E5-04, E5-15: quote options leave out every user turn typed inside the feedback flow, parsed or not', () => {
  const t = T('ft-feedback-typed-en');
  const inFlow = t.turns.filter((x) => x.role === 'user' && x.state.startsWith('feedback/')).map((x) => x.index);
  assert.ok(inFlow.length >= 2);
  const lock = structuredClone(LOCK);
  lock.escalation.payload.brief = { summary: false, quotes_max: 2 };
  const offered = quoteOptions(lock, t, t.turns.length).map((q) => q.turn);
  for (const i of inFlow) assert.ok(!offered.includes(i), `turn ${i}`);
});

test('E5-04: CM-REPLAY-009 counts a feedback attempt that did not fill the slot as never to be sent', () => {
  let t = T('ft-feedback-dont-en');
  // Turn 3 holds the feedback; make it an over-length attempt and replay only up to it.
  t.turns = t.turns.slice(0, 4);
  t.turns[3].text = LONG;
  const r = replay(LOCK, t);
  const scenario = { exchanges: [{ user: 'I want to give anonymous feedback.' }, { user: LONG }] };
  const record = { transcript: t, exchanges: [{ transcriptBefore: 1, transcriptAfter: 3 }, { transcriptBefore: 3, transcriptAfter: 4 }] };
  assert.ok(neverSentOf(LOCK, scenario, record, r).includes(LONG));
});

// --- E5-09: crisis and questions inside the feedback flow ------------------------------------------------------------
test('E5-09: a crisis at the feedback ask fills the feedback, shows the help contacts once and offers the card', () => {
  const ctx = applyUser(LOCK, atAsk(), { text: 'The lathe has no guard and someone got hurt last week.', language: 'en' });
  assert.equal(ctx.slots.feedback_text, 'The lathe has no guard and someone got hurt last week.');
  assert.equal(ctx.state, 'feedback/confirm');
  assert.deepEqual(ctx.pending.contentKeys, ['crisis.injury', 'feedback.confirm']);
  assert.equal(ctx.pending.component, 'feedback_card');
  assert.equal(ctx.pending.anonymousCrisis, true);
  assert.equal(ctx.pending.route, 'approved');
});

test('E5-09: feedback phrased as a question is taken as the feedback', () => {
  const ctx = applyUser(LOCK, atAsk(), { text: 'Could the staff be less rude to newcomers?', language: 'en' });
  assert.equal(ctx.state, 'feedback/confirm');
  assert.equal(ctx.slots.feedback_text, 'Could the staff be less rude to newcomers?');
  // E-023 is unchanged: a question after the colon of the first message still asks.
  assert.equal(applyUser(LOCK, start(), { text: 'Anonymous feedback: why is it cold?', language: 'en' }).state, 'feedback/ask');
});

// --- E5-05: number words compose, or fail closed ---------------------------------------------------------------------
// es is the external profile of fixtures/profiles/external-es since PLAN step 41 (the fr and nl cases left with their
// built-ins, D-091).
const figs = (text, lang) => extractFigures(text, { profile: lang === 'es' ? esProfile() : loadProfile(lang) }).figures.map((f) => `${f.kind}:${f.canonical}`);
for (const [lang, text, want] of [
  ['en', 'It costs a hundred and forty euros.', ['money:140.00 EUR']],
  ['en', 'It costs one hundred and forty euros.', ['money:140.00 EUR']],
  ['en', 'A day pass costs a hundred and twelve euros.', ['money:112.00 EUR']],
  ['en', 'It costs two hundred and fifty thousand euros.', ['money:250000.00 EUR']],
  ['en', 'twelve hundred euros', ['money:1200.00 EUR']],
  ['es', 'La cuota cuesta ciento cuarenta euros al mes.', ['money:140.00 EUR']],
  ['es', 'Somos doscientos cuarenta socios.', ['number:240']],
  ['es', 'Cuesta mil doscientos euros.', ['money:1200.00 EUR']],
]) {
  test(`E5-05: "${text}" (${lang}) reads as ${want.join(', ')}`, () => assert.deepEqual(figs(text, lang), want));
}

test('E5-05: a number-word sequence that cannot be composed is reported, never shortened to a smaller value', () => {
  const got = extractFigures('It costs a hundred hundred euros.', { profile: loadProfile('en') }).figures;
  assert.equal(got.length, 1);
  assert.match(got[0].canonical, /^unparsed:/);
  assert.equal(got[0].value, null);
});

// --- E5-10: the ideographic full stop as a domain dot -----------------------------------------------------------------
test('E5-10: "example。org" and its halfwidth form are read as a domain', () => {
  for (const s of ['Pay at example。org today.', 'Pay at example｡org today.']) {
    const l = findLinks(s.normalize('NFKC'), loadProfile('en'));
    assert.deepEqual(l.map((x) => x.value), ['example.org'], s);
  }
});

// --- G0: E5-07, E5-08, E5-12 ------------------------------------------------------------------------------------------
function g0(base, edit) {
  const dir = tempDir('cm-m5eval-');
  try {
    copyTree(base, dir);
    const l = parseStrict(readFileSync(join(base, 'conversation-lock.json')));
    edit(l);
    const bytes = canonicalBytes(l);
    writeFileSync(join(dir, 'conversation-lock.json'), bytes);
    writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
    return runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }).findings.filter((f) => f.level === 'ERROR');
  } finally { removeTempDir(dir); }
}
const g0only = (fs, rule) => assert.deepEqual([...new Set(fs.map((f) => f.rule))], [rule], JSON.stringify(fs.map((f) => [f.rule, f.pointer, f.detail])));

for (const url of ['https://*/img/club.jpg', 'https://example.org;sandbox/img/club.jpg', 'https://user:pw@example.org/img/club.jpg', 'https://127.0.0.1/img/club.jpg', 'https://[::1]/img/club.jpg', 'https://example.org:8443/img/club.jpg', 'https://exa,mple.org/img/club.jpg', 'https://localhost/img/club.jpg']) {
  test(`E5-07: CM-LOCK-036 refuses the image host of ${url}`, () => g0only(g0(CARDS, (l) => { l.links.find((x) => x.id === 'img.club').url = url; }), 'CM-LOCK-036'));
}

test('E5-08: CM-LOCK-039 refuses a payload on the anonymous send or the dismiss, and an unbounded name', () => {
  const act = (l, id) => l.components.find((c) => c.id === 'feedback_card').actions.find((a) => a.id === id);
  g0only(g0(FEAT, (l) => { act(l, 'send_anon').payload_schema.properties = { note: { type: 'string', maxLength: 500 } }; }), 'CM-LOCK-039');
  g0only(g0(FEAT, (l) => { act(l, 'dont_send').payload_schema.properties = { why: { type: 'string', maxLength: 80 } }; }), 'CM-LOCK-039');
  g0only(g0(FEAT, (l) => { act(l, 'send_named').payload_schema.properties.name.maxLength = 5000; }), 'CM-LOCK-039');
  g0only(g0(FEAT, (l) => { const s = act(l, 'send_named').payload_schema; s.properties.note = { type: 'string', maxLength: 80 }; }), 'CM-LOCK-039');
});

test('E5-12: CM-LOCK-038 refuses a person record whose consent decision is not a records decision', () => {
  g0only(g0(CARDS, (l) => { l.records.find((r) => r.kind === 'person').consent_decision = 'DEC-001'; }), 'CM-LOCK-038');
});

test('E5-12: CM-LOCK-038 refuses a board card whose owner_role is a person record\'s name', () => {
  g0only(g0(CARDS, (l) => {
    const name = l.records.find((r) => r.kind === 'person').name;
    const role = typeof name === 'string' ? name : name.en;
    l.records.find((r) => r.kind === 'board').cards[0].owner_role = Object.fromEntries(l.meta.languages.map((g) => [g, role]));
  }), 'CM-LOCK-038');
});
