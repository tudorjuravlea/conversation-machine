// term.test.mjs — the SKOS-shaped terms (SPEC 31.4, PLAN step 45): CM-TERM-001 to 007 and `cm terms expand`.
//
// The rules are `later` until PLAN step 57, so every fixture of fixtures/term/manifest.json is judged here with
// judgeFixture(row, { includeLater: true }) (D-119) and must be silent without it. The finer cases run checkTerms,
// judgeTermsText and judgeTermsProp in process on small in-memory locks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempDir } from '../lib/tmp.mjs';
import { readManifests, judgeFixture } from '../../scripts/negatives.mjs';
import { runG0 } from '../../scripts/lib/g0.mjs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { applyPatch } from '../../scripts/lib/json-patch.mjs';
import { canonicalBytes } from '../../scripts/lib/canonical.mjs';
import { isConcept, labelsOf, labelHits, narrowerOf, expandProposal, figureTerms, recognisersWithTerms } from '../../scripts/lib/terms.mjs';
import { checkTerms } from '../../scripts/lib/g0-terms.mjs';
import { judgeTermsText, judgeTermsProp } from '../../scripts/lib/g2-terms.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const rows = readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'term');
const lockOf = (dir) => parseStrict(readFileSync(join(HERE, dir, 'conversation-lock.json')));
// SKIP records are not firings (another group's 1.5.0+ rule writes one on these 1.0.0 locks).
const firing = (fs) => fs.filter((f) => f.level !== 'SKIP');
const g0 = (dir, opts = { includeLater: true }) => runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') }, opts);
const cm = (...args) => spawnSync(process.execPath, [CM, ...args], { encoding: 'utf8' });
const P = { class: 'default', decided: '2026-12-01' };
/** A bare lock for the pure parts: only what they read. */
const mini = (terms, extra = {}) => ({ meta: { languages: ['en'] }, style: { per_language: { en: { folds: [] } } }, terms, decisions: [], approved_content: [], banned: { substitutes: [] }, ...extra });
const concept = (id, o = {}) => ({ id, pref_label: { en: id }, definition: { en: `About ${id}.` }, provenance: P, ...o });
const rules = (lock) => checkTerms(lock, {}).findings.map((f) => f.rule);

// ---------------------------------------------------------------------------------------------------------------------
// The fixtures

test('fixtures/term: the manifest has one row per rule of 31.4 at least', () => {
  for (let n = 1; n <= 7; n++) assert.ok(rows.some((r) => r.rule === `CM-TERM-00${n}`), `CM-TERM-00${n}`);
  assert.ok(rows.some((r) => r.rule === 'CM-TERM-007' && r.gate === 'G2') && rows.some((r) => r.rule === 'CM-TERM-007' && r.gate === 'G3'));
});

for (const row of rows) {
  test(`fixtures/term/${row.id} fires exactly ${row.rule} with the later rules (${row.gate})`, async () => {
    assert.equal(await judgeFixture(row, { includeLater: true }), null);
  });
  test(`fixtures/term/${row.id} fires exactly ${row.rule} as a v1 rule (PLAN step 57)`, async () => {
    assert.equal(await judgeFixture(row), null);
  });
}

test('fixtures/term/base: the clean vocabulary passes G0 with the later rules', () => {
  const r = g0(join(HERE, 'base'));
  assert.deepEqual(firing(r.findings).map((f) => `${f.rule} ${f.detail}`), []);
});

