// bot-copy.mjs — a temp copy of a bot folder without app/ and .report/, for tests that generate an app.
import { cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function botCopy(src = join(ROOT, 'examples', 'makerspace')) {
  const dir = tempDir('cm-gen-');
  cpSync(src, dir, { recursive: true, filter: (p) => !/[/\\](app|\.report)([/\\]|$)/.test(p.slice(src.length)) });
  return dir;
}
