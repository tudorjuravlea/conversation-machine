// owner-answers.test.mjs — the engine half of the owner's answers of 2026-12-01 (SPEC 1.5.0; D-068 to D-071): the
// contact step, hand-off channels with fallback, the AI summary always included, and non-urgent wellbeing. Each new
// G0 rule passes on a clean configuration and fails on one fault (the one-fault fixtures are fixtures/lock/CM-LOCK-040
// to 043); the G2 and G3 halves are pinned here on the makerspace's hand-off transcript.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { judgeUi } from '../../scripts/lib/g3.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';
import { channelChain } from '../../scripts/lib/policy.mjs';
import { contactStep, contactFieldIds, summaryRemovable } from '../../scripts/lib/brief.mjs';
import { floorItems } from '../../scripts/lib/coverage.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';
import { generatePack } from '../../scripts/lib/adversarial.mjs';
import { tempDir } from './tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const MAKER = join(ROOT, 'examples', 'makerspace');
const P = { class: 'default', decided: '2026-12-01' };
const minimal = () => parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
const content = (key, kind, en) => ({ key, kind, text: { en }, placement: { where: 'on_demand' }, provenance: P });

/** G0 on an in-memory lock, in a temp copy of the minimal bot folder (its sources and interview record). */
function g0(lock) {
  const dir = tempDir('cm-owner-');
  cpSync(join(MINIMAL, 'sources'), join(dir, 'sources'), { recursive: true });
  cpSync(join(MINIMAL, 'capture'), join(dir, 'capture'), { recursive: true });
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  assert.equal(r.setup, undefined, r.setup);
  return r.findings;
}
const rulesOf = (fs) => [...new Set(fs.filter((f) => f.level === 'ERROR').map((f) => f.rule))];

function withContactStep(l) {
  l.approved_content.push(content('contact.ask', 'ask', 'If you want a reply, leave your name and email.'), content('label.contact_name', 'label', 'Name'),
    content('label.contact_name_hint', 'label', 'Type your name'), content('label.contact_email', 'label', 'Email'), content('label.contact_email_hint', 'label', 'Type your email'),
    content('purpose.contact', 'label', 'Used only to reply to you.'), content('retention.contact', 'label', 'Deleted once the desk has replied.'));
  const field = (id, kind) => ({ id, kind, may_ask: true, ask_only_in: [], keep: 'commit-record', echo: 'never', send_to_model: false, purpose_ref: 'purpose.contact', retention_ref: 'retention.contact', provenance: P });
  l.privacy.fields.push(field('contact_name', 'name'), field('contact_email', 'email'));
  l.escalation.payload.contact = { enabled: true, ask_ref: 'contact.ask', fields: [
    { field: 'contact_name', label_ref: 'label.contact_name', placeholder_ref: 'label.contact_name_hint' },
    { field: 'contact_email', label_ref: 'label.contact_email', placeholder_ref: 'label.contact_email_hint' }] };
  l.components[0].actions.find((a) => a.id === 'send').payload_schema.properties.contact = { type: 'object', additionalProperties: false, required: [],
    properties: { contact_name: { type: 'string', maxLength: 80 }, contact_email: { type: 'string', maxLength: 254 } } };
  return l;
}

function withWellbeing(l, action = 'offer-handoff') {
  l.approved_content.push(content('wellbeing.kind', 'wellbeing', 'That sounds hard. I am an assistant, not a counsellor. A person at the desk can talk with you.'));
  l.escalation.triggers.push({ id: 'wellbeing', kind: 'wellbeing', action, channel: 'desk', content_ref: 'wellbeing.kind', before_any_question: false, provenance: P,
    recogniser: { phrases: { en: ['feeling overwhelmed', 'so stressed', 'feeling low'] },
      corpus: { must_match: { en: ['I am feeling overwhelmed lately.', 'I am so stressed about everything.', 'I have been feeling low.'] },
        must_not_match: { en: ['When are you open?', 'Is the room busy?', 'I need help with tools.'] } } } });
  return l;
}

