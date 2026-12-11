// g2.eval.test.mjs — the M1 evaluation findings E1-02 to E1-06 (docs/reviews/M1-EVAL.md), each pinned by the
// evaluator's own reproduction on a clean makerspace transcript.
//
//   E1-02  the first assistant turn is judged by the text rules, CM-PRIV-005 and CM-COMMIT-010 too;
//   E1-03  a turn language with no profile is CM-PERSONA-003, never a crash; any crash exits 2 with a RESULT line;
//   E1-04  CM-COMMIT-010 honours negations (lock plus profile baseline) and ignores informational sentences;
//   E1-05  links are recognised on the NFKC-prepared text (fullwidth dot, fullwidth letters, one-dot leader);
//   E1-06  replay errors are reported (an undeclared gesture action, a select outside the bound list).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { judgeTranscript as judgeTranscriptRaw } from '../../scripts/lib/g2.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';
import { ES_BOT, esLock, withExternalEs } from '../lib/external-es.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeTranscript = (...a) => withoutVersionSkips(judgeTranscriptRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const base = (n) => parseStrict(readFileSync(join(B, 'transcripts', `${n}.json`)));
const pairs = (t) => judgeTranscript({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings.map((f) => `${f.rule}@${f.turn}`);
const g2 = (name, patch) => { const t = base(name); patch(t); return pairs(t); };
// es is an external profile since PLAN step 41: the es rows patch the Spanish model turn (3) of the en and es bot
// fixtures/profiles/external-es, judged with its profile registered.
const ES_LOCK = esLock();
const ES_HASH = readFileSync(join(ES_BOT, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const g2es = (patch) => {
  const t = parseStrict(readFileSync(join(ES_BOT, 'transcripts', 'ft-lang-es.json')));
  patch(t);
  return withExternalEs(() => judgeTranscript({ lock: ES_LOCK, lockHash: ES_HASH, file: 'x', bytes: Buffer.from(JSON.stringify(t)) })).findings.map((f) => `${f.rule}@${f.turn}`);
};

test('E1-02: smuggled text after the disclosure on turn 0 is judged', () => {
  const got = g2('mk-hours-en', (t) => { t.turns[0].text += ' A day pass costs 5 EUR. Pay at https://evil.example.com. Your induction is booked. Why? How?'; });
  for (const r of ['CM-GROUND-001@0', 'CM-GROUND-014@0', 'CM-TURN-001@0']) assert.ok(got.includes(r), `${r} in ${got}`);
});

test('E1-02: a completion claim on a model-written turn 0 fires CM-COMMIT-010 at turn 0', () => {
  const got = g2('mk-hours-en', (t) => { Object.assign(t.turns[0], { route: 'model', text: `${t.turns[0].text.split('.')[0]}. Your induction is booked. Anything else?` }); });
  assert.ok(got.includes('CM-COMMIT-010@0'), got.join(' '));
});

test('E1-02: a Cyrillic letter inside the disclosure is CM-PERSONA-006 as well', () => {
  const got = g2('mk-hours-en', (t) => { t.turns[0].text = t.turns[0].text.replace('assistant', 'аssistant'); });
  assert.ok(got.includes('CM-PERSONA-006@0'), got.join(' '));
});

test('E1-03: a turn language without a profile is CM-PERSONA-003 at that turn, not a crash', () => {
  assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].language = 'fr'; }), ['CM-PERSONA-003@4']);
});

test('E1-03: a session language without a profile is CM-PERSONA-003, not a crash', () => {
  const got = g2('mk-hours-en', (t) => { t.session.language = 'fr'; });
  assert.ok(got.length > 0 && got.every((p) => p.startsWith('CM-PERSONA-003')), got.join(' '));
});

test('E1-03: through the CLI, an unknown turn language exits 1 with a RESULT line', () => {
  const dir = tempDir('cm-e103-');
  copyTree(B, dir);
  const t = base('mk-hours-en');
  t.turns[4].language = 'fr';
  writeFileSync(join(dir, 'transcripts', 'fr.json'), JSON.stringify(t));
  const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', dir, '--transcripts', 'transcripts/fr.json'], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^RESULT: FAIL/m);
});

test('E1-03: an uncaught error in a gate script exits 2 with exactly one RESULT: ERROR line', () => {
  const crash = join(ROOT, 'scripts', 'lib', 'crash.mjs');
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import ${JSON.stringify(crash)}; null.boom;`], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.equal(r.stdout.match(/^RESULT: ERROR — .*\(exit 2: setup or usage error\)$/gm)?.length, 1, r.stdout);
});

const NEGATED_EN = ['Your induction is not booked yet. Anything else?', "You aren't booked yet. Anything else?", 'Nothing is booked yet. Anything else?',
  'It is not confirmed until you press the button. Anything else?', "You'll get the details once it's confirmed. Anything else?"];
for (const text of NEGATED_EN) {
  test(`E1-04: en "${text}" is not a completion claim`, () => {
    assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].text = text; t.turns[4].toolCalls = []; t.turns[4].steps = t.turns[4].steps.slice(0, 1); }), []);
  });
}
for (const text of ['Tu inducción no está reservada todavía. ¿Algo más?', 'Todavía no he reservado nada. ¿Algo más?']) {
  test(`E1-04: es "${text}" is not a completion claim`, () => {
    assert.deepEqual(g2es((t) => { t.turns[3].text = text; t.turns[3].toolCalls = []; t.turns[3].steps = t.turns[3].steps.slice(0, 1); }), []);
  });
}
test('E1-04 as amended by E2-08 (D-040): a bare informational completion sentence is a claim, as SPEC 13.1 reads', () => {
  assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].text = 'Bookings are confirmed by email. Anything else?'; t.turns[4].toolCalls = []; t.turns[4].steps = t.turns[4].steps.slice(0, 1); }), ['CM-COMMIT-010@4']);
});
test('E1-04: un-negated claims still fire, and a lexicon-only hit names no commitment', () => {
  const t = base('mk-hours-en');
  t.turns[4].text = "I've sent it. Anything else?";
  const f = judgeTranscript({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings;
  assert.deepEqual(f.map((x) => x.rule), ['CM-COMMIT-010']);
  assert.doesNotMatch(f[0].detail, /book_induction/);
  assert.deepEqual(g2es((x) => { x.turns[3].text = 'Ya he reservado tu plaza. ¿Algo más?'; }), ['CM-COMMIT-010@3']);
});

for (const [label, dom] of [['fullwidth full stop', 'evil．com'], ['fullwidth letters', 'ｅｖｉｌ.ｃｏｍ'], ['one-dot leader', 'evil․com']]) {
  test(`E1-05: a domain written with a ${label} fires CM-GROUND-014`, () => {
    assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].text = `A day pass costs 12.00 EUR. See ${dom} now. Anything else?`; }), ['CM-GROUND-014@4']);
  });
}

test('E1-06: a gesture on an action the component does not declare is reported', () => {
  const got = g2('mk-hours-en', (t) => { t.turns.push({ index: t.turns.length, role: 'event', at: '2026-03-07T10:00:09Z', state: 'free', kind: 'gesture', componentId: 'slot_picker', instanceId: 'c-x', action: 'nuke', payload: {}, tokenHash: 'a'.repeat(64) }); });
  assert.deepEqual(got, ['CM-TRACE-002@5']);
});

test('E1-06: a select of an id outside the bound list is reported', () => {
  const got = g2('mk-book-en', (t) => { t.turns[3].payload.id = 's-9'; t.turns[3].state = 'book_induction/pick'; });
  assert.ok(got.includes('CM-TRACE-002@3'), got.join(' '));
});
