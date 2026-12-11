// The template imports the engine modules rather than reimplementing them (PLAN step 14, SPEC 11.1 "one
// implementation"): no template source is named after an engine module, and the rule layer imports `@engine/...`.
import { it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const ENGINE = ['json', 'text', 'figures', 'recognise', 'slots', 'transition', 'policy', 'facts', 'canonical', 'claims', 'textrules', 'links', 'licence', 'guard', 'fold', 'profiles', 'cards', 'brief', 'replay', 'shapes', 'component-schema'];
const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : [p]; });

it('no template file reimplements an engine module, and the rule layer imports the engine', () => {
  const src = ['lib', 'agent', 'components', 'app'].flatMap((d) => files(join(root, d))).filter((f) => /\.(ts|tsx|mjs|js)$/.test(f));
  const clash = src.filter((f) => ENGINE.includes(basename(f).replace(/\.(ts|tsx|mjs|js)$/, '')));
  expect(clash).toEqual([]);
  const imports = src.map((f) => readFileSync(f, 'utf8')).join('\n');
  // 1.4.0 (PLAN step 34): the show tool's checks are the engine's textrules.mjs (claims through it); cards, brief and
  // replay compute the card props, the hand-off brief and the session it reads.
  for (const m of ['transition', 'policy', 'guard', 'licence', 'text', 'facts', 'textrules', 'slots', 'recognise', 'cards', 'brief', 'replay']) expect(imports, m).toContain(`'@engine/${m}.mjs'`);
});
