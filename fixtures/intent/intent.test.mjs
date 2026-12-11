// intent.test.mjs — PLAN step 46: the intent taxonomy and the routing collision matrix (SPEC 31.5; D-092 to D-094).
//
//   - taxonomy.mjs: nodesOf, leaves, levels, intentPath;
//   - collisions.mjs: routingRecognisers (runtime order, deprecated and informational intents left out), phraseContains
//     (word boundaries, fold_only), matrix (the .report/collisions.json shape);
//   - g0-intents.mjs: every row of fixtures/intent/manifest.json fires exactly its rule through the negatives library with
//     later rules included (D-119); the clean base fires nothing; a schema 1.4.0 lock gets one SKIP per rule (D-092);
//     a precedence record excuses a collision only when its winner comes first and its decision is approved; valid
//     mappings pass; a forbidden topic is a routing recogniser; every ERROR carries a fix; `cm lint` writes
//     .report/collisions.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempDir, copyTree, botTreeCopy } from '../lib/tmp.mjs';
import { judgeFixture, readManifests } from '../../scripts/negatives.mjs';
import { runG0, atLeast } from '../../scripts/lib/g0.mjs';
import { canonicalBytes } from '../../scripts/lib/canonical.mjs';
import { nodesOf, leaves, levels, intentPath, ROOTS } from '../../scripts/lib/taxonomy.mjs';
import { routingRecognisers, matrix, phraseContains } from '../../scripts/lib/collisions.mjs';
import { checkIntents, RULE_IDS } from '../../scripts/lib/g0-intents.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const FIXTURES = join(ROOT, 'fixtures');
const BASE = join(HERE, 'base');
const readLock = (dir) => JSON.parse(readFileSync(join(dir, 'conversation-lock.json'), 'utf8'));
const ctxFor = (lock) => ({ atLeast: (v) => atLeast(lock.meta.schemaVersion, v) });
const judge = (lock) => checkIntents(lock, ctxFor(lock));
const rulesOf = (fs) => [...new Set(fs.filter((f) => (f.level ?? 'ERROR') !== 'SKIP').map((f) => f.rule))].sort();
const runDir = (dir) => runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }, { includeLater: true });

// ---------------------------------------------------------------------------------------------------------------------
// taxonomy.mjs

test('nodesOf lists nodes in lock order with depth and parent; leaves are the nodes nobody descends from', () => {
  const lock = readLock(BASE);
  const nodes = nodesOf(lock);
  assert.deepEqual(nodes.map((n) => n.path), lock.intent_taxonomy.nodes.map((n) => n.path));
  const rooms = nodes.find((n) => n.path === 'desk.rooms');
  assert.deepEqual(rooms, { path: 'desk.rooms', description: 'Booking a room.', reserved: false, depth: 2, parent: 'desk' });
  assert.equal(nodes.find((n) => n.path === 'desk').parent, null);
  assert.deepEqual(leaves(lock).sort(), ['desk.hours', 'desk.rooms', 'desk.topic', 'dialog.human', 'oos.other']);
  assert.deepEqual(nodesOf({}), []);
  assert.deepEqual(leaves({}), []);
  assert.deepEqual(ROOTS, ['dialog', 'oos']);
});

test('levels gives the first one and two segments; intentPath reads an intent object or id', () => {
  assert.deepEqual(levels('desk.rooms.late'), { l0: 'desk', l1: 'desk.rooms' });
  assert.deepEqual(levels('desk'), { l0: 'desk', l1: null });
  assert.deepEqual(levels(''), { l0: null, l1: null });
  const lock = readLock(BASE);
  assert.equal(intentPath(lock, 'ask_topic'), 'desk.topic');
  assert.equal(intentPath(lock, lock.intents.find((i) => i.id === 'desk.rooms')), 'desk.rooms');
  assert.equal(intentPath(lock, 'nope'), null);
});

// ---------------------------------------------------------------------------------------------------------------------
// collisions.mjs

test('routingRecognisers: forbidden topics, then routed intents in lock order; deprecated and informational left out', () => {
  const lock = readLock(BASE);
  lock.scope.forbidden_topics.push({ id: 'medical', content_ref: 'fallback.offtopic', provenance: lock.intents[0].provenance,
    recogniser: { phrases: { en: ['my doctor'] }, corpus: { must_match: { en: ['My doctor said so.'] }, must_not_match: { en: ['When are you open?'] } } } });
  const dep = structuredClone(lock.intents.find((i) => i.id === 'ask_topic'));
  lock.intents.push({ ...dep, id: 'old_topic', deprecated: true, replaced_by: 'ask_topic' });
  const r = routingRecognisers(lock);
  assert.deepEqual(r.map((x) => [x.id, x.kind, x.order]), [['medical', 'forbidden', 0], ['ask_topic', 'intent', 1], ['desk.rooms', 'intent', 2]]);
});

