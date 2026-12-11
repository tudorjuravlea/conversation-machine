// r3fold.test.mjs — PLAN step 13a "Test first" (SPEC 1.3.0): external profiles and `cm profile-check`, language
// detection, the span-bound figure trace (the R3 digest case), span resolution, facts_lookup visibility and phase
// cases, `cm freeze --draft`, and schema back-compatibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync, mkdirSync, symlinkSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { detectLanguage } from '../../scripts/lib/text.mjs';
import { factsLookup } from '../../scripts/lib/facts.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';
import { runG0 as runG0Raw } from '../../scripts/lib/g0.mjs';
import { tempDir, copyTree } from './tmp.mjs';
import { withExternalEs, ES_BOT } from './external-es.mjs';
import { withoutVersionSkips } from './skips.mjs';
const runG0 = (...a) => withoutVersionSkips(runG0Raw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROFILES = join(ROOT, 'scripts', 'lib', 'profiles');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const tmp = (p) => tempDir(p);

function writeLock(dir, lock) {
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
  rmSync(join(dir, '.lock-history'), { recursive: true, force: true }); // a planted lock is not a freeze: no freeze record (CM-LOCK-003, freeze-record.test.mjs)
}
function bot(base, patch = () => {}, { draft = false } = {}) {
  const dir = tmp('cm-13a-');
  copyTree(base, dir);
  const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  patch(lock, dir);
  // A draft for `cm freeze` keeps the previous hash file, so freeze finds the previous frozen lock in .lock-history/.
  if (draft) writeFileSync(join(dir, 'conversation-lock.json'), canonicalBytes(lock));
  else writeLock(dir, lock);
  return dir;
}
const g0 = (dir) => runG0({ dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') });
const errs = (r) => r.findings.filter((f) => f.level === 'ERROR').map((f) => `${f.rule} ${f.pointer}`);

// --- cm profile-check -------------------------------------------------------------------------------------------

// en is the only built-in (PLAN step 41); es is the external profile of fixtures/profiles/external-es.
for (const path of [join(PROFILES, 'en.json'), join(ES_BOT, 'profiles', 'es.json')]) {
  test(`cm profile-check passes on ${path.slice(ROOT.length + 1)}`, () => {
    const r = cm('profile-check', '--profile', path);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });
}

test('cm profile-check exits 1 when one corpus case is broken', () => {
  const dir = tmp('cm-pc-');
  cpSync(join(PROFILES, 'en.json'), join(dir, 'en.json'));
  const corpus = parseStrict(readFileSync(join(PROFILES, 'en.corpus.json')));
  corpus.figures[0].figures = ['money:99.99 EUR'];
  writeFileSync(join(dir, 'en.corpus.json'), JSON.stringify(corpus, null, 2));
  const r = cm('profile-check', '--profile', join(dir, 'en.json'));
  assert.equal(r.status, 1, r.stdout + r.stderr);
});

test('cm profile-check exits 2 on an invalid profile', () => {
  const dir = tmp('cm-pc-');
  const p = parseStrict(readFileSync(join(PROFILES, 'en.json')));
  delete p.cueWords;
  writeFileSync(join(dir, 'en.json'), JSON.stringify(p));
  cpSync(join(PROFILES, 'en.corpus.json'), join(dir, 'en.corpus.json'));
  assert.equal(cm('profile-check', '--profile', join(dir, 'en.json')).status, 2);
});

// --- external profiles (CM-LOCK-024, CM-LOCK-003) -----------------------------------------------------------------

// A minimal bot that speaks "xx" through an external profile copied from en (lang renamed).
function externalBot(mutateProfile = () => {}, { name = 'xx', path = 'profiles', patchLock = () => {} } = {}) {
  return bot(MINIMAL, (lock, dir) => {
    const p = parseStrict(readFileSync(join(PROFILES, 'en.json')));
    p.lang = name;
    p.shapes = { email: 'engine:email', phone: 'engine:phone' };
    mutateProfile(p);
    const corpus = parseStrict(readFileSync(join(PROFILES, 'en.corpus.json')));
    corpus.lang = name;
    // A made-up language: its own cue words, and a detection set that uses only them.
    if (name !== 'en') {
      p.cueWords = ['zork', 'blip', 'quux', 'frob', 'wug', 'glorp', 'snark', 'plugh', 'xyzzy', 'fnord'];
      corpus.detection = Array.from({ length: 20 }, (_, k) => ({ text: `${p.cueWords[k % 10]} ${p.cueWords[(k + 3) % 10]}?`, lang: name }));
    }
    if (name !== 'en') renameLanguage(corpus.context, 'en', name);
    mkdirSync(join(dir, 'profiles'), { recursive: true });
    writeFileSync(join(dir, 'profiles', `${name}.json`), JSON.stringify(p, null, 2));
    writeFileSync(join(dir, 'profiles', `${name}.corpus.json`), JSON.stringify(corpus, null, 2));
    lock.meta.profiles_path = path;
    if (name !== 'en') renameLanguage(lock, 'en', name);
    patchLock(lock, dir);
  });
}
// Every LangText, LangList and per-language map keyed "en" becomes keyed `to`, so the bot speaks only `to`.
function renameLanguage(v, from, to) {
  if (Array.isArray(v)) { v.forEach((x) => renameLanguage(x, from, to)); return; }
  if (!v || typeof v !== 'object') return;
  if (from in v && !(to in v) && Object.keys(v).every((k) => /^[a-z]{2,3}$/.test(k))) { v[to] = v[from]; delete v[from]; }
  for (const k of Object.keys(v)) renameLanguage(v[k], from, to);
  if (v.languages && v.defaultLanguage) { v.languages = v.languages.map((x) => (x === from ? to : x)); v.defaultLanguage = v.defaultLanguage === from ? to : v.defaultLanguage; }
}

test('an external profile with a regex shape exits 2 (CM-LOCK-024)', () => {
  const dir = externalBot((p) => { p.shapes.email = '[a-z]+@[a-z.]+'; });
  const r = cm('freeze', '--bot', dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /CM-LOCK-024|regular expression/);
});

test('an external profile named en exits 2 (it may not shadow a built-in)', () => {
  const dir = externalBot(() => {}, { name: 'en' });
  assert.equal(cm('freeze', '--bot', dir).status, 2);
});

test('a profiles_path outside the bot folder exits 2', () => {
  const outside = tmp('cm-outside-');
  const dir = externalBot(() => {}, { path: 'linked' });
  cpSync(join(dir, 'profiles'), join(outside, 'p'), { recursive: true });
  symlinkSync(join(outside, 'p'), join(dir, 'linked'));
  assert.equal(cm('freeze', '--bot', dir).status, 2);
});

test('a profile whose hash differs from meta.profiles exits 2 (CM-LOCK-003)', () => {
  const dir = externalBot();
  rmSync(join(dir, 'conversation-lock.sha256'));
  const f = cm('freeze', '--bot', dir);
  assert.equal(f.status, 0, `the clean external bot freezes as a first freeze\n${f.stdout}${f.stderr}`);
  assert.equal(parseStrict(readFileSync(join(dir, 'conversation-lock.json'))).meta.profiles[0].lang, 'xx');
  const p = join(dir, 'profiles', 'xx.json');
  writeFileSync(p, readFileSync(p, 'utf8').replace('"questionOpen": []', '"questionOpen": [ ]'));
  const r = cm('lint', '--bot', dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /CM-LOCK-003/);
});

// --- detectLanguage (SPEC 13.5) -----------------------------------------------------------------------------------

const LOCK2 = { meta: { languages: ['en', 'es'], defaultLanguage: 'en' }, terms: [] };
// es through the external profile, registered as G0 registers it (PLAN step 41).
test('detectLanguage keeps the language in force when there is no evidence', () => withExternalEs(() => {
  for (const s of ['ok', 'desk@example.org', '', '12:00', 'ok!!']) assert.equal(detectLanguage(s, 'es', LOCK2), 'es', JSON.stringify(s));
}));
test('detectLanguage follows a strict cue lead', () => withExternalEs(() => {
  assert.equal(detectLanguage('¿Cuándo abre el taller los sábados?', 'en', LOCK2), 'es');
  assert.equal(detectLanguage('When does the workshop open on Saturdays?', 'es', LOCK2), 'en');
  assert.equal(detectLanguage('hola hello', 'es', LOCK2), 'es');
}));
test('detectLanguage keeps the language in force for a language with no profile', () => {
  assert.equal(detectLanguage('¿Cuándo abre el taller los sábados?', 'en', LOCK2), 'en');
});

// --- the R3 case: figures trace only inside cited spans (CM-LOCK-018), spans resolve (CM-LOCK-025) -----------------

function digestBot(span, statement = 'Each group has 17 people.') {
  return bot(MINIMAL, (lock, dir) => {
    const lines = Array.from({ length: 45 }, (_, k) => `Note ${k + 1} of the digest.`);
    lines[0] = '# Digest';
    lines[39] = 'Groups have 17 people.';
    lines[41] = 'Groups meet weekly.';
    lines[43] = 'Groups meet weekly.';
    writeFileSync(join(dir, 'sources', 'website', 'digest.md'), lines.join('\n\n') + '\n');
    const s = parseStrict(readFileSync(join(dir, 'sources', 'SOURCES.json')));
    const bytes = readFileSync(join(dir, 'sources', 'website', 'digest.md'));
    s.sources.push({ id: 'src.digest', kind: 'kb', locator: 'website/digest.md', sha256: sha256(bytes), captured_at: '2026-12-01T00:00:00Z' });
    writeFileSync(join(dir, 'sources', 'SOURCES.json'), JSON.stringify(s, null, 2));
    lock.sources.push({ id: 'src.digest', kind: 'kb', locator: 'website/digest.md', sha256: sha256(bytes), captured_at: '2026-12-01T00:00:00Z', rung: 3, visibility: 'internal' });
    lock.facts.push({ id: 'fact.group', topic: 'hours', status: 'known', statement: { en: statement },
      provenance: { source_ids: ['src.digest'], spans: [span], decided: '2026-12-01', class: 'restated' } });
  });
}
// The digest's paragraph 40 is "Groups have 17 people." (1.4.0: spans name paragraphs; SPEC 6.3).
test('R3: a figure outside the cited span fails CM-LOCK-018', () => {
  const r = g0(digestBot({ source_id: 'src.digest', paragraph: 1 }));
  assert.deepEqual(errs(r).map((x) => x.split(' ')[0]), ['CM-LOCK-018'], errs(r).join('\n'));
});
test('R3: the same figure with a span naming its paragraph passes', () => {
  const r = g0(digestBot({ source_id: 'src.digest', paragraph: 40 }));
  assert.deepEqual(errs(r), []);
});
test('a deprecated lines span fails CM-LOCK-025 (1.4.0 migration)', () => {
  const r = g0(digestBot({ source_id: 'src.digest', lines: [77, 80] }));
  assert.deepEqual(errs(r).map((x) => x.split(' ')[0]), ['CM-LOCK-025'], errs(r).join('\n'));
});
test('a quote that occurs twice fails CM-LOCK-025', () => {
  const r = g0(digestBot({ source_id: 'src.digest', quote: 'Groups meet weekly.' }, 'Groups meet weekly.'));
  assert.deepEqual(errs(r).map((x) => x.split(' ')[0]), ['CM-LOCK-025'], errs(r).join('\n'));
});

// --- facts_lookup: visibility, phase cases, tags (SPEC 11.2) ------------------------------------------------------

const FL = {
  approved_content: [],
  facts: [
    { id: 'f.pub', topic: 't', status: 'known', statement: { en: 'Public.' } },
    { id: 'f.int', topic: 't', status: 'known', visibility: 'internal', statement: { en: 'Internal.' } },
    { id: 'f.open', topic: 't', status: 'known', when: { switch: 'phase', equals: 'open' }, variant_group: 'g', tags: ['a'], statement: { en: 'Open.' } },
    { id: 'f.closed', topic: 't', status: 'known', when: { switch: 'phase', equals: 'closed' }, variant_group: 'g', statement: { en: 'Closed.' } },
  ],
};
test('facts_lookup leaves out internal facts and facts whose `when` does not hold', () => {
  const ids = (switches, tag) => factsLookup(FL, { topic: 't', tag }, 'en', '2026-12-01', switches).facts.map((f) => f.id);
  assert.deepEqual(ids({ phase: 'open' }), ['f.pub', 'f.open']);
  assert.deepEqual(ids({ phase: 'closed' }), ['f.pub', 'f.closed']);
  assert.deepEqual(ids({ phase: 'open' }, 'a'), ['f.open']);
});

test('G2 recomputes facts_lookup with session.switches (CM-TRACE-004)', async () => {
  const { judgeTranscript: raw } = await import('../../scripts/lib/g2.mjs');
  const judgeTranscript = (...a) => withoutVersionSkips(raw(...a));
  const B = join(ROOT, 'fixtures', 'bases', 'features');
  const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
  const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const t = parseStrict(readFileSync(join(B, 'transcripts', 'ft-enrol-en.json')));
  const clean = judgeTranscript({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings;
  assert.deepEqual(clean.map((f) => f.rule), []);
  const sw = lock.switches.find((s) => s.type === 'enum');
  t.session.switches[sw.id] = sw.values.find((v) => v !== t.session.switches[sw.id]);
  const got = judgeTranscript({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) }).findings.map((f) => f.rule);
  assert.ok(got.includes('CM-TRACE-004'), got.join(' '));
});

// --- freeze --draft and CM-LOCK-023 ------------------------------------------------------------------------------

test('freeze with no interview exits 2 without --draft and writes nothing', () => {
  const dir = bot(join(ROOT, 'examples', 'makerspace'), (l) => { l.interviews = []; }, { draft: true });
  const before = readFileSync(join(dir, 'conversation-lock.json'));
  const r = cm('freeze', '--bot', dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /no owner interview/);
  assert.ok(readFileSync(join(dir, 'conversation-lock.json')).equals(before));
});

test('freeze --draft with no interview exits 0 or 1 (never 2) and writes status draft', () => {
  const dir = bot(join(ROOT, 'examples', 'makerspace'), (l) => { l.interviews = []; }, { draft: true });
  const r = cm('freeze', '--bot', dir, '--draft');
  assert.notEqual(r.status, 2, r.stdout + r.stderr);
  assert.equal(parseStrict(readFileSync(join(dir, 'conversation-lock.json'))).meta.status, 'draft');
  assert.ok(!r.stdout.includes('CM-LOCK-023'));
});

test('a hand-edited frozen lock with no interview fails CM-LOCK-023', () => {
  const dir = bot(MINIMAL, (l) => { l.interviews = []; for (const [, p] of walk(l)) { delete p.interview_ids; if (!p.source_ids?.length) p.class = 'default'; } });
  assert.ok(errs(g0(dir)).some((x) => x.startsWith('CM-LOCK-023')), errs(g0(dir)).join('\n'));
});
function walk(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => walk(x, out));
  else if (v && typeof v === 'object') { if (v.provenance) out.push([v, v.provenance]); for (const k of Object.keys(v)) if (k !== 'provenance') walk(v[k], out); }
  return out;
}

// --- back-compatibility ------------------------------------------------------------------------------------------

test('a 1.0.0 lock (the minimal fixture) still validates against schema 1.1.0', () => {
  const lock = parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  assert.equal(lock.meta.schemaVersion, '1.0.0');
  assert.deepEqual(validateLock(lock), []);
});

// --- change classes of the 1.3.0 fields (SPEC 6.2) ---------------------------------------------------------------

test('change class: added spans or tags are patch; visibility and when changes are major; a new fact with when is minor', async () => {
  const { changeClass } = await import('../../scripts/lib/change-class.mjs');
  const base = () => parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  const a = base(); delete a.facts[0].provenance.spans;
  assert.equal(changeClass(a, base()).class, 'patch');
  const t = base(); t.facts[0].tags = ['x'];
  assert.equal(changeClass(base(), t).class, 'patch');
  const v = base(); v.facts[0].visibility = 'internal';
  assert.equal(changeClass(base(), v).class, 'major');
  const w = base(); w.facts.push({ ...structuredClone(w.facts[0]), id: 'fact.new', when: { switch: 's', equals: true }, variant_group: 'g' });
  assert.equal(changeClass(base(), w).class, 'minor');
});

test('change class (1.4.0): a span migrated from lines to paragraph on the same source is patch; to another source it is major', async () => {
  const { changeClass } = await import('../../scripts/lib/change-class.mjs');
  const base = () => parseStrict(readFileSync(join(MINIMAL, 'conversation-lock.json')));
  const old = base(); old.facts[0].provenance.spans = [{ source_id: 'src.site.faq', lines: [5, 5] }];
  const neu = base(); neu.facts[0].provenance.spans = [{ source_id: 'src.site.faq', paragraph: 3 }];
  assert.deepEqual(changeClass(old, neu), { class: 'patch', changed: ['fact.hours'] });
  const other = base(); other.facts[0].provenance.spans = [{ source_id: 'src.other', paragraph: 3 }];
  assert.equal(changeClass(old, other).class, 'major');
});
