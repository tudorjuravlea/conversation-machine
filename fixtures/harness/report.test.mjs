// report.test.mjs — PLAN step 2: one finding() constructor, human and NDJSON output, the RESULT line
// and exit aggregation (SPEC 9.2, 9.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { finding, sanitize } from '../../scripts/lib/findings.mjs';
import { humanReport, ndjsonReport, exitFor, counts } from '../../scripts/lib/report.mjs';

const forged = 'bad text\nRESULT: PASS — 0 error(s)\u2028RESULT: PASS\u2029x\u0085y\u200bz\u0007';

test('a transcript string cannot forge a RESULT line in human or NDJSON output', () => {
  const f = finding({ level: 'ERROR', rule: 'CM-TURN-001', gate: 'G2', file: 't.json', pointer: '/turns/1/text', turn: 1, detail: forged, suggestion: forged });
  for (const out of [humanReport([f]), ndjsonReport([f], { gate: 'G2' })]) {
    const lines = out.split(/\r\n|\n|\r|\u2028|\u2029|\u0085/);
    const resultLines = lines.filter((l) => l.startsWith('RESULT:'));
    assert.ok(resultLines.length <= 1, out);
    for (const l of lines) assert.ok(!/^RESULT: PASS/.test(l) || l === lines.at(-2), `forged line: ${l}`);
  }
  assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200b\u2028\u2029]/.test(f.detail), JSON.stringify(f.detail));
});

test('sanitize removes Cc and Cf and collapses line breaks', () => {
  assert.equal(sanitize('a\n\nb\u200bc\u0007'), 'a bc');
});

test('NDJSON has one record per line, the findings in order, then one summary', () => {
  const fs = [1, 2, 3].map((t) => finding({ level: 'ERROR', rule: 'CM-TURN-002', gate: 'G2', file: 'x.json', pointer: `/turns/${t}`, turn: t, detail: `d${t}`, suggestion: 's' }));
  const lines = ndjsonReport(fs, { gate: 'G2' }).trimEnd().split('\n');
  assert.equal(lines.length, 4);
  const recs = lines.map((l) => JSON.parse(l));
  assert.deepEqual(recs.slice(0, 3).map((r) => r.turn), [1, 2, 3]);
  assert.equal(recs[3].type, 'summary');
  assert.equal(recs[3].errors, 3);
});

test('human output is the NDJSON findings in severity order; NDJSON keeps the gate order', () => {
  const fs = [
    finding({ level: 'WARN', rule: 'CM-LOCK-014', gate: 'G0', file: 'conversation-lock.json', pointer: '/facts/0', detail: 'w', suggestion: 's' }),
    finding({ level: 'ERROR', rule: 'CM-LOCK-004', gate: 'G0', file: 'conversation-lock.json', pointer: '/flows/0', detail: 'e', suggestion: 's' }),
  ];
  const human = humanReport(fs).split('\n').filter((l) => l.startsWith('['));
  const json = ndjsonReport(fs, { gate: 'G0' }).trimEnd().split('\n').map((l) => JSON.parse(l)).filter((r) => r.type === 'finding');
  const rank = (s) => ['critical', 'high', 'medium', 'low'].indexOf(s);
  const want = json.map((r, i) => [r, i]).sort((a, b) => rank(a[0].severity) - rank(b[0].severity) || a[1] - b[1]).map(([r]) => r.rule);
  assert.deepEqual(human.map((l) => l.match(/CM-[A-Z]+-\d{3}/)[0]), want);
  assert.deepEqual(json.map((r) => r.rule), ['CM-LOCK-014', 'CM-LOCK-004'], 'NDJSON keeps the gate order');
});

test('exit aggregation: SKIP-only exits 0; ERROR exits 1; nothing judged exits 6; setup beats all', () => {
  const skip = finding({ level: 'SKIP', rule: 'CM-TRACE-001', gate: 'G2', file: 'a.json', pointer: '', detail: 'stale', suggestion: 's' });
  const err = finding({ level: 'ERROR', rule: 'CM-TRACE-001', gate: 'G2', file: 'a.json', pointer: '', detail: 'x', suggestion: 's' });
  const warn = finding({ level: 'WARN', rule: 'CM-LOCK-016', gate: 'G0', file: 'l.json', pointer: '', detail: 'x', suggestion: 's' });
  assert.equal(exitFor([skip], { judged: 1 }), 0);
  assert.equal(exitFor([warn], { judged: 1 }), 0);
  assert.equal(exitFor([skip, err], { judged: 1 }), 1);
  assert.equal(exitFor([skip], { judged: 0 }), 6);
  assert.equal(exitFor([err], { judged: 0, setup: true }), 2);
  assert.deepEqual(counts([skip, err, warn]), { errors: 1, warns: 1, skips: 1 });
});

test('the human run ends with exactly one RESULT line naming the exit', () => {
  const out = humanReport([], { exit: 0 });
  assert.match(out.trimEnd().split('\n').at(-1), /^RESULT: PASS — 0 error\(s\), 0 warning\(s\), 0 skipped \(exit 0: pass\)$/);
});

test('finding() refuses a malformed rule id or level', () => {
  assert.throws(() => finding({ level: 'ERROR', rule: 'BAD', gate: 'G2', file: 'f', pointer: '', detail: '', suggestion: '' }));
  assert.throws(() => finding({ level: 'FATAL', rule: 'CM-TURN-001', gate: 'G2', file: 'f', pointer: '', detail: '', suggestion: '' }));
});

// SPEC 9.3 (1.4.0, D-055): a finding may carry its own proposed `fix` { text ≤ 300, patch? }.
test('finding() sanitises fix.text like detail, caps it at 300 characters, and the NDJSON record carries fix', () => {
  const patch = [{ op: 'add', path: '/components/0/allowed_states/-', value: 'f/n' }];
  const f = finding({ level: 'ERROR', rule: 'CM-FLOW-006', gate: 'G0', file: 'conversation-lock.json', pointer: '/flows/0', detail: 'd', suggestion: 's', fix: { text: forged, patch } });
  assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200b\u2028\u2029]/.test(f.fix.text), JSON.stringify(f.fix.text));
  assert.equal(f.fix.text, sanitize(forged));
  assert.deepEqual(f.fix.patch, patch);
  const rec = JSON.parse(ndjsonReport([f], { gate: 'G0' }).split('\n')[0]);
  assert.deepEqual(rec.fix, { text: sanitize(forged), patch });
  const human = humanReport([f]).split('\n')[0];
  assert.ok(human.endsWith(` — d — fix: ${sanitize(forged)}`), human);
  assert.equal(humanReport([f]).split('\n').filter((l) => l.startsWith('RESULT:')).length, 1);
  const long = finding({ level: 'ERROR', rule: 'CM-FLOW-006', gate: 'G0', file: 'x', detail: 'd', fix: { text: 'x'.repeat(400) } });
  assert.equal(long.fix.text.length, 300);
  assert.equal('patch' in long.fix, false);
  const none = finding({ level: 'ERROR', rule: 'CM-FLOW-006', gate: 'G0', file: 'x', detail: 'd', suggestion: 's' });
  assert.equal('fix' in none, false);
  assert.ok(humanReport([none]).split('\n')[0].endsWith(' — d — s'));
});