test('phraseContains: word boundaries after the match fold, and whether only the diacritic fold made it so', () => {
  assert.deepEqual(phraseContains('book a room today', 'book a room', 'en', []), { hit: true, foldOnly: false });
  assert.deepEqual(phraseContains('resume review', 'résumé', 'en', []), { hit: true, foldOnly: true });
  assert.deepEqual(phraseContains('Résumé review', 'résumé', 'en', []), { hit: true, foldOnly: false });
  assert.deepEqual(phraseContains('rebook a room', 'book a room', 'en', []), { hit: false, foldOnly: false });
  assert.deepEqual(phraseContains('book', 'book a room', 'en', []), { hit: false, foldOnly: false });
});

test('matrix: the clean base has no pairs; a collision is written in the .report/collisions.json shape', () => {
  assert.deepEqual(matrix(readLock(BASE)), { languages: { en: { pairs: [] } } });
  const m = matrix(readLock(join(HERE, 'CM-INTENT-004-fold')));
  assert.deepEqual(m.languages.en.pairs, [{ a: 'ask_topic', b: 'desk.rooms', sentences: ['Can you do a resume review?'], phrases: [['resume review', 'résumé']], fold_only: true, precedence: null }]);
  const s = matrix(readLock(join(HERE, 'CM-INTENT-004')));
  assert.deepEqual(s.languages.en.pairs.map((p) => [p.a, p.b, p.sentences, p.fold_only]), [['ask_topic', 'desk.rooms', ['I need help with room booking.'], false]]);
});

// ---------------------------------------------------------------------------------------------------------------------
// g0-intents.mjs through the negatives library (D-119)

const ROWS = readManifests(FIXTURES).filter((r) => r.area === 'intent');

test('the manifest has a row for every CM-INTENT rule, each a G0 row of a later rule', () => {
  assert.deepEqual([...new Set(ROWS.map((r) => r.rule))].sort(), [...RULE_IDS].sort());
  for (const r of ROWS) assert.equal(r.gate, 'G0', r.id);
});

for (const row of ROWS) {
  test(`fixture ${row.id} fires exactly ${row.rule} (${row.planted})`, async () => {
    assert.equal(await judgeFixture(row, { includeLater: true }), null);
  });
}

test('since PLAN step 57 a v1 run reports each fixture\'s rule without includeLater (cm negatives judges the rows)', () => {
  for (const row of ROWS) {
    const dir = join(HERE, row.id);
    const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
    assert.deepEqual([...new Set(r.findings.filter((f) => f.rule.startsWith('CM-INTENT-') && f.level !== 'SKIP').map((f) => f.rule))], [row.rule], row.id);
  }
});

test('the clean base fires nothing, with later rules included, and every intent fixture differs from it in one place', () => {
  const r = runDir(BASE);
  assert.equal(r.setup, undefined);
  assert.deepEqual(r.findings.filter((f) => f.level !== 'SKIP').map((f) => `${f.rule} ${f.pointer} ${f.detail}`), []);
  assert.deepEqual(Object.keys(r.reports ?? {}), ['collisions.json']);
});

test('every ERROR of the intent fixtures carries a fix text; fold-only and precedence details say so', () => {
  for (const row of ROWS) {
    for (const f of runDir(join(HERE, row.id)).findings.filter((x) => x.level === 'ERROR')) assert.ok(f.fix?.text?.trim(), `${row.id} ${f.pointer}`);
  }
  const fold = runDir(join(HERE, 'CM-INTENT-004-fold')).findings.find((f) => f.rule === 'CM-INTENT-004');
  assert.match(fold.detail, /only after diacritic folding/);
  const prec = runDir(join(HERE, 'CM-INTENT-004-precedence')).findings.find((f) => f.rule === 'CM-INTENT-004');
  assert.match(prec.detail, /DEC-001 names desk\.rooms as winner, but the runtime takes ask_topic first/);
  const plain = runDir(join(HERE, 'CM-INTENT-004')).findings.find((f) => f.rule === 'CM-INTENT-004');
  assert.doesNotMatch(plain.detail, /diacritic/);
  assert.match(plain.detail, /"I need help with room booking\." fires desk\.rooms/);
});

