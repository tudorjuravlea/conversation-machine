// contract-guard.test.mjs — PLAN step 20: `cm contract-guard` (SPEC 19, CM-META-006).
//
// The engine passes. Each other case edits a temp copy of the engine (CONTRACT.md, package.json, bin/, scripts/,
// references/ and the schemas; removed afterwards) and must fail with exit 1, naming what differs:
//   process.exit(4) in a script; verify.mjs reaching a gate through a dynamic import(), a re-export or a non-literal
//   import(); a registry count, a pin, a schema version, a verb or a documented flag that disagrees with the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { withTempDir, copyTree } from '../lib/tmp.mjs';
import { RULES } from '../../scripts/lib/rules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const guard = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'contract-guard', ...a], { encoding: 'utf8' });

/** Copy the engine parts the guard reads, apply `edit`, run the guard on the copy. */
const onCopy = (edit) => withTempDir('cm-contract-', (dir) => {
  for (const f of ['CONTRACT.md', 'package.json', 'bin', 'scripts', 'references', ...readdirSync(ROOT).filter((x) => x.endsWith('.schema.json'))]) copyTree(join(ROOT, f), join(dir, f));
  edit(dir);
  return guard('--root', dir);
});
const patch = (dir, file, from, to) => {
  const p = join(dir, file);
  const s = readFileSync(p, 'utf8');
  assert.ok(s.includes(from), `${file} lacks ${from}`);
  writeFileSync(p, s.replace(from, to));
};
const fails = (r, re) => {
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, re);
};

test('the engine matches CONTRACT.md (exit 0)', () => {
  const r = guard();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /RESULT: PASS/);
});

test('an unmodified copy passes, so every failure below comes from its one edit', () => {
  assert.equal(onCopy(() => {}).status, 0);
});

test('process.exit(4) in a script fails the exits section', () => {
  fails(onCopy((d) => patch(d, 'scripts/rules.mjs', "process.exit(0);\n", "process.exit(4);\n")), /exits: scripts\/rules\.mjs:\d+ exits 4/);
});

test('verify.mjs reaching G2 through a dynamic import() fails the imports section', () => {
  fails(onCopy((d) => patch(d, 'scripts/verify.mjs', "import './lib/crash.mjs';", "import './lib/crash.mjs';\nconst lazy = () => import('./lib/g2.mjs');")), /scripts\/verify\.mjs reaches the gate module scripts\/lib\/g2\.mjs/);
});

test('verify.mjs reaching G0 through a re-export in a helper fails the imports section', () => {
  fails(onCopy((d) => {
    writeFileSync(join(d, 'scripts', 'lib', 'zz-helper.mjs'), "export { runG0 } from './g0.mjs';\n");
    patch(d, 'scripts/lib/approvals.mjs', "import { sha256 } from './canonical.mjs';", "import { sha256 } from './canonical.mjs';\nexport * from './zz-helper.mjs';");
  }), /scripts\/verify\.mjs reaches the gate module scripts\/lib\/g0\.mjs/);
});

test('a dynamic import() of a computed path in verify.mjs fails', () => {
  fails(onCopy((d) => patch(d, 'scripts/verify.mjs', "import './lib/crash.mjs';", "import './lib/crash.mjs';\nconst lazy = (n) => import(`./lib/${n}.mjs`);")), /dynamic import\(.*cannot be followed/);
});

test('a registry count that differs fails the registry section', () => {
  const n = RULES.filter((r) => r.status === 'v1').length;
  fails(onCopy((d) => patch(d, 'CONTRACT.md', `| v1 | ${n} |`, `| v1 | ${n - 1} |`)), new RegExp(`registry: CONTRACT says ${n - 1} v1 rules; scripts/lib/rules\\.mjs has ${n}`));
});

test('a Unicode pin that differs fails the pins section', () => {
  fails(onCopy((d) => patch(d, 'CONTRACT.md', 'Unicode version: `17.0`', 'Unicode version: `16.0`')), /pins: CONTRACT Unicode version 16\.0 differs/);
});

test('a schema version that differs fails the schemas section', () => {
  fails(onCopy((d) => patch(d, 'CONTRACT.md', 'transcript (1.4.0)', 'transcript (1.5.0)')), /schemas: CONTRACT says transcript schema 1\.5\.0/);
});

test('a verb script that is gone, and a documented flag a script does not accept, fail the verbs section', () => {
  fails(onCopy((d) => rmSync(join(d, 'scripts', 'mutate.mjs'))), /verbs: CONTRACT lists 'cm mutate', but scripts\/mutate\.mjs does not exist/);
  fails(onCopy((d) => patch(d, 'CONTRACT.md', "`cm lint --bot <dir>` |", "`cm lint --bot <dir> --nope` |")), /verbs: CONTRACT documents --nope for 'cm lint'/);
});

test('CM-META-008: a raise row that lowers its rule, or a missing severity table, fails the severity section', () => {
  fails(onCopy((d) => {
    const p = join(d, 'references', 'severity.json');
    const t = JSON.parse(readFileSync(p, 'utf8'));
    t.raise.push({ rule: 'CM-LOCK-021', to: 'low' });
    writeFileSync(p, JSON.stringify(t, null, 2));
  }), /\[ERROR\] CM-META-008 — severity: references\/severity\.json \/raise\/6: lowers CM-LOCK-021 from its base critical to low/);
  fails(onCopy((d) => rmSync(join(d, 'references', 'severity.json'))), /CM-META-008 — severity: references\/severity\.json is missing/);
  assert.match(guard().stdout, /imports, measurement, severity\)/);
});
