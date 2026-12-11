// manifest.mjs — `MANIFEST.json` (SPEC 11.1): { generator: { name, version }, lockHash, files: [{ path, sha256 }] },
// files sorted by path, the manifest itself left out.
import { readFileSync } from 'node:fs';
import { canonicalBytes, sha256 } from '../canonical.mjs';

const PKG = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
export const GENERATOR = Object.freeze({ name: PKG.name, version: PKG.version });

export function manifestBytes(files, lockHash) {
  const list = [...files.keys()].filter((p) => p !== 'MANIFEST.json').sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map((path) => ({ path, sha256: sha256(files.get(path)) }));
  return canonicalBytes({ generator: GENERATOR, lockHash, files: list });
}
