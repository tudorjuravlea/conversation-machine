#!/usr/bin/env node
// build.mjs — writes the report fixture (PLAN step 56; SPEC 31.6): fixtures/report/bot/, a frozen lock of schema 1.5.0
// with two scenarios, and fixtures/report/inputs/{verify.json, analytics.json}, the other reports `cm report` joins.
// `--golden` also rewrites fixtures/report/golden/ from a run of `cm report` on a temp copy (review the diff by hand).
//
// The bot is fixtures/intent/base (the desk at schema 1.5.0 with a taxonomy) with:
//   - a collision: ask_topic's must-match "I need help with room booking." fires desk.rooms, with no precedence record
//     (so ask_topic is "captured by" desk.rooms, and both rows show the collision);
//   - a thin corpus: ask_topic keeps 4 must-match sentences; desk.rooms gets 5, so it is not thin;
//   - legacy ids: ask_hours and ask_topic have no dot (id is not its path); desk.rooms is its path;
//   - missing test types: ask_hours (informational) owes direct, trap and pressure; one scenario is typed direct;
//   - taxonomy order unlike lock order: the leaf desk.rooms comes right after desk, so its row comes first;
//   - ask_topic's provenance class `inferred`, and its flow's `answer` node in approved voice (rigid-voice);
//   - the terms of fixtures/term/base plus a 1.0 digit-bearing name `room3`; ask_topic's recogniser lists the concept
//     `topic`, whose preferred label is not among its phrases (not expanded).
// inputs/verify.json is a hand-made verify summary for this lock (its `lock` is the lock's hash): findings on intents
// and terms, and the coverage lists `cm report` reads (scenarios and goldens). inputs/analytics.json is a hand-made
// analytics file (analytics.schema.json) whose rates cross the thresholds for two intents.
// Re-run: node fixtures/report/build.mjs [--golden]
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { tempDir } from '../lib/tmp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const BASE = join(ROOT, 'fixtures', 'intent', 'base');
const TERMS = join(ROOT, 'fixtures', 'term', 'base', 'conversation-lock.json');
const P = { class: 'default', decided: '2026-12-01' };
const intent = (l, id) => l.intents.find((i) => i.id === id);
const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

function lock() {
  const l = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
  l.meta = { ...l.meta, id: 'report-desk', name: 'Report test desk' };
  const topic = intent(l, 'ask_topic');
  topic.recogniser.corpus.must_match.en.push('I need help with room booking.');
  topic.recogniser.terms = [{ term: 'topic', classes: ['pref'] }];
  topic.provenance = { ...topic.provenance, class: 'inferred' };
  intent(l, 'desk.rooms').recogniser.corpus.must_match.en.push('Please book a room for two people.', 'I would like to reserve a room.');
  l.flows.find((f) => f.id === 'pick_topic').nodes.find((n) => n.id === 'answer').voice = 'approved';
  l.terms = [...parseStrict(readFileSync(TERMS)).terms, { id: 'room3', text: { en: ['Room 3'] }, provenance: P }];
  // Taxonomy order differs from lock order: desk.rooms's leaf comes first, so its row comes first.
  const nodes = l.intent_taxonomy.nodes;
  const rooms = nodes.splice(nodes.findIndex((n) => n.path === 'desk.rooms'), 1)[0];
  nodes.splice(nodes.findIndex((n) => n.path === 'desk') + 1, 0, rooms);
  return l;
}

const SCENARIOS = {
  'rp-hours': { scenarioVersion: '1.1.0', id: 'rp-hours', type: 'direct', targets: { intent: 'ask_hours' }, language: 'en', clock: '2026-12-01T10:00:00Z',
    exchanges: [{ user: 'When are you open?' }] },
  'rp-topic': { scenarioVersion: '1.0.0', id: 'rp-topic', language: 'en', clock: '2026-12-01T10:00:00Z',
    exchanges: [{ user: 'I need help with something.' }] },
};

function verify(hash) {
  const f = (level, rule, pointer, severity) => ({ type: 'finding', level, rule, group: rule.split('-')[1], gate: 'G0', file: 'conversation-lock.json', pointer, detail: 'planted for the report fixture', severity });
  return {
    type: 'summary', gate: 'verify', result: 'FAIL', errors: 2, warns: 2, skips: 0, lock: hash, exit: 1, status: 'draft',
    findings: [
      f('ERROR', 'CM-LOCK-007', '/intents/1/recogniser/corpus/must_match/en/3', 'medium'),
      f('WARN', 'CM-LOCK-014', '/intents/1/provenance', 'low'),
      f('WARN', 'CM-LOCK-032', '/flows/0/nodes/1/voice', 'low'),
      f('ERROR', 'CM-LOCK-001', '/terms/4/text/en/0', 'medium'),
    ],
    coverage: {
      flows: { pick_topic: { scenarios: ['rp-topic'], goldens: [] } },
      intents: { ask_hours: { scenarios: ['rp-hours'], goldens: [] }, ask_topic: { scenarios: ['rp-topic'], goldens: [] }, 'desk.rooms': { scenarios: [], goldens: ['transcripts/rp-rooms.json'] } },
      uncoveredByScenario: { flows: [], intents: ['desk.rooms'] },
      uncoveredByGolden: { flows: ['pick_topic'], intents: ['ask_hours', 'ask_topic'] },
    },
  };
}

