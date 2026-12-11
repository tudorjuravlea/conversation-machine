// regen-golden.mjs — rewrites fixtures/capture/html/*.md from the converter. Run only after reading the diff of every
// changed golden: the goldens are the converter's contract (D-075). node fixtures/capture/web/regen-golden.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlToMarkdown } from '../../../scripts/lib/html.mjs';

export const GOLDEN_BASE = 'https://site.example.org/docs/page';
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'html');
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.html')).sort()) {
    writeFileSync(join(DIR, f.replace(/\.html$/, '.md')), htmlToMarkdown(readFileSync(join(DIR, f)), { base: GOLDEN_BASE }));
  }
}
