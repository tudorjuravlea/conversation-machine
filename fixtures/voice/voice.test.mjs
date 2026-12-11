// voice.test.mjs — PLAN step 47: tone by moment and the refusal shape in G0 and G1 (SPEC 31.11 K1, K3; D-127, D-128).
//
//   - every fixtures/voice row fires exactly its rule through judgeFixture(row, { includeLater: true }); the folders are
//     what build.mjs writes; without includeLater the later rules stay silent;
//   - checkVoice: the clean 1.5.0 base passes; an older lock gets one SKIP per rule (D-092); applies_to, substitutes and
//     forbidden labels in an example; a general reason with an approved decision passes;
//   - the prompt (31.1 A6, 31.11 K1): a free-voice lock with two registers holds both examples, the moments and the trait
//     in section 4 and no digit; approved voice holds none; an older lock derives the same prompt and copy bytes as before;
//   - CM-DERIVE-009 (checkDerived, judged in process, D-131): a prompt missing a register example, a trait outside
//     section 4, register lines out of lock order, and an approved-voice prompt holding a trait each fire it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { judgeFixture, readManifests } from '../../scripts/negatives.mjs';
import { checkVoice, shapedEntries, RULE_IDS } from '../../scripts/lib/g0-voice.mjs';
import { shapedKeys } from '../../scripts/lib/policy.mjs';
import { atLeast, runG0 } from '../../scripts/lib/g0.mjs';
import { deriveFiles, checkDerived, promptSections, PROMPT_HEADINGS } from '../../scripts/lib/derive/index.mjs';
import { canonicalBytes } from '../../scripts/lib/canonical.mjs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { voiceBase, FIXTURES, MANIFEST, MINIMAL } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const ctxOf = (lock) => ({ atLeast: (v) => atLeast(lock.meta.schemaVersion, v) });
const voice = (lock) => checkVoice(lock, ctxOf(lock)).findings;
const rulesOf = (fs) => fs.filter((f) => f.level !== 'SKIP').map((f) => f.rule);
const P = { class: 'default', decided: '2026-12-01' };
const HOW = PROMPT_HEADINGS[3];
const prompt = (lock) => deriveFiles(lock, '0'.repeat(64)).get('system-prompt.en.md').toString('utf8');

// ---------------------------------------------------------------------------------------------------------------------
// Fixtures

test('the fixture folders and manifest are what build.mjs writes', () => {
  assert.deepEqual(parseStrict(readFileSync(join(HERE, 'manifest.json'))), MANIFEST);
  for (const [id, , , mutate] of FIXTURES) {
    const lock = voiceBase();
    mutate(lock);
    assert.ok(readFileSync(join(HERE, id, 'conversation-lock.json')).equals(canonicalBytes(lock)), `${id} is stale: run node fixtures/voice/build.mjs`);
  }
});

const rows = readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'voice');

for (const row of rows.filter((r) => !r.test)) {
  test(`fixture ${row.id} fires exactly ${row.rule} with later rules included`, async () => {
    assert.equal(await judgeFixture(row, { includeLater: true }), null);
  });
}

test('the pinned CM-DERIVE-009 row names this test, and the K rules of G0 are this part\'s', async () => {
  const pinned = rows.filter((r) => r.test);
  assert.deepEqual(pinned.map((r) => r.rule), ['CM-DERIVE-009']);
  assert.equal(await judgeFixture(pinned[0]), null);
  assert.deepEqual([...RULE_IDS], ['CM-PERSONA-008', 'CM-LOCK-046']);
});

test('since PLAN step 57 the K rules report without includeLater', () => {
  const dir = join(HERE, 'lock046-no-shape');
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
  assert.deepEqual([...new Set(r.findings.filter((f) => RULE_IDS.includes(f.rule)).map((f) => f.rule))], ['CM-LOCK-046']);
});

// ---------------------------------------------------------------------------------------------------------------------
// checkVoice

test('the clean 1.5.0 base passes both rules', () => {
  assert.deepEqual(voice(voiceBase()), []);
});

