// tmp.mjs — temp folders for tests and scripts that always go away (docs/FAILURES.md F-025).
// Every temp folder made here is removed when the process exits, whether the tests pass, fail or throw; `withTempDir`
// removes its folder as soon as the callback settles. Copies never include node_modules or .next (link them instead).
// fixtures/lib/tmp-guard.test.mjs fails if a file under fixtures/ calls mkdtempSync without this module.
import { mkdtempSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const made = new Set();
let hooked = false;

function removeAll() {
  for (const d of made) rmSync(d, { recursive: true, force: true });
  made.clear();
}

/** A new temp folder named `<prefix>XXXXXX`, removed at process exit at the latest. */
export function tempDir(prefix = 'cm-') {
  if (!hooked) { process.once('exit', removeAll); hooked = true; }
  const d = mkdtempSync(join(tmpdir(), prefix));
  made.add(d);
  return d;
}

/** Remove a folder made by tempDir now. */
export function removeTempDir(d) {
  rmSync(d, { recursive: true, force: true });
  made.delete(d);
}

/** Run `fn(dir)` with a fresh temp folder and remove it afterwards, sync or async. */
export function withTempDir(prefix, fn) {
  const d = tempDir(prefix);
  let r;
  try { r = fn(d); } catch (e) { removeTempDir(d); throw e; }
  if (r && typeof r.then === 'function') return r.finally(() => removeTempDir(d));
  removeTempDir(d);
  return r;
}

const HEAVY = /[/\\](node_modules|\.next)([/\\]|$)/;

/** cpSync without node_modules and .next anywhere below `src`; `exclude` is an extra RegExp on the relative path. */
export function copyTree(src, dest, { exclude } = {}) {
  cpSync(src, dest, { recursive: true, filter: (p) => { const rel = p.slice(src.length); return !HEAVY.test(rel) && !(exclude && exclude.test(rel)); } });
  return dest;
}

/** A temp copy of `src` (no node_modules, no .next). */
export function tempCopy(src, prefix = 'cm-', opts) {
  return copyTree(src, tempDir(prefix), opts);
}

/**
 * A temp copy of a bot folder without its generated app/ and its .report/ (CI-001, D-049). Whether a checkout holds a
 * generated app/ depends on what ran before (a fresh clone or CI has none; a developer's tree usually has one, possibly
 * stale), so a test that judges a copy must never inherit it: with no app/, G1 records CM-DERIVE-004 as a SKIP.
 */
export function botTreeCopy(src, prefix = 'cm-bot-') {
  return copyTree(src, tempDir(prefix), { exclude: /^[/\\](app|\.report)([/\\]|$)/ });
}