test('every G0 finding of a term fixture carries its own fix text (CM-META-007)', () => {
  for (const row of rows.filter((r) => r.gate === 'G0')) {
    for (const f of g0(join(HERE, row.id)).findings.filter((x) => x.rule.startsWith('CM-TERM-'))) {
      assert.ok(f.fix?.text?.trim(), `${row.id}: ${f.rule} has no fix text`);
      assert.doesNotMatch(f.fix.text, /^Change the lock/, `${row.id}: ${f.rule} has only the generic fix`);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// CM-TERM-002: the diacritic collision and the homograph record

test('CM-TERM-002: "resume" and "résumé" collide only after folding, and the finding says so', () => {
  const r = g0(join(HERE, 'CM-TERM-002'));
  const f = r.findings.filter((x) => x.rule === 'CM-TERM-002');
  assert.equal(f.length, 1);
  assert.match(f[0].detail, /differ only before folding: "résumé" and "resume"/);
});

test('CM-TERM-002: two identical labels collide without the "only before folding" note', () => {
  const [f] = checkTerms(mini([concept('a', { alt_labels: { en: ['pass'] } }), concept('b', { alt_labels: { en: ['pass'] } })]), {}).findings;
  assert.equal(f.rule, 'CM-TERM-002');
  assert.doesNotMatch(f.detail, /only before folding/);
});

test('CM-TERM-002: a homograph record on both terms naming an approved decision lets the label be shared', () => {
  const dec = (status) => [{ id: 'DEC-001', date: '2026-12-01', scope: 'terms', decision: 'Both senses stay.', status, by: 'owner' }];
  const pair = (bothWays) => [concept('cv', { pref_label: { en: 'résumé' }, homograph_of: [{ term: 'continue', decision_id: 'DEC-001' }] }),
    concept('continue', { alt_labels: { en: ['resume'] }, ...(bothWays ? { homograph_of: [{ term: 'cv', decision_id: 'DEC-001' }] } : {}) })];
  assert.deepEqual(rules(mini(pair(true), { decisions: dec('approved') })), []);
  assert.deepEqual(rules(mini(pair(false), { decisions: dec('approved') })), ['CM-TERM-002'], 'one side only');
  assert.deepEqual(rules(mini(pair(true), { decisions: dec('provisional') })), ['CM-TERM-002'], 'decision not approved');
  assert.deepEqual(rules(mini(pair(true))), ['CM-TERM-002'], 'decision missing');
});

test('CM-TERM-002: a forbidden label that another concept uses is a finding (1.8.1, E6-16); a legacy digit-bearing term has no labels', () => {
  assert.deepEqual(rules(mini([concept('a', { forbidden_labels: { en: ['course'] } }), concept('b', { alt_labels: { en: ['course'] } })])), ['CM-TERM-002']);
  assert.deepEqual(rules(mini([concept('a', { forbidden_labels: { en: ['course'] } }), concept('b', { alt_labels: { en: ['class'] } })])), []);
  assert.deepEqual(rules(mini([{ id: 'printer', text: { en: ['3D printer'] }, provenance: P }, concept('c', { alt_labels: { en: ['3D printer'] } })])), []);
});

// ---------------------------------------------------------------------------------------------------------------------
// The other G0 rules, case by case

test('CM-TERM-001: a label repeated across two classes fires once per pair, a distinct set is clean', () => {
  assert.deepEqual(rules(mini([concept('room', { hidden_labels: { en: ['ROOM'] }, forbidden_labels: { en: ['hall'] } })])), ['CM-TERM-001']);
  assert.deepEqual(rules(mini([concept('room', { alt_labels: { en: ['meeting room'] }, hidden_labels: { en: ['rooom'] }, forbidden_labels: { en: ['hall'] } })])), []);
});

test('CM-TERM-003: self-reference, unknown target, cycle of three, related on either end of a broader path', () => {
  const one = (terms) => checkTerms(mini(terms), {}).findings.filter((f) => f.rule === 'CM-TERM-003').map((f) => f.detail);
  assert.match(one([concept('a', { broader: ['a'] })])[0], /names itself in broader/);
  assert.match(one([concept('a', { related: ['nope'] })])[0], /related names "nope", which is not a term/);
  const cyc = one([concept('a', { broader: ['b'] }), concept('b', { broader: ['c'] }), concept('c', { broader: ['a'] })]);
  assert.deepEqual(cyc, ['the broader graph has a cycle: a -> b -> c -> a']);
  assert.equal(one([concept('a'), concept('b', { broader: ['a'] }), concept('c', { broader: ['b'], related: ['a'] })]).length, 1, 'related to a grandparent');
  assert.equal(one([concept('a', { related: ['c'] }), concept('b', { broader: ['a'] }), concept('c', { broader: ['b'] })]).length, 1, 'related to a grandchild');
  assert.deepEqual(one([concept('a'), concept('b', { broader: ['a'] }), concept('c', { broader: ['a'], related: ['b'] })]), [], 'siblings may be related');
});

test('CM-TERM-004: only concepts need a definition', () => {
  assert.deepEqual(rules(mini([{ id: 'printer', text: { en: ['3D printer'] }, provenance: P }])), []);
  const { definition, ...bare } = concept('room');
  assert.deepEqual(rules(mini([bare])), ['CM-TERM-004']);
});

test('CM-TERM-005: register examples and record text are judged; a substitute word is CM-PERSONA-002\'s', () => {
  const terms = [concept('induction', { forbidden_labels: { en: ['course'] }, hidden_labels: { en: ['inducton'] } })];
  const reg = { registers: [{ id: 'warm', when: 'always', applies_to: {}, example: { en: 'Your inducton is on Saturday.' }, provenance: P }] };
  const f = checkTerms(mini(terms, reg), {}).findings;
  assert.deepEqual(f.map((x) => [x.rule, x.pointer]), [['CM-TERM-005', '/registers/0/example/en']]);
  const rec = { records: [{ id: 'cover.club', kind: 'cover', image: 'img', title: { en: 'Club' }, description: { en: 'Join the course on Fridays.' }, tags: { en: ['tools'] }, provenance: P }] };
  assert.deepEqual(checkTerms(mini(terms, rec), {}).findings.map((x) => x.pointer), ['/records/0/description/en']);
  const subs = { banned: { substitutes: [{ id: 'course', wrong: { en: ['course'] }, use_term: { en: 'induction' }, provenance: P }] } };
  assert.deepEqual(rules(mini(terms, { ...rec, ...subs })), [], 'the substitute is left to CM-PERSONA-002');
  const ok = { approved_content: [{ key: 'a', kind: 'answer', text: { en: 'The induction is on Saturday; courses run in spring.' }, provenance: P }] };
  assert.deepEqual(rules(mini(terms, ok)), [], 'word boundaries: "courses" is not "course"');
});

test('CM-TERM-006: an entry naming a non-concept fires; a missing label fires per language', () => {
  const rec = (terms, phrases) => ({ intents: [{ id: 'i', recogniser: { phrases, corpus: {}, terms } }] });
  const t = [concept('tool', { alt_labels: { en: ['equipment'], es: ['equipo'] }, pref_label: { en: 'tool', es: 'herramienta' } })];
  const two = { meta: { languages: ['en', 'es'] }, style: { per_language: { en: { folds: [] }, es: { folds: [] } } } };
  assert.deepEqual(checkTerms(mini(t, rec([{ term: 'nope', classes: ['pref'] }], { en: ['x'] })), {}).findings.map((f) => f.pointer), ['/intents/0/recogniser/terms/0']);
  const f = checkTerms(mini(t, { ...two, ...rec([{ term: 'tool', classes: ['pref', 'alt'] }], { en: ['Tool', 'equipment'], es: ['herramienta'] }) }), {}).findings;
  assert.deepEqual(f.map((x) => [x.rule, x.pointer]), [['CM-TERM-006', '/intents/0/recogniser/phrases/es']]);
  assert.match(f[0].detail, /"equipo"/);
});

// ---------------------------------------------------------------------------------------------------------------------
// CM-TERM-007 in process

const tc = (lock, text) => ({ lock, i: 3, lang: 'en', turn: { text } });
test('CM-TERM-007: a hidden or forbidden label in assistant text fires once; a preferred one, a substitute and a longer word do not', () => {
  const lock = mini([concept('induction', { alt_labels: { en: ['safety induction'] }, forbidden_labels: { en: ['orientation', 'course'] }, hidden_labels: { en: ['inducton'] } })]);
  const hit = judgeTermsText(tc(lock, 'Book your Inducton or an orientation today.')).findings;
  assert.equal(hit.length, 1);
  assert.equal(hit[0].pointer, '/turns/3/text');
  assert.match(hit[0].detail, /hidden label "inducton" of term induction/);
  assert.deepEqual(judgeTermsText(tc(lock, 'Book your safety induction today.')).findings, []);
  assert.deepEqual(judgeTermsText(tc(lock, 'Orientations are over.')).findings, []);
  lock.banned.substitutes.push({ id: 'course', wrong: { en: ['course'] }, use_term: { en: 'induction' }, provenance: P });
  assert.deepEqual(judgeTermsText(tc(lock, 'Take the course first.')).findings, [], 'CM-PERSONA-002 judges it');
  const p = judgeTermsProp({ lock, lang: 'en', name: 'lead', text: 'Pick an orientation slot.', pointer: '/turns/2/components/0/props/lead' }).findings;
  assert.deepEqual(p.map((x) => [x.rule, x.pointer]), [['CM-TERM-007', '/turns/2/components/0/props/lead']]);
});

// ---------------------------------------------------------------------------------------------------------------------
// The vocabulary helpers

test('terms.mjs: isConcept, labelsOf, labelHits, narrowerOf, figureTerms, recognisersWithTerms', () => {
  const lock = lockOf('base');
  const room = lock.terms.find((t) => t.id === 'room');
  assert.equal(isConcept(room), true);
  assert.equal(isConcept({ id: 'x', text: { en: ['3D printer'] } }), false);
  assert.deepEqual(labelsOf(room, 'en'), [{ label: 'room', cls: 'pref' }, { label: 'meeting room', cls: 'alt' }, { label: 'rooom', cls: 'hidden' }, { label: 'hall', cls: 'forbidden' }]);
  assert.deepEqual(labelsOf(room, 'en', ['hidden', 'forbidden']).map((l) => l.cls), ['hidden', 'forbidden']);
  assert.deepEqual(labelsOf(room, 'fr'), []);
  const hits = labelHits('Book the Meeting Room — or a hall.', lock, 'en', ['pref', 'alt', 'forbidden']);
  assert.deepEqual(hits.map((h) => [h.term, h.label, h.cls]), [['room', 'meeting room', 'alt'], ['room', 'room', 'pref'], ['room', 'hall', 'forbidden']]);
  assert.deepEqual(labelHits('Send your resume.', mini([concept('cv', { pref_label: { en: 'Résumé' } })]), 'en', ['pref']).map((h) => h.label), ['Résumé'], 'the label is folded too');
  assert.deepEqual(narrowerOf(lock, 'space'), ['room']);
  assert.deepEqual(narrowerOf(lock, 'room'), []);
  assert.deepEqual(figureTerms(mini([{ id: 'p', text: { en: ['3D printer'] } }, concept('a', { alt_labels: { en: ['A4 sheet', 'paper'] } })]), 'en'), ['3D printer', 'A4 sheet']);
  assert.deepEqual(recognisersWithTerms(lock).map(([p]) => p), ['/intents/1/recogniser']);
});

test('expandProposal: adds each missing label once, creates a missing language list, proposes nothing for a clean lock', () => {
  assert.deepEqual(expandProposal(lockOf('base')), []);
  assert.deepEqual(expandProposal(lockOf('CM-TERM-006')), [{ op: 'add', path: '/intents/1/recogniser/phrases/en/-', value: 'equipment' }]);
  const t = [concept('tool', { pref_label: { en: 'tool', es: 'herramienta' }, alt_labels: { en: ['kit'], es: ['equipo'] } }), concept('kit', { pref_label: { en: 'kit', es: 'kit' } })];
  const lock = mini(t, { meta: { languages: ['en', 'es'] }, intents: [{ id: 'i', recogniser: { phrases: { en: ['tool'] }, corpus: {}, terms: [{ term: 'tool', classes: ['pref', 'alt'] }, { term: 'kit', classes: ['pref'] }] } }] });
  const ops = expandProposal(lock);
  assert.deepEqual(ops, [{ op: 'add', path: '/intents/0/recogniser/phrases/en/-', value: 'kit' }, { op: 'add', path: '/intents/0/recogniser/phrases/es', value: ['herramienta', 'equipo', 'kit'] }]);
  const fixed = applyPatch(lock, ops);
  assert.deepEqual(checkTerms(fixed, {}).findings.filter((f) => f.rule === 'CM-TERM-006'), []);
});

// ---------------------------------------------------------------------------------------------------------------------
// cm terms expand

function copyBot(id) {
  const dir = join(tempDir('cm-term-'), id);
  cpSync(join(HERE, id), dir, { recursive: true });
  return dir;
}

test('cm terms expand writes a patch, leaves the lock byte-identical, and the patch clears CM-TERM-006', () => {
  const dir = copyBot('CM-TERM-006');
  const before = readFileSync(join(dir, 'conversation-lock.json'));
  const sha = readFileSync(join(dir, 'conversation-lock.sha256'));
  const r = cm('terms', 'expand', '--bot', dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /proposed: add "equipment" at \/intents\/1\/recogniser\/phrases\/en\/-/);
  assert.match(r.stdout, /RESULT: 1 proposal\(s\) written to capture\/terms-expand\.json; the lock is unchanged \(exit 0: pass\)/);
  assert.ok(readFileSync(join(dir, 'conversation-lock.json')).equals(before), 'the lock is byte-identical');
  assert.ok(readFileSync(join(dir, 'conversation-lock.sha256')).equals(sha), 'the hash file is byte-identical');
  const ops = parseStrict(readFileSync(join(dir, 'capture', 'terms-expand.json')));
  const bytes = canonicalBytes(applyPatch(parseStrict(before), ops));
  const after = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256'), candidate: bytes }, { includeLater: true });
  assert.deepEqual(firing(after.findings).map((f) => f.rule), []);
});

test('cm terms expand --json prints one proposal record and a summary; a clean lock gets an empty patch', () => {
  const dir = copyBot('CM-TERM-006');
  const r = cm('terms', 'expand', '--bot', dir, '--json');
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines, [{ type: 'proposal', op: 'add', path: '/intents/1/recogniser/phrases/en/-', value: 'equipment' }, { type: 'summary', proposals: 1, file: 'capture/terms-expand.json', exit: 0 }]);
  const clean = copyBot('base');
  assert.equal(cm('terms', 'expand', '--bot', clean).status, 0);
  assert.deepEqual(parseStrict(readFileSync(join(clean, 'capture', 'terms-expand.json'))), []);
});

test('cm terms: usage errors exit 2', () => {
  for (const args of [['terms'], ['terms', 'expand'], ['terms', 'shrink', '--bot', 'fixtures/term/base'], ['terms', 'expand', '--bot', join(tempDir('cm-term-'), 'none')], ['terms', 'expand', '--bot', '.', '--nope']]) {
    const r = cm(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, /^cm terms: /, args.join(' '));
  }
  const h = cm('terms', '--help');
  assert.equal(h.status, 0);
  assert.match(h.stdout, /cm terms expand --bot <dir> \[--json\]/);
});

// ---------------------------------------------------------------------------------------------------------------------
// A concept may leave out `text` (schema 1.5.0): G0, G2, G3 and the licence read figure-exempt names through
// terms.figureTerms (F-064).

test('a concept without `text` does not crash G0', () => {
  const dir = copyBot('base');
  const l = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  for (const t of l.terms) delete t.text;
  const r = runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256'), candidate: canonicalBytes(l) }, { includeLater: true });
  assert.deepEqual(firing(r.findings).map((f) => f.rule), []);
});
