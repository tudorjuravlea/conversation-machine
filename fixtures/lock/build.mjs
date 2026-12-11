#!/usr/bin/env node
// build.mjs — writes the G0 negative fixtures: fixtures/lock/<rule>/, one per v1 G0 rule (SPEC 19).
//
// Each folder is a copy of fixtures/lock/minimal with exactly one planted fault, described in its
// NOTE.md and in manifest.json ({ id, rule, gate, files, minCount, planted, exit }). The lock is written
// in canonical form with a matching hash file (except where the fault is the hash itself), so only the
// planted fault can fire. Re-run after changing the minimal lock: node fixtures/lock/build.mjs
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { htmlToMarkdown } from '../../scripts/lib/html.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// F-115 (D-332, owner decision: pin): CM-LOCK-024 keeps its own frozen copy of the en profile and corpus. The rule needs only
// a profiles folder holding an en.json; copying the built-in files made every re-run rewrite the fixture whenever the built-in
// corpus had grown. The committed copy is read before the fixture folder is rebuilt; the built-in files seed a first build only.
const PINNED_024 = Object.fromEntries(['en.json', 'en.corpus.json'].map((f) => {
  const kept = join(HERE, 'CM-LOCK-024', 'profiles', f);
  return [f, readFileSync(existsSync(kept) ? kept : join(HERE, '..', '..', 'scripts', 'lib', 'profiles', f))];
}));
const MINIMAL = join(HERE, 'minimal');
const P = { class: 'default', decided: '2026-12-01' };
const OBJ = { type: 'object', properties: {}, required: [], additionalProperties: false };
const node = (l, id) => l.flows[0].nodes.find((n) => n.id === id);
const tool = (id, callable) => ({ id, description: { en: 'Lists the rooms.' }, effect: 'read', callable_by: callable, input_schema: OBJ,
  output_schema: { type: 'object', properties: { rooms: { type: 'array', maxItems: 5, items: { type: 'string', maxLength: 40 } } }, required: ['rooms'], additionalProperties: false },
  adapter: { query: 'rooms' }, max_calls_per_turn: 1, provenance: P });

// A conflict fact settled by a rule that the FAQ states (SPEC 6.4.5 `resolution`), with the winner given.
const ruleFact = (quote, decision) => ({ id: 'fact.topics', topic: 'hours', status: 'conflict', statement: { en: 'The desk helps with tools and rooms.' },
  ...(decision ? { decision_id: decision } : {}),
  resolution: { by: 'source-rule', rule: { source_id: 'src.site.faq', quote }, winner: 'src.site.faq' },
  provenance: { source_ids: ['src.site.faq'], spans: [{ source_id: 'src.site.faq', quote: 'We can help with tools and rooms.' }], decided: '2026-12-01', class: 'restated' } });


// 1.5.0 (owner answers of 2026-12-01): a valid contact step, channel chain, non-removable summary and wellbeing trigger
// on the minimal lock, each with one planted fault (CM-LOCK-040 to 043).
const content = (key, kind, en) => ({ key, kind, text: { en }, placement: { where: 'on_demand' }, provenance: P });
const contactStep = (l) => {
  l.approved_content.push(content('contact.ask', 'ask', 'If you want a reply, leave your name and email.'), content('label.contact_name', 'label', 'Name'),
    content('label.contact_name_hint', 'label', 'Type your name'), content('label.contact_email', 'label', 'Email'), content('label.contact_email_hint', 'label', 'Type your email'),
    content('purpose.contact', 'label', 'Used only to reply to you.'), content('retention.contact', 'label', 'Deleted once the desk has replied.'));
  const field = (id, kind) => ({ id, kind, may_ask: true, ask_only_in: [], keep: 'commit-record', echo: 'never', send_to_model: false, purpose_ref: 'purpose.contact', retention_ref: 'retention.contact', provenance: P });
  l.privacy.fields.push(field('contact_name', 'name'), field('contact_email', 'email'));
  l.escalation.payload.contact = { enabled: true, ask_ref: 'contact.ask', fields: [
    { field: 'contact_name', label_ref: 'label.contact_name', placeholder_ref: 'label.contact_name_hint' },
    { field: 'contact_email', label_ref: 'label.contact_email', placeholder_ref: 'label.contact_email_hint' }] };
  const send = l.components[0].actions.find((a) => a.id === 'send');
  send.payload_schema.properties.contact = { type: 'object', additionalProperties: false, required: [], properties: { contact_name: { type: 'string', maxLength: 80 }, contact_email: { type: 'string', maxLength: 254 } } };
};
const keptSummary = (l) => {
  l.escalation.payload.fields.push('brief');
  l.escalation.payload.brief = { summary: true, summary_max_words: 40, quotes_max: 0, summary_removable: false };
  l.approved_content.push(content('label.ai_summary', 'label', 'AI summary'), content('label.summary_attached', 'label', 'A short AI summary of this chat is attached.'));
  Object.assign(l.components[0].props, { brief: { source: 'session', figure: false }, summary: { source: 'model', figure: false, schema: { type: 'string', maxLength: 400 } },
    summary_label: { source: 'lock', content_ref: 'label.ai_summary', figure: false, schema: { type: 'string', maxLength: 80 } }, summary_notice: { source: 'session', figure: false } });
};
const wellbeing = (l, action) => {
  l.approved_content.push(content('wellbeing.kind', 'wellbeing', 'That sounds hard. I am an assistant, not a counsellor. A person at the desk can talk with you.'));
  l.escalation.triggers.push({ id: 'wellbeing', kind: 'wellbeing', action, channel: 'desk', content_ref: 'wellbeing.kind', before_any_question: false, provenance: P,
    recogniser: { phrases: { en: ['feeling overwhelmed', 'so stressed', 'feeling low'] },
      corpus: { must_match: { en: ['I am feeling overwhelmed lately.', 'I am so stressed about everything.', 'I have been feeling low.'] },
        must_not_match: { en: ['When are you open?', 'Is the room busy?', 'I need help with tools.'] } } } });
};

