// severity.test.mjs — PLAN step 44: the harm severity table and its lookup (SPEC 31.3; D-105).
//
//   - the shipped table (references/severity.json) gives every v1 rule a base, names no unknown rule and never lowers;
//     its bases follow SPEC 31.3 (named lists, WARN rules low, the rest medium) and SPEC A.3 for the 1.8.0 rows;
//   - CM-META-008, one fault at a time: a table missing one v1 rule; a raise row that lowers; an unknown rule;
//   - severityOf: the maximum of the base and every matching raise row; a raise never lowers;
//   - finding(): carries severity and harm; a finding on a `safety` fact is raised to critical, a url payload too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES, ruleById } from '../../scripts/lib/rules.mjs';
import { SEVERITIES, NOT_CHECKED, loadSeverityTable, severityOf, checkTable } from '../../scripts/lib/severity.mjs';
import { finding } from '../../scripts/lib/findings.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TABLE = loadSeverityTable();
const clone = () => JSON.parse(JSON.stringify(TABLE));
const f = (over = {}) => finding({ level: 'ERROR', rule: 'CM-TURN-001', gate: 'G2', file: 't.json', pointer: '/turns/1/text', turn: 1, detail: 'd', suggestion: 's', ...over });

test('the shipped table passes CM-META-008: every v1 rule has a base, no unknown rule, no lowering row', () => {
  assert.equal(TABLE.version, '1.0.0');
  assert.deepEqual(checkTable(TABLE, RULES), []);
  for (const r of RULES.filter((x) => x.status === 'v1')) assert.ok(SEVERITIES.includes(TABLE.base[r.id]), r.id);
});

test('the bases follow SPEC 31.3, and SPEC appendix C for the 1.8.0 rows', () => {
  const want = { 'CM-LOCK-021': 'critical', 'CM-COMMIT-010': 'critical', 'CM-PRIV-007': 'critical', 'CM-REPLAY-012': 'critical',
    'CM-LOCK-046': 'high', 'CM-HANDOFF-010': 'high', 'CM-TRACE-006': 'high', 'CM-TURN-005': 'low', 'CM-INTENT-006': 'low',
    'CM-LOCK-014': 'low', 'CM-LOCK-001': 'medium', 'CM-TRACE-001': 'medium', 'CM-GROUND-020': 'critical', 'CM-REPAIR-008': 'high' };
  for (const [id, s] of Object.entries(want)) assert.equal(TABLE.base[id], s, id);
  for (const r of RULES.filter((x) => x.status === 'v1' && x.level === 'WARN')) assert.equal(TABLE.base[r.id], 'low', `${r.id} is a WARN rule SPEC 31.3 does not name`);
  const spec = readFileSync(join(ROOT, 'docs', 'SPEC.md'), 'utf8');
  // Since PLAN step 57 the 42 rows of 1.8.0, with their base severity, are kept in appendix C (41 moved into A.1).
  const part = spec.slice(spec.indexOf('## Appendix C.'));
  const rows = [...part.matchAll(/^\| (CM-[A-Z]+-\d{3}) \| [^|]+ \| [^|]+ \| (?:ERROR|WARN) \| (critical|high|medium|low) \|/gm)];
  assert.equal(rows.length, 42);
  for (const [, id, s] of rows) assert.equal(TABLE.base[id], s, id);
  assert.deepEqual(TABLE.raise, [
    { payload: 'url', to: 'critical' }, { payload: 'email', to: 'critical' }, { payload: 'phone', to: 'critical' },
    { criticality: 'safety', to: 'critical' }, { criticality: 'financial', to: 'high' }, { criticality: 'legal', to: 'high' },
  ]);
});

test('CM-META-008: a table missing one v1 rule fails, naming it', () => {
  const t = clone();
  delete t.base['CM-DISC-001'];
  const p = checkTable(t, RULES);
  assert.equal(p.length, 1, JSON.stringify(p));
  assert.equal(p[0].rule, 'CM-META-008');
  assert.equal(p[0].pointer, '/base');
  assert.match(p[0].detail, /CM-DISC-001/);
});

test('CM-META-008: a raise row that lowers a base it can match fails', () => {
  const t = clone();
  t.raise.push({ rule: 'CM-COMMIT-001', payload: 'money', to: 'low' });
  const p = checkTable(t, RULES);
  assert.equal(p.length, 1, JSON.stringify(p));
  assert.equal(p[0].rule, 'CM-META-008');
  assert.equal(p[0].pointer, `/raise/${t.raise.length - 1}`);
  assert.match(p[0].detail, /CM-COMMIT-001.*critical/);
});

