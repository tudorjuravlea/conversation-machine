// external-es.mjs — the external es profile of fixtures/profiles/external-es (PLAN step 41, D-091), for tests that
// used the removed built-in es. The engine ships only en; a test that needs a second language loads this bot's
// profile exactly as G0 does (loadExternalProfiles, then setExternalProfiles), or reads the profile object directly.
//
// ES_BOT                      the bot folder (en and es, meta.profiles_path "profiles")
// esProfile()                 the validated profile object, shapes resolved to the engine's patterns
// esCorpus()                  its corpus
// withExternalEs(fn, lock?)   registers the bot's external profiles for the call, then clears them
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { setExternalProfiles } from '../../scripts/lib/text.mjs';
import { loadExternalProfiles, resolveShapes } from '../../scripts/lib/profiles.mjs';

export const ES_BOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'profiles', 'external-es');
const PROFILE = join(ES_BOT, 'profiles', 'es.json');

export const esProfile = () => resolveShapes(parseStrict(readFileSync(PROFILE)));
export const esCorpus = () => parseStrict(readFileSync(join(ES_BOT, 'profiles', 'es.corpus.json')));
export const esLock = () => parseStrict(readFileSync(join(ES_BOT, 'conversation-lock.json')));

export function withExternalEs(fn, lock = esLock()) {
  const r = loadExternalProfiles(ES_BOT, lock);
  if (r.setup) throw new Error(r.setup);
  setExternalProfiles(r.loaded);
  try { return fn(); } finally { setExternalProfiles(new Map()); }
}