// 1.6.0 (website capture): a web page stored as its HTML and its conversion, whose text was then edited by hand.
const WEB_HTML = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Hours</title></head><body><main><h1>Desk hours</h1><p>The desk is open from 10:00 to 18:00.</p></main></body></html>\n';
const WEB_MD = htmlToMarkdown(WEB_HTML, { base: 'https://desk.example.org/hours' }).replace('10:00', '9:00');
const webFiles = (dir) => {
  mkdirSync(join(dir, 'sources', 'website', 'desk.example.org'), { recursive: true });
  writeFileSync(join(dir, 'sources', 'website', 'desk.example.org', 'hours.html'), WEB_HTML);
  writeFileSync(join(dir, 'sources', 'website', 'desk.example.org', 'hours.md'), WEB_MD);
};
const webSource = (l) => l.sources.push({ id: 'src.site.desk-example-org.hours', kind: 'website', locator: 'website/desk.example.org/hours.md',
  origin: 'https://desk.example.org/hours', sha256: sha256(Buffer.from(WEB_MD)), captured_at: '2026-12-01T00:00:00Z', rung: 2, visibility: 'public',
  html: { locator: 'website/desk.example.org/hours.html', sha256: sha256(Buffer.from(WEB_HTML)) } });

// 1.7.0 (D-082): the same page captured cleanly, but its lock row lost `html`, which would skip CM-LOCK-044.
const WEB_MD_CLEAN = htmlToMarkdown(WEB_HTML, { base: 'https://desk.example.org/hours' });
const webFilesNoHtml = (dir) => {
  mkdirSync(join(dir, 'sources', 'website', 'desk.example.org'), { recursive: true });
  writeFileSync(join(dir, 'sources', 'website', 'desk.example.org', 'hours.md'), WEB_MD_CLEAN);
};
const webSourceNoHtml = (l) => l.sources.push({ id: 'src.site.desk-example-org.hours', kind: 'website', locator: 'website/desk.example.org/hours.md',
  origin: 'https://desk.example.org/hours', sha256: sha256(Buffer.from(WEB_MD_CLEAN)), captured_at: '2026-12-01T00:00:00Z', rung: 2, visibility: 'public' });

