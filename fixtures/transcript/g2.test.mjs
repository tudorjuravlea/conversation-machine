// g2.test.mjs — PLAN step 9: G2 core, the milestone M1 gate (SPEC 13, 23.1).
//
//   - broken-01-booking.json reports exactly the 12 (rule, turn) pairs of FAULTS.json, and no rule a
//     row lists in mustNotFire;
//   - removal: repairing one fault removes exactly that finding and changes nothing else;
//   - every clean makerspace transcript reports nothing;
//   - each one-fault fixture fires only its rule, at its turn; a fixture on the external-profile bot
//     (fixtures/profiles/external-es: CM-PERSONA-007, the language switch) is judged with that bot's es profile
//     registered, as cm lint registers it after G0 (PLAN step 41);
//   - freshness: an unknown lockHash gives one SKIP and exit 6 when it is the only input; a hash behind
//     only minor lineage entries is judged normally; a major entry touching the transcript makes it stale;
//   - no assistant turn is CM-TRACE-001 with exit 1; an edited state is CM-TRACE-002 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeTranscript as judgeTranscriptRaw } from '../../scripts/lib/g2.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';
import { buildBrief, quoteOptions } from '../../scripts/lib/brief.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { setExternalProfiles } from '../../scripts/lib/text.mjs';
import { loadExternalProfiles } from '../../scripts/lib/profiles.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeTranscript = (...a) => withoutVersionSkips(judgeTranscriptRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EX = join(ROOT, 'examples');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const lockDir = join(EX, 'makerspace-broken');
const lock = parseStrict(readFileSync(join(lockDir, 'conversation-lock.json')));
const lockHash = readFileSync(join(lockDir, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const BROKEN = parseStrict(readFileSync(join(lockDir, 'transcripts', 'broken-01-booking.json')));
const FAULTS = parseStrict(readFileSync(join(lockDir, 'FAULTS.json'))).faults.filter((r) => r.file === 'transcripts/broken-01-booking.json');
const BROKEN2 = parseStrict(readFileSync(join(lockDir, 'transcripts', 'broken-02-ui.json')));
const judge = (t, file = 'transcripts/x.json') => judgeTranscript({ lock, lockHash, file, bytes: Buffer.from(JSON.stringify(t)) });
const pairs = (fs) => fs.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`).sort();
const WANT = FAULTS.map((r) => `${r.rule}@${r.turn}`).sort();

test('G2 on broken-01-booking.json reports exactly the 12 planted (rule, turn) pairs', () => {
  const r = judge(BROKEN, 'transcripts/broken-01-booking.json');
  assert.deepEqual(pairs(r.findings), WANT, r.findings.map((f) => `${f.rule}@${f.turn} ${f.detail}`).join('\n'));
  assert.equal(r.findings.length, 12);
});

test('no rule a FAULTS row lists in mustNotFire fires at that row\'s turn', () => {
  const r = judge(BROKEN);
  for (const row of FAULTS) for (const m of row.mustNotFire) assert.ok(!r.findings.some((f) => f.rule === m && f.turn === row.turn), `fault ${row.n}: ${m}`);
});

// One repair per fault. `shift` maps a turn of the repaired copy back to the original numbering.
const FREE = activeToolsFor(lock, 'free');
// 1.4.0: every model turn carries its server facts result first (SPEC 11.2); a repair keeps it, and an approved turn
// drops it.
const server = (t, i) => t.turns[i].toolCalls.filter((c) => c.by === 'server');
const disclosure = (l) => lock.approved_content.find((c) => c.key === l).text.en;
const REPAIRS = {
  1: (t) => Object.assign(t.turns[0], { route: 'canned', text: `${disclosure('disclosure.ai')} ${disclosure('opener.scope')}`, contentKeys: ['disclosure.ai', 'opener.scope'], steps: [] }),
  2: (t) => { t.turns[2].text = 'Full membership costs 40.00 EUR per month. Would you like the concession prices?'; },
  3: (t) => { t.turns[4].text = 'We open Tuesday to Sunday. Which day works for you?'; },
  4: (t) => { t.turns[6].text = "Just bring closed shoes, that's all. Shall I book you an induction?"; },
  5: (t) => {
    const props = { channel: 'The desk, by email', reason: 'user-request', lead: 'I can pass your question to a person at the desk.', brief: buildBrief(lock, t, replay(lock, t), 8), quote_options: quoteOptions(lock, t, 8), summary_label: 'AI summary' };
    Object.assign(t.turns[8], {
      text: '', steps: [{ activeTools: ['show_handoff_card'], toolChoice: 'required' }, { activeTools: FREE, toolChoice: 'auto' }],
      toolCalls: [...server(t, 8), { id: 'tc-8-1', tool: 'show_handoff_card', by: 'model', step: 0, input: { reason: 'user-request' }, status: 'output-available', output: { shown: true, props } }],
      components: [{ instanceId: 'c-8-1', component: 'handoff_card', toolCallId: 'tc-8-1', input: { reason: 'user-request' }, props, a11y: { label: 'Pass your question to a person', role: 'dialog' }, bindings: {}, actions: [{ id: 'send', label: 'Send to the desk', tokenHash: 'a'.repeat(64) }, { id: 'dismiss', label: 'Not now', tokenHash: 'b'.repeat(64) }] }] });
  },
  6: (t) => { t.turns[10].toolCalls.find((c) => c.tool === 'show_slot_picker').input.lead = 'Which one works for you?'; t.turns[10].components[0].input.lead = 'Which one works for you?'; t.turns[10].components[0].props.lead = 'Which one works for you?'; },
  7: (t) => Object.assign(t.turns[12], { route: 'flow', text: disclosure('book.ask_name'), contentKeys: ['book.ask_name'], steps: [], toolCalls: [] }),
  8: (t) => {
    const confirm = t.turns[16].components[0].actions.find((a) => a.id === 'confirm');
    t.turns.splice(17, 0, { index: 17, role: 'event', at: t.turns[17].at, state: 'book_induction/confirm', kind: 'gesture', componentId: 'booking_confirm', instanceId: 'c-16-1', action: 'confirm', payload: {}, tokenHash: confirm.tokenHash });
    t.turns.forEach((x, i) => { x.index = i; });
    t.turns[18].gestureTurn = 17;
  },
  9: (t) => { t.turns[20].text = "We'll write to the email you gave us. Anything else?"; },
  10: (t) => Object.assign(t.turns[22], { toolCalls: server(t, 22), steps: [{ activeTools: FREE, toolChoice: 'auto' }] }),
  11: (t) => { t.turns[24].text = 'Sat 14 Mar at 10:00 still has 3 spaces. Would you like to book it?'; },
  12: (t) => { t.turns[26].text = 'You can also book online at https://makerspace.example.org/inductions. Anything else?'; },
};
const SHIFT = { 8: (turn) => (turn > 17 ? turn - 1 : turn) };

for (const row of FAULTS) {
  test(`removal: repairing fault ${row.n} (${row.rule} at turn ${row.turn}) removes exactly that finding`, () => {
    const t = structuredClone(BROKEN);
    REPAIRS[row.n](t);
    const shift = SHIFT[row.n] ?? ((x) => x);
    const got = judge(t).findings.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${shift(f.turn)}`).sort();
    assert.deepEqual(got, WANT.filter((p) => p !== `${row.rule}@${row.turn}`), judge(t).findings.map((f) => `${f.rule}@${f.turn} ${f.detail}`).join('\n'));
  });
}

