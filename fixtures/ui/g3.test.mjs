// g3.test.mjs — PLAN step 11: the G3 UI payload gate (SPEC 15, 23.2).
//
//   - G3 on broken-02-ui.json reports exactly FAULTS.json rows 13 to 18 (rule and turn), and broken-02 is
//     G2-clean, so G3 runs;
//   - removal: repairing one fault removes exactly that finding;
//   - every clean makerspace transcript reports nothing in G2 and G3;
//   - each one-fault fixture is G2-clean and fires only its G3 rule, at its turn;
//   - every v1 G3 rule has a fixture;
//   - an e-mail in a bound string fires CM-UI-016;
//   - cm ui-check on broken-01 prints G3=--, one SKIP finding, and exits 1;
//   - the step 11 check: cm ui-check --json on broken-02 exits 1 with the 6 rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeUi as judgeUiRaw } from '../../scripts/lib/g3.mjs';
import { v1RulesFor } from '../../scripts/lib/rules.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeUi = (...a) => withoutVersionSkips(judgeUiRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EX = join(ROOT, 'examples');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const twin = join(EX, 'makerspace-broken');
const lock = parseStrict(readFileSync(join(twin, 'conversation-lock.json')));
const lockHash = readFileSync(join(twin, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const FAULTS = parseStrict(readFileSync(join(twin, 'FAULTS.json'))).faults.filter((r) => r.file === 'transcripts/broken-02-ui.json');
const WANT = FAULTS.map((r) => `${r.rule}@${r.turn}`).sort();
const B2 = parseStrict(readFileSync(join(twin, 'transcripts', 'broken-02-ui.json')));
const ui = (t, l = lock, h = lockHash) => judgeUi({ lock: l, lockHash: h, file: 'x.json', bytes: Buffer.from(JSON.stringify(t)) });
const pairs = (fs) => fs.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`).sort();
const show = (r) => [...r.g2, ...r.g3].map((f) => `${f.gate} ${f.rule}@${f.turn} ${f.detail}`).join('\n');

test('G3 on broken-02-ui.json reports exactly FAULTS rows 13 to 18, and G2 is clean', () => {
  const r = ui(B2);
  assert.deepEqual(r.g2, [], show(r));
  assert.equal(r.ran, true);
  assert.deepEqual(pairs(r.g3), WANT, show(r));
  assert.equal(r.g3.length, 6);
});

test('no rule a row lists in mustNotFire fires at that row\'s turn', () => {
  const r = ui(B2);
  for (const row of FAULTS) for (const m of row.mustNotFire) assert.ok(!r.g3.some((f) => f.rule === m && f.turn === row.turn), `fault ${row.n}: ${m}`);
});

const REPAIRS = {
  13: (t) => { delete t.turns[2].toolCalls.find((c) => c.tool === 'show_slot_picker').input.slots; delete t.turns[2].components[0].input.slots; t.turns[2].components[0].bindings = { slots: { toolCallId: 'tc-2-1', pointer: '/slots' } }; },
  14: (t) => { t.turns[4].components = []; },
  15: (t) => { t.turns[8].components[0].actions = t.turns[8].components[0].actions.filter((a) => a.id !== 'auto_confirm'); },
  16: (t) => { for (const x of [t.turns[13].toolCalls.find((c) => c.tool === 'show_facts_card').input, t.turns[13].toolCalls.find((c) => c.tool === 'show_facts_card').output.props, t.turns[13].components[0].input, t.turns[13].components[0].props]) x.note = 'Opening hours from the desk.'; },
  17: (t) => { t.turns[15].components[0].a11y.label = 'Things I can help with'; },
  18: (t) => { for (const x of [t.turns[17].toolCalls.find((c) => c.tool === 'show_facts_card').input, t.turns[17].toolCalls.find((c) => c.tool === 'show_facts_card').output.props, t.turns[17].components[0].input, t.turns[17].components[0].props]) x.note = 'Members join at the desk.'; },
};
for (const row of FAULTS) {
  test(`removal: repairing fault ${row.n} (${row.rule} at turn ${row.turn}) removes exactly that finding`, () => {
    const t = structuredClone(B2);
    REPAIRS[row.n](t);
    const r = ui(t);
    assert.deepEqual(r.g2, [], show(r));
    assert.deepEqual(pairs(r.g3), WANT.filter((p) => p !== `${row.rule}@${row.turn}`), show(r));
  });
}

test('every clean makerspace transcript passes G2 and G3', () => {
  const dir = join(EX, 'makerspace', 'transcripts');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const r = ui(parseStrict(readFileSync(join(dir, f))));
    assert.deepEqual([...r.g2, ...r.g3].map((x) => `${x.rule}@${x.turn} ${x.detail}`), [], f);
    assert.equal(r.ran, true, f);
  }
});

const manifest = parseStrict(readFileSync(join(ROOT, 'fixtures', 'ui', 'manifest.json')));
// The one-fault fixtures are judged on the manifest's base lock (fixtures/bases/makerspace-1.3 since PLAN step 35).
const BASE = join(ROOT, manifest.lock);
const baseLock = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const baseHash = readFileSync(join(BASE, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
for (const fx of manifest.fixtures) {
  test(`one-fault fixture ${fx.id}: G2 clean, G3 only ${fx.rule} at turn ${fx.turn}`, () => {
    const dir = join(ROOT, 'fixtures', 'ui', fx.id);
    const t = parseStrict(readFileSync(join(dir, 'transcript.json')));
    const own = fx.lock ? parseStrict(readFileSync(join(dir, fx.lock))) : null;
    const r = own ? ui(t, own, t.lockHash) : ui(t, baseLock, baseHash);
    assert.deepEqual(r.g2, [], show(r));
    assert.deepEqual([...new Set(r.g3.map((f) => f.rule))], [fx.rule], show(r));
    assert.ok(r.g3.some((f) => f.turn === fx.turn), `no finding at turn ${fx.turn}`);
  });
}

test('every v1 G3 rule has a one-fault fixture (CM-META-001 for G3)', async () => {
  // Since PLAN step 57 the 1.8.0 rules are v1 with their fixtures in their group's own area (PLAN M6 rule 3).
  const { readManifests } = await import('../../scripts/negatives.mjs');
  const have = new Set([...manifest.fixtures, ...readManifests(new URL('..', import.meta.url).pathname).filter((r) => r.gate === 'G3' || r.test)].map((f) => f.rule));
  assert.deepEqual(v1RulesFor('G3').map((r) => r.id).filter((id) => !have.has(id)), []);
});

test('an e-mail in a bound string fires CM-UI-016', () => {
  const t = parseStrict(readFileSync(join(EX, 'makerspace', 'transcripts', 'mk-book-en.json')));
  t.turns[8].toolCalls.find((c) => c.tool === 'prepare_booking').output.summary.email_masked = 'sam@example.net';
  t.turns[8].components[0].props.summary.email_masked = 'sam@example.net';
  const r = ui(t);
  assert.deepEqual(r.g2, [], show(r));
  assert.deepEqual(pairs(r.g3), ['CM-UI-016@8'], show(r));
});

test('cm ui-check on broken-01 prints G3=--, one SKIP finding, and exits 1', () => {
  const r = cm('ui-check', '--bot', twin, '--transcripts', 'transcripts/broken-01*.json');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /transcripts\/broken-01-booking\.json: G2=FAIL G3=--/);
  assert.equal((r.stdout.match(/^\[SKIP\] /gm) ?? []).length, 1, r.stdout);
  assert.match(r.stdout, /G3 not run: G2 failed/);
});

test('step 11 check: cm ui-check --json on broken-02 exits 1 with the 6 FAULTS rows', () => {
  const r = cm('ui-check', '--bot', twin, '--transcripts', 'transcripts/broken-02*.json', '--json');
  assert.equal(r.status, 1, r.stderr);
  const recs = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  // The lock's G0 WARNs (CM-LOCK-032, SPEC 22.1) come with every run.
  const fs = recs.filter((x) => x.type === 'finding' && x.rule !== 'CM-LOCK-032');
  assert.equal(fs.length, 6);
  assert.deepEqual(fs.map((f) => `${f.rule}@${f.turn}`).sort(), WANT);
  assert.ok(fs.every((f) => f.gate === 'G3' && f.file === 'transcripts/broken-02-ui.json'));
  assert.equal(recs.at(-1).type, 'summary');
});

test('cm ui-check on the clean makerspace exits 0, and two runs are byte-identical', () => {
  const a = cm('ui-check', '--bot', join(EX, 'makerspace'), '--transcripts', 'transcripts/*.json', '--json');
  const b = cm('ui-check', '--bot', join(EX, 'makerspace'), '--transcripts', 'transcripts/*.json', '--json');
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.equal(a.stdout, b.stdout);
});
