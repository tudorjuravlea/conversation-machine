// external-guidance.test.mjs — PLAN step 24: an external text profile supplies the system prompt's guidance lines
// for its language (SPEC 11.3, 13.6), so a bot in a language the engine does not ship can be derived without an
// engine release. Tested on a made-up language "xx" with made-up words; the engine never names a real one.
//   - no `prompt` block: `cm derive` exits 2 with a plain message (never an internal error);
//   - with one: `cm derive` exits 0, every guidance line comes from the profile, and `cm derive --check` passes;
//   - a template without its placeholder, or a digit in a guidance line, makes the profile invalid (exit 2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILES = join(ROOT, 'scripts', 'lib', 'profiles');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });

const XX_PROMPT = {
  disclosure: 'Zork blip quux. Frob never wug a glorp.',
  in: 'Zork in', out: 'Zork out, plugh where', forbidden: 'Zork forbidden (plugh xyzzy)',
  answer: ['Zork answer first.', 'Zork facts_lookup always.', 'Zork one question last.', 'Zork never booked.', 'Zork never a link.'],
  states: 'zork in', fold: 'Zork {find} as "{replace}".', or: 'blip',
  emoji: { strip: 'Zork no emoji.', allow: 'Zork emoji ok.' },
  address: { informal: 'Zork informal.', formal: 'Zork formal.' },
  bannedPhrase: 'Zork never "{phrase}".', substitute: 'Zork "{use}", not "{wrong}".',
  handoff: 'Zork person: call {tools} on {kinds}.', none: '(zork)', factsLookup: 'Zork looks up glorp facts.',
};

// A minimal bot that speaks only "xx" through an external profile copied from en, with made-up cue words.
function rename(v) {
  if (Array.isArray(v)) { v.forEach(rename); return; }
  if (!v || typeof v !== 'object') return;
  if ('en' in v && !('xx' in v) && Object.keys(v).every((k) => /^[a-z]{2,3}$/.test(k))) { v.xx = v.en; delete v.en; }
  for (const k of Object.keys(v)) rename(v[k]);
  if (v.languages && v.defaultLanguage) { v.languages = v.languages.map((x) => (x === 'en' ? 'xx' : x)); v.defaultLanguage = 'xx'; }
}
function xxBot(prompt) {
  const dir = tempDir('cm-xx-');
  copyTree(MINIMAL, dir);
  rmSync(join(dir, 'conversation-lock.sha256'));
  const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  const p = parseStrict(readFileSync(join(PROFILES, 'en.json')));
  p.lang = 'xx';
  p.shapes = { email: 'engine:email', phone: 'engine:phone' };
  p.cueWords = ['zork', 'blip', 'quux', 'frob', 'wug', 'glorp', 'snark', 'plugh', 'xyzzy', 'fnord'];
  if (prompt) p.prompt = prompt;
  const corpus = parseStrict(readFileSync(join(PROFILES, 'en.corpus.json')));
  corpus.lang = 'xx';
  corpus.detection = Array.from({ length: 20 }, (_, k) => ({ text: `${p.cueWords[k % 10]} ${p.cueWords[(k + 3) % 10]}?`, lang: 'xx' }));
  rename(corpus.context);
  mkdirSync(join(dir, 'profiles'), { recursive: true });
  writeFileSync(join(dir, 'profiles', 'xx.json'), JSON.stringify(p, null, 2));
  writeFileSync(join(dir, 'profiles', 'xx.corpus.json'), JSON.stringify(corpus, null, 2));
  lock.meta.profiles_path = 'profiles';
  rename(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(lock, null, 2));
  const f = cm('freeze', '--bot', dir);
  assert.equal(f.status, 0, `the xx bot freezes\n${f.stdout}${f.stderr}`);
  return dir;
}

test('an external language with no prompt guidance: cm derive exits 2 with a plain message', () => {
  const dir = xxBot(null);
  const r = cm('derive', '--bot', dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /no prompt guidance for language xx/);
  assert.doesNotMatch(r.stderr, /internal error/);
});

test('an external profile with a prompt block: cm derive writes its guidance and G1 passes', () => {
  const dir = xxBot(XX_PROMPT);
  const r = cm('derive', '--bot', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const prompt = readFileSync(join(dir, 'derived', 'system-prompt.xx.md'), 'utf8');
  for (const line of [XX_PROMPT.disclosure, ...XX_PROMPT.answer, XX_PROMPT.emoji.strip, XX_PROMPT.address.informal]) assert.ok(prompt.includes(line), line);
  assert.match(prompt, /Zork "[^"]+"( blip "[^"]+")* as "[^"]+"\./, 'the fold template is filled, with the profile\'s own "or"');
  assert.match(prompt, /Zork person: call .+ on .+\./);
  assert.doesNotMatch(prompt, /\{(find|replace|phrase|use|wrong|tools|kinds)\}/, 'no placeholder is left');
  assert.doesNotMatch(prompt, /Answer the question first|Do not use emoji/, 'no English guidance leaks into xx');
  const copy = parseStrict(readFileSync(join(dir, 'derived', 'copy.xx.json')));
  assert.equal(copy.engine.disclosure, XX_PROMPT.disclosure);
  assert.equal(copy.tools.facts_lookup, XX_PROMPT.factsLookup, 'facts_lookup is described in xx too');
  const g1 = cm('derive', '--bot', dir, '--check');
  assert.equal(g1.status, 0, g1.stdout + g1.stderr);
});

test('a prompt template without its placeholder makes the profile invalid (exit 2)', () => {
  const dir = tempDir('cm-xx-pc-');
  const p = parseStrict(readFileSync(join(PROFILES, 'en.json')));
  p.prompt = { ...XX_PROMPT, fold: 'Zork {find} as zork.' };
  writeFileSync(join(dir, 'en.json'), JSON.stringify(p));
  writeFileSync(join(dir, 'en.corpus.json'), readFileSync(join(PROFILES, 'en.corpus.json')));
  const r = cm('profile-check', '--profile', join(dir, 'en.json'));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /prompt\.fold.*\{replace\}/);
});

test('a digit in a prompt guidance line makes the profile invalid (exit 2, CM-GROUND-002 holds by construction)', () => {
  const dir = tempDir('cm-xx-pc-');
  const p = parseStrict(readFileSync(join(PROFILES, 'en.json')));
  p.prompt = { ...XX_PROMPT, answer: ['Zork answer in 2 lines.'] };
  writeFileSync(join(dir, 'en.json'), JSON.stringify(p));
  writeFileSync(join(dir, 'en.corpus.json'), readFileSync(join(PROFILES, 'en.corpus.json')));
  const r = cm('profile-check', '--profile', join(dir, 'en.json'));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /prompt\.answer.*digit/);
});
