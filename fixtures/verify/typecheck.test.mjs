// typecheck.test.mjs — F-131: the generated app must pass the TypeScript check that `next build` runs.
//
// Proves: `tsc --noEmit` exits 0 on examples/makerspace/app. The template's vitest suite transpiles without checking
// types, so a type error in runtime/template or in the JSDoc of an engine module the template imports passed every
// gate and failed only at the deploy's `next build` (F-131).
// Needs examples/makerspace/app generated and installed (`cm generate`, then `npm ci` in app/), like verify.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = join(ROOT, 'examples', 'makerspace', 'app');
const TSC = join(APP, 'node_modules', '.bin', 'tsc');

test('the generated makerspace app type-checks (tsc --noEmit), as next build does', { skip: !existsSync(TSC) && 'examples/makerspace/app is not installed' }, () => {
  const r = spawnSync(TSC, ['--noEmit', '-p', '.'], { cwd: APP, encoding: 'utf8' });
  assert.equal(r.status, 0, `tsc found type errors:\n${r.stdout}${r.stderr}`);
});
