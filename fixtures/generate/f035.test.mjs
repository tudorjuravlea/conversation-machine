// f035.test.mjs — F-035 (docs/FAILURES.md; SPEC 11.4, C-53): a fact made internal after the first freeze must not
// fail G1. `cm freeze` records the fact's id in meta.lineage[].changed; the app bundle used to carry the lineage, so
// CM-DERIVE-008 found the id in app/generated/bundle.json. The fix leaves meta.lineage out of the bundle; the rule
// itself stays strict, which the last test proves by planting the id in another bundle field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { botTreeCopy, removeTempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const FACT = 'fact.parking';

// The F-035 repro: copy, make one fact internal, freeze, derive, generate.
function repro() {
  const bot = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-f035-');
  const p = join(bot, 'conversation-lock.json');
  const lock = JSON.parse(readFileSync(p, 'utf8'));
  lock.facts.find((f) => f.id === FACT).visibility = 'internal';
  writeFileSync(p, JSON.stringify(lock, null, 2));
  for (const c of ['freeze', 'derive', 'generate']) {
    const r = cm(c, '--bot', bot);
    assert.equal(r.status, 0, `${c}: ${r.stdout}${r.stderr}`);
  }
  return bot;
}

test('F-035: a fact made internal after the first freeze passes `cm derive --check` (no CM-DERIVE-008)', () => {
  const bot = repro();
  try {
    const lock = JSON.parse(readFileSync(join(bot, 'conversation-lock.json'), 'utf8'));
    assert.ok(lock.meta.lineage.some((e) => e.changed.includes(FACT)), 'the freeze recorded the change in the lineage');
    const r = cm('derive', '--bot', bot, '--check');
    assert.doesNotMatch(r.stdout, /CM-DERIVE-008/);
    assert.equal(r.status, 0, r.stdout);
  } finally { removeTempDir(bot); }
});

test('F-035: app/generated/bundle.json has no lineage key', () => {
  const bot = repro();
  try {
    const bundle = JSON.parse(readFileSync(join(bot, 'app', 'generated', 'bundle.json'), 'utf8'));
    assert.ok(bundle.lock.meta, 'the bundle carries the runtime lock meta');
    assert.equal('lineage' in bundle.lock.meta, false);
    assert.equal(JSON.stringify(bundle).includes('"lineage"'), false);
  } finally { removeTempDir(bot); }
});

test('F-035: the rule was not relaxed: the internal id planted in another bundle field still fails CM-DERIVE-008', () => {
  const bot = repro();
  try {
    const p = join(bot, 'app', 'generated', 'bundle.json');
    const bundle = JSON.parse(readFileSync(p, 'utf8'));
    bundle.lock.meta.name = `${bundle.lock.meta.name} ${FACT}`;
    writeFileSync(p, JSON.stringify(bundle));
    const r = cm('derive', '--bot', bot, '--check');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /\[ERROR\] CM-DERIVE-008 — app\/generated\/bundle\.json — the file names the id of internal fact fact\.parking/);
  } finally { removeTempDir(bot); }
});