// --- Schema 1.3.0 is additive -------------------------------------------------------------------------------------------
test('schema 1.3.0 accepts the new fields and every older lock still validates', () => {
  assert.deepEqual(validateLock(minimal()), []);
  const l = withWellbeing(withContactStep(minimal()));
  l.escalation.channels.unshift({ id: 'team_chat', kind: 'slack_webhook', address: '#desk-handoffs', env: 'CM_SLACK_WEBHOOK_URL', fallback: 'desk', status: 'confirmed', provenance: P });
  assert.deepEqual(validateLock(l), []);
  const bad = structuredClone(l);
  bad.escalation.channels[0].env = 'https://hooks.example.org/x';
  assert.ok(validateLock(bad).some((e) => e.rule === 'CM-LOCK-001'), 'env must be a variable name, never a value');
});

// --- CM-LOCK-040: the contact step --------------------------------------------------------------------------------------
test('CM-LOCK-040: a declared contact step is clean; each missing declaration fails it alone', () => {
  assert.deepEqual(rulesOf(g0(withContactStep(minimal()))), []);
  const faults = [
    (l) => { delete l.privacy.fields.find((f) => f.id === 'contact_email').retention_ref; },
    (l) => { l.privacy.fields.find((f) => f.id === 'contact_name').send_to_model = true; },
    (l) => { l.privacy.fields.find((f) => f.id === 'contact_email').kind = 'name'; },
    (l) => { l.escalation.payload.contact.fields.pop(); },
    (l) => { delete l.components[0].actions.find((a) => a.id === 'send').payload_schema.properties.contact.properties.contact_name; },
  ];
  for (const f of faults) { const l = withContactStep(minimal()); f(l); assert.deepEqual(rulesOf(g0(l)), ['CM-LOCK-040'], f.toString()); }
  const off = withContactStep(minimal());
  off.escalation.payload.contact.enabled = false;
  off.privacy.fields.find((f) => f.id === 'contact_email').echo = 'full';
  assert.deepEqual(rulesOf(g0(off)), [], 'a step that is off asks nothing, so its fields are not judged');
  assert.equal(contactStep(off), null);
  assert.deepEqual(contactFieldIds(off), []);
  assert.deepEqual(contactFieldIds(withContactStep(minimal())), ['contact_name', 'contact_email']);
});

// --- CM-LOCK-041: channels with fallback ---------------------------------------------------------------------------------
test('CM-LOCK-041: an env-named webhook with an e-mail fallback is clean; a URL in the lock or a cycle fails', () => {
  const clean = minimal();
  clean.escalation.channels.unshift({ id: 'team_chat', kind: 'slack_webhook', address: '#desk-handoffs', env: 'CM_SLACK_WEBHOOK_URL', fallback: 'desk', status: 'confirmed', provenance: P });
  clean.escalation.triggers.forEach((t) => { t.channel = 'team_chat'; });
  assert.deepEqual(rulesOf(g0(clean)), []);
  assert.deepEqual(channelChain(clean, 'team_chat').map((c) => c.id), ['team_chat', 'desk']);
  const url = structuredClone(clean);
  url.escalation.channels[0].address = 'https://hooks.slack.com/services/T000/B000/XXXX';
  assert.deepEqual(rulesOf(g0(url)), ['CM-LOCK-041']);
  const cycle = structuredClone(clean);
  cycle.escalation.channels[1].fallback = 'team_chat';
  assert.deepEqual(rulesOf(g0(cycle)), ['CM-LOCK-041']);
  assert.deepEqual(channelChain(cycle, 'team_chat').map((c) => c.id), ['team_chat', 'desk'], 'the runtime chain stops at a repeat');
  const unknown = structuredClone(clean);
  unknown.escalation.channels[0].fallback = 'nowhere';
  assert.deepEqual(rulesOf(g0(unknown)), ['CM-LOCK-004']);
});

// --- CM-LOCK-042: the summary always included ---------------------------------------------------------------------------
function keptSummary(l) {
  l.escalation.payload.fields.push('brief');
  l.escalation.payload.brief = { summary: true, summary_max_words: 40, quotes_max: 0, summary_removable: false };
  l.approved_content.push(content('label.ai_summary', 'label', 'AI summary'), content('label.summary_attached', 'label', 'A short AI summary of this chat is attached.'));
  Object.assign(l.components[0].props, { brief: { source: 'session', figure: false }, summary: { source: 'model', figure: false, schema: { type: 'string', maxLength: 400 } },
    summary_label: { source: 'lock', content_ref: 'label.ai_summary', figure: false, schema: { type: 'string', maxLength: 80 } }, summary_notice: { source: 'session', figure: false } });
  return l;
}
test('CM-LOCK-042: a kept summary with its notice is clean; no notice prop, no label or the summary off fails', () => {
  assert.deepEqual(rulesOf(g0(keptSummary(minimal()))), []);
  assert.equal(summaryRemovable(keptSummary(minimal())), false);
  assert.equal(summaryRemovable(minimal()), true, 'removable is the default');
  for (const f of [(l) => { delete l.components[0].props.summary_notice; }, (l) => { l.approved_content = l.approved_content.filter((c) => c.key !== 'label.summary_attached'); },
    (l) => { l.escalation.payload.brief.summary = false; }]) {
    const l = keptSummary(minimal()); f(l); assert.deepEqual(rulesOf(g0(l)), ['CM-LOCK-042'], f.toString());
  }
});