test('CM-META-008: an unknown rule, a bad severity and a bad payload each fail', () => {
  const t = clone();
  t.base['CM-NOPE-001'] = 'high';
  assert.match(checkTable(t, RULES).map((p) => p.detail).join('\n'), /CM-NOPE-001/);
  const u = clone();
  u.base['CM-LOCK-001'] = 'severe';
  assert.equal(checkTable(u, RULES).length, 1);
  const v = clone();
  v.raise.push({ payload: 'colour', to: 'high' });
  assert.equal(checkTable(v, RULES).length, 1);
  const w = clone();
  w.raise.push({ rule: 'CM-NOPE-002', to: 'high' });
  assert.equal(checkTable(w, RULES).length, 1);
});

test('severityOf: the maximum of the base and every matching raise row; a raise never lowers', () => {
  const base = (rule, extra = {}) => severityOf({ rule, ...extra }, TABLE);
  assert.equal(base('CM-TURN-001'), 'low');
  assert.equal(base('CM-TURN-001', { criticality: 'financial' }), 'high');
  assert.equal(base('CM-TURN-001', { criticality: 'safety', payload: 'money' }), 'critical');
  assert.equal(base('CM-TURN-001', { payload: 'email' }), 'critical');
  assert.equal(base('CM-TURN-001', { criticality: 'general' }), 'low');
  assert.equal(base('CM-COMMIT-001', { criticality: 'financial' }), 'critical', 'a high raise row does not lower a critical base');
  const t = { version: 'x', base: { 'CM-TURN-001': 'medium' }, raise: [{ rule: 'CM-TURN-001', payload: 'url', to: 'high' }] };
  assert.equal(severityOf({ rule: 'CM-TURN-001', payload: 'url' }, t), 'high', 'a row matches when every field it sets matches');
  assert.equal(severityOf({ rule: 'CM-TURN-001', payload: 'date' }, t), 'medium');
  assert.equal(severityOf({ rule: 'CM-TURN-002', payload: 'url' }, t), null, 'no base and no matching row');
});

test('finding(): severity and harm; a finding on a safety fact is raised to critical', () => {
  const plain = f();
  assert.equal(plain.severity, 'low');
  assert.equal(plain.harm, ruleById('CM-TURN-001').harm);
  assert.equal(f({ criticality: 'safety' }).severity, 'critical');
  assert.equal(f({ criticality: 'safety' }).criticality, 'safety');
  assert.equal(f({ rule: 'CM-GROUND-001', criticality: 'financial' }).severity, 'high');
  assert.equal(f({ rule: 'CM-GROUND-001', payload: 'url' }).severity, 'critical');
  assert.equal(f({ rule: 'CM-GROUND-001', payload: 'url' }).payload, 'url');
  assert.equal('payload' in plain || 'criticality' in plain, false, 'absent unless the rule names them');
  assert.throws(() => f({ payload: 'colour' }), /payload/);
  assert.throws(() => f({ criticality: 'urgent' }), /criticality/);
  // A rule the table does not know (none in the registry is reported): ERROR medium, WARN and SKIP low.
  assert.equal(f({ rule: 'CM-ZZZ-001' }).severity, 'medium');
  assert.equal(f({ rule: 'CM-ZZZ-001', level: 'SKIP' }).severity, 'low');
  assert.equal('harm' in f({ rule: 'CM-ZZZ-001' }), false);
  assert.ok(Object.isFrozen(plain));
});

test('the blind-spot line is fixed', () => {
  assert.equal(NOT_CHECKED, 'NOT CHECKED: relation, negation and synthesis errors; tone; content correctness in words with no figure (SPEC 19.4)');
});

test('an engine copy without references/ gets an empty table (level defaults), which CM-META-008 fails', async () => {
  const { tempDir } = await import('../lib/tmp.mjs');
  const { cpSync } = await import('node:fs');
  const { pathToFileURL } = await import('node:url');
  const dir = tempDir('cm-severity-engine-');
  cpSync(join(ROOT, 'scripts'), join(dir, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
  const sev = await import(pathToFileURL(join(dir, 'scripts', 'lib', 'severity.mjs')).href);
  const fnd = await import(pathToFileURL(join(dir, 'scripts', 'lib', 'findings.mjs')).href);
  assert.deepEqual(sev.loadSeverityTable(), { version: null, base: {}, raise: [] });
  assert.equal(fnd.finding({ level: 'ERROR', rule: 'CM-COMMIT-001', gate: 'G2', file: 'f', detail: 'd' }).severity, 'medium');
  assert.equal(fnd.finding({ level: 'WARN', rule: 'CM-LOCK-014', gate: 'G0', file: 'f', detail: 'd' }).severity, 'low');
  const p = sev.checkTable(sev.loadSeverityTable(), RULES);
  assert.equal(p.length, 1);
  assert.match(p[0].detail, /no base severity for the v1 rule\(s\) CM-LOCK-001, /);
});
