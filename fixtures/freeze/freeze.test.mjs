// freeze.test.mjs — PLAN step 4: `cm freeze` and the computed change class (SPEC 6.1, 6.2, 7.6).
//
// Every run works on a temp copy of fixtures/lock/minimal and never writes to the repository.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { sha256, canonicalBytes } from '../../scripts/lib/canonical.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { changeClass } from '../../scripts/lib/change-class.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const freeze = (dir) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'freeze', '--bot', dir], { encoding: 'utf8' });

function copy() {
  const dir = tempDir('cm-freeze-');
  copyTree(MINIMAL, dir);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true });
  rmSync(join(dir, 'conversation-lock.sha256'), { force: true });
  return dir;
}
const lockOf = (dir) => parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
const writeLock = (dir, lock) => writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(lock));

function shuffle(v) {
  if (Array.isArray(v)) return v.map(shuffle);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).reverse().map((k) => [k, shuffle(v[k])]));
  return v;
}

test('freeze writes the canonical lock and its hash file; a shuffled copy gives the same bytes and hash', () => {
  const a = copy(); const b = copy();
  writeLock(b, shuffle(lockOf(b)));
  const ra = freeze(a); const rb = freeze(b);
  assert.equal(ra.status, 0, ra.stdout + ra.stderr);
  assert.equal(rb.status, 0, rb.stdout + rb.stderr);
  assert.equal(readFileSync(join(a, 'conversation-lock.json'), 'utf8'), readFileSync(join(b, 'conversation-lock.json'), 'utf8'));
  const ha = readFileSync(join(a, 'conversation-lock.sha256'), 'utf8');
  assert.match(ha, /^[0-9a-f]{64} {2}conversation-lock\.json\n$/);
  assert.equal(ha, readFileSync(join(b, 'conversation-lock.sha256'), 'utf8'));
  assert.equal(lockOf(a).meta.status, 'frozen');
  assert.ok(existsSync(join(a, '.lock-history', `${ha.slice(0, 64)}.json`)));
});

test('freeze refuses a source whose sha256 does not match (exit 2)', () => {
  const d = copy();
  writeFileSync(join(d, 'sources', 'website', 'faq.md'), 'tampered\n');
  const r = freeze(d);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.ok(!existsSync(join(d, 'conversation-lock.sha256')));
});

test('freeze refuses an interview record whose sha256 does not match (exit 2)', () => {
  const d = copy();
  writeFileSync(join(d, 'capture', 'interview.json'), '{"id":"int-01"}');
  assert.equal(freeze(d).status, 2);
});

test('freeze refuses an unparseable lock (exit 2)', () => {
  const d = copy();
  writeFileSync(join(d, 'conversation-lock.json'), '{"meta":1,"meta":2}');
  assert.equal(freeze(d).status, 2);
});

test('re-freezing appends lineage with the computed class and bumps the version', () => {
  const d = copy();
  assert.equal(freeze(d).status, 0);
  const first = readFileSync(join(d, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const lock = lockOf(d);
  lock.approved_content.find((c) => c.key === 'handoff.offer').text.en = 'I can pass your question to someone at the desk.';
  writeLock(d, lock);
  const r = freeze(d);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const after = lockOf(d);
  assert.deepEqual(after.meta.lineage, [{ lockHash: first, version: '1.0.0', class: 'major', changed: ['handoff.offer'] }]);
  assert.equal(after.meta.version, '2.0.0');
  assert.ok(existsSync(join(d, '.lock-history', `${first}.json`)));
  const again = freeze(d);
  assert.equal(again.status, 0);
  assert.equal(lockOf(d).meta.lineage.length, 1, 'an unchanged re-freeze adds no lineage entry');
});

const base = () => parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));

test('change class: a typo fix in a non-verbatim description is patch', () => {
  const n = base(); n.intents[0].description = 'When is the desk opened?';
  assert.deepEqual(changeClass(base(), n), { class: 'patch', changed: ['ask_hours'] });
});

test('change class: adding a provenance source is patch', () => {
  const n = base(); n.slots[0].provenance.source_ids.push('src.site.faq');
  assert.equal(changeClass(base(), n).class, 'patch');
});