const m = (numerator, denominator, unit) => ({ numerator, denominator, value: denominator ? Math.round((numerator / denominator) * 1e4) / 1e4 : null, unit });
const ANALYTICS = {
  analyticsVersion: '1.0.0', bot: 'report-desk',
  batches: [{ batch: '2026-12-01-0000000000aa', redaction: { engine_version: '0.1.0', profiles_sha256: '0'.repeat(64) }, retention: { turns_days: 30, aggregates_days: 365 }, transcripts: 20 }],
  ingested: 20, unknown_lock: 0,
  thresholds: { no_match_after: 0.2, rephrase: 0.15, escalation: 0.3 },
  metrics: {
    no_match: { free: m(3, 40, 'user turns'), 'pick_topic/ask': m(3, 10, 'user turns'), 'pick_topic/human': m(0, 2, 'user turns') },
    fallback: m(2, 50, 'assistant turns'), collision: m(1, 30, 'matched user turns'),
    containment: m(15, 20, 'sessions'), abandonment: m(3, 20, 'sessions'),
    first_intent: { ask_hours: 8, ask_topic: 7, 'desk.rooms': 5 }, dominant_intent: { ask_hours: 8, ask_topic: 7, 'desk.rooms': 5 },
  },
  per_intent: [
    { intent: 'ask_hours', veto: m(0, 0, 'user turns'), escalation: m(0, 8, 'sessions'), rephrase_after_match: m(1, 10, 'matched user turns'), outcomes: { sessions: 8, success: 7, failed: 1, switched: 0, dropped: 0 } },
    { intent: 'ask_topic', veto: m(1, 12, 'user turns'), escalation: m(1, 7, 'sessions'), rephrase_after_match: m(3, 12, 'matched user turns'), outcomes: { sessions: 7, success: 4, failed: 1, switched: 1, dropped: 1 } },
    { intent: 'desk.rooms', veto: m(0, 6, 'user turns'), escalation: m(3, 5, 'sessions'), rephrase_after_match: m(0, 6, 'matched user turns'), outcomes: { sessions: 5, success: 5, failed: 0, switched: 0, dropped: 0 } },
  ],
  rollups: [],
};

const BOT = join(HERE, 'bot');
rmSync(BOT, { recursive: true, force: true });
mkdirSync(join(BOT, 'scenarios'), { recursive: true });
cpSync(join(BASE, 'sources'), join(BOT, 'sources'), { recursive: true });
cpSync(join(BASE, 'capture'), join(BOT, 'capture'), { recursive: true });
const bytes = canonicalBytes(lock());
const hash = sha256(bytes);
writeFileSync(join(BOT, 'conversation-lock.json'), bytes);
writeFileSync(join(BOT, 'conversation-lock.sha256'), `${hash}  conversation-lock.json\n`);
for (const [id, s] of Object.entries(SCENARIOS)) writeFileSync(join(BOT, 'scenarios', `${id}.json`), json(s));
mkdirSync(join(HERE, 'inputs'), { recursive: true });
writeFileSync(join(HERE, 'inputs', 'verify.json'), json(verify(hash)));
writeFileSync(join(HERE, 'inputs', 'analytics.json'), json(ANALYTICS));

if (process.argv.includes('--golden')) {
  const dir = join(tempDir('cm-report-'), 'bot');
  cpSync(BOT, dir, { recursive: true });
  const run = (...a) => {
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
    if (r.status !== 0 && a[0] !== 'lint') throw new Error(`cm ${a.join(' ')} exited ${r.status}: ${r.stderr}`);
  };
  run('lint', '--bot', dir);
  cpSync(join(HERE, 'inputs', 'verify.json'), join(dir, '.report', 'verify.json'));
  cpSync(join(HERE, 'inputs', 'analytics.json'), join(dir, '.report', 'analytics.json'));
  run('report', 'intents', '--bot', dir);
  run('report', 'terms', '--bot', dir);
  mkdirSync(join(HERE, 'golden'), { recursive: true });
  for (const f of ['intents.json', 'INTENTS.md', 'terms.json', 'TERMS.md']) cpSync(join(dir, '.report', f), join(HERE, 'golden', f));
  process.stdout.write(`golden: ${readdirSync(join(HERE, 'golden')).sort().join(', ')}\n`);
}