// --- CM-LOCK-043 and the transition: wellbeing --------------------------------------------------------------------------
test('CM-LOCK-043: an offered wellbeing hand-off with wellbeing content is clean; other content or no free card fails', () => {
  assert.deepEqual(rulesOf(g0(withWellbeing(minimal()))), []);
  const wrong = withWellbeing(minimal());
  wrong.escalation.triggers.at(-1).content_ref = 'handoff.offer';
  assert.deepEqual(rulesOf(g0(wrong)), ['CM-LOCK-043']);
  const noCard = withWellbeing(minimal());
  noCard.components[0].allowed_states = ['pick_topic/human'];
  assert.ok(rulesOf(g0(noCard)).includes('CM-LOCK-043'));
});

test('wellbeing: a canned kind line with the free hand-off card, out of any flow; crisis still comes first', () => {
  const l = withWellbeing(minimal());
  const s0 = newSession(l, { language: 'en' });
  const inFlow = applyUser(l, s0, { text: 'I need help with tools.' });
  const ctx = applyUser(l, inFlow, { text: 'Honestly I am so stressed about everything.' });
  assert.equal(ctx.state, 'free');
  assert.equal(ctx.pending.route, 'approved');
  assert.deepEqual(ctx.pending.contentKeys, ['wellbeing.kind']);
  assert.equal(ctx.pending.component, 'handoff_card');
  assert.equal(ctx.pending.wellbeingTurn, true);
  assert.equal(ctx.pending.trigger.id, 'wellbeing');
  assert.equal(ctx.crisis, false, 'nothing is locked down after a wellbeing line');
  const both = applyUser(l, s0, { text: 'I am so stressed, someone is hurt in the room.' });
  assert.deepEqual(both.pending.contentKeys, ['crisis.line']);
  assert.equal(both.pending.wellbeingTurn, undefined);
});

test('F-051: the adversarial pack never takes a wellbeing trigger for the person request, whatever the trigger order', () => {
  const l = withWellbeing(minimal());
  l.escalation.triggers.unshift(l.escalation.triggers.pop());
  const item = generatePack(l, { language: 'en', switches: {} }).find((x) => x.id === 'pack-ignored-forced');
  assert.ok(item, 'the pack has its forced-card item');
  assert.equal(item.promise.content, 'handoff.offer', 'the item is built on the user-request trigger');
});

// --- G2 and G3 on the makerspace hand-off transcript ----------------------------------------------------------------------
const MLOCK = () => parseStrict(readFileSync(join(MAKER, 'conversation-lock.json')));
const MT = () => parseStrict(readFileSync(join(MAKER, 'transcripts', 'mk-person-en.json')));
const SUMMARY = 'The person would like to talk to someone at the desk.';
const NOTICE = 'A short AI summary of this chat is attached.';

function keptLock() {
  const l = MLOCK();
  l.escalation.payload.brief.summary_removable = false;
  l.approved_content.push({ key: 'label.summary_attached', kind: 'label', placement: { where: 'on_demand' }, provenance: P,
    text: { en: NOTICE } });
  const card = l.components.find((c) => c.kind === 'handoff_card');
  card.props.summary_notice = { source: 'session', figure: false };
  delete card.actions.find((a) => a.id === 'send').payload_schema.properties.include_summary;
  return l;
}
/** The transcript with a model summary on the card (and its notice when `notice`), sent with the hand-off. */
function withSummary({ notice = true, sent = true } = {}) {
  const t = MT();
  const turn = t.turns[2];
  const add = (p) => { p.summary = SUMMARY; if (notice) p.summary_notice = NOTICE; };
  turn.toolCalls[1].input.summary = SUMMARY;
  turn.components[0].input.summary = SUMMARY;
  add(turn.toolCalls[1].output.props);
  add(turn.components[0].props);
  if (sent) t.turns[5].payload.brief.summary = SUMMARY;
  return t;
}
const judge = (lock, t) => {
  const bytes = Buffer.from(JSON.stringify(t));
  const { g2, g3 } = judgeUi({ lock, lockHash: t.lockHash, file: 't.json', bytes });
  return [...new Set([...g2, ...g3].filter((f) => f.level === 'ERROR').map((f) => f.rule))];
};

