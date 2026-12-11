// g1.test.mjs — PLAN step 12: derivation and G1 on the derived tree (SPEC 11).
//
//   - deriving the makerspace twice gives identical bytes (in memory and through the CLI);
//   - one edited byte in a derived prompt gives CM-DERIVE-001 with its line; an extra file gives CM-DERIVE-001;
//   - a tool description with a digit gives CM-GROUND-002; an empty generated outputSchema gives CM-DERIVE-007;
//   - each G1 fixture, built into a temp folder by build.mjs, fires only its rule (SKIP records are not firings); every
//     v1 G1 rule has one (CM-DERIVE-004's is built by g1-app.test.mjs);
//   - the en and es prompts have the same headings, in the SPEC 11.3 order (generator unit test);
//   - every tool in the tool table has a non-empty outputSchema in the makerspace's derived files;
//   - the step 12 check: derive, then derive --check, exit 0, and a second derive changes no byte.
import test from 'node:test';
import { readManifests } from '../../scripts/negatives.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { toolTable } from '../../scripts/lib/policy.mjs';
import { v1RulesFor } from '../../scripts/lib/rules.mjs';
import { buildFixture } from './build.mjs';
import { deriveFiles, PROMPT_HEADINGS } from '../../scripts/lib/derive/index.mjs';
import { tempDir, botTreeCopy } from '../lib/tmp.mjs';
import { setExternalProfiles } from '../../scripts/lib/text.mjs';
import { loadExternalProfiles } from '../../scripts/lib/profiles.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MK = join(ROOT, 'examples', 'makerspace');
const lock = parseStrict(readFileSync(join(MK, 'conversation-lock.json')));
const hash = readFileSync(join(MK, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const json = (r) => r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
// SKIP findings say a check did not run (CM-DERIVE-004 with no app/); they are not a rule firing.
const rulesOf = (r) => json(r).filter((x) => x.type === 'finding' && x.level !== 'SKIP').map((f) => f.rule);
const tree = (dir) => {
  const out = {};
  const walk = (d, rel) => { for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? walk(join(d, n.name), `${rel}${n.name}/`) : (out[`${rel}${n.name}`] = sha256(readFileSync(join(d, n.name)))); };
  walk(dir, '');
  return out;
};
function botCopy() {
  const dir = botTreeCopy(MK, 'cm-g1-'); // never the checkout's app/ (CI-001)
  rmSync(join(dir, 'transcripts'), { recursive: true, force: true });
  rmSync(join(dir, 'derived'), { recursive: true, force: true });
  return dir;
}

test('deriving the makerspace twice in memory gives identical bytes, and the file set of SPEC 11.1', () => {
  const a = deriveFiles(lock, hash);
  const b = deriveFiles(lock, hash);
  assert.deepEqual([...a.keys()], [...b.keys()]);
  for (const [k, v] of a) assert.ok(v.equals(b.get(k)), k);
  assert.deepEqual([...a.keys()].sort(), ['MANIFEST.json', 'components.ts', 'copy.en.json', 'flows.json', 'policy.json', 'system-prompt.en.md', 'tools.ts']);
});

test('MANIFEST.json names the generator, the lock hash, and every other file with its sha256', () => {
  const files = deriveFiles(lock, hash);
  const m = JSON.parse(files.get('MANIFEST.json'));
  assert.equal(m.lockHash, hash);
  assert.equal(m.generator.name, 'conversation-machine');
  assert.deepEqual(m.files.map((f) => f.path), [...files.keys()].filter((k) => k !== 'MANIFEST.json').sort());
  for (const f of m.files) assert.equal(f.sha256, sha256(files.get(f.path)), f.path);
});

test('the en prompt and an external-profile language\'s prompt have the same headings, in the SPEC 11.3 order, and no digit', () => {
  const files = deriveFiles(lock, hash);
  const heads = (f, lang) => f.get(`system-prompt.${lang}.md`).toString().split('\n').filter((l) => l.startsWith('## '));
  assert.deepEqual(heads(files, 'en'), PROMPT_HEADINGS.map((h) => `## ${h}`));
  assert.doesNotMatch(files.get('system-prompt.en.md').toString(), /\p{Nd}/u);
  // The external-profile bot (PLAN step 41): es comes from fixtures/profiles/external-es/profiles/es.json.
  const ED = join(ROOT, 'fixtures', 'profiles', 'external-es');
  const el = parseStrict(readFileSync(join(ED, 'conversation-lock.json')));
  setExternalProfiles(loadExternalProfiles(ED, el).loaded);
  try {
    const ef = deriveFiles(el, 'x'.repeat(64));
    assert.deepEqual(heads(ef, 'es'), heads(ef, 'en'));
    for (const lang of ['en', 'es']) assert.doesNotMatch(ef.get(`system-prompt.${lang}.md`).toString(), /\p{Nd}/u, lang);
  } finally { setExternalProfiles(new Map()); }
});

test('every tool in the tool table declares a non-empty outputSchema in tools.ts or components.ts', () => {
  const files = deriveFiles(lock, hash);
  const ts = files.get('tools.ts').toString() + files.get('components.ts').toString();
  for (const t of toolTable(lock)) assert.match(ts, new RegExp(`\\n  ${t.id}: \\{[\\s\\S]*?\\n    outputSchema: z\\.object\\(\\{\\n`), t.id);
});

test('facts are not in the prompt; facts_lookup is a tool with the topic enum', () => {
  const files = deriveFiles(lock, hash);
  assert.doesNotMatch(files.get('system-prompt.en.md').toString(), /Tuesday to Friday/);
  assert.match(files.get('tools.ts').toString(), /facts_lookup: \{[\s\S]*?topic: z\.enum\(\["community", "contact", "events", "hours", "inductions", "joining", "pricing", "visiting"\]\)/);
});

test('step 12 check: derive, derive --check exit 0, and a second derive changes no byte', () => {
  const dir = botCopy();
  const d1 = cm('derive', '--bot', dir);
  assert.equal(d1.status, 0, d1.stdout + d1.stderr);
  const before = tree(join(dir, 'derived'));
  const c = cm('derive', '--bot', dir, '--check');
  assert.equal(c.status, 0, c.stdout + c.stderr);
  assert.equal(cm('derive', '--bot', dir).status, 0);
  assert.deepEqual(tree(join(dir, 'derived')), before);
});

test('one edited byte in a derived prompt gives CM-DERIVE-001 with the line', () => {
  const dir = botCopy();
  assert.equal(cm('derive', '--bot', dir).status, 0);
  const p = join(dir, 'derived', 'system-prompt.en.md');
  const lines = readFileSync(p, 'utf8').split('\n');
  const at = lines.findIndex((l) => l.startsWith('## Scope'));
  lines[at] = '## Scopf';
  writeFileSync(p, lines.join('\n'));
  const r = cm('derive', '--bot', dir, '--check', '--json');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const f = json(r).filter((x) => x.type === 'finding' && x.level !== 'SKIP');
  assert.deepEqual(f.map((x) => x.rule), ['CM-DERIVE-001']);
  assert.match(f[0].detail, new RegExp(`line ${at + 1}\\b`));
  assert.equal(f[0].file, 'derived/system-prompt.en.md');
});

test('an extra file in derived/ gives CM-DERIVE-001, and so does a missing one', () => {
  const dir = botCopy();
  assert.equal(cm('derive', '--bot', dir).status, 0);
  writeFileSync(join(dir, 'derived', 'extra.ts'), 'export {};\n');
  rmSync(join(dir, 'derived', 'copy.en.json'));
  const r = cm('derive', '--bot', dir, '--check', '--json');
  assert.equal(r.status, 1);
  const f = json(r).filter((x) => x.type === 'finding' && x.level !== 'SKIP');
  assert.deepEqual(f.map((x) => x.rule), ['CM-DERIVE-001', 'CM-DERIVE-001']);
  assert.ok(f.some((x) => /extra/.test(x.detail) && x.file === 'derived/extra.ts'));
  assert.ok(f.some((x) => /missing/.test(x.detail) && x.file === 'derived/copy.en.json'));
});

test('derive refuses a lock that fails G0 (exit 2, nothing written)', () => {
  const dir = botCopy();
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${'0'.repeat(64)}  conversation-lock.json\n`);
  const r = cm('derive', '--bot', dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.throws(() => readdirSync(join(dir, 'derived')));
});

const manifest = parseStrict(readFileSync(join(ROOT, 'fixtures', 'derive', 'manifest.json')));
for (const fx of manifest.fixtures.filter((f) => !f.temp)) {
  test(`G1 fixture ${fx.id}: derive --check fires only ${fx.rule}`, () => {
    const dir = buildFixture(fx.rule, join(tempDir('cm-g1-'), fx.id));
    const r = cm('derive', '--bot', dir, '--check', '--json');
    rmSync(dirname(dir), { recursive: true, force: true });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual([...new Set(rulesOf(r))], [fx.rule], r.stdout);
  });
}

test('every v1 G1 rule has a fixture (CM-DERIVE-004 is built in a temp folder by g1-app.test.mjs, PLAN step 15)', () => {
  // CM-DERIVE-009 (v1 since PLAN step 57) is pinned by fixtures/voice/voice.test.mjs (its manifest's G1 row).
  const have = new Set([...manifest.fixtures, ...readManifests(join(dirname(fileURLToPath(import.meta.url)), '..')).filter((r) => r.gate === 'G1')].map((f) => f.rule));
  assert.deepEqual(v1RulesFor('G1').map((r) => r.id).filter((id) => !have.has(id)), []);
  assert.deepEqual(manifest.later, []);
});
