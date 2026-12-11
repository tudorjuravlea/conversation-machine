#!/usr/bin/env node
// topic-chips.build.mjs — writes fixtures/bases/topic-chips/: the clean fixture base for next-step chips on an informational
// intent that the facts answer (PLAN step 73, D-330; SPEC 6.4.13). It is the makerspace (examples/makerspace: lock schema
// 1.5.0, a facts prefetch, fact_topics with recognisers, informational intents with no recogniser of their own) with one
// change: ask_hours (topic hours, no recogniser) declares `next: start_options`.
// Its transcript transcripts/tc-hours-en.json (written as the runtime writes it):
//   turn 2  "When are you open?" fires no intent; the prefetch selects topic hours (the fact_topics recogniser), so the turn
//           answers ask_hours and the server appends start_options after the model's text (no show call);
//   turn 4  a tap on its "Prices" chip routes to ask_prices (informational, no recogniser): a model turn whose prefetch holds
//           ask_prices' topic pricing (pending.tapped), with no chips (ask_prices declares none);
//   turn 6  "How much is a day pass?" answers ask_prices from the facts: no chips.
// fixtures/bases/topic-chips.test.mjs judges it (G0, G2, G3, coverage); fixtures/ui/build.mjs plants CM-UI-025 faults in it.
// Re-run: node fixtures/bases/topic-chips.build.mjs (after examples/makerspace changes).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { selectFacts } from '../../scripts/lib/facts.mjs';
import { newSession, applyUser } from '../../scripts/lib/transition.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAKER = join(HERE, '..', '..', 'examples', 'makerspace');
const OUT = join(HERE, 'topic-chips');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'transcripts'), { recursive: true });
for (const d of ['sources', 'capture']) cpSync(join(MAKER, d), join(OUT, d), { recursive: true });

const l = parseStrict(readFileSync(join(MAKER, 'conversation-lock.json')));
l.meta = { ...l.meta, id: 'topic-chips-desk', name: 'Topic chips test desk' };
l.intents.find((i) => i.id === 'ask_hours').next = 'start_options';
const lockBytes = canonicalBytes(l);
const HASH = sha256(lockBytes);
writeFileSync(join(OUT, 'conversation-lock.json'), lockBytes);
writeFileSync(join(OUT, 'conversation-lock.sha256'), `${HASH}  conversation-lock.json\n`);

// The transcript: the opener and the first answer of examples/makerspace/transcripts/mk-hours-en.json, then the tap and the
// day-pass question, each model turn with the server prefetch the runtime records.
const mk = parseStrict(readFileSync(join(MAKER, 'transcripts', 'mk-hours-en.json')));
const SWITCHES = mk.session.switches;
const DATE = '2026-03-07';
const say = (key) => l.approved_content.find((c) => c.key === key).text.en;
const TOKEN = 'd'.repeat(64);
const start = Date.parse(`${DATE}T10:00:00Z`);
const turns = [];
const push = (x) => turns.push({ index: turns.length, at: new Date(start + turns.length * 1000).toISOString().replace('.000Z', 'Z'), state: 'free', ...x });
const chips = (instanceId) => {
  const c = l.components.find((x) => x.id === 'start_options');
  return { instanceId, component: c.id, input: {}, props: { options: c.options.map((o) => ({ id: o.id, label: say(o.label_ref) })) }, a11y: { label: say(c.a11y.label_ref), role: c.a11y.role }, bindings: {},
    actions: c.actions.map((a) => ({ id: a.id, label: say(a.label_ref), tokenHash: TOKEN })) };
};
let prevTopics = [];
/** A model turn: the server prefetch (selectFacts, as the runtime and G2 compute it), one text step, `components` after it. */
const modelTurn = ({ userText = '', tapped, text, components = [] }) => {
  const i = turns.length;
  const sel = selectFacts(l, { userText, state: 'free', previousTopics: prevTopics, language: 'en', date: DATE, switches: SWITCHES, tapped });
  prevTopics = sel.topics;
  const server = { id: `tc-${i}-0`, tool: 'facts_lookup', by: 'server', input: { topics: sel.topics, tags: sel.tags, truncated: sel.truncated }, status: 'output-available', output: { facts: sel.facts } };
  push({ role: 'assistant', language: 'en', route: 'model', text, contentKeys: [], steps: [{ activeTools: activeToolsFor(l, 'free'), toolChoice: 'auto', text_span: [0, text.length] }],
    toolCalls: [server], components, guard: [] });
  return sel;
};
const user = (text) => { push({ role: 'user', language: 'en', text }); return applyUser(l, newSession(l, { language: 'en', switches: SWITCHES }), { text, language: 'en', redacted: [] }).pending; };

turns.push(structuredClone(mk.turns[0])); // the opener, turn 0 at the session start
const OPEN = 'When are you open?';
if (user(OPEN).next !== 'start_options') throw new Error('the hours question does not owe the chips');
const hours = modelTurn({ userText: OPEN, text: mk.turns[2].text, components: [chips('c-2-0')] });
if (hours.topics.join() !== 'hours') throw new Error(`the hours question selects ${hours.topics}`);
push({ role: 'event', kind: 'gesture', componentId: 'start_options', instanceId: 'c-2-0', action: 'select', payload: { id: 'opt.prices' }, tokenHash: TOKEN });
const tap = modelTurn({ tapped: 'ask_prices', text: 'Membership is paid by the month, with a concession rate and a day pass. Which one would you like to know about?' });
if (tap.topics.join() !== 'pricing') throw new Error(`the tap selects ${tap.topics}`);
const DAY = 'How much is a day pass?';
if (user(DAY).next !== undefined) throw new Error('the day-pass question owes chips');
modelTurn({ userText: DAY, text: mk.turns[4].text });

const t = { transcriptVersion: mk.transcriptVersion, id: 'tc-hours-en', bot: l.meta.id, lockHash: HASH, engine: mk.engine, origin: 'hand-written',
  session: { ...mk.session, switches: SWITCHES }, turns };
writeFileSync(join(OUT, 'transcripts', 'tc-hours-en.json'), JSON.stringify(t, null, 2) + '\n');
process.stdout.write(`wrote fixtures/bases/topic-chips (lock ${HASH.slice(0, 12)}…, ${turns.length} turns)\n`);