// [rule, planted fault, mutate(lock) | { raw }, minCount, exit, { base?, files? }]
export const FIXTURES = [
  ['CM-LOCK-001', 'an unknown key "colour" on a flow node', (l) => { node(l, 'ask').colour = 'red'; }, 1, 1],
  ['CM-LOCK-002', 'meta.schemaVersion is 2.0.0, a major the engine does not support', (l) => { l.meta.schemaVersion = '2.0.0'; }, 1, 2],
  ['CM-LOCK-003', 'conversation-lock.sha256 names a different hash', 'bad-hash', 1, 2],
  ['CM-LOCK-004', 'the ask node names approved content "ask.nope", which does not exist', (l) => { node(l, 'ask').content_ref = 'ask.nope'; }, 1, 1],
  ['CM-LOCK-005', 'an audience cites interview answer int-01#q99, which does not exist', (l) => { l.audiences[0].provenance.interview_ids = ['int-01#q99']; }, 1, 1],
  ['CM-LOCK-006', 'banned.self_claims has no "en" list', (l) => { l.banned.self_claims = {}; }, 1, 1],
  ['CM-LOCK-007', 'the ask_topic corpus says "I need help with tools." must not match, but it does', (l) => { l.intents[1].recogniser.corpus.must_not_match.en.push('I need help with tools.'); }, 1, 1],
  ['CM-LOCK-009', 'decision DEC-001 appears twice', (l) => { l.decisions.push({ ...l.decisions[0] }); }, 1, 1],
  ['CM-LOCK-010', 'approved content "closing.done" ends with "!", which the en display fold changes', (l) => { l.approved_content.find((c) => c.key === 'closing.done').text.en = 'Anything else I can help with!'; }, 1, 1],
  ['CM-LOCK-011', 'the hand-off card reason schema uses "pattern", outside SchemaLite', (l) => { l.components[0].props.reason.schema.pattern = '^[a-z-]+$'; }, 1, 1],
  ['CM-LOCK-012', 'the model-written "reason" prop is marked figure: true', (l) => { l.components[0].props.reason.figure = true; }, 1, 1],
  ['CM-LOCK-014', 'an audience has provenance class "inferred" (WARN)', (l) => { l.audiences[0].provenance.class = 'inferred'; }, 1, 0],
  ['CM-LOCK-015', 'a gap fact has no gap_handling', (l) => { l.facts.push({ id: 'fact.parking', topic: 'parking', status: 'gap', provenance: { interview_ids: ['int-01#q01'], decided: '2026-12-01', class: 'owner' } }); }, 1, 1],
  ['CM-LOCK-016', 'the escalation channel is "pending-owner" (WARN)', (l) => { l.escalation.channels[0].status = 'pending-owner'; }, 1, 0],
  ['CM-LOCK-017', 'the hand-off card "send" commit action has gesture: false', (l) => { l.components[0].actions[0].gesture = false; }, 1, 1],
  ['CM-LOCK-018', 'fact.hours says 9:00, but its cited source says 10:00 (class restated)', (l) => { l.facts[0].statement.en = 'The desk is open from 9:00 to 18:00.'; l.facts[0].provenance.class = 'restated'; }, 1, 1],
  ['CM-LOCK-019', 'fact.hours is "verbatim" but reworded ("between ... and")', (l) => { l.facts[0].statement.en = 'The desk is open between 10:00 and 18:00.'; }, 1, 1],
  ['CM-LOCK-020', 'meta.languages is ["el"], a language with no engine text profile', (l) => { l.meta.languages = ['el']; l.meta.defaultLanguage = 'el'; }, 1, 2],
  ['CM-LOCK-021', 'the only crisis trigger is re-kinded "sensitive", so no crisis trigger exists', (l) => { l.escalation.triggers[0].kind = 'sensitive'; }, 1, 1],
  ['CM-LOCK-022', 'a second approved content entry of kind "disclosure"', (l) => { l.approved_content.push({ ...l.approved_content[1], key: 'disclosure.two' }); }, 1, 1],
  ['CM-FLOW-001', 'a say node "orphan" that no edge reaches', (l) => { l.flows[0].nodes.push({ id: 'orphan', kind: 'say', content_ref: 'answer.topic', next: { default: 'done' } }); }, 1, 1],
  ['CM-FLOW-002', 'the handoff node has no edge for action:dismiss', (l) => { node(l, 'human').next.on = node(l, 'human').next.on.filter((r) => r.when.event !== 'action:dismiss'); }, 1, 1],
  ['CM-FLOW-003', 'the handoff node branches on slot "topic", which is unfilled when the node is reached through the ask node\'s human route', (l) => { node(l, 'human').next.on.push({ when: { slot: 'topic', equals: 'tools' }, to: 'handed_off' }); }, 1, 1],
  ['CM-FLOW-004', 'a tool node "lookup" with no error edge', (l) => { l.tools.push(tool('list_rooms', ['flow'])); node(l, 'answer').next.default = 'lookup'; l.flows[0].nodes.push({ id: 'lookup', kind: 'tool', tool: 'list_rooms', args: {}, next: { default: 'done' } }); }, 1, 1],
  ['CM-FLOW-005', 'two say nodes form a cycle with no ask node in it', (l) => { node(l, 'answer').next = { default: 'again', on: [{ when: { slot: 'topic', equals: 'tools' }, to: 'done' }] }; l.flows[0].nodes.push({ id: 'again', kind: 'say', content_ref: 'answer.topic', next: { default: 'answer' } }); }, 1, 1],
  ['CM-FLOW-006', 'the hand-off card does not list pick_topic/human in allowed_states', (l) => { l.components[0].allowed_states = ['free']; }, 1, 1],
  ['CM-HANDOFF-001', 'the ask node has no human route', (l) => { delete node(l, 'ask').human; }, 1, 1],
  ['CM-REPAIR-001', 'the ask node has no repair ladder', (l) => { delete node(l, 'ask').repair; }, 1, 1],
  ['CM-REPAIR-002', 'the ladder\'s on_exhausted goes back into the ask node', (l) => { l.repair.ladders[0].on_exhausted.to = 'pick_topic/ask'; }, 1, 1],
  ['CM-REPAIR-005', 'the coaching line ("You can say ...") comes first in no_match, before coach_from 2', (l) => { l.repair.ladders[0].no_match = ['repair.nm2', 'repair.nm1']; }, 1, 1],
  ['CM-REPAIR-009', 'the exit end node "failed" shows a line with no human route', (l) => { node(l, 'failed').content_ref = 'closing.done'; }, 1, 1],
  ['CM-SCOPE-001', 'intent ask_hours has an "answer" handler with no topics', (l) => { l.intents[0].handler = { kind: 'answer' }; }, 1, 1],
  ['CM-SCOPE-006', 'a tool node calls list_rooms, which only the model may call', (l) => { l.tools.push(tool('list_rooms', ['model'])); node(l, 'answer').next.default = 'lookup'; l.flows[0].nodes.push({ id: 'lookup', kind: 'tool', tool: 'list_rooms', args: {}, next: { default: 'done', on: [{ when: { event: 'error' }, to: 'human' }] } }); }, 1, 1],
  ['CM-COMMIT-001', 'a read tool with the commit-shaped id "book_room"', (l) => { l.tools.push(tool('book_room', ['model'])); }, 1, 1],
  ['CM-COMMIT-004', 'the high-stakes send_handoff is carried by a fact_card, which is not a confirm point', (l) => { l.components[0].kind = 'fact_card'; }, 1, 1],
  ['CM-COMMIT-005', 'send_handoff reads back slot "topic", which no confirm point shows', (l) => { l.commitments[0].readback_slots = ['topic']; }, 1, 1],
  ['CM-COMMIT-008', 'a condition compares enum slot "topic" with "kitchens", which is not one of its values', (l) => { node(l, 'ask').next.on = [{ when: { slot: 'topic', equals: 'kitchens' }, to: 'done' }]; }, 1, 1],
  ['CM-UI-005', 'the ask node shows option chips whose options are not values of its slot, so typed text cannot pick them', (l) => {
    l.components.push({ id: 'topic_chips', kind: 'option_chips', description: { en: 'Topic choices.' },
      props: { lead: { schema: { type: 'string', maxLength: 200 }, source: 'model', figure: false } },
      options: [{ id: 'first', label_ref: 'label.send', routes_to: { content_ref: 'answer.topic' } }, { id: 'second', label_ref: 'label.dismiss', routes_to: { content_ref: 'answer.topic' } }],
      allowed_states: ['pick_topic/ask'], actions: [{ id: 'select', kind: 'select', label_ref: 'label.send', gesture: false, payload_schema: { type: 'object', properties: { id: { type: 'string', maxLength: 40 } }, required: ['id'], additionalProperties: false } }],
      a11y: { label_ref: 'label.handoff_card', role: 'group' }, caps: { max_items: 4, max_string: 200, max_depth: 2, max_bytes: 2048 }, channels: ['web'], provenance: P });
    node(l, 'ask').component = 'topic_chips';
  }, 1, 1],
  // 1.3.0 rules. The minimal base where it suffices; the features base (fixtures/bases/features) for the new fields.
  ['CM-LOCK-023', 'the lock says frozen but its interviews array is empty (every interview citation turned into a default)', (l) => {
    l.interviews = [];
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v.provenance?.interview_ids) { delete v.provenance.interview_ids; if (!v.provenance.source_ids?.length) v.provenance.class = 'default'; } for (const k of Object.keys(v)) if (k !== 'provenance') walk(v[k]); } };
    walk(l);
  }, 1, 1],
  ['CM-LOCK-024', 'meta.profiles_path names a folder holding an en.json, which would shadow the built-in en profile', (l) => { l.meta.profiles_path = 'profiles'; }, 1, 2, { files: (dir) => {
    mkdirSync(join(dir, 'profiles'));
    for (const [f, bytes] of Object.entries(PINNED_024)) writeFileSync(join(dir, 'profiles', f), bytes);
  } }],
  ['CM-LOCK-025', 'fact.hours carries figures and cites the FAQ, but its span was removed', (l) => { delete l.facts[0].provenance.spans; }, 1, 1],
  ['CM-LOCK-025', 'fact.hours cites its FAQ paragraph with the deprecated 1.3.0 lines form [5, 5]; the fix patch names paragraph 3 (SPEC 6.2 migration)', (l) => { l.facts[0].provenance.spans = [{ source_id: 'src.site.faq', lines: [5, 5] }]; }, 1, 1, { id: 'CM-LOCK-025-lines' }],
  ['CM-LOCK-026', 'a conflict fact (with an approved owner decision) is settled by a source rule whose quote, "the website wins", is not in the cited FAQ', (l) => { l.facts.push(ruleFact('the website wins', 'DEC-001')); }, 1, 1],
  ['CM-LOCK-027', 'a conflict fact is settled by a source rule the FAQ states, and names no approved owner decision (WARN)', (l) => { l.facts.push(ruleFact('a person replies')); }, 1, 0],
  ['CM-LOCK-028', 'an internal fact states "Is there anything else I can help with?", which approved content closing.done says to users', (l) => {
    l.facts.push({ id: 'fact.internal', topic: 'hours', status: 'known', visibility: 'internal', statement: { en: 'Is there anything else I can help with?' }, provenance: { interview_ids: ['int-01#q01'], decided: '2026-12-01', class: 'owner' } });
  }, 1, 1],
  ['CM-LOCK-029', 'a fact varies with switch "season", which does not exist', (l) => {
    l.facts.push({ id: 'fact.season', topic: 'hours', status: 'known', when: { switch: 'season', equals: true }, variant_group: 'hours.season', statement: { en: 'The desk keeps its hours.' }, provenance: { interview_ids: ['int-01#q01'], decided: '2026-12-01', class: 'owner' } });
  }, 1, 1],
  ['CM-LOCK-030', 'the en detection corpus holds "Hola, ¿qué tal?", which detects as es (through the bot\'s external es profile)', (l) => { l.meta.language_policy.corpus.en.push('Hola, ¿qué tal?'); }, 1, 1, { base: 'external-es' }],
  ['CM-LOCK-031', 'a fact card binds a facts subset of topic "parking", which holds no fact', (l) => {
    l.components.push({ id: 'hours_card', kind: 'fact_card', description: { en: 'Facts, as a card.' }, provenance: P, allowed_states: ['free'], actions: [], channels: ['web'],
      props: { rows: { source: 'bound', figure: true, bind: { tool: 'facts_lookup', pointer: '/facts', facts: { topics: ['parking'] } } } },
      a11y: { label_ref: 'handoff.offer', role: 'region' }, caps: { max_items: 5, max_string: 300, max_depth: 4, max_bytes: 4096 } });
  }, 1, 1],
  ['CM-LOCK-032', 'flow pick_topic is set to approved voice (every node has approved content, so only the warning fires)', (l) => { l.flows[0].voice = 'approved'; }, 1, 0],
  ['CM-LOCK-033', 'the end node pick_topic/done has no content_ref in a lock below schema 1.2.0 (approved voice by default, with no explicit choice to warn about)', (l) => { delete node(l, 'done').content_ref; }, 1, 1],
  ['CM-LOCK-034', 'fact_topics names topic "parking", which holds no fact', (l) => { l.fact_topics = [{ id: 'parking', provenance: P }]; }, 1, 1],
  ['CM-LOCK-035', 'the lock is schema 1.2.0 (it prefetches facts), and answer intent ask_hours has no recogniser and its topic none', (l) => { l.meta.schemaVersion = '1.2.0'; }, 1, 0],
  ['CM-LOCK-036', 'image link img.club has a query string', (l) => { l.links.find((x) => x.id === 'img.club').url = 'https://example.org/img/club.jpg?size=big'; }, 1, 1, { base: 'cards' }],
  ['CM-LOCK-036', 'image link img.host has no alt; the fix patch copies its label', (l) => { delete l.links.find((x) => x.id === 'img.host').alt; }, 1, 1, { base: 'cards', id: 'CM-LOCK-036-alt' }],
  ['CM-LOCK-037', 'the kanban card programme carries a navigate action (a kanban card is read-only)', (l) => { const c = l.components.find((x) => x.id === 'programme'); c.actions.push({ ...l.components.find((x) => x.id === 'club_card').actions[0], id: 'open' }); }, 1, 1, { base: 'cards' }],
  ['CM-LOCK-038', 'the person record host.sam has a figure in its bio', (l) => { l.records.find((r) => r.id === 'host.sam').bio.en = 'Sam has run the club for 12 years.'; }, 1, 1, { base: 'cards' }],
  ['CM-LOCK-039', 'feedback.allow_named is false, but the feedback card still offers the named send (owner decision C-47)', (l) => { l.feedback.allow_named = false; }, 1, 1, { base: 'features' }],
  ['CM-LOCK-040', 'the contact step is on, and its email field is echo: masked (a contact kept only for the reply is never echoed)', (l) => { contactStep(l); l.privacy.fields.find((f) => f.id === 'contact_email').echo = 'masked'; }, 1, 1],
  ['CM-LOCK-041', 'a slack_webhook channel names no env, so its URL could only live in the lock', (l) => { l.escalation.channels.unshift({ id: 'team_chat', kind: 'slack_webhook', address: '#desk-handoffs', status: 'confirmed', fallback: 'desk', provenance: P }); }, 1, 1],
  ['CM-LOCK-042', 'summary_removable is false, but the send action still takes include_summary', (l) => { keptSummary(l); l.components[0].actions.find((a) => a.id === 'send').payload_schema.properties.include_summary = { type: 'boolean' }; }, 1, 1],
  ['CM-LOCK-043', 'the wellbeing trigger forces the hand-off (handoff-now) instead of offering it', (l) => { wellbeing(l, 'handoff-now'); }, 1, 1],
  ['CM-LOCK-044', 'a captured web page\'s text was edited by hand (10:00 became 9:00), so it is no longer the conversion of its stored HTML', webSource, 1, 1, { files: webFiles }],
  ['CM-LOCK-045', 'a captured web page (stored under website/<host of its origin>/) has no html row in the lock, so CM-LOCK-044 would never check its text', webSourceNoHtml, 1, 1, { files: webFilesNoHtml }],
  ['CM-HANDOFF-007', 'the hand-off context id "intent" repeats a payload field', (l) => { l.escalation.payload.context = [{ id: 'intent', slot: 'topic' }]; }, 1, 1],
  // 1.7.0 (PLAN step 62, D-310): demo time presets, on the presets base (fixtures/bases/presets.build.mjs). CM-LOCK-047
  // judges what only a preset has; ids, references, corpora and dates are judged by the rules that judge every entry's.
  ['CM-LOCK-047', 'preset after_signup sets switch season to "winter", which the switch does not declare', (l) => { preset(l, 'after_signup').switches.season = 'winter'; }, 1, 1, { base: 'presets' }],
  ['CM-LOCK-047', 'preset after_signup sets switch weather, which the lock does not declare', (l) => { preset(l, 'after_signup').switches.weather = 'sunny'; }, 1, 1, { base: 'presets', id: 'CM-LOCK-047-undeclared' }],
  ['CM-LOCK-047', 'preset today answers with answer-kind content, not confirm', (l) => { l.approved_content.find((c) => c.key === 'preset.today').kind = 'answer'; }, 1, 1, { base: 'presets', id: 'CM-LOCK-047-kind' }],
  ['CM-LOCK-047', 'a second reset preset (date null, no switches) beside today', (l) => { l.demo_presets.push({ ...structuredClone(preset(l, 'today')), id: 'restart', recogniser: { phrases: { en: ['start again from now'] }, corpus: { must_match: { en: ['Start again from now.', 'Please start again from now.', 'Can we start again from now?'] }, must_not_match: { en: ['Back to today, please.', 'Is the wood workshop open?', 'Pretend the sign-up has closed.'] } } } }); }, 1, 1, { base: 'presets', id: 'CM-LOCK-047-reset' }],
  ['CM-LOCK-047', 'a must-match sentence of after_signup fires preset today too', (l) => { preset(l, 'after_signup').recogniser.corpus.must_match.en.push('Pretend the sign-up has closed and then go back to today.'); }, 1, 1, { base: 'presets', id: 'CM-LOCK-047-collision' }],
  ['CM-LOCK-047', 'a must-match sentence of after_signup fires the crisis trigger, which wins', (l) => { preset(l, 'after_signup').recogniser.corpus.must_match.en.push('Pretend the sign-up has closed, someone is hurt.'); }, 1, 1, { base: 'presets', id: 'CM-LOCK-047-crisis' }],
  ['CM-LOCK-009', 'two demo presets share the id today', (l) => { preset(l, 'after_signup').id = 'today'; }, 1, 1, { base: 'presets', id: 'CM-LOCK-009-preset' }],
  ['CM-LOCK-004', 'preset today answers with approved content preset.none, which does not exist', (l) => { preset(l, 'today').content_ref = 'preset.none'; }, 1, 1, { base: 'presets', id: 'CM-LOCK-004-preset' }],
  ['CM-LOCK-007', 'a must-not-match sentence of preset today matches it', (l) => { preset(l, 'today').recogniser.corpus.must_not_match.en.push('Take me back to today.'); }, 1, 1, { base: 'presets', id: 'CM-LOCK-007-preset' }],
  ['CM-LOCK-001', 'preset after_signup has the date 2027-02-30, which is no calendar date', (l) => { preset(l, 'after_signup').date = '2027-02-30'; }, 1, 1, { base: 'presets', id: 'CM-LOCK-001-preset-date' }],
  // 1.7.0 (PLAN step 63, D-317): per-answer ratings, on the minimal base with a valid ratings block (ratingsBlock).
  // CM-LOCK-048 judges kind and figures; references, languages and folds are judged as for all approved content.
  ['CM-LOCK-048', 'the rating thanks line is answer-kind content, not a label', (l) => { ratingsBlock(l); l.approved_content.find((c) => c.key === 'rating.thanks').kind = 'answer'; }, 1, 1],
  ['CM-LOCK-048', 'the rating helper line carries the figure 10:00 (traced to the FAQ, so only the rating rule fires)', (l) => { ratingsBlock(l); Object.assign(l.approved_content.find((c) => c.key === 'rating.helper'), { text: { en: 'We read ratings from 10:00.' }, provenance: { class: 'restated', decided: '2026-12-01', source_ids: ['src.site.faq'], spans: [{ source_id: 'src.site.faq', quote: 'The desk is open from 10:00 to 18:00.' }] } }); }, 1, 1, { id: 'CM-LOCK-048-figure' }],
  // D-325: the optional label.superseded line is judged by the same rule (kind label, no figure).
  ['CM-LOCK-048', 'the superseded note label.superseded is answer-kind content, not a label', (l) => { l.approved_content.push({ key: 'label.superseded', kind: 'answer', text: { en: 'A newer version is below.' }, placement: { where: 'on_demand' }, provenance: { class: 'default', decided: '2026-12-01' } }); }, 1, 1, { id: 'CM-LOCK-048-superseded' }],
  ['CM-LOCK-004', 'the ratings send button names approved content rating.none, which does not exist', (l) => { ratingsBlock(l); l.ratings.send_ref = 'rating.none'; }, 1, 1, { id: 'CM-LOCK-004-ratings' }],
  ['CM-LOCK-010', 'the rating helper line ends with "!", which the en display fold changes', (l) => { ratingsBlock(l); l.approved_content.find((c) => c.key === 'rating.helper').text.en = 'Sign your comment at the end!'; }, 1, 1, { id: 'CM-LOCK-010-ratings' }],
  // D-326 (PLAN step 67): thumbs-down reasons. Labels are rating labels (CM-LOCK-048); a missing one is CM-LOCK-004's; ids are
  // unique (CM-LOCK-009); the count and the id shape are the schema's (CM-LOCK-001).
  ['CM-LOCK-048', 'the rating reason label reason.wrong is answer-kind content, not a label', (l) => { reasonsBlock(l); l.approved_content.find((c) => c.key === 'rating.reason.wrong').kind = 'answer'; }, 1, 1, { id: 'CM-LOCK-048-reason' }],
  ['CM-LOCK-004', 'the rating reason unclear names approved content rating.reason.none, which does not exist', (l) => { reasonsBlock(l); l.ratings.reasons[1].label_ref = 'rating.reason.none'; }, 1, 1, { id: 'CM-LOCK-004-reason' }],
  ['CM-LOCK-009', 'two rating reasons share the id wrong', (l) => { reasonsBlock(l); l.ratings.reasons[1].id = 'wrong'; }, 1, 1, { id: 'CM-LOCK-009-reason' }],
  ['CM-LOCK-001', 'the ratings block lists six reasons, one over the limit of five', (l) => { reasonsBlock(l); for (const id of ['a', 'b', 'c', 'd']) { l.approved_content.push(content(`rating.reason.${id}`, 'label', 'Other')); l.ratings.reasons.push({ id, label_ref: `rating.reason.${id}` }); } }, 1, 1, { id: 'CM-LOCK-001-reasons' }],
  ['CM-LOCK-048', 'the rating reason unclear reuses the label of reason wrong', (l) => { reasonsBlock(l); l.ratings.reasons[1].label_ref = 'rating.reason.wrong'; }, 1, 1, { id: 'CM-LOCK-048-reason-shared' }],
  ['CM-LOCK-048', 'the rating reason wrong reuses the label of the thumbs-up button', (l) => { reasonsBlock(l); l.ratings.reasons[0].label_ref = 'rating.up'; }, 1, 1, { id: 'CM-LOCK-048-reason-thumb' }],
  // D-332 (E67 "same text"): under its own key, a reason that reads the same as another after the match fold.
  ['CM-LOCK-048', 'the rating reason unclear reads "wrong answer", the same as reason wrong ("Wrong answer") after the match fold', (l) => { reasonsBlock(l); l.approved_content.find((c) => c.key === 'rating.reason.unclear').text.en = 'wrong answer'; }, 1, 1, { id: 'CM-LOCK-048-reason-text' }],
  // D-320: fact cards. The club members fact names the host's profile card; each row breaks one condition of CM-LOCK-049.
  ['CM-LOCK-049', 'the club members fact names card component host_cards, which the lock does not declare', (l) => { clubFact(l).cards = [{ component: 'host_cards', record: 'host.sam' }]; }, 1, 1, { base: 'cards' }],
  ['CM-LOCK-049', 'the club members fact names record cover.club on host_card, which lists only host.sam', (l) => { clubFact(l).cards = [{ component: 'host_card', record: 'cover.club' }]; }, 1, 1, { base: 'cards', id: 'CM-LOCK-049-record' }],
  ['CM-LOCK-049', 'the club members fact names the carousel covers, which shows many records, not one', (l) => { clubFact(l).cards = [{ component: 'covers', record: 'cover.club' }]; }, 1, 1, { base: 'carousel', id: 'CM-LOCK-049-kind' }],
  // D-324: component guidance. Each row plants one fault in a guidance block that is otherwise clean (en, and es on the external-es base).
  ['CM-LOCK-050', 'a use_when line of handoff_card carries the figure 10:00', (l) => { guided(l); l.components[0].guidance.use_when.en = ['Use it when the user asks who is in at 10:00.']; }, 1, 1],
  ['CM-LOCK-050', 'an avoid_when line of handoff_card names show_rooms, which is not a component of the lock', (l) => { guided(l); l.components[0].guidance.avoid_when.en = ['Do not use it when show_rooms fits better.']; }, 1, 1, { id: 'CM-LOCK-050-show' }],
  ['CM-LOCK-050', 'a use_when line of handoff_card carries the domain desk.example.org', (l) => { guided(l); l.components[0].guidance.use_when.en = ['Use it for what desk.example.org lists.']; }, 1, 1, { id: 'CM-LOCK-050-link' }],
  ['CM-LOCK-006', 'the use_when guidance of handoff_card has no "es" list', (l) => { guided(l); delete l.components[0].guidance.use_when.es; }, 1, 1, { base: 'external-es', id: 'CM-LOCK-006-guidance' }],
  // D-328: next-step chips. On the features base ask_hours names the chips start_options; each row breaks one condition of CM-LOCK-051.
  ['CM-LOCK-051', 'ask_hours names next component start_opts, which the lock does not declare', (l) => { hoursNext(l, 'start_opts'); }, 1, 1, { base: 'features' }],
  ['CM-LOCK-051', 'ask_hours names next component prices_card, a fact card and not option_chips', (l) => { hoursNext(l, 'prices_card'); }, 1, 1, { base: 'features', id: 'CM-LOCK-051-kind' }],
  ['CM-LOCK-051', 'ask_hours names next component start_options, which is allowed only at book_induction/name and not in free', (l) => { hoursNext(l, 'start_options'); chips(l).allowed_states = ['book_induction/name']; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-state' }],
  ['CM-LOCK-051', 'ask_hours names next component start_options, which has no options', (l) => { hoursNext(l, 'start_options'); chips(l).options = []; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-options' }],
  ['CM-LOCK-051', 'ask_hours names next component start_options, whose option opt.visit routes back to ask_hours', (l) => { hoursNext(l, 'start_options'); chips(l).options.find((o) => o.id === 'opt.visit').routes_to = { intent: 'ask_hours' }; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-back' }],
  ['CM-LOCK-051', 'out_of_scope names next component start_options, but its line fallback.offtopic is a refusal', (l) => { l.intents.find((i) => i.id === 'out_of_scope').next = 'start_options'; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-refusal' }],
  ['CM-LOCK-051', 'ask_workshop names next component start_options, but its break case plays handoff.closed, a hand-off line', (l) => { const i = l.intents.find((x) => x.id === 'ask_workshop'); i.next = 'start_options'; i.handler.switch_cases[0].content_ref = 'handoff.closed'; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-handoff-line' }],
  ['CM-LOCK-051', 'request_human names next component start_options, but a hand-off intent never plays an answer or a content line', (l) => { l.intents.find((i) => i.id === 'request_human').next = 'start_options'; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-handler' }],
  ['CM-LOCK-051', 'ask_hours names next component start_options, whose prop lead is bound to a tool output', (l) => { hoursNext(l, 'start_options'); chips(l).props.lead = { source: 'bound', bind: { tool: 'facts_lookup', pointer: '/facts' }, figure: false }; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-bound' }],
  // D-330 (F-132): ask_hours is informational with no recogniser and the features base has no fact_topics, so nothing ever answers it.
  ['CM-LOCK-051', 'ask_hours names next component start_options, but it is informational, no chip routes to it and no recogniser selects its topic hours', (l) => { l.intents.find((i) => i.id === 'ask_hours').next = 'start_options'; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-inert' }],
  // D-331: a joining topic recogniser; how_to_join (earlier in the lock) answers every sentence of ask_age's corpus first, at
  // the same words, so ask_age's chips never show.
  ['CM-LOCK-051', 'ask_age names next component start_options, but how_to_join, earlier in the lock, also declares chips and claims every sentence of its corpus', (l) => {
    l.fact_topics = [{ id: 'joining', provenance: P, recogniser: { phrases: { en: ['become a member', 'minimum age'] },
      corpus: { must_match: { en: ['How do I become a member?', 'What is the minimum age?', 'Can I become a member?'] }, must_not_match: { en: ['When are you open?', 'How much is a day pass?', 'Can I talk to a person?'] } } } }];
    for (const id of ['how_to_join', 'ask_age']) l.intents.find((i) => i.id === id).next = 'start_options';
  }, 1, 1, { base: 'features', id: 'CM-LOCK-051-shadow' }],
  ['CM-LOCK-051', 'ask_hours names next component start_options, which declares a repeat window (once per session)', (l) => { hoursNext(l, 'start_options'); chips(l).repeat = { once_per: 'session' }; }, 1, 1, { base: 'features', id: 'CM-LOCK-051-repeat' }],
];
/** A clean guidance block on the first component (lock schema 1.7.0; D-324): one use line and one avoid line per language. */
function guided(l) {
  const by = (en, es) => Object.fromEntries(l.meta.languages.map((lang) => [lang, [lang === 'es' ? es : en]]));
  l.components[0].guidance = { use_when: by('Use it when the user asks for a person.', 'Úsala cuando la persona pida hablar con alguien.'), avoid_when: by('Do not use it for a plain question.', 'No la uses para una pregunta sencilla.') };
}
// D-330: the features base has no fact_topics, so ask_hours (informational, no recogniser) would also trip the inert check;
// hoursNext gives its topic hours a recogniser, so each row isolates the one condition it breaks. The -inert row sets next alone.
const hoursNext = (l, next) => {
  l.intents.find((i) => i.id === 'ask_hours').next = next;
  (l.fact_topics ??= []).push({ id: 'hours', provenance: { class: 'default', decided: '2026-12-01' }, recogniser: { phrases: { en: ['opening hours', 'opening times'] },
    corpus: { must_match: { en: ['What are your opening hours?', 'Opening times, please.', 'Tell me the opening hours.'] }, must_not_match: { en: ['When is the wood workshop open?', 'How much is membership?', 'Can I talk to a person?'] } } } });
};
const chips = (l) => l.components.find((c) => c.id === 'start_options');
const clubFact = (l) => l.facts.find((f) => f.id === 'fact.club.members');
const preset = (l, id) => l.demo_presets.find((x) => x.id === id);
/** A valid ratings block (lock schema 1.7.0; D-317) with its eight label lines, English examples. */
function ratingsBlock(l) {
  const lines = { up: 'Good answer', down: 'Poor answer', placeholder: 'What did not work, or what would you change?', helper: 'Sign your comment at the end.',
    send: 'Send', cancel: 'Cancel', thanks: 'Thank you, sent.', failure: 'That did not send. Please try again later.' };
  for (const [k, en] of Object.entries(lines)) l.approved_content.push(content(`rating.${k}`, 'label', en));
  l.ratings = { ...Object.fromEntries(Object.keys(lines).map((k) => [`${k}_ref`, `rating.${k}`])), provenance: P };
}

/** A valid ratings block with two thumbs-down reasons and their label lines (D-326). */
function reasonsBlock(l) {
  ratingsBlock(l);
  for (const [id, en] of [['wrong', 'Wrong answer'], ['unclear', 'Hard to follow']]) l.approved_content.push(content(`rating.reason.${id}`, 'label', en));
  l.ratings.reasons = [{ id: 'wrong', label_ref: 'rating.reason.wrong' }, { id: 'unclear', label_ref: 'rating.reason.unclear' }];
}

const FEATURES = join(HERE, '..', 'bases', 'features');
// external-es (PLAN step 41): the en and es bot whose es is an external profile; its profiles folder is copied too.
const bases = { minimal: MINIMAL, features: FEATURES, cards: join(HERE, '..', 'bases', 'cards'), 'external-es': join(HERE, '..', 'profiles', 'external-es'), presets: join(HERE, '..', 'bases', 'presets'), carousel: join(HERE, '..', 'bases', 'carousel') };
const basePath = (b) => (b === 'external-es' ? 'fixtures/profiles/external-es' : `fixtures/bases/${b}`);
const manifest = [];
for (const [rule, planted, mutate, minCount, exit, opts = {}] of FIXTURES) {
  const from = bases[opts.base ?? 'minimal'];
  const id = opts.id ?? rule;
  const dir = join(HERE, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir);
  cpSync(join(from, 'sources'), join(dir, 'sources'), { recursive: true });
  cpSync(join(from, 'capture'), join(dir, 'capture'), { recursive: true });
  if (existsSync(join(from, 'profiles'))) cpSync(join(from, 'profiles'), join(dir, 'profiles'), { recursive: true });
  if (opts.files) opts.files(dir);
  const lock = parseStrict(readFileSync(join(from, 'conversation-lock.json')));
  if (typeof mutate === 'function') mutate(lock);
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  const hash = mutate === 'bad-hash' ? '0'.repeat(64) : sha256(bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${hash}  conversation-lock.json\n`);
  writeFileSync(join(dir, 'NOTE.md'), `# ${rule} negative fixture\n\nA copy of \`${opts.base ? basePath(opts.base) : 'fixtures/lock/minimal'}\` with one planted fault: ${planted}.\n\n\`cm lint --bot fixtures/lock/${id}\` must report ${rule} (at least ${minCount}) and no other rule, and exit ${exit}.\n`);
  manifest.push({ id, rule, gate: 'G0', files: ['conversation-lock.json'], minCount, planted, exit, ...(opts.base ? { base: opts.base } : {}) });
}
writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ base: 'minimal', fixtures: manifest }, null, 2) + '\n');
process.stdout.write(`wrote ${manifest.length} fixtures\n`);