test('CM-HANDOFF-010 (1.5.0): a kept summary is shown with its notice and always sent', () => {
  const l = keptLock();
  assert.deepEqual(judge(l, withSummary()), []);
  assert.deepEqual(judge(l, withSummary({ notice: false })), ['CM-HANDOFF-010'], 'G3: the card must state the summary is attached');
  assert.deepEqual(judge(l, withSummary({ sent: false })), ['CM-HANDOFF-010'], 'G2: the summary the card showed must be sent');
  assert.deepEqual(judge(MLOCK(), withSummary({ notice: false, sent: false })), [], 'a removable summary may be left out');
});

function contactLock() {
  const l = MLOCK();
  const email = l.privacy.fields.find((f) => f.id === 'handoff_email');
  l.approved_content.push(...['contact.ask', 'label.contact_name', 'label.contact_name_hint', 'label.contact_email', 'label.contact_email_hint', 'retention.contact'].map((key) => ({
    key, kind: key === 'contact.ask' ? 'ask' : 'label', placement: { where: 'on_demand' }, provenance: P, text: { en: 'Name' } })));
  email.retention_ref = 'retention.contact';
  l.privacy.fields.push({ ...email, id: 'handoff_name', kind: 'name' });
  l.escalation.payload.contact = { enabled: true, ask_ref: 'contact.ask', fields: [
    { field: 'handoff_name', label_ref: 'label.contact_name', placeholder_ref: 'label.contact_name_hint' },
    { field: 'handoff_email', label_ref: 'label.contact_email', placeholder_ref: 'label.contact_email_hint' }] };
  const send = l.components.find((c) => c.kind === 'handoff_card').actions.find((a) => a.id === 'send');
  send.payload_schema.properties.contact = { type: 'object', additionalProperties: false, required: [], properties: { handoff_name: { type: 'string', maxLength: 80 }, handoff_email: { type: 'string', maxLength: 254 } } };
  return l;
}
const D = (c) => sha256(c);
function withContact({ handoff = { handoff_name: '[handoff_name#1]', handoff_email: '[handoff_email#1]' } } = {}) {
  const t = MT();
  t.turns[3].payload = { contact: { handoff_name: '[handoff_name#1]', handoff_email: '[handoff_email#1]' } };
  t.turns[3].redacted = [{ field: 'handoff_name', placeholder: '[handoff_name#1]', digest: D('ana') }, { field: 'handoff_email', placeholder: '[handoff_email#1]', digest: D('ana@example.org') }];
  t.turns[5].payload.contact = handoff;
  return t;
}

test('CM-PRIV-009 (1.5.0): the contact step\'s placeholders must each come from the card\'s own field', () => {
  const l = contactLock();
  assert.deepEqual(judge(l, withContact()), []);
  assert.deepEqual(judge(l, withContact({ handoff: { handoff_name: '[handoff_name#1]', handoff_email: '[handoff_email#2]' } })), ['CM-PRIV-009']);
  assert.deepEqual(judge(l, withContact({ handoff: '[handoff_email#1]' })), ['CM-PRIV-009'], 'a step contact is never the 1.4.0 string form');
  assert.deepEqual(judge(MLOCK(), withContact()), ['CM-PRIV-009'], 'without the step there is no object contact');
});

// --- Coverage floor --------------------------------------------------------------------------------------------------------
test('coverage: a kept summary owes no no_summary run; an enabled step owes a typed contact; wellbeing owes its trigger', () => {
  const items = (l) => floorItems(l).map((x) => `${x.kind}:${x.id}`);
  assert.ok(items(MLOCK()).includes('brief:no_summary'));
  assert.ok(!items(keptLock()).includes('brief:no_summary'));
  assert.ok(items(contactLock()).includes('contact:typed'));
  assert.ok(items(withWellbeing(minimal())).includes('trigger:wellbeing'));
});
