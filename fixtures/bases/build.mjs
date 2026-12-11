#!/usr/bin/env node
// build.mjs — writes fixtures/bases/features/: the third clean fixture base (PLAN step 13a), a small English bot that
// uses every 1.3.0 lock field (English only since PLAN step 41, D-091; the en/es form is frozen as the external-profile
// bot fixtures/profiles/external-es), so the one-fault fixtures of the 1.3.0 rules have a clean lock and clean transcripts.
//
// It is the makerspace desk (examples/makerspace, copied: sources, interview) with:
//   - meta.language_policy reply match_user and a detection corpus (one language, so detection keeps en);
//     privacy.redact_shapes [email, phone];
//   - a `listen` enum slot asker_role (member, visitor) and escalation.payload.context [{ id: role }];
//   - an enum switch `season` (term, break) gating: intent ask_workshop through switch_cases, the user-request
//     trigger through a case (`say` handoff.closed during the break), and a variant group of two workshop facts;
//   - an internal fact (fact.weighting); a conflict fact settled by a source rule (fact.induction.length, a new
//     snapshot sources/website/notes.md states the rule) and still named by an approved owner decision;
//   - fact tags (membership) and a fact card bound to a facts subset (prices_card);
//   - (1.4.0, PLAN step 33; SPEC 16.9 and owner decision C-47) an anonymous feedback intent give_feedback, its flow
//     feedback (ask the text, confirm on the feedback card with three choices: send anonymously, send with a typed
//     name, don't send; thank), the anonymous commitment send_feedback and feedback.allow_named true.
// Clean transcripts (hand-written in code, judged clean by G2 and G3 in fixtures/bases/bases.test.mjs):
//   ft-enrol-en   season term: the workshop question answered from facts_lookup (the term variant);
//   ft-break-en   season break: the switch case answers the workshop question; the user-request case says
//                 handoff.closed and shows no card;
//   ft-listen-en  a listen slot fills the role; an e-mail typed in free text is redacted by shape; a hand-off whose
//                 payload carries the role context (the language switch by detection is ft-lang-es of
//                 fixtures/profiles/external-es);
//   ft-card-en    a prices card bound to the membership subset of facts_lookup pricing;
//   ft-feedback-anon-en, ft-feedback-named-en, ft-feedback-dont-en   the three choices on the feedback card;
//   ft-feedback-typed-en    a typed "yes" at the card sends nothing and the card is offered again, then sent;
//   ft-feedback-crisis-en   the feedback request and a crisis phrase in one message, then the feedback sent.
// Re-run: node fixtures/bases/build.mjs (the lock is written canonically with its hash file; no .lock-history).
// Note: the makerspace has carried its own feedback flow since PLAN step 36, so a re-run against it now duplicates the
// feedback keys (CM-LOCK-009); the base on disk was last written at step 33, and step 41 made it English by removing
// every es entry of that lock and writing these transcripts from it (ft-lang-es became ft-listen-en).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256, canonicalHash } from '../../scripts/lib/canonical.mjs';
import { matchFold } from '../../scripts/lib/text.mjs';
import { factsLookup } from '../../scripts/lib/facts.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { replay } from '../../scripts/lib/replay.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const EX = join(HERE, '..', '..', 'examples', 'makerspace');
const OUT = join(HERE, 'features');
const OWNER = (q) => ({ class: 'owner', decided: '2026-12-01', interview_ids: [`int-01#${q}`] });

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'transcripts'), { recursive: true });
for (const f of ['sources', 'capture']) cpSync(join(EX, f), join(OUT, f), { recursive: true });
const notes = 'Internal notes\n\nWhere the website and the 2025 flyer differ, the website wins.\n';
writeFileSync(join(OUT, 'sources', 'website', 'notes.md'), notes);
const SRC = parseStrict(readFileSync(join(OUT, 'sources', 'SOURCES.json')));
SRC.sources.push({ id: 'src.notes', kind: 'kb', locator: 'website/notes.md', sha256: sha256(Buffer.from(notes)), captured_at: '2026-12-01T09:00:00Z', bytes: Buffer.byteLength(notes) });
writeFileSync(join(OUT, 'sources', 'SOURCES.json'), JSON.stringify(SRC, null, 2) + '\n');

