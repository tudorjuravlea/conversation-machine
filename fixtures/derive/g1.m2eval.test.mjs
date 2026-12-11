// g1.m2eval.test.mjs — M2 evaluation finding E2-14 (docs/reviews/M2-EVAL.md): an operating-system metadata file
// (".DS_Store", "._x", "Thumbs.db", "desktop.ini") in derived/ is an extra file, so CM-DERIVE-001 fires as SPEC 11.4
// says (inventory must be identical), but the finding names the file as OS metadata and says how to clear it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });

for (const junk of ['.DS_Store', '._tools.ts', 'Thumbs.db']) {
  test(`E2-14: ${junk} in derived/ is CM-DERIVE-001 with a clear message`, () => {
    const dir = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-e214-');
    writeFileSync(join(dir, 'derived', junk), 'x');
    const r = cm('derive', '--bot', dir, '--check', '--json');
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const all = r.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding');
    // The copy has no app/ (botTreeCopy), so CM-DERIVE-004 is always a SKIP, on every platform and checkout (CI-001).
    assert.deepEqual(all.filter((f) => f.level === 'SKIP').map((f) => f.rule), ['CM-DERIVE-004']);
    const fs = all.filter((f) => f.level !== 'SKIP');
    assert.deepEqual(fs.map((f) => f.rule), ['CM-DERIVE-001']);
    assert.match(fs[0].detail, /operating-system metadata/);
    assert.match(fs[0].suggestion, /cm derive/);
  });
}

// E2-12 (D-037 withdrawn in part, D-040): every prompt line comes from copy.<lang>.json or lock structure. The engine
// guidance sits in the copy file under `engine`; scope entries are listed by name only (SPEC 11.3 item 3), so no
// English scope description reaches the Spanish prompt.
import { readFileSync } from 'node:fs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { deriveFiles } from '../../scripts/lib/derive/index.mjs';
import { setExternalProfiles } from '../../scripts/lib/text.mjs';
import { loadExternalProfiles } from '../../scripts/lib/profiles.mjs';
import { botTreeCopy } from '../lib/tmp.mjs';
test('E2-12: the es prompt carries no lock scope description, and its guidance lines are in copy.es.json', () => {
  // es is an external profile since PLAN step 41 (the bot fixtures/profiles/external-es), registered as G0 would.
  const B = join(ROOT, 'fixtures', 'profiles', 'external-es');
  const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
  setExternalProfiles(loadExternalProfiles(B, lock).loaded);
  let files;
  try { files = deriveFiles(lock, 'x'.repeat(64)); } finally { setExternalProfiles(new Map()); }
  const prompt = files.get('system-prompt.es.md').toString('utf8');
  const copy = parseStrict(files.get('copy.es.json'));
  for (const s of lock.scope.in) assert.ok(!prompt.includes(s.description), s.description);
  const copyText = JSON.stringify(copy);
  for (const line of prompt.split('\n').filter((l) => l.startsWith('- ') && !l.includes(':') && !/^- [a-z][a-z0-9_.-]*$/.test(l))) assert.ok(copyText.includes(JSON.stringify(line.slice(2)).slice(1, -1)), line);
  assert.ok(Array.isArray(copy.engine.answer) && copy.engine.answer.every((l) => prompt.includes(l)));
});
