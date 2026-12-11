// rules.test.mjs — PLAN step 2: the rule registry equals SPEC appendix A (read from the SPEC itself).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES, ruleById } from '../../scripts/lib/rules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPEC = readFileSync(join(ROOT, 'docs', 'SPEC.md'), 'utf8');

function tableIds(heading, next) {
  const part = SPEC.slice(SPEC.indexOf(heading), SPEC.indexOf(next, SPEC.indexOf(heading)));
  return [...part.matchAll(/^\| (CM-[A-Z]+-\d{3}) \| ([^|]+) \|/gm)].map((m) => ({ id: m[1], col2: m[2].trim() }));
}
const A1 = tableIds('### A.1 v1 rules', '### A.2');
const A2 = tableIds('### A.2 Aliases', '### A.3');
const A3 = tableIds('### A.3 Later rules', '## Appendix B');

test('the SPEC tables parse to the counts the SPEC states', () => {
  assert.equal(A1.length, Number(SPEC.match(/### A\.1 v1 rules \((\d+)\)/)[1]));
  assert.ok(A2.length > 0 && A3.length > 0);
});

test('registry ids are unique, well formed, and each row has gates, input, status, title, suggestion', () => {
  const seen = new Set();
  for (const r of RULES) {
    assert.match(r.id, /^CM-[A-Z]+-\d{3}$/);
    assert.ok(!seen.has(r.id), `duplicate ${r.id}`);
    seen.add(r.id);
    assert.ok(Array.isArray(r.gates) && r.gates.length > 0, r.id);
    assert.ok(Array.isArray(r.input) && r.input.length > 0, r.id);
    assert.ok(['v1', 'alias', 'later'].includes(r.status), r.id);
    assert.ok(['ERROR', 'WARN'].includes(r.level), r.id);
    assert.ok(r.title && r.suggestion, r.id);
    assert.equal(r.group, r.id.split('-')[1]);
  }
});

// PLAN M5 builds SPEC 1.4.0's rules step by step (26 to 34). PENDING names the A.1 rows a later step adds, with that
// step; it only shrinks, and is empty when step 34 is done. Every other A.1 row must be in the registry as v1.
const PENDING = {};
const A1_BUILT = A1.filter((r) => !(r.id in PENDING));

test('the v1 set equals SPEC A.1 less the rows a later M5 step adds, with the same gates', () => {
  const v1 = RULES.filter((r) => r.status === 'v1');
  for (const id of Object.keys(PENDING)) assert.ok(A1.some((r) => r.id === id), `pending ${id} is not an A.1 row`);
  assert.deepEqual(v1.map((r) => r.id).sort(), A1_BUILT.map((r) => r.id).sort());
  for (const row of A1_BUILT) assert.deepEqual(ruleById(row.id).gates, row.col2.split(',').map((s) => s.trim()), row.id);
});

test('every alias names an existing v1 rule, as SPEC A.2 says', () => {
  const aliases = RULES.filter((r) => r.status === 'alias');
  assert.deepEqual(aliases.map((r) => r.id).sort(), A2.map((r) => r.id).sort());
  for (const row of A2) {
    const r = ruleById(row.id);
    assert.equal(r.aliasOf, row.col2);
    assert.equal(ruleById(r.aliasOf).status, 'v1');
  }
});

test('the later set equals SPEC A.3', () => {
  assert.deepEqual(RULES.filter((r) => r.status === 'later').map((r) => r.id).sort(), A3.map((r) => r.id).sort());
});

test('cm rules --json prints one record per rule, one v1 row per built A.1 row, no summary record', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'rules', '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trimEnd().split('\n');
  assert.equal(lines.length, RULES.length);
  assert.equal(lines.filter((l) => l.includes('"status":"v1"')).length, A1_BUILT.length);
  assert.ok(lines.every((l) => JSON.parse(l).type === 'rule'));
});

test('CONTRACT.md states the registry count per status', () => {
  const contract = readFileSync(join(ROOT, 'CONTRACT.md'), 'utf8');
  for (const s of ['v1', 'alias', 'later']) {
    const n = RULES.filter((r) => r.status === s).length;
    assert.match(contract, new RegExp(`\\| ${s} \\| ${n} \\|`), `${s} ${n}`);
  }
});
