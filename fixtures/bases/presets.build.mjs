#!/usr/bin/env node
// presets.build.mjs — writes fixtures/bases/presets/: the clean fixture base for demo time presets (lock schema 1.7.0;
// PLAN step 62, D-310; SPEC 6.4.28). It is the features base (fixtures/bases/features: an enum switch `season`, term or
// break, gating the workshop answer, and a boolean switch `bookings_open`) with:
//   - two dated facts of topic `mentoring`: fact.mentor.open (valid to 2027-01-14) and fact.mentor.closed (valid from
//     2027-01-15), both figure-free, so a session's fact date decides which one facts_lookup gives;
//   - two demo presets: `after_signup` (date 2027-01-15, season break, bookings_open false: "just after the mentor
//     sign-up closed") and `today` (date null, no switches: the reset), each with a confirm line;
// Its transcript transcripts/presets-en.json (season term, clock 2026-03-07): the visitor asks for the preset, a preset
// event and the canned confirmation follow; the mentoring question is answered from the closed fact (the preset's date);
// the workshop question gets the break line (the preset's switch); "back to today" resets; the same mentoring question
// is answered from the open fact (the clock date). Each answer also looks up the workshop topic, whose facts follow the
// season switch, so G2 recomputes both the date and the switches of the view the turn ran under. fixtures/lock/presets.test.mjs (G0) and
// fixtures/transcript/presets.test.mjs (G2, replay, coverage) judge it; the runtime tests use it as the `presets` bot.
// Re-run: node fixtures/bases/presets.build.mjs (after fixtures/bases/build.mjs when the features base changes).
import { cpSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { factsLookup } from '../../scripts/lib/facts.mjs';
import { recogniseAll } from '../../scripts/lib/recognise.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FEATURES = join(HERE, 'features');
const OUT = join(HERE, 'presets');
rmSync(OUT, { recursive: true, force: true });
cpSync(FEATURES, OUT, { recursive: true });
for (const f of readdirSync(join(OUT, 'transcripts'))) rmSync(join(OUT, 'transcripts', f));

const l = parseStrict(readFileSync(join(FEATURES, 'conversation-lock.json')));
const PO = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q24'] };
l.meta = { ...l.meta, id: 'presets-desk', name: 'Presets test desk' };
l.facts.push(
  { id: 'fact.mentor.open', topic: 'mentoring', status: 'known', statement: { en: 'Mentor sign-up is open now.' }, valid_to: '2027-01-14', provenance: PO },
  { id: 'fact.mentor.closed', topic: 'mentoring', status: 'known', statement: { en: 'Mentor sign-up has closed for this round.' }, valid_from: '2027-01-15', provenance: PO },
);
const confirm = (key, en) => ({ key, kind: 'confirm', text: { en }, placement: { where: 'on_demand' }, provenance: PO });
l.approved_content.push(
  confirm('preset.after_signup', 'OK. From now on I answer as if the mentor sign-up had just closed.'),
  confirm('preset.today', 'OK. I answer for today again.'),
);
const rec = (phrases, must, mustNot) => ({ phrases: { en: phrases }, corpus: { must_match: { en: must }, must_not_match: { en: mustNot } } });
l.demo_presets = [
  { id: 'after_signup', date: '2027-01-15', switches: { season: 'break', bookings_open: false }, content_ref: 'preset.after_signup', provenance: PO,
    recogniser: rec(['just after the sign-up period', 'pretend the sign-up has closed', 'as if the sign-up had closed'],
      ["Let's pretend we are just after the sign-up period for mentors.", 'Pretend the sign-up has closed.', 'Answer as if the sign-up had closed.'],
      ['When does the sign-up close?', 'Back to today, please.', 'Is the wood workshop open?']) },
  { id: 'today', date: null, switches: {}, content_ref: 'preset.today', provenance: PO,
    recogniser: rec(['back to today', 'back to the real date'], ['Back to today, please.', 'OK, back to today.', 'Go back to the real date.'],
      ['Pretend the sign-up has closed.', 'What is open today?', 'Is mentor sign-up still open?']) },
];

const lockBytes = canonicalBytes(l);
const HASH = sha256(lockBytes);
writeFileSync(join(OUT, 'conversation-lock.json'), lockBytes);
writeFileSync(join(OUT, 'conversation-lock.sha256'), `${HASH}  conversation-lock.json\n`);

// The transcript, written as the runtime writes it (transcript 1.4.0 for a bot with demo presets).
const txt = (key) => l.approved_content.find((c) => c.key === key).text.en;
const SESSION = { bookings_open: true, season: 'term' };
const start = Date.parse('2026-03-07T10:00:00Z');
const turns = [];
const push = (x) => turns.push({ index: turns.length, at: new Date(start + turns.length * 1000).toISOString().replace('.000Z', 'Z'), state: 'free', ...x });
const canned = (keys) => push({ role: 'assistant', language: 'en', route: 'canned', text: keys.map(txt).join(' '), contentKeys: keys, steps: [], toolCalls: [], components: [], guard: [] });
const user = (text) => {
  // The questions fire no recogniser of the lock (the preset requests fire only their preset, which wins).
  push({ role: 'user', language: 'en', text });
};
// A model turn that looks up mentoring (the dated facts) and workshop (the facts gated by the season switch).
const lookup = (date, switches, text) => {
  const i = turns.length;
  const call = (k, topic) => ({ id: `tc-${i}-${k}`, tool: 'facts_lookup', by: 'model', step: 0, input: { topic }, status: 'output-available', output: factsLookup(l, { topic }, 'en', date, switches) });
  const calls = [call(1, 'mentoring'), call(2, 'workshop')];
  push({ role: 'assistant', language: 'en', route: 'model', text, contentKeys: [], steps: [{ activeTools: activeToolsFor(l, 'free'), toolChoice: 'auto', text_span: [0, text.length] }],
    toolCalls: calls, components: [], guard: [] });
  return calls[0].output;
};
const QUESTION = 'Is mentor sign-up still open?';
if (recogniseAll(l, QUESTION, 'en', SESSION).length) throw new Error('the mentoring question fires a recogniser');
canned(['disclosure.ai', 'opener.scope']);
user("Let's pretend we are just after the sign-up period for mentors.");
push({ role: 'event', kind: 'preset', preset: 'after_signup' });
canned(['preset.after_signup']);
user(QUESTION);
const closed = lookup('2027-01-15', { ...SESSION, season: 'break', bookings_open: false }, 'Mentor sign-up has closed for this round. Anything else?');
user('When is the wood workshop open?');
canned(['workshop.closed']);
user('Back to today, please.');
push({ role: 'event', kind: 'preset', preset: 'today' });
canned(['preset.today']);
user(QUESTION);
const open = lookup('2026-03-07', SESSION, 'Mentor sign-up is open now. Anything else?');
if (closed.facts[0]?.id !== 'fact.mentor.closed' || open.facts[0]?.id !== 'fact.mentor.open') throw new Error('the dated facts do not split on the dates');

const t = { transcriptVersion: '1.4.0', id: 'presets-en', bot: l.meta.id, lockHash: HASH, engine: { version: '0.1.0' }, origin: 'hand-written',
  session: { language: 'en', channel: 'web', startedAt: '2026-03-07T10:00:00Z', switches: SESSION }, turns };
writeFileSync(join(OUT, 'transcripts', 'presets-en.json'), JSON.stringify(t, null, 2) + '\n');
process.stdout.write(`wrote fixtures/bases/presets (lock ${HASH.slice(0, 12)}…, ${turns.length} turns)\n`);