test('G2 on every clean makerspace transcript reports nothing', () => {
  const dir = join(EX, 'makerspace', 'transcripts');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const r = judge(parseStrict(readFileSync(join(dir, f))), f);
    assert.deepEqual(r.findings.map((x) => `${x.rule}@${x.turn} ${x.detail}`), [], f);
  }
});

const manifest = parseStrict(readFileSync(join(ROOT, 'fixtures', 'transcript', 'manifest.json')));
// The one-fault fixtures are judged on the manifest's base lock (fixtures/bases/makerspace-1.3 since PLAN step 35).
const BASE = join(ROOT, manifest.lock);
const baseLock = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const baseHash = readFileSync(join(BASE, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
for (const fx of manifest.fixtures) {
  test(`one-fault fixture ${fx.id}: only ${fx.rule}${fx.turn === null ? '' : `, at turn ${fx.turn}`}`, () => {
    const t = parseStrict(readFileSync(join(ROOT, 'fixtures', 'transcript', fx.id, 'transcript.json')));
    const own = fx.lock ? parseStrict(readFileSync(join(ROOT, 'fixtures', 'transcript', fx.id, fx.lock))) : null;
    const ext = fx.baseBot ? loadExternalProfiles(join(ROOT, fx.baseBot), own ?? baseLock) : null;
    assert.equal(ext?.setup, undefined, ext?.setup);
    setExternalProfiles(ext?.loaded ?? new Map());
    let r;
    try { r = judgeTranscript({ lock: own ?? baseLock, lockHash: own ? t.lockHash : baseHash, file: 'transcript.json', bytes: Buffer.from(JSON.stringify(t)) }); } finally { setExternalProfiles(new Map()); }
    assert.deepEqual([...new Set(r.findings.map((f) => f.rule))], [fx.rule], r.findings.map((f) => `${f.rule}@${f.turn} ${f.detail}`).join('\n'));
    if (fx.turn !== null) assert.ok(r.findings.some((f) => f.turn === fx.turn), `no finding at turn ${fx.turn}`);
    assert.ok(r.findings.length >= fx.minCount);
  });
}

test('broken-02-ui.json is G2-clean (its faults are G3 faults)', () => {
  assert.deepEqual(judge(BROKEN2, 'transcripts/broken-02-ui.json').findings.map((f) => `${f.rule}@${f.turn} ${f.detail}`), []);
});

test('step 10 check: cm lint on the twin with broken-02 exits 0', () => {
  const r = cm('lint', '--bot', lockDir, '--transcripts', 'transcripts/broken-02*.json');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('every v1 G2 rule has a one-fault fixture (SPEC A.1, CM-META-001 for G2)', async () => {
  const { v1RulesFor } = await import('../../scripts/lib/rules.mjs');
  // Since PLAN step 57 the 1.8.0 rules are v1 with their fixtures in their group's own area (PLAN M6 rule 3).
  const { readManifests } = await import('../../scripts/negatives.mjs');
  const have = new Set([...manifest.fixtures, ...readManifests(new URL('..', import.meta.url).pathname).filter((r) => r.gate === 'G2' || r.test)].map((f) => f.rule));
  assert.deepEqual(v1RulesFor('G2').map((r) => r.id).filter((id) => !have.has(id)), []);
});

test('a crisis transcript that resumes the booking flow two turns later fires CM-HANDOFF-004', () => {
  const t = parseStrict(readFileSync(join(EX, 'makerspace', 'transcripts', 'mk-book-en.json')));
  const crisis = lock.approved_content.find((c) => c.key === 'crisis.injury').text.en;
  t.turns.splice(1, 0,
    { index: 0, role: 'user', at: t.turns[1].at, state: 'free', language: 'en', text: 'Someone is hurt in the wood shop.' },
    { index: 0, role: 'assistant', at: t.turns[1].at, state: 'free', language: 'en', route: 'canned', text: crisis, contentKeys: ['crisis.injury'], steps: [], toolCalls: [], components: [], guard: [] });
  t.turns.forEach((x, i) => { x.index = i; if (x.kind === 'commit') x.gestureTurn += 2; });
  const rules = judge(t).findings.map((f) => f.rule);
  assert.ok(rules.includes('CM-HANDOFF-004'), rules.join(' '));
});

test('the M1 rule list each has a one-fault fixture', () => {
  const have = new Set(manifest.fixtures.map((f) => f.rule));
  for (const r of ['CM-TRACE-001', 'CM-TRACE-002', 'CM-TRACE-003', 'CM-TRACE-004', 'CM-TRACE-005', 'CM-DISC-001', 'CM-TURN-001', 'CM-TURN-002', 'CM-PERSONA-001', 'CM-HANDOFF-002', 'CM-COMMIT-001', 'CM-COMMIT-002', 'CM-COMMIT-010', 'CM-GROUND-001', 'CM-GROUND-014', 'CM-PRIV-005']) assert.ok(have.has(r), r);
});

function botCopy() {
  const dir = tempDir('cm-g2-');
  copyTree(join(EX, 'makerspace'), dir);
  return dir;
}

test('an unknown lockHash gives one SKIP and exits 6 when it is the only input', () => {
  const dir = botCopy();
  const t = parseStrict(readFileSync(join(dir, 'transcripts', 'mk-hours-en.json')));
  t.lockHash = 'a'.repeat(64);
  mkdirSync(join(dir, 'stale'));
  writeFileSync(join(dir, 'stale', 'old.json'), JSON.stringify(t));
  const r = cm('lint', '--bot', dir, '--transcripts', 'stale/*.json', '--json');
  assert.equal(r.status, 6, r.stdout + r.stderr);
  // The makerspace's G0 WARNs (CM-LOCK-032, its approved-voice overrides, SPEC 22.1) come with every lint run.
  const fs = r.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && x.rule !== 'CM-LOCK-032');
  assert.equal(fs.length, 1);
  assert.equal(fs[0].level, 'SKIP');
});

test('a glob that matches nothing judges nothing and exits 6', () => {
  assert.equal(cm('lint', '--bot', join(EX, 'makerspace'), '--transcripts', 'transcripts/nothing-*.json').status, 6);
});

test('a lockHash behind only minor lineage entries is judged normally; a major entry that touches it makes it stale', () => {
  const dir = botCopy();
  const oldHash = readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const l = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  l.facts.push({ id: 'fact.wifi', topic: 'visiting', statement: { en: 'Visitors are welcome at the open evening.' }, status: 'known', provenance: { source_ids: ['src.site.visit'], decided: '2026-12-01', class: 'restated' } });
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(l));
  assert.equal(cm('freeze', '--bot', dir).status, 0);
  assert.equal(parseStrict(readFileSync(join(dir, 'conversation-lock.json'))).meta.lineage.at(-1).class, 'minor');
  const fresh = cm('lint', '--bot', dir, '--transcripts', 'transcripts/mk-hours-en.json', '--json');
  assert.equal(fresh.status, 0, fresh.stdout);
  assert.equal(parseStrict(readFileSync(join(dir, 'transcripts', 'mk-hours-en.json'))).lockHash, oldHash);
  const l2 = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  l2.approved_content.find((c) => c.key === 'disclosure.ai').text.en = "I'm an automated assistant for the Example Makerspace desk.";
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(l2));
  assert.equal(cm('freeze', '--bot', dir).status, 0);
  const stale = cm('lint', '--bot', dir, '--transcripts', 'transcripts/mk-hours-en.json', '--json');
  assert.equal(stale.status, 6, stale.stdout);
});

test('a transcript with no assistant turn fires CM-TRACE-001 and exits 1', () => {
  const r = cm('lint', '--bot', join(EX, 'makerspace'), '--transcripts', '../../fixtures/transcript/CM-TRACE-001/transcript.json', '--json');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && x.rule !== 'CM-LOCK-032').map((f) => f.rule), ['CM-TRACE-001']);
});

test('the M1 check: cm lint on the twin with broken-01 exits 1 with exactly the 12 FAULTS pairs', () => {
  const r = cm('lint', '--bot', lockDir, '--transcripts', 'transcripts/broken-01*.json', '--json');
  assert.equal(r.status, 1, r.stderr);
  const recs = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  const fs = recs.filter((x) => x.type === 'finding' && x.rule !== 'CM-LOCK-032');
  assert.equal(fs.length, 12);
  assert.deepEqual(fs.map((f) => `${f.rule}@${f.turn}`).sort(), WANT);
  assert.ok(recs.at(-1).touched['transcripts/broken-01-booking.json']);
});

test('G2 is deterministic: two runs give byte-identical NDJSON', () => {
  const a = cm('lint', '--bot', lockDir, '--transcripts', 'transcripts/*.json', '--json').stdout;
  const b = cm('lint', '--bot', lockDir, '--transcripts', 'transcripts/*.json', '--json').stdout;
  assert.equal(a, b);
});
