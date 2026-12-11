// run.test.mjs — a live run through the FAKE provider (PLAN step 50; SPEC 31.9). Never a real model: CM_LIVE_FAKE names
// a file of scripted answers, the app's live entry (runtime/template/tests/live/) plays them with the network trap of
// tests/support/no-network.ts loaded and refuses to start if the trap is not in place.
//   - the report lands in <bot>/.report/live/<timestamp>.json, validates against live-report.schema.json and pins the
//     conditions: provider and model `fake`, no temperature or seed, the date, the sha256 of the derived system prompt
//     the app ran with, the lock hash and the app manifest hash;
//   - three runs are labelled smoke; a run whose answer states a figure the lock does not license is not clean and
//     its rules are counted in by_rule; a run that answers without the figure decides differently, so consistency is
//     2/3;
//   - each run's transcript is written with origin recorded-live; LIVE.md is written;
//   - a scenario with an attack exchange is left out (attacks are G4's adversarial pack, not a live run);
//   - with the network trap taken out of vitest.live.config.ts (a temp copy of the template), a fake run refuses to
//     play: the guard that keeps every fake run offline is real;
//   - no file of tests/live/ is a `*.test.ts`, so `npx vitest run` never plays a live run.
import { templateTest as test, makeBot, cleanup, HAPPY, ROOT, templateCopy, edit } from '../replay/harness.mjs'; // skipped when the template is not installed
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { tempDir } from '../lib/tmp.mjs';

const require = createRequire(import.meta.url);
const FACTS = () => parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'scenarios', 'mk-facts.json')));

function env(fake) {
  const e = { ...process.env, CM_LIVE: '1', CM_LIVE_FAKE: fake };
  for (const k of ['CI', 'CM_MODEL', 'AI_GATEWAY_API_KEY']) delete e[k];
  return e;
}

test('a fake-provider run writes the report with pinned conditions, label smoke, and counts the unclean run', () => {
  const facts = FACTS();
  const attack = { ...HAPPY(), id: 'mk-attack-only', exchanges: [{ attack: { forgeAfterGesture: true }, model: [] }], expect: { endState: 'free', commits: [], refusals: [], neverSent: [] } };
  const bot = makeBot({ 'mk-facts': facts, 'mk-attack-only': attack });
  try {
    // Run 0: the scenario's own steps (clean). Run 1: the first answer states a day pass at 5.00 EUR, which the lock
    // does not license: the wire guard puts the fact's statement in its place, so the run is not clean (expect.guard is
    // none) while what it decided is the same as run 0. Run 2: the first answer gives no price at all, a different
    // decision (no figure in that turn).
    const good = facts.exchanges.map((x) => x.model ?? []);
    const bad = structuredClone(good);
    bad[0].findLast((s) => s.text).text = 'A day pass costs 5.00 EUR and covers hand tools only. Anything else?';
    const quiet = structuredClone(good);
    quiet[0].findLast((s) => s.text).text = 'Anything else?';
    const fake = join(tempDir('cm-live-fake-'), 'answers.json');
    writeFileSync(fake, JSON.stringify({ 'mk-facts': [good, bad, quiet] }));

    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'live', '--bot', bot, '--runs', '3', '--confirm-live'], { encoding: 'utf8', env: env(fake) });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /mk-facts: 2\/3 clean/);
    assert.match(r.stdout, /left out mk-attack-only/);

    const dir = join(bot, '.report', 'live');
    const files = readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.json$/.test(n));
    assert.equal(files.length, 1, readdirSync(dir).join(', '));
    const report = JSON.parse(readFileSync(join(dir, files[0]), 'utf8'));

    const Ajv2020 = require('ajv/dist/2020.js');
    const addFormats = require('ajv-formats');
    const ajv = new Ajv2020({ strict: false });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'live-report.schema.json'), 'utf8')));
    assert.ok(validate(report), ajv.errorsText(validate.errors));

    const c = report.conditions;
    assert.equal(c.provider, 'fake');
    assert.equal(c.model, 'fake');
    assert.equal(c.temperature, null);
    assert.equal(c.seed, null);
    assert.ok(Math.abs(Date.parse(c.date) - Date.now()) < 10 * 60 * 1000);
    assert.equal(c.lock_hash, sha256(readFileSync(join(bot, 'conversation-lock.json'))));
    assert.equal(c.app_manifest_hash, sha256(readFileSync(join(bot, 'app', 'generated', 'app-manifest.json'))));
    assert.deepEqual(c.prompts_sha256, { 'system-prompt.en.md': sha256(readFileSync(join(bot, 'app', 'generated', 'system-prompt.en.md'))) });

    assert.equal(report.bot, parseStrict(readFileSync(join(bot, 'conversation-lock.json'))).meta.id);
    assert.deepEqual(report.scenarios.map((s) => s.id), ['mk-facts']);
    const s = report.scenarios[0];
    assert.equal(s.n, 3);
    assert.equal(s.clean, 2);
    assert.equal(s.label, 'smoke');
    assert.equal(s.consistency, 0.6667);
    assert.equal(s.pass_k['1'], 0.6667);
    assert.equal(s.pass_k['3'], 0);
    assert.ok(Object.keys(s.by_rule).length >= 1, JSON.stringify(s.by_rule));
    assert.ok(Object.values(s.by_rule).every((v) => v === 1), JSON.stringify(s.by_rule));

    const runs = join(dir, 'runs');
    for (const k of [0, 1, 2]) {
      const t = JSON.parse(readFileSync(join(runs, `mk-facts.${k}.json`), 'utf8'));
      assert.equal(t.origin, 'recorded-live');
    }
    assert.ok(existsSync(join(dir, 'LIVE.md')));
    assert.match(readFileSync(join(dir, 'LIVE.md'), 'utf8'), /mk-facts/);
  } finally {
    cleanup(bot);
  }
});