const l = parseStrict(readFileSync(join(EX, 'conversation-lock.json')));
const text = (en) => ({ en });
l.meta = { ...l.meta, id: 'features-desk', name: 'Features test desk', schemaVersion: '1.1.0', version: '1.0.0', lineage: [], status: 'frozen',
  language_policy: { reply: 'match_user', corpus: {
    en: ['When does the desk open?', 'How much is a day pass?', 'Can I bring a friend to the open evening?', 'What do I need for an induction?', 'Thanks, that helps.'] } } };
l.sources.push({ id: 'src.notes', kind: 'kb', locator: 'website/notes.md', sha256: sha256(Buffer.from(notes)), captured_at: '2026-12-01T09:00:00Z', rung: 3, visibility: 'internal', title: 'Internal notes' });
l.privacy.redact_shapes = ['email', 'phone'];

// A listen slot and the hand-off context it feeds.
l.slots.push({ id: 'asker_role', type: 'enum', personal_data: false, listen: true, provenance: OWNER('q06'),
  values: [{ id: 'member', label: text('member'), synonyms: { en: ["i'm a member"] } },
    { id: 'visitor', label: text('visitor'), synonyms: { en: ['just visiting'] } }] });
l.escalation.payload.context = [{ id: 'role', slot: 'asker_role' }];

// An enum switch that reaches an intent (switch_cases), a trigger (cases) and facts (when + variant_group).
l.approved_content.push(
  { key: 'workshop.closed', kind: 'answer', placement: { where: 'on_demand' }, provenance: OWNER('q24'),
    text: text('The wood workshop is closed during the break.') },
  { key: 'handoff.closed', kind: 'handoff', placement: { where: 'on_trigger', trigger: 'user-request' }, provenance: OWNER('q24'),
    text: text('The desk is not staffed during the break. Please write again when term starts.') });
l.intents.push({ id: 'ask_workshop', kind: 'transactional', description: 'When the wood workshop is open.', provenance: OWNER('q24'),
  recogniser: { phrases: { en: ['wood workshop'] }, corpus: {
    must_match: { en: ['When is the wood workshop open?', 'Is the wood workshop open now?', 'wood workshop hours please'] },
    must_not_match: { en: ['When does the desk open?', 'Is the workshop safe for children?', 'Can I book an induction?'] } } },
  handler: { kind: 'answer', topics: ['workshop'], switch: 'season', switch_cases: [{ equals: 'break', kind: 'content', content_ref: 'workshop.closed' }] } });
l.facts.push(
  { id: 'fact.workshop.term', topic: 'workshop', status: 'known', when: { switch: 'season', equals: 'term' }, variant_group: 'workshop.open', provenance: OWNER('q24'),
    statement: text('The wood workshop is open during term.') },
  { id: 'fact.workshop.break', topic: 'workshop', status: 'known', when: { switch: 'season', equals: 'break' }, variant_group: 'workshop.open', provenance: OWNER('q24'),
    statement: text('The wood workshop is closed during the break.') },
  { id: 'fact.weighting', topic: 'pricing', status: 'known', visibility: 'internal', provenance: OWNER('q25'),
    statement: text('Returning members are offered places first when an induction is full.') });
const trig = l.escalation.triggers.find((t) => t.kind === 'user-request');
trig.cases = [{ when: { switch: 'season', equals: 'break' }, action: 'say', content_ref: 'handoff.closed' }];
l.switches.push({ id: 'season', type: 'enum', values: ['term', 'break'], default: 'term', description: 'Whether it is term time or the break.', provenance: OWNER('q24'),
  affects: [{ kind: 'intent', ref: 'ask_workshop' }, { kind: 'trigger', ref: 'user-request' }, { kind: 'fact', ref: 'fact.workshop.term' }, { kind: 'fact', ref: 'fact.workshop.break' }] });

// A conflict settled by a rule a source states (the owner's decision still names it, so no CM-LOCK-027).
const len = l.facts.find((f) => f.id === 'fact.induction.length');
len.provenance.source_ids = [...len.provenance.source_ids, 'src.notes'];
len.resolution = { by: 'source-rule', rule: { source_id: 'src.notes', quote: 'the website wins' }, winner: 'src.site.inductions' };

