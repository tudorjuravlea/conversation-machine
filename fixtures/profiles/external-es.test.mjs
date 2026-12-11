// external-es.test.mjs — PLAN step 41 (D-091; SPEC 13.6): the engine ships one built-in text profile, `en`, and every
// other language comes as an external profile through meta.profiles_path, which keeps working.
//
// fixtures/profiles/external-es/ is a small en and es bot (a frozen copy of the features base as it was before step
// 41) whose Spanish comes from profiles/es.json, an external profile: shapes name engine shapes, and its `prompt` block
// gives the system prompt's guidance lines. This file proves that
//   - the removed built-ins are gone: `cm profile-check` on scripts/lib/profiles/es.json exits 2, and the engine lists
//     only `en` as built in;
//   - the external es profile passes `cm profile-check` and is accepted by the loader (no longer refused as shadowing a
//     built-in);
//   - the bot runs G0 to G2 with it: `cm lint` exits 0 on the lock and on its Spanish transcript, and `cm derive`
//     writes a Spanish system prompt from the profile's guidance;
//   - the makerspace and its twin are English only, and no file of examples/ holds the string "es" as a JSON value,
//     apart from the generated app, the reports and `.lock-history/`, which keeps the earlier four-language locks as
//     the freeze record CM-LOCK-003 checks (D-123).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { BUILT_IN_LANGUAGES } from '../../scripts/lib/text.mjs';
import { loadExternalProfiles } from '../../scripts/lib/profiles.mjs';
import { tempDir, copyTree, withTempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BOT = join(ROOT, 'fixtures', 'profiles', 'external-es');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const lockOf = (dir) => parseStrict(readFileSync(join(dir, 'conversation-lock.json')));

test('the engine ships one built-in profile, en', () => {
  assert.deepEqual([...BUILT_IN_LANGUAGES], ['en']);
  assert.deepEqual(readdirSync(join(ROOT, 'scripts', 'lib', 'profiles')).filter((n) => n.endsWith('.json')).sort(), ['digits.json', 'en.corpus.json', 'en.json']);
});

test('cm profile-check on the removed built-in es exits 2 (no such file)', () => {
  const r = cm('profile-check', '--profile', join(ROOT, 'scripts', 'lib', 'profiles', 'es.json'));
  assert.equal(r.status, 2, r.stdout + r.stderr);
});

test('the external es profile passes cm profile-check', () => {
  const r = cm('profile-check', '--profile', join(BOT, 'profiles', 'es.json'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('the es prompt block carries the 1.8.0 lines; moment needs {when} and {example}, and no line holds a digit', () => withTempDir('cm-es-prompt-', (dir) => {
  copyTree(join(BOT, 'profiles'), dir);
  const p = parseStrict(readFileSync(join(dir, 'es.json')));
  for (const k of ['figureDisplay', 'traits', 'tone', 'moment']) assert.equal(typeof p.prompt[k], 'string', k);
  const check = (edit) => {
    const q = structuredClone(p);
    edit(q.prompt);
    writeFileSync(join(dir, 'es.json'), `${JSON.stringify(q, null, 2)}\n`);
    return cm('profile-check', '--profile', join(dir, 'es.json'));
  };
  const lacks = check((x) => { x.moment = '{when}'; });
  assert.equal(lacks.status, 2, lacks.stdout + lacks.stderr);
  assert.match(lacks.stdout + lacks.stderr, /prompt\.moment lacks the placeholder \{example\}/);
  const digit = check((x) => { x.figureDisplay = 'Escribe 1 cifra.'; });
  assert.equal(digit.status, 2, digit.stdout + digit.stderr);
  assert.match(digit.stdout + digit.stderr, /prompt\.figureDisplay holds a digit/);
  assert.equal(check(() => {}).status, 0);
}));

test('an external es.json in a bot\'s profiles folder is accepted and passes its corpus', () => {
  const lock = lockOf(BOT);
  assert.deepEqual(lock.meta.languages, ['en', 'es']);
  assert.equal(lock.meta.profiles_path, 'profiles');
  const r = loadExternalProfiles(BOT, lock);
  assert.equal(r.setup, undefined, r.setup);
  assert.deepEqual(r.profiles.map((p) => p.lang), ['es']);
  assert.deepEqual(lock.meta.profiles.map((p) => p.lang), ['es'], 'the freeze recorded the profile and its hashes');
});

test('the external es bot runs G0 to G2: cm lint exits 0 on the lock and its Spanish transcript', () => {
  const r = cm('lint', '--bot', BOT, '--transcripts', 'transcripts/*.json', '--json');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const sum = r.stdout.trim().split('\n').map((l) => JSON.parse(l)).find((x) => x.type === 'summary');
  assert.equal(sum.gate, 'G2');
  assert.equal(sum.files, 1, 'G2 judged the Spanish transcript');
  const t = parseStrict(readFileSync(join(BOT, 'transcripts', 'ft-lang-es.json')));
  assert.ok(t.turns.some((x) => x.role === 'event' && x.kind === 'flag' && x.value === 'es' && x.by === 'detect'), 'the transcript switches to es by detection');
});

test('cm derive writes the es system prompt from the external profile\'s guidance', () => {
  const dir = tempDir('cm-ext-es-');
  copyTree(BOT, dir);
  const r = cm('derive', '--bot', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const prompt = readFileSync(join(dir, 'derived', 'system-prompt.es.md'), 'utf8');
  const guidance = parseStrict(readFileSync(join(BOT, 'profiles', 'es.json'))).prompt;
  assert.ok(prompt.includes(guidance.disclosure), 'the disclosure guidance line comes from the profile');
  assert.equal(cm('derive', '--bot', dir, '--check').status, 0);
});

test('a lock naming es with no external profile fails G0 with CM-LOCK-020', () => {
  const dir = tempDir('cm-no-es-');
  copyTree(BOT, dir);
  const lock = lockOf(dir);
  delete lock.meta.profiles_path;
  delete lock.meta.profiles;
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(lock, null, 2));
  const r = cm('lint', '--bot', dir, '--json');
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const rules = r.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding').map((x) => x.rule);
  assert.ok(rules.includes('CM-LOCK-020'), rules.join(', '));
});

test('the makerspace and its twin are English only', () => {
  for (const name of ['makerspace', 'makerspace-broken']) {
    const dir = join(ROOT, 'examples', name);
    assert.deepEqual(lockOf(dir).meta.languages, ['en'], name);
    assert.deepEqual(readdirSync(join(dir, 'scenarios')).filter((n) => /-(es|fr|nl)\.json$/.test(n)), [], `${name} has no es, fr or nl scenario`);
  }
});

test('no file of examples/ holds "es" as a JSON string (the generated app, reports and freeze history aside)', () => {
  const hits = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      if (n === 'app' || n === '.report' || n === '.lock-history' || n === 'node_modules') continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (readFileSync(p, 'utf8').includes('"es"')) hits.push(p.slice(ROOT.length + 1));
    }
  };
  walk(join(ROOT, 'examples'));
  assert.deepEqual(hits, []);
});

test('the twin\'s FAULTS.json still lists its 18 faults', () => {
  const f = parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace-broken', 'FAULTS.json')));
  assert.equal((f.faults ?? f).length, 18);
  assert.ok(existsSync(join(ROOT, 'examples', 'makerspace-broken', 'transcripts', 'broken-01-booking.json')));
});