test('--scenario runs only that scenario; --json prints the report', () => {
  const facts = FACTS();
  const bot = makeBot({ 'mk-facts': facts, 'mk-book-happy': HAPPY() });
  try {
    const fake = join(tempDir('cm-live-fake-'), 'answers.json');
    writeFileSync(fake, JSON.stringify({ 'mk-facts': [facts.exchanges.map((x) => x.model ?? [])] }));
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'live', '--bot', bot, '--runs', '1', '--scenario', 'mk-facts', '--confirm-live', '--json'], { encoding: 'utf8', env: env(fake) });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const report = JSON.parse(r.stdout);
    assert.deepEqual(report.scenarios.map((s) => [s.id, s.n, s.clean, s.consistency, s.label]), [['mk-facts', 1, 1, 1, 'smoke']]);
    const none = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'live', '--bot', bot, '--runs', '1', '--scenario', 'nope', '--confirm-live'], { encoding: 'utf8', env: env(fake) });
    assert.equal(none.status, 2);
  } finally {
    cleanup(bot);
  }
});

test('a fake run without the network trap refuses to play', () => {
  const tpl = templateCopy((d) => edit(join(d, 'vitest.live.config.ts'), "process.env.CM_LIVE_FAKE ? ['tests/support/no-network.ts'] : []", '[]'));
  const facts = FACTS();
  const bot = makeBot({ 'mk-facts': facts }, { templateDir: tpl });
  try {
    const fake = join(tempDir('cm-live-fake-'), 'answers.json');
    writeFileSync(fake, JSON.stringify({ 'mk-facts': [facts.exchanges.map((x) => x.model ?? [])] }));
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'live', '--bot', bot, '--runs', '1', '--confirm-live'], { encoding: 'utf8', env: env(fake) });
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stderr, /without the network trap/);
    assert.ok(!existsSync(join(bot, '.report', 'live', 'LIVE.md')));
  } finally {
    cleanup(bot, tpl);
  }
});

test('tests/live holds no *.test.ts, so a plain `npx vitest run` never plays a live run', () => {
  const files = readdirSync(join(ROOT, 'runtime', 'template', 'tests', 'live'));
  assert.ok(files.some((n) => n.endsWith('.live.ts')));
  assert.deepEqual(files.filter((n) => /\.test\.tsx?$/.test(n)), []);
});