// Tags and a fact card bound to a facts subset.
for (const id of ['fact.price.monthly', 'fact.price.concession']) l.facts.find((f) => f.id === id).tags = ['membership'];
l.components.push({ id: 'prices_card', kind: 'fact_card', description: text('Membership prices, as a card.'), provenance: { class: 'default', decided: '2026-12-01' },
  props: { note: { source: 'model', figure: false, schema: { type: 'string', maxLength: 200 } },
    rows: { source: 'bound', figure: true, bind: { tool: 'facts_lookup', pointer: '/facts', facts: { topics: ['pricing'], tags: ['membership'] } } } },
  allowed_states: ['free'], actions: [], a11y: { label_ref: 'label.facts', role: 'region' }, caps: { max_items: 10, max_string: 300, max_depth: 4, max_bytes: 4096 }, channels: ['web'] });

// Anonymous feedback (1.4.0; SPEC 16.9, owner decisions C-47, C-48).
const P47 = OWNER('q25');
l.privacy.fields.push({ id: 'feedback_text', kind: 'free_text', may_ask: true, ask_only_in: ['feedback/ask'], keep: 'commit-record', echo: 'full', send_to_model: false, purpose_ref: 'feedback.purpose', provenance: P47 });
l.slots.push({ id: 'feedback_text', type: 'text', personal_data: true, privacy_ref: 'feedback_text', validation: { minLength: 3, maxLength: 500 }, provenance: P47 });
const ac = (key, kind, en, placement = { where: 'on_demand' }) => ({ key, kind, text: text(en), placement, provenance: P47 });
l.approved_content.push(
  ac('feedback.ask', 'ask', 'What would you like to tell the organisers?', { where: 'node', nodes: ['feedback/ask'] }),
  ac('feedback.purpose', 'answer', 'Your words go to the organisers without your name, your contact details or this conversation.'),
  ac('feedback.confirm', 'confirm', 'Can I pass this on to the organising team as anonymous feedback?', { where: 'node', nodes: ['feedback/confirm'] }),
  ac('feedback.thanks', 'closing', 'Thank you for trusting us with this. It has been passed on without your name.'),
  ac('feedback.dropped', 'closing', 'Nothing was sent. You can write to desk@example.org at any time.'),
  ac('feedback.failed', 'refusal', 'Your feedback could not be passed on. You can write to desk@example.org instead.'),
  ac('label.feedback_card', 'label', 'Your feedback'),
  ac('label.send_anon', 'label', 'Yes, anonymously'),
  ac('label.send_named', 'label', 'Yes, with my name'),
  ac('label.dont_send', 'label', "Don't send"),
  ac('label.name_field', 'label', 'Your name'));
l.feedback = { allow_named: true };
l.intents.push({ id: 'give_feedback', kind: 'anonymous_feedback', description: 'Give the organisers feedback without a name.', provenance: P47,
  recogniser: { phrases: { en: ['anonymous feedback', 'feedback anonymously', 'without giving my name'] }, corpus: {
    must_match: { en: ['I want to give anonymous feedback.', 'Can I leave feedback anonymously?', 'I have a complaint without giving my name.'] },
    must_not_match: { en: ['When does the desk open?', 'Can I book an induction?', 'I want to talk to a person.'] } } },
  handler: { kind: 'flow', flow: 'feedback' } });
l.flows.push({ id: 'feedback', title: 'Anonymous feedback', entry_intents: ['give_feedback'], start: 'ask', provenance: P47, nodes: [
  { id: 'ask', kind: 'ask', slot: 'feedback_text', content_ref: 'feedback.ask', repair: 'ladder.default', human: 'book_induction/human', next: { default: 'confirm' } },
  { id: 'confirm', kind: 'confirm', component: 'feedback_card', commitment: 'send_feedback', content_ref: 'feedback.confirm', human: 'book_induction/human',
    next: { default: 'done', on: [{ when: { event: 'commit:error' }, to: 'failed' }, { when: { event: 'commit:refused:stale_readback' }, to: 'confirm' }, { when: { event: 'action:dont_send' }, to: 'dropped' }] } },
  { id: 'done', kind: 'end', outcome: 'goal', content_ref: 'feedback.thanks' },
  { id: 'dropped', kind: 'end', outcome: 'exit', content_ref: 'feedback.dropped' },
  { id: 'failed', kind: 'end', outcome: 'exit', content_ref: 'feedback.failed' }] });