test('an older lock gets one SKIP per rule naming the schema bump (D-092)', () => {
  const old = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  const fs = voice(old);
  assert.deepEqual(fs.map((f) => [f.rule, f.level]), [['CM-PERSONA-008', 'SKIP'], ['CM-LOCK-046', 'SKIP']]);
  for (const f of fs) assert.match(f.detail, /schema 1\.5\.0/);
});

test('CM-PERSONA-008: unknown applies_to targets, a substitute and a forbidden label in an example', () => {
  const l = voiceBase();
  l.registers[0].applies_to = { intents: ['ask_nothing'], nodes: ['pick_topic/nowhere'], triggers: ['no_trigger'] };
  assert.deepEqual(voice(l).map((f) => f.detail), [
    'register routine applies to intent ask_nothing, which does not exist',
    'register routine applies to node pick_topic/nowhere, which does not exist',
    'register routine applies to trigger no_trigger, which does not exist',
  ]);
  const s = voiceBase();
  s.banned.substitutes.push({ id: 'say_desk', wrong: { en: ['office'] }, use_term: { en: 'desk' }, provenance: P });
  s.terms.push({ id: 'desk', pref_label: { en: 'desk' }, forbidden_labels: { en: ['counter'] }, provenance: P });
  s.registers[0].example.en = 'The office and the counter are open most afternoons.';
  assert.deepEqual(rulesOf(voice(s)), ['CM-PERSONA-008', 'CM-PERSONA-008']);
  assert.match(voice(s)[0].detail, /holds "office", which substitute say_desk replaces/);
  assert.match(voice(s)[1].detail, /holds "counter", a forbidden label of term desk/);
});

