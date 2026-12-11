// generate.test.mjs — `cm generate` (PLAN step 15; SPEC 11.1, 16, 20): deterministic instantiation of the runtime
// template for a bot. Every app is generated into a temp copy of a bot folder; generated apps are never committed.
//   - two runs give identical app/ bytes, and a run over an existing app/ removes a file it does not write;
//   - the app holds the template (minus its own tests), the derived files, byte copies of the engine modules and
//     profiles, the seed, and app-manifest.json whose packageLockSha256 is the template lockfile's;
//   - no internal fact reaches app/generated/ (the features base has one);
//   - a lock that fails G0, or no --bot, is exit 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync, mkdtempSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { engineModules } from '../../scripts/lib/generate.mjs';
import { botCopy } from './bot-copy.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });

const tree = (d) => {
  const out = new Map();
  const walk = (x, rel) => { for (const n of readdirSync(x, { withFileTypes: true })) n.isDirectory() ? walk(join(x, n.name), `${rel}${n.name}/`) : out.set(`${rel}${n.name}`, sha256(readFileSync(join(x, n.name)))); };
  walk(d, '');
  return out;
};

test('two runs give identical app/ bytes; a file generate does not write is removed', () => {
  const bot = botCopy();
  assert.equal(cm('generate', '--bot', bot).status, 0);
  const a = tree(join(bot, 'app'));
  writeFileSync(join(bot, 'app', 'stray.ts'), 'export {};\n');
  const r = cm('generate', '--bot', bot);
  assert.equal(r.status, 0, r.stderr);
  const b = tree(join(bot, 'app'));
  assert.deepEqual([...b.entries()], [...a.entries()]);
  assert.ok(!existsSync(join(bot, 'app', 'stray.ts')));
  rmSync(bot, { recursive: true, force: true });
});

test('the app holds the template, the derived files, byte copies of the engine, the seed and the manifest', () => {
  const bot = botCopy();
  assert.equal(cm('generate', '--bot', bot).status, 0);
  const app = join(bot, 'app');
  for (const m of engineModules()) assert.ok(readFileSync(join(app, 'generated', 'engine', `${m}.mjs`)).equals(readFileSync(join(ROOT, 'scripts', 'lib', `${m}.mjs`))), m);
  for (const p of ['en.json', 'en.corpus.json', 'digits.json']) assert.ok(readFileSync(join(app, 'generated', 'engine', 'profiles', p)).equals(readFileSync(join(ROOT, 'scripts', 'lib', 'profiles', p))), p);
  assert.deepEqual(readdirSync(join(app, 'generated', 'engine', 'profiles')).sort(), ['digits.json', 'en.corpus.json', 'en.json'], 'one built-in profile (PLAN step 41)');
  for (const p of ['tools.ts', 'components.ts', 'MANIFEST.json', 'copy.en.json']) assert.ok(readFileSync(join(app, 'generated', p)).equals(readFileSync(join(bot, 'derived', p))), p);
  assert.deepEqual(JSON.parse(readFileSync(join(app, 'generated', 'seed.json'), 'utf8')), JSON.parse(readFileSync(join(bot, 'scenarios', 'seed', 'default.json'), 'utf8')));
  const manifest = JSON.parse(readFileSync(join(app, 'generated', 'app-manifest.json'), 'utf8'));
  assert.equal(manifest.packageLockSha256, sha256(readFileSync(join(ROOT, 'runtime', 'template', 'package-lock.json'))));
  assert.equal(manifest.packageLockSha256, sha256(readFileSync(join(app, 'package-lock.json'))));
  assert.ok(manifest.files.some((f) => f.path === 'lib/handle-turn.ts'));
  assert.ok(!existsSync(join(app, 'tests', 'rules')), 'the template tests itself; its rules tests are not app files');
  assert.ok(existsSync(join(app, 'tests', 'replay', 'runner.ts')));
  rmSync(bot, { recursive: true, force: true });
});

test('no internal fact reaches app/generated/ (features base)', () => {
  const bot = botCopy(join(ROOT, 'fixtures', 'bases', 'features'));
  const r = cm('generate', '--bot', bot);
  assert.equal(r.status, 0, r.stderr);
  const lock = JSON.parse(readFileSync(join(bot, 'conversation-lock.json'), 'utf8'));
  const internal = lock.facts.filter((f) => f.visibility === 'internal');
  assert.ok(internal.length > 0);
  const bundle = readFileSync(join(bot, 'app', 'generated', 'bundle.json'), 'utf8');
  for (const f of internal) assert.ok(!bundle.includes(f.id), f.id);
  assert.equal(cm('derive', '--bot', bot).status, 0);
  const d = cm('derive', '--bot', bot, '--check', '--json');
  // An older lock's CM-DERIVE-009 SKIP (v1 since PLAN step 57) judges nothing.
  const rules = d.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && !(x.level === 'SKIP' && x.rule === 'CM-DERIVE-009')).map((f) => f.rule);
  assert.deepEqual(rules, [], d.stdout);
  assert.equal(d.status, 0);
  rmSync(bot, { recursive: true, force: true });
});

test('no --bot, or a lock that fails G0, is exit 2', () => {
  assert.equal(cm('generate').status, 2);
  const bot = botCopy();
  writeFileSync(join(bot, 'conversation-lock.json'), '{"not":"a lock"}');
  assert.equal(cm('generate', '--bot', bot).status, 2);
  rmSync(bot, { recursive: true, force: true });
});