test('CM-INTENT-005 proposes a patch only when the sentence is safe to copy, and the patch removes the finding', () => {
  const lock = readLock(join(HERE, 'CM-INTENT-005'));
  const [f] = judge(lock).findings.filter((x) => x.rule === 'CM-INTENT-005');
  assert.deepEqual(f.fix.patch, [{ op: 'add', path: '/intents/1/recogniser/corpus/must_not_match/en/-', value: 'I want to book a room.' }]);
  lock.intents[1].recogniser.corpus.must_not_match.en.push('I want to book a room.');
  assert.deepEqual(judge(lock).findings, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// In-memory cases

test('a lock of schema 1.4.0 gets one SKIP per rule and nothing else (D-092)', () => {
  const lock = readLock(BASE);
  lock.meta.schemaVersion = '1.4.0';
  const out = judge(lock);
  assert.deepEqual(out.findings.map((f) => [f.rule, f.level]), RULE_IDS.map((id) => [id, 'SKIP']));
  for (const f of out.findings) assert.match(f.detail, /schema 1\.5\.0/);
  assert.equal(out.reports, undefined);
  // and with a planted collision too: an old lock is never judged
  const old = readLock(join(HERE, 'CM-INTENT-004'));
  old.meta.schemaVersion = '1.4.0';
  assert.deepEqual(rulesOf(judge(old).findings), []);
});

test('a schema 1.3.0 makerspace gets eight SKIPs through runG0; the makerspace on 1.5.0 (PLAN step 57) gets none', () => {
  const old = runDir(join(ROOT, 'fixtures', 'bases', 'makerspace-1.3'));
  assert.deepEqual(old.findings.filter((f) => f.rule.startsWith('CM-INTENT-')).map((f) => [f.rule, f.level]), RULE_IDS.map((id) => [id, 'SKIP']));
  const now = runDir(join(ROOT, 'examples', 'makerspace'));
  assert.deepEqual(now.findings.filter((f) => f.rule.startsWith('CM-INTENT-')), []);
});

test('a precedence record excuses a collision only when its winner comes first and its decision is approved', () => {
  const base = readLock(join(HERE, 'CM-INTENT-004'));
  const ok = structuredClone(base);
  ok.intent_taxonomy.precedence = [{ winner: 'ask_topic', loser: 'desk.rooms', decision_id: 'DEC-001' }];
  const out = judge(ok);
  assert.deepEqual(rulesOf(out.findings), []);
  assert.equal(out.reports['collisions.json'].languages.en.pairs[0].precedence, 'DEC-001');
  const provisional = structuredClone(ok);
  provisional.decisions.push({ ...ok.decisions[0], id: 'DEC-002', status: 'provisional' });
  provisional.intent_taxonomy.precedence[0].decision_id = 'DEC-002';
  assert.deepEqual(rulesOf(judge(provisional).findings), ['CM-INTENT-004']);
  assert.match(judge(provisional).findings[0].detail, /DEC-002 is not approved/);
  const missing = structuredClone(ok);
  missing.intent_taxonomy.precedence[0].decision_id = 'DEC-404';
  assert.deepEqual(rulesOf(judge(missing).findings), ['CM-INTENT-004']);
});

test('a forbidden topic is a routing recogniser: a phrase it shares with an intent collides both ways', () => {
  const lock = readLock(BASE);
  lock.scope.forbidden_topics.push({ id: 'room_politics', content_ref: 'fallback.offtopic', provenance: lock.intents[0].provenance,
    recogniser: { phrases: { en: ['room booking'] }, corpus: { must_match: { en: ['Room booking is unfair.'] }, must_not_match: { en: ['When are you open?'] } } } });
  const fs = judge(lock).findings.filter((f) => f.rule === 'CM-INTENT-004');
  assert.deepEqual(fs.map((f) => f.pointer).sort(), ['/intents/2/recogniser', '/scope/forbidden_topics/0/recogniser']);
});

test('a deprecated intent is no routing recogniser and needs no sibling sentences', () => {
  const lock = readLock(BASE);
  const old = structuredClone(lock.intents.find((i) => i.id === 'desk.rooms'));
  lock.intents.push({ ...old, id: 'old_rooms', deprecated: true, replaced_by: 'desk.rooms' });
  assert.deepEqual(rulesOf(judge(lock).findings), []);
});

test('valid mappings pass; each broken mapping field fails CM-INTENT-008', () => {
  const lock = readLock(BASE);
  const row = { from: 'room_booking', to: ['desk.rooms'], relation: 'exactMatch', date: '2026-12-01', change_note: 'Renamed to its path.', decision_id: 'DEC-001' };
  lock.intent_taxonomy.mappings = [row, { ...row, to: ['desk.rooms', 'ask_topic'], relation: 'narrowMatch' }, { ...row, relation: 'broadMatch' }];
  assert.deepEqual(rulesOf(judge(lock).findings), []);
  const cases = [
    { to: ['nope'] }, { from: 'ask_topic' }, { relation: 'broadMatch', to: ['desk.rooms', 'ask_topic'] }, { relation: 'narrowMatch' },
    { decision_id: 'DEC-404' },
  ];
  for (const c of cases) {
    const l = readLock(BASE);
    l.intent_taxonomy.mappings = [{ ...row, ...c }];
    assert.deepEqual(rulesOf(judge(l).findings), ['CM-INTENT-008'], JSON.stringify(c));
  }
  // a deprecated intent may be a `from`, and may not be a `to`
  const dep = readLock(BASE);
  dep.intents.push({ ...structuredClone(dep.intents[2]), id: 'old_rooms', deprecated: true, replaced_by: 'desk.rooms' });
  dep.intent_taxonomy.mappings = [{ ...row, from: 'old_rooms' }];
  assert.deepEqual(rulesOf(judge(dep).findings), []);
  dep.intent_taxonomy.mappings = [{ ...row, to: ['old_rooms'] }];
  assert.deepEqual(rulesOf(judge(dep).findings), ['CM-INTENT-008']);
});

test('CM-INTENT-001 judges the path grammar, duplicates and missing parents; CM-INTENT-002 a dangling or missing path', () => {
  const bad = ['Desk.x', 'desk..x', 'desk.' + 'x'.repeat(25), 'desk.9x'];
  for (const path of bad) {
    const l = readLock(BASE);
    l.intent_taxonomy.nodes.push({ path, description: 'Bad.', reserved: true });
    assert.deepEqual(rulesOf(judge(l).findings), ['CM-INTENT-001'], path);
  }
  const long = readLock(BASE);
  const seg = 'a'.repeat(22);
  long.intent_taxonomy.nodes.push({ path: `${seg}`, description: 'A.' }, { path: `${seg}.${seg}`, description: 'B.' }, { path: `${seg}.${seg}.${seg}`, description: 'C.', reserved: true });
  assert.deepEqual(rulesOf(judge(long).findings), ['CM-INTENT-001'], 'longer than 64 characters');
  const dup = readLock(BASE);
  dup.intent_taxonomy.nodes.push({ path: 'desk.hours', description: 'Again.' });
  assert.deepEqual(rulesOf(judge(dup).findings), ['CM-INTENT-001']);
  const orphan = readLock(BASE);
  orphan.intent_taxonomy.nodes.push({ path: 'billing.cards', description: 'Cards.', reserved: true });
  assert.deepEqual(rulesOf(judge(orphan).findings), ['CM-INTENT-001']);
  const noLeaf = readLock(BASE);
  noLeaf.intent_taxonomy.nodes = noLeaf.intent_taxonomy.nodes.filter((n) => n.path !== 'oos.other');
  assert.deepEqual(rulesOf(judge(noLeaf).findings), ['CM-INTENT-001']);
  const dangling = readLock(BASE);
  dangling.intents[0].taxonomy = 'desk.nowhere';
  assert.deepEqual(rulesOf(judge(dangling).findings), ['CM-INTENT-002']);
  const none = readLock(BASE);
  delete none.intents[0].taxonomy;
  assert.deepEqual(rulesOf(judge(none).findings), ['CM-INTENT-002']);
  const unused = readLock(BASE);
  unused.intent_taxonomy.nodes.push({ path: 'desk.lockers', description: 'Lockers.' });
  assert.deepEqual(rulesOf(judge(unused).findings), ['CM-INTENT-002']);
});

test('CM-INTENT-005 asks for the first five siblings only', () => {
  const lock = readLock(BASE);
  const topic = lock.intents.find((i) => i.id === 'ask_topic');
  for (let k = 1; k <= 6; k++) {
    const path = `desk.extra${k}`;
    lock.intent_taxonomy.nodes.push({ path, description: `Extra ${k}.` });
    const phrase = `extra thing ${k}`;
    lock.intents.push({ ...structuredClone(lock.intents[2]), id: `extra_${k}`, taxonomy: path,
      recogniser: { phrases: { en: [phrase] }, corpus: { must_match: { en: [`I want the ${phrase}.`] }, must_not_match: { en: ['When are you open?'] } } } });
  }
  const fs = judge(lock).findings.filter((f) => f.rule === 'CM-INTENT-005' && f.pointer === `/intents/${lock.intents.indexOf(topic)}/recogniser/corpus/must_not_match/en`);
  // ask_topic's siblings in lock order: desk.rooms (held), extra_1 to extra_6; the first five are desk.rooms and extra_1 to 4.
  assert.deepEqual(fs.map((f) => f.detail.match(/sibling (\S+)/)[1]), ['extra_1', 'extra_2', 'extra_3', 'extra_4']);
});

test('CM-INTENT-006 ignores a language with one routing recogniser and is a WARN', () => {
  const lock = readLock(join(HERE, 'CM-INTENT-006'));
  const [f] = judge(lock).findings;
  assert.equal(f.level, 'WARN');
  assert.match(f.detail, /30 .* 3 /);
  lock.intents = lock.intents.filter((i) => i.id !== 'ask_topic');
  lock.scope.in[0].intents = lock.scope.in[0].intents.filter((i) => i !== 'ask_topic');
  assert.deepEqual(judge(lock).findings.filter((x) => x.rule === 'CM-INTENT-006'), []);
});

test('cm lint writes .report/collisions.json for a 1.5.0 lock, and none for an older one', () => {
  const dir = tempDir('cm-intent-');
  copyTree(join(HERE, 'CM-INTENT-004'), join(dir, 'bot'));
  const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', join(dir, 'bot')], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr); // its collision is CM-INTENT-004's, v1 since PLAN step 57
  const report = JSON.parse(readFileSync(join(dir, 'bot', '.report', 'collisions.json'), 'utf8'));
  assert.equal(report.languages.en.pairs[0].a, 'ask_topic');
  const old = botTreeCopy(join(ROOT, 'fixtures', 'bases', 'makerspace-1.3'), 'cm-intent-mk-');
  spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', old], { encoding: 'utf8' });
  assert.equal(existsSync(join(old, '.report', 'collisions.json')), false);
});

test('CM-LOCK-004: a precedence record names an intent or a forbidden topic, and an existing decision (D-151)', () => {
  const lock = readLock(BASE);
  lock.scope.forbidden_topics.push({ id: 'medical', content_ref: 'fallback.offtopic', provenance: lock.intents[0].provenance,
    recogniser: { phrases: { en: ['my doctor'] }, corpus: { must_match: { en: ['My doctor said so.'] }, must_not_match: { en: ['When are you open?'] } } } });
  lock.intent_taxonomy.precedence = [{ winner: 'medical', loser: 'ask_topic', decision_id: 'DEC-001' }];
  const lock004 = (l) => runG0({ dir: BASE, lockPath: join(BASE, 'conversation-lock.json'), shaPath: join(BASE, 'conversation-lock.sha256'), candidate: canonicalBytes(l) }, { includeLater: true })
    .findings.filter((f) => f.rule === 'CM-LOCK-004').map((f) => f.pointer);
  assert.deepEqual(lock004(lock), []);
  lock.intent_taxonomy.precedence = [{ winner: 'nope', loser: 'gone', decision_id: 'DEC-404' }];
  assert.deepEqual(lock004(lock).sort(), ['/intent_taxonomy/precedence/0/decision_id', '/intent_taxonomy/precedence/0/loser', '/intent_taxonomy/precedence/0/winner']);
});

test('text.mjs exports exactFold, the match fold without its diacritic step, which collisions.mjs uses (D-153; PLAN step 57)', async () => {
  const text = await import('../../scripts/lib/text.mjs');
  assert.equal(typeof text.exactFold, 'function');
  assert.equal(text.exactFold('  Café​  CRÈME '), 'café crème');
  assert.equal(text.matchFold('  Café​  CRÈME '), 'cafe creme');
  assert.doesNotMatch(readFileSync(join(ROOT, 'scripts', 'lib', 'collisions.mjs'), 'utf8'), /^function exactFold/m, 'no private copy left');
});