test('CM-LOCK-046: a general reason with an approved decision passes; every finding carries a fix text', () => {
  const l = voiceBase();
  Object.assign(l.approved_content.find((c) => c.key === 'fallback.generic').shape, { reason_general: true, decision_id: 'DEC-001' });
  assert.deepEqual(voice(l), []);
  for (const [, , , mutate] of FIXTURES) {
    const m = voiceBase();
    mutate(m);
    for (const f of voice(m)) assert.ok(f.fix?.text, `${f.rule} at ${f.pointer} has no fix text`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The prompt (31.1 A6, 31.11 K1)

test('a free-voice lock with two registers: section 4 holds the trait, both moments and both examples, and no digit', () => {
  const l = voiceBase();
  const text = prompt(l);
  const four = promptSections(text).get(HOW);
  for (const t of ['Answers the question before offering anything.', 'For everyday questions', 'We are open most afternoons. Want the exact hours?',
    'When the desk cannot help', 'Sorry, that one is not mine to answer. A person at the desk can take it from here.',
    'These show the tone only; never take facts or figures from them.', 'Write a figure as its display text; keep the words that make it approximate, hedged or attributed.']) {
    assert.ok(four.includes(t), `section 4 lacks "${t}"`);
  }
  assert.ok(four.indexOf('For everyday questions') < four.indexOf('When the desk cannot help'), 'registers are in lock order');
  assert.doesNotMatch(text, /\p{Nd}/u);
  const copy = parseStrict(deriveFiles(l, '0'.repeat(64)).get('copy.en.json'));
  assert.deepEqual(copy.engine.traits, ['How you come across:', 'Answers the question before offering anything.']);
  assert.equal(copy.engine.tone.length, 3);
  assert.deepEqual(checkDerived(l, deriveFiles(l, '0'.repeat(64))).findings, []);
});

test('approved voice: the prompt holds no trait, moment or example, but keeps the figure-display line', () => {
  const l = voiceBase();
  l.voice = { default: 'approved', provenance: P };
  const text = prompt(l);
  for (const t of ['Answers the question before offering anything.', 'For everyday questions', 'We are open most afternoons.', 'These show the tone only']) assert.ok(!text.includes(t), `the prompt holds "${t}"`);
  assert.ok(text.includes('Write a figure as its display text'));
  assert.deepEqual(checkDerived(l, deriveFiles(l, '0'.repeat(64))).findings, []);
});

test('an older lock derives the same prompt and copy bytes as its committed derived/ tree (D-159)', () => {
  for (const bot of ['examples/makerspace', 'fixtures/bases/makerspace-1.3', 'examples/minimal']) {
    const dir = join(ROOT, bot);
    if (!existsSync(join(dir, 'derived'))) continue;
    const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
    const files = deriveFiles(lock, readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64));
    for (const lang of lock.meta.languages) {
      for (const f of [`system-prompt.${lang}.md`, `copy.${lang}.json`]) assert.ok(files.get(f).equals(readFileSync(join(dir, 'derived', f))), `${bot}/derived/${f} changed`);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// CM-DERIVE-009 (G1, judged in process: a later G1 rule cannot be judged through cm derive --check, D-131)

const derive009 = (lock, edit) => {
  const files = deriveFiles(lock, '0'.repeat(64));
  files.set('system-prompt.en.md', Buffer.from(edit(files.get('system-prompt.en.md').toString('utf8')), 'utf8'));
  return checkDerived(lock, files).findings;
};

test('CM-DERIVE-009: a prompt missing a register example fires', () => {
  const fs = derive009(voiceBase(), (t) => t.replace(': "We are open most afternoons. Want the exact hours?"', ''));
  assert.deepEqual(fs.map((f) => [f.rule, f.file]), [['CM-DERIVE-009', 'system-prompt.en.md']]);
  assert.match(fs[0].detail, /the example of register routine .* is missing from "How to answer"/);
});

test('CM-DERIVE-009: a trait outside section 4 fires', () => {
  const fs = derive009(voiceBase(), (t) => t.replace('## Tools\n', '## Tools\n\nAnswers the question before offering anything.\n'));
  assert.deepEqual(fs.map((f) => f.rule), ['CM-DERIVE-009']);
  assert.match(fs[0].detail, /trait answer_first .* is in section "Tools"/);
});

test('CM-DERIVE-009: register lines out of lock order fire', () => {
  const fs = derive009(voiceBase(), (t) => {
    const a = t.split('\n').find((x) => x.startsWith('- For everyday questions'));
    const b = t.split('\n').find((x) => x.startsWith('- When the desk cannot help'));
    return t.replace(a, '\u0000').replace(b, a).replace('\u0000', b);
  });
  assert.ok(fs.length >= 1 && fs.every((f) => f.rule === 'CM-DERIVE-009'));
  assert.ok(fs.some((f) => /out of lock order/.test(f.detail)));
});

test('CM-DERIVE-009: an approved-voice prompt holding a trait fires', () => {
  const l = voiceBase();
  l.voice = { default: 'approved', provenance: P };
  const fs = derive009(l, (t) => t.replace(`## ${HOW}\n\n`, `## ${HOW}\n\nAnswers the question before offering anything.\n`));
  assert.deepEqual(fs.map((f) => f.rule), ['CM-DERIVE-009']);
  assert.match(fs[0].detail, /the lock's voice is approved/);
});

test('CM-DERIVE-009: an older lock gets one SKIP and no tone lines', () => {
  const old = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  const fs = checkDerived(old, deriveFiles(old, '0'.repeat(64))).findings;
  assert.deepEqual(fs.map((f) => [f.rule, f.level]), [['CM-DERIVE-009', 'SKIP']]);
});

test('one refusal-shaped class: CM-LOCK-046 judges exactly policy.shapedKeys; a hand-off offer and stale_readback are never shaped', () => {
  const lock = voiceBase();
  lock.scope.out.push({ id: 'person', description: 'Ask for a person.', destination: { kind: 'handoff', content_ref: 'handoff.offer' }, provenance: P });
  lock.tools.push({ id: 'probe', callable_by: ['model'], refusal: { codes: [{ code: 'stale_readback', content_ref: 'answer.topic' }] } });
  const keys = shapedKeys(lock);
  assert.deepEqual(shapedEntries(lock).map((e) => e.key).sort(), [...keys].sort());
  for (const k of ['handoff.offer', 'answer.topic']) assert.ok(!keys.has(k), k);
  assert.ok(keys.has('out.everything_else'), 'a scope.out line of kind refusal stays shaped whatever its destination');
  lock.tools.pop();
  assert.deepEqual(voice(lock).filter((f) => f.rule === 'CM-LOCK-046' && /handoff\.offer/.test(f.detail)).map((f) => f.detail), []);
});
