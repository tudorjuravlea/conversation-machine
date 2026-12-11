// global-setup.ts — template mode only (never copied into an app). Writes `.fixture/<bot>/generated/` for the bots the
// template tests run against, with the engine's own derive and generate libraries, so the fixture cannot drift from
// what `cm generate` writes. Files are written in place and extras removed (a synced folder keeps conflict copies of
// a deleted-and-recreated folder: F-010, F-018).
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const here = import.meta.dirname;
const root = join(here, '..', '..', '..', '..');
export const FIXTURE_BOTS: Record<string, string> = {
  makerspace: join(root, 'examples', 'makerspace'),
  features: join(root, 'fixtures', 'bases', 'features'),
  // PLAN step 41: the en and es bot whose es is an external profile (meta.profiles_path), generated as cm generate does.
  'external-es': join(root, 'fixtures', 'profiles', 'external-es'),
  // PLAN step 62 (D-310): the features desk with two demo time presets and two dated facts (fixtures/bases/presets.build.mjs).
  presets: join(root, 'fixtures', 'bases', 'presets'),
};

export default async function setup() {
  const { parseStrict } = await import(join(root, 'scripts/lib/json.mjs'));
  const { sha256 } = await import(join(root, 'scripts/lib/canonical.mjs'));
  const { deriveFiles } = await import(join(root, 'scripts/lib/derive/index.mjs'));
  const { generatedFiles } = await import(join(root, 'scripts/lib/generate.mjs'));
  const { loadExternalProfiles } = await import(join(root, 'scripts/lib/profiles.mjs'));
  const { setExternalProfiles } = await import(join(root, 'scripts/lib/text.mjs'));
  for (const [name, dir] of Object.entries(FIXTURE_BOTS)) {
    const bytes = readFileSync(join(dir, 'conversation-lock.json'));
    const lock = parseStrict(bytes);
    const lockHash = sha256(bytes);
    const seedPath = join(dir, 'scenarios', 'seed', 'default.json');
    const seed = existsSync(seedPath) ? JSON.parse(readFileSync(seedPath, 'utf8')) : {};
    const ext = loadExternalProfiles(dir, lock);
    if (ext.setup) throw new Error(`${name}: ${ext.setup}`);
    setExternalProfiles(ext.loaded);
    let files: Map<string, Buffer>;
    try { files = generatedFiles({ lock, lockHash, derived: deriveFiles(lock, lockHash), profiles: ext.loaded, seed }); } finally { setExternalProfiles(new Map()); }
    files.set('generated/app-manifest.json', Buffer.from(JSON.stringify({ fixture: name, generator: { name: 'conversation-machine', version: '0.1.0' }, lockHash }, null, 2) + '\n'));
    const out = join(here, '..', '..', '.fixture', name);
    const keep = new Set(files.keys());
    const old: string[] = [];
    const list = (d: string, rel: string) => { if (!existsSync(d)) return; for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? list(join(d, n.name), `${rel}${n.name}/`) : old.push(`${rel}${n.name}`); };
    list(out, '');
    for (const p of old) if (!keep.has(p)) rmSync(join(out, p));
    for (const [p, b] of files) {
      mkdirSync(dirname(join(out, p)), { recursive: true });
      if (!existsSync(join(out, p)) || !readFileSync(join(out, p)).equals(b)) writeFileSync(join(out, p), b);
    }
  }
}