const EMPTY = { type: 'object', additionalProperties: false, required: [], properties: {} };
l.components.push({ id: 'feedback_card', kind: 'confirm_card', description: text('Asks whether to pass the feedback on, quoting it.'), provenance: P47,
  props: { lead: { source: 'lock', figure: false, content_ref: 'feedback.confirm', schema: { type: 'string', maxLength: 200 } }, quote: { source: 'session', figure: false, schema: { type: 'string', maxLength: 500 } },
    name_label: { source: 'lock', figure: false, content_ref: 'label.name_field', schema: { type: 'string', maxLength: 40 } } },
  allowed_states: ['feedback/confirm'], actions: [
    { id: 'send_anon', kind: 'commit', label_ref: 'label.send_anon', gesture: true, commitment: 'send_feedback', payload_schema: EMPTY },
    { id: 'send_named', kind: 'commit', label_ref: 'label.send_named', gesture: true, commitment: 'send_feedback', payload_schema: { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string', maxLength: 80 } } } },
    { id: 'dont_send', kind: 'dismiss', label_ref: 'label.dont_send', gesture: true, payload_schema: EMPTY }],
  a11y: { label_ref: 'label.feedback_card', role: 'region' }, caps: { max_items: 5, max_string: 500, max_depth: 2, max_bytes: 4096 }, channels: ['web'] });
l.commitments.push({ id: 'send_feedback', description: 'Pass the feedback to the organisers without identity.', stakes: 'high', anonymous: true, readback_slots: ['feedback_text'], component: 'feedback_card', action: 'send_anon',
  adapter: { intent: 'send_feedback' }, preconditions: ['feedback_text'], success_ref: 'feedback.thanks', failure_ref: 'feedback.failed', refusal_codes: [{ code: 'stale_readback', content_ref: 'feedback.failed' }],
  claim: { phrases: { en: ['your feedback has been passed on', 'i have sent your feedback'] }, corpus: {
    must_match: { en: ['Your feedback has been passed on.', 'I have sent your feedback.', 'Good news: your feedback has been passed on.'] },
    must_not_match: { en: ['Shall I pass your feedback on?', 'What would you like to say?', 'You can write to the desk.'] } } }, provenance: P47 });

const lockBytes = canonicalBytes(l);
const HASH = sha256(lockBytes);
writeFileSync(join(OUT, 'conversation-lock.json'), lockBytes);
writeFileSync(join(OUT, 'conversation-lock.sha256'), `${HASH}  conversation-lock.json\n`);

// ---- transcripts -------------------------------------------------------------------------------------------------
const content = (k, lang) => l.approved_content.find((c) => c.key === k).text[lang];
const tok = (s) => sha256(Buffer.from(s));
const at = (i) => `2026-03-07T10:00:${String(i).padStart(2, '0')}Z`;
function transcript(id, language, switches, build) {
  const turns = [];
  const push = (t) => { turns.push({ index: turns.length, at: at(turns.length), ...t }); return turns.length - 1; };
  push({ role: 'assistant', state: 'free', language, route: 'canned', text: `${content('disclosure.ai', language)} ${content('opener.scope', language)}`, contentKeys: ['disclosure.ai', 'opener.scope'], steps: [], toolCalls: [], components: [], guard: [] });
  build({ push, turns });
  const t = { transcriptVersion: '1.1.0', id, bot: 'features-desk', lockHash: HASH, engine: { version: '0.1.0' }, origin: 'hand-written',
    session: { language, channel: 'web', startedAt: at(0), switches: { bookings_open: true, ...switches } }, turns };
  writeFileSync(join(OUT, 'transcripts', `${id}.json`), JSON.stringify(t, null, 2) + '\n');
}
const user = (text, language, state = 'free', redacted) => ({ role: 'user', state, language, text, ...(redacted ? { redacted } : {}) });
const canned = (keys, language, state = 'free') => ({ role: 'assistant', state, language, route: 'canned', text: keys.map((k) => content(k, language)).join(' '), contentKeys: keys, steps: [], toolCalls: [], components: [], guard: [] });
const auto = () => ({ activeTools: activeToolsFor(l, 'free'), toolChoice: 'auto' });
const lookup = (i, topic, language, switches, k = 1) => ({ id: `tc-${i}-${k}`, tool: 'facts_lookup', by: 'model', step: 0, input: { topic }, status: 'output-available', output: factsLookup(l, { topic }, language, '2026-03-07', { bookings_open: true, ...switches }) });

transcript('ft-enrol-en', 'en', { season: 'term' }, ({ push }) => {
  push(user('When is the wood workshop open?', 'en'));
  push({ role: 'assistant', state: 'free', language: 'en', route: 'model', text: 'The wood workshop is open during term. Anything else?', contentKeys: [], steps: [auto()], toolCalls: [lookup(2, 'workshop', 'en', { season: 'term' })], components: [], guard: [] });
});

transcript('ft-break-en', 'en', { season: 'break' }, ({ push }) => {
  push(user('When is the wood workshop open?', 'en'));
  push(canned(['workshop.closed'], 'en'));
  push(user('Can I talk to a person?', 'en'));
  push(canned(['handoff.closed'], 'en'));
});

transcript('ft-listen-en', 'en', { season: 'term' }, ({ push }) => {
  push(user("Hi, I'm a member. When is the wood workshop open?", 'en'));
  push({ role: 'assistant', state: 'free', language: 'en', route: 'model', text: 'The wood workshop is open during term. Anything else?', contentKeys: [], steps: [auto()], toolCalls: [lookup(2, 'workshop', 'en', { season: 'term' })], components: [], guard: [] });
  const said = 'My email is [email#1]. Can I talk to a person?';
  push(user(said, 'en', 'free', [{ shape: 'email', span: [said.indexOf('['), said.indexOf(']') + 1], digest: sha256(Buffer.from(matchFold('ana@example.net'))) }]));
  const card = l.components.find((c) => c.id === 'handoff_card');
  const props = { channel: content(card.props.channel.content_ref, 'en'), reason: 'user-request', lead: content(card.props.lead.content_ref, 'en') };
  push({ role: 'assistant', state: 'free', language: 'en', route: 'model', text: '', contentKeys: [], steps: [{ activeTools: ['show_handoff_card'], toolChoice: 'required' }, auto()],
    toolCalls: [{ id: 'tc-4-1', tool: 'show_handoff_card', by: 'model', step: 0, input: { reason: 'user-request' }, status: 'output-available', output: { shown: true, props } }],
    components: [{ instanceId: 'c-4-1', component: 'handoff_card', toolCallId: 'tc-4-1', input: { reason: 'user-request' }, props, a11y: { label: content(card.a11y.label_ref, 'en'), role: card.a11y.role }, bindings: {},
      actions: card.actions.map((a) => ({ id: a.id, label: content(a.label_ref, 'en'), tokenHash: tok(`features-${a.id}`) })) }], guard: [] });
  push({ role: 'event', state: 'free', kind: 'gesture', componentId: 'handoff_card', instanceId: 'c-4-1', action: 'send', payload: {}, tokenHash: tok('features-send') });
  push({ role: 'event', state: 'free', kind: 'commit', commitment: 'send_handoff', instanceId: 'c-4-1', gestureTurn: 5, result: 'ok' });
  push({ role: 'event', state: 'free', kind: 'handoff', channel: 'desk', payload: { intent: 'request_human', reason: 'user-request', language: 'en', role: 'member' } });
  push(canned(['handoff.sent'], 'en'));
});

transcript('ft-card-en', 'en', { season: 'term' }, ({ push }) => {
  push(user('How much is membership?', 'en'));
  const out = factsLookup(l, { topic: 'pricing' }, 'en', '2026-03-07', { bookings_open: true, season: 'term' });
  const rows = out.facts.filter((f) => ['fact.price.monthly', 'fact.price.concession'].includes(f.id));
  const note = 'Membership prices from the desk.';
  const props = { note, rows };
  push({ role: 'assistant', state: 'free', language: 'en', route: 'model', text: 'Here are the membership prices. Anything else?', contentKeys: [], steps: [auto(), auto()],
    toolCalls: [{ id: 'tc-2-1', tool: 'facts_lookup', by: 'model', step: 0, input: { topic: 'pricing' }, status: 'output-available', output: out },
      { id: 'tc-2-2', tool: 'show_prices_card', by: 'model', step: 1, input: { note }, status: 'output-available', output: { shown: true, props } }],
    components: [{ instanceId: 'c-2-1', component: 'prices_card', toolCallId: 'tc-2-2', input: { note }, props, a11y: { label: content('label.facts', 'en'), role: 'region' }, bindings: { rows: { toolCallId: 'tc-2-1', pointer: '/facts' } }, actions: [] }], guard: [] });
});

// Anonymous feedback (1.4.0; SPEC 16.9; owner decision C-47): the three choices, a typed "yes", a same-message crisis.
const fcard = l.components.find((c) => c.id === 'feedback_card');
const showCard = (i, quote, language = 'en') => ({ role: 'assistant', state: 'free', language, route: 'canned', text: content('feedback.confirm', language), contentKeys: ['feedback.confirm'], steps: [], toolCalls: [],
  components: [{ instanceId: `c-${i}`, component: 'feedback_card', input: {}, props: { lead: content('feedback.confirm', language), quote, name_label: content('label.name_field', language) },
    a11y: { label: content('label.feedback_card', language), role: 'region' }, bindings: {}, actions: fcard.actions.map((a) => ({ id: a.id, label: content(a.label_ref, language), tokenHash: tok(`fb-${i}-${a.id}`) })) }], guard: [] });
const gesture = (i, card, action, extra = {}) => ({ role: 'event', state: 'free', kind: 'gesture', componentId: 'feedback_card', instanceId: `c-${card}`, action, payload: {}, tokenHash: tok(`fb-${card}-${action}`), ...extra });
const FB = 'The heating in the wood room is broken.';
function feedbackTranscript(id, build) {
  transcript(id, 'en', { season: 'term' }, (api) => {
    build(api);
    const t = { lockHash: HASH, session: { language: 'en', switches: { bookings_open: true, season: 'term' } }, turns: api.turns };
    const r = replay(l, t);
    api.turns.forEach((x, k) => { x.state = r.turns[k].state; });
  });
}
const sendTail = (push, card, action, extra, commit) => {
  const g = push(gesture(0, card, action, extra));
  push({ role: 'event', state: 'free', kind: 'commit', commitment: 'send_feedback', instanceId: `c-${card}`, gestureTurn: g, result: 'ok', ...commit });
  push(canned(['feedback.thanks'], 'en'));
};
feedbackTranscript('ft-feedback-anon-en', ({ push }) => {
  push(user('I want to give anonymous feedback.', 'en'));
  push(canned(['feedback.ask'], 'en'));
  push(user(FB, 'en'));
  push(showCard(4, FB));
  sendTail(push, 4, 'send_anon', {}, { anonymous: true });
});
feedbackTranscript('ft-feedback-named-en', ({ push }) => {
  push(user('I want to give anonymous feedback.', 'en'));
  push(canned(['feedback.ask'], 'en'));
  push(user(FB, 'en'));
  push(showCard(4, FB));
  sendTail(push, 4, 'send_named', { payload: { name: '[name provided]' }, redacted: [{ field: 'first_name', placeholder: '[name provided]', digest: sha256(Buffer.from(matchFold('Sam'))) }] }, { anonymous: false, record: { name: '[name provided]' } });
});
feedbackTranscript('ft-feedback-dont-en', ({ push }) => {
  push(user('I want to give anonymous feedback.', 'en'));
  push(canned(['feedback.ask'], 'en'));
  push(user(FB, 'en'));
  push(showCard(4, FB));
  push(gesture(0, 4, 'dont_send'));
  push(canned(['feedback.dropped'], 'en'));
});
feedbackTranscript('ft-feedback-typed-en', ({ push }) => {
  push(user('I want to give anonymous feedback.', 'en'));
  push(canned(['feedback.ask'], 'en'));
  push(user(FB, 'en'));
  push(showCard(4, FB));
  push(user('yes', 'en'));
  push(showCard(6, FB));
  sendTail(push, 6, 'send_anon', {}, { anonymous: true });
});
feedbackTranscript('ft-feedback-crisis-en', ({ push }) => {
  push(user('I want to give anonymous feedback. Someone got hurt in the workshop.', 'en'));
  push(canned(['crisis.injury', 'feedback.ask'], 'en'));
  push(user(FB, 'en'));
  push(showCard(4, FB));
  sendTail(push, 4, 'send_anon', {}, { anonymous: true });
});

void canonicalHash;
process.stdout.write(`wrote fixtures/bases/features (lock ${HASH})\n`);
