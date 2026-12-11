// brief-session.mjs — the hand-off brief fixture (PLAN step 32; SPEC 6.4.17): the makerspace lock with the 1.4.0
// brief and contact turned on, and fixtures/bases/makerspace-1.3/transcripts/mk-person-en.json extended so the hand-off card
// shows the brief, its quote offers and an AI summary, the user ticks one quote, keeps the summary and types a contact
// into the card, and the hand-off carries exactly that. Shared by fixtures/lib/brief.test.mjs and the G2 and G3
// negative fixture builders (fixtures/transcript/build.mjs, fixtures/ui/build.mjs).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalHash, sha256 } from '../../scripts/lib/canonical.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { buildBrief, quoteOptions } from '../../scripts/lib/brief.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EX = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const P = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q17'] };
export const PLACEHOLDER = '[email provided]';
export const SUMMARY = 'The person would like to talk to someone at the desk.';

export function briefLock() {
  const l = parseStrict(readFileSync(join(EX, 'conversation-lock.json')));
  l.escalation.payload.fields.push('brief');
  l.escalation.payload.brief = { summary: true, summary_max_words: 40, quotes_max: 2 };
  l.escalation.payload.contact = { field: 'contact_email' };
  l.privacy.fields.push({ id: 'contact_email', kind: 'email', may_ask: true, keep: 'commit-record', echo: 'never', send_to_model: false, purpose_ref: 'purpose.email', provenance: P });
  l.approved_content.push({ key: 'label.ai_summary', kind: 'label', text: { en: 'AI summary' }, placement: { where: 'on_demand' }, provenance: P });
  const card = l.components.find((c) => c.kind === 'handoff_card');
  card.caps.max_depth = 4; // the brief's unresolved rows nest one level deeper than the 1.3.0 card
  card.props.brief = { source: 'session', figure: false };
  card.props.quote_options = { source: 'session', figure: false };
  card.props.summary = { source: 'model', figure: false, schema: { type: 'string', maxLength: 600 } };
  card.props.summary_label = { source: 'lock', figure: false, content_ref: 'label.ai_summary', schema: { type: 'string', maxLength: 80 } };
  return l;
}

/** The clean session; `opts.chatEmail` also types the contact address in the chat first (redacted by shape). */
export function briefSession(lock = briefLock(), { chatEmail = false } = {}) {
  const t = parseStrict(readFileSync(join(EX, 'transcripts', 'mk-person-en.json')));
  t.lockHash = canonicalHash(lock);
  if (chatEmail) {
    const text = `My email is ${PLACEHOLDER}. Can I talk to a person?`;
    t.turns[1].text = text;
    t.turns[1].redacted = [{ shape: 'email', span: [12, 12 + PLACEHOLDER.length], digest: sha256('ana@example.org') }];
  }
  const r = replay(lock, t);
  const card = t.turns[2].components[0];
  const extra = { brief: buildBrief(lock, t, r, 2), quote_options: quoteOptions(lock, t, 2), summary: SUMMARY, summary_label: 'AI summary' };
  Object.assign(card.props, extra);
  card.input.summary = SUMMARY;
  t.turns[2].toolCalls[0].input.summary = SUMMARY;
  t.turns[2].toolCalls[0].output.props = structuredClone(card.props);
  const gesture = t.turns[3];
  gesture.payload = { include_summary: true, quotes: [1], contact: PLACEHOLDER };
  gesture.redacted = [{ field: 'contact_email', placeholder: PLACEHOLDER, digest: sha256('ana@example.org') }];
  const handoff = t.turns[5];
  handoff.payload.brief = { structured: buildBrief(lock, t, r, 5), summary: SUMMARY, quotes: [1] };
  handoff.payload.contact = PLACEHOLDER;
  return t;
}