test('change class: adding a fact is minor', () => {
  const n = base();
  n.facts.push({ id: 'fact.topics', topic: 'topics', statement: { en: 'We can help with tools and rooms.' }, status: 'known', provenance: { source_ids: ['src.site.faq'], decided: '2026-12-01', class: 'verbatim' } });
  assert.deepEqual(changeClass(base(), n), { class: 'minor', changed: ['fact.topics'] });
});

test('change class: rewording approved content and raising a cap are major, with the changed ids', () => {
  const n = base(); n.approved_content[2].text.en = 'Ask me about hours and topics. What do you need?';
  assert.deepEqual(changeClass(base(), n), { class: 'major', changed: ['opener.scope'] });
  const m = base(); m.components[0].caps.max_items = 6;
  assert.deepEqual(changeClass(base(), m), { class: 'major', changed: ['handoff_card'] });
});

test('change class: a path the table does not list is major', () => {
  const n = base(); n.persona.address_form.en = 'formal';
  assert.equal(changeClass(base(), n).class, 'major');
  const m = base(); m.meta.name = 'Renamed desk';
  assert.equal(changeClass(base(), m).class, 'major');
});

test('change class: meta bookkeeping (status, version, lineage, updated) is not a change', () => {
  const n = base(); n.meta.status = 'frozen'; n.meta.version = '1.0.1'; n.meta.updated = '2026-12-02';
  assert.deepEqual(changeClass(base(), n), { class: 'none', changed: [] });
});

// M1-EVAL E1-07: freeze refuses before writing anything, and lineage keeps every earlier entry.
const snapshot = (dir) => ['conversation-lock.json', 'conversation-lock.sha256'].map((f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : null));

test('a changed interview record is refused with exit 2 and nothing is written (fr-interview-hash-off)', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  const l = lockOf(dir);
  l.meta.updated = '2026-12-02';
  writeLock(dir, l);
  writeFileSync(join(dir, 'capture', 'interview.json'), readFileSync(join(dir, 'capture', 'interview.json'), 'utf8') + ' ');
  const before = snapshot(dir);
  const r = freeze(dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.deepEqual(snapshot(dir), before);
});

test('an invalid draft exits 1 and nothing is written (fr-validate-off)', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  const l = lockOf(dir);
  l.flows[0].nodes[0].colour = 'red';
  writeLock(dir, l);
  const before = snapshot(dir);
  const r = freeze(dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.deepEqual(snapshot(dir), before);
});

test('lineage keeps every earlier entry across freezes (fr-lineage-dropped)', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  for (const d of ['First description.', 'Second description.']) {
    const l = lockOf(dir);
    l.intents[0].description = d;
    writeLock(dir, l);
    assert.equal(freeze(dir).status, 0);
  }
  const lineage = lockOf(dir).meta.lineage;
  assert.equal(lineage.length, 2);
  assert.notEqual(lineage[0].lockHash, lineage[1].lockHash);
});

// D-055 (replacing D-051; SPEC 7.6): freeze works on an in-memory candidate and never saves a final lock with errors.
const tree = (dir) => {
  const files = ['conversation-lock.json', 'conversation-lock.sha256', 'CHANGELOG.md'].map((f) => [f, existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : null]);
  const h = join(dir, '.lock-history');
  const hist = existsSync(h) ? readdirSync(h).sort().map((f) => [f, readFileSync(join(h, f), 'utf8')]) : null;
  return JSON.stringify({ files, hist });
};
const freezeDraft = (dir) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'freeze', '--bot', dir, '--draft'], { encoding: 'utf8' });
const scopeFault = (dir) => {
  const l = lockOf(dir);
  l.intents.find((i) => i.handler?.kind === 'answer').handler.topics = [];
  writeLock(dir, l);
};

test('D-055: a schema-valid lock failing CM-SCOPE-001 exits 1 and nothing is saved; each ERROR prints a fix', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  scopeFault(dir);
  const before = tree(dir);
  const lineageBefore = JSON.stringify(lockOf(dir).meta.lineage);
  const r = freeze(dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(tree(dir), before, 'lock, hash, history and changelog are byte-identical');
  assert.equal(JSON.stringify(lockOf(dir).meta.lineage), lineageBefore);
  const errs = r.stdout.split('\n').filter((l) => l.startsWith('[ERROR]'));
  assert.ok(errs.length >= 1 && errs.some((l) => l.includes('CM-SCOPE-001')), r.stdout);
  for (const l of errs) assert.match(l, / — fix: \S/, l);
  assert.match(r.stdout, /nothing was saved; fix the errors above and freeze again, or save a work-in-progress copy with --draft/);
  assert.match(r.stdout.trimEnd().split('\n').at(-1), /^RESULT: FAIL — \d+ error\(s\).*\(exit 1: finding\)$/);
});

test('D-055: the same lock with --draft is saved labelled draft, hashed, with no lineage entry or version bump; derive refuses it', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  const version = lockOf(dir).meta.version;
  const lineage = JSON.stringify(lockOf(dir).meta.lineage);
  scopeFault(dir);
  const r = freezeDraft(dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const l = lockOf(dir);
  assert.equal(l.meta.status, 'draft');
  assert.equal(l.meta.version, version);
  assert.equal(JSON.stringify(l.meta.lineage), lineage);
  const hash = readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8');
  assert.equal(hash.slice(0, 64), sha256(readFileSync(join(dir, 'conversation-lock.json'))));
  assert.ok(existsSync(join(dir, '.lock-history', `${hash.slice(0, 64)}.json`)));
  assert.match(r.stdout, /DRAFT SAVED WITH 1 ERROR\(S\): not final; derive, generate and replay refuse it until G0 is clean/);
  assert.match(r.stdout, / — fix: \S/);
  const d = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'derive', '--bot', dir], { encoding: 'utf8' });
  assert.equal(d.status, 2, d.stdout + d.stderr);
  // The draft passes the freeze record (history copy only), so lint reports just the fault.
  const lint = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir, '--json'], { encoding: 'utf8' });
  const rules = lint.stdout.trim().split('\n').map((x) => JSON.parse(x)).filter((x) => x.type === 'finding' && x.level === 'ERROR').map((x) => x.rule);
  assert.deepEqual([...new Set(rules)], ['CM-SCOPE-001']);
});

test('D-055: after a draft, fixing the lock and freezing records one lineage entry against the previous final lock', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  const finalHash = readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const l0 = lockOf(dir);
  scopeFault(dir);
  assert.equal(freezeDraft(dir).status, 1);
  const l = lockOf(dir);
  l.intents = l0.intents;
  l.intents[0].description = 'A fixed description.';
  writeLock(dir, l);
  const r = freeze(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const after = lockOf(dir);
  assert.equal(after.meta.status, 'frozen');
  assert.deepEqual(after.meta.lineage, [{ lockHash: finalHash, version: '1.0.0', class: 'patch', changed: [l0.intents[0].id] }]);
  assert.equal(after.meta.version, '1.0.1');
  const lint = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir], { encoding: 'utf8' });
  assert.equal(lint.status, 0, lint.stdout);
});

test('D-055: a clean draft after a final with lineage passes lint: CM-LOCK-003 reads only the draft\'s history copy', () => {
  const dir = copy();
  assert.equal(freeze(dir).status, 0);
  const l = lockOf(dir);
  l.intents[0].description = 'First change.';
  writeLock(dir, l);
  assert.equal(freeze(dir).status, 0);
  assert.equal(lockOf(dir).meta.lineage.length, 1);
  const d = lockOf(dir);
  d.intents[1].description = 'A draft change.';
  writeLock(dir, d);
  const r = freezeDraft(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(lockOf(dir).meta.lineage.length, 1);
  assert.equal(lockOf(dir).meta.version, '1.0.1');
  const lint = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir], { encoding: 'utf8' });
  assert.equal(lint.status, 0, lint.stdout);
  // The same draft relabelled frozen by hand is a hand edit the lineage does not account for.
  const forged = lockOf(dir);
  forged.meta.status = 'frozen';
  const bytes = canonicalBytes(forged);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  writeFileSync(join(dir, '.lock-history', `${sha256(bytes)}.json`), bytes);
  const lint2 = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir], { encoding: 'utf8' });
  assert.equal(lint2.status, 2, lint2.stdout);
  assert.match(lint2.stdout, /CM-LOCK-003 .*the lineage does not account for this lock/);
});

test('D-055: ten clean freezes in a row of the same content add no lineage entry (no churn)', () => {
  const dir = copy();
  for (let k = 0; k < 10; k++) assert.equal(freeze(dir).status, 0);
  const l = lockOf(dir);
  assert.deepEqual(l.meta.lineage, []);
  assert.equal(l.meta.version, '1.0.0');
});
