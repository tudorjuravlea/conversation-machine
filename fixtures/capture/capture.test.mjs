// capture.test.mjs — PLAN step 22: `cm new-bot`, `cm init`, `cm capture` (SPEC 7.1 to 7.4, 20, 21).
//
// Proves: new-bot scaffolds the SPEC 21 tree, renders SKILL.md and calls init, and refuses an existing folder; init
// refuses to overwrite; a fresh bot has no frozen lock, so lint, derive and generate exit 2 ("no lock, no
// generation") and freeze --draft names what is missing; capture snapshots local .md and .txt byte for byte with
// sha256, writes SOURCES.json, candidates.json (figures from the same extractor G0 runs), gaps.json, INTERVIEW.md
// and a lock skeleton, never the lock; two captures give identical files; an instruction-shaped sentence is
// flagged suspect; a local HTML file, a PDF and an http URL without --allow-http exit 2, and an exit 2 writes nothing; a source that disappears
// keeps its row with missing_since; the interview bank in references/interview.md equals SPEC 7.4.
// Every run works in a temp folder and never writes to the repository.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { extractCandidates } from '../../scripts/lib/extract.mjs';
import { extractFigures } from '../../scripts/lib/figures.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { tempDir } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const SITE = join(ROOT, 'fixtures', 'capture', 'sources', 'site');
const HTML = join(ROOT, 'fixtures', 'capture', 'html-site');
const MK_SITE = join(ROOT, 'examples', 'makerspace', 'sources', 'website');
const cm = (...args) => spawnSync(process.execPath, [CM, ...args], { encoding: 'utf8', cwd: ROOT });
const tmp = () => tempDir('cm-capture-');
const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const json = (dir, rel) => parseStrict(readFileSync(join(dir, rel)));

function newBot(id = 'demo') {
  const dir = join(tmp(), id);
  const r = cm('new-bot', id, '--dir', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return dir;
}

test('new-bot scaffolds the SPEC 21 tree, renders SKILL.md, calls init, and refuses an existing folder', () => {
  const dir = newBot('repair-desk');
  for (const f of ['SKILL.md', 'AXIOMS.md', 'DECISIONS.md', 'LESSONS.md', 'REGENERATE.md', 'CHANGELOG.md',
    'transcripts/APPROVALS.md', 'evals/evals.json', 'conversation-lock.json', 'capture/interview.json', 'sources/SOURCES.json']) {
    assert.ok(existsSync(join(dir, f)), `missing ${f}`);
  }
  assert.ok(existsSync(join(dir, 'scenarios')));
  for (const f of ['SKILL.md', 'AXIOMS.md', 'REGENERATE.md', 'transcripts/APPROVALS.md']) {
    assert.doesNotMatch(read(dir, f), /\{\{[A-Z_]+\}\}/, `${f} keeps a placeholder`);
  }
  assert.match(read(dir, 'SKILL.md'), /^---\nname: repair-desk\n/);
  assert.match(read(dir, 'SKILL.md'), /<spec_adherence>/);
  assert.match(read(dir, 'SKILL.md'), /no lock, no generation/i);
  const evals = json(dir, 'evals/evals.json');
  assert.ok(evals.some((e) => e.id === 'should-not-trigger'));
  for (const t of ['disclosure', 'price', 'emoji', 'booked']) assert.ok(evals.some((e) => e.prompt.toLowerCase().includes(t)), `no temptation eval about ${t}`);
  const lock = json(dir, 'conversation-lock.json');
  assert.equal(lock.meta.id, 'repair-desk');
  assert.equal(lock.meta.status, 'draft');
  assert.deepEqual(lock.sources, []);
  const iv = json(dir, 'capture/interview.json');
  assert.equal(iv.answers.length, 26);
  assert.ok(iv.answers.every((a) => a.answer === '' && a.summary === ''));
  assert.deepEqual(json(dir, 'sources/SOURCES.json'), { sources: [] });
  const again = cm('new-bot', 'repair-desk', '--dir', dir);
  assert.equal(again.status, 2);
  assert.match(again.stderr, /exists/);
  const empty = tmp();
  assert.equal(cm('new-bot', 'x', '--dir', empty).status, 2, 'an existing empty folder is refused too');
  assert.equal(cm('new-bot', 'Bad Id', '--dir', join(tmp(), 'b')).status, 2);
  assert.equal(cm('new-bot', '--dir', join(tmp(), 'c')).status, 2);
});

test('init refuses to overwrite a lock, an interview or a sources folder', () => {
  const dir = newBot();
  const r = cm('init', '--bot', dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /refus|exists/);
  const fresh = tmp();
  const ok = cm('init', '--bot', fresh, '--id', 'fresh-bot');
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(json(fresh, 'conversation-lock.json').meta.id, 'fresh-bot');
});

test('no lock, no generation: a fresh bot fails G0 for the right reasons until it is filled and frozen', () => {
  const dir = newBot();
  const lint = cm('lint', '--bot', dir);
  assert.equal(lint.status, 2, lint.stdout + lint.stderr);
  assert.match(lint.stderr + lint.stdout, /sha256|hash|frozen/i);
  assert.equal(cm('derive', '--bot', dir).status, 2);
  assert.equal(cm('generate', '--bot', dir).status, 2);
  assert.ok(!existsSync(join(dir, 'derived')) || readdirSync(join(dir, 'derived')).length === 0, 'derive wrote files without a frozen lock');
  assert.ok(!existsSync(join(dir, 'app')), 'generate wrote app/ without a frozen lock');
  // A freeze without an interview is refused before anything is written; --draft names what is missing.
  const frozen = cm('freeze', '--bot', dir);
  assert.equal(frozen.status, 2);
  assert.match(frozen.stderr, /no owner interview/);
  const draft = cm('freeze', '--bot', dir, '--draft', '--json');
  assert.equal(draft.status, 1, draft.stdout + draft.stderr);
  const pointers = draft.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding').map((f) => f.pointer);
  assert.ok(pointers.includes('/sources'), pointers.join(' '));
  assert.ok(!existsSync(join(dir, 'conversation-lock.sha256')), 'an invalid draft must not be written');
});

test('capture snapshots local .md and .txt with hashes and never writes the lock', () => {
  const dir = newBot();
  const site = join(tmp(), 'site');
  cpSync(SITE, site, { recursive: true });
  writeFileSync(join(site, '.hidden'), 'operating-system metadata\n');
  mkdirSync(join(site, '.git'));
  writeFileSync(join(site, '.git', 'HEAD'), 'ref\n');
  const before = readFileSync(join(dir, 'conversation-lock.json'));
  const r = cm('capture', '--bot', dir, '--from', `website:${site}`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /PREFLIGHT/);
  assert.match(r.stdout, /3 file\(s\)/);
  assert.deepEqual(readFileSync(join(dir, 'conversation-lock.json')), before, 'capture wrote the lock');
  const rows = json(dir, 'sources/SOURCES.json').sources;
  assert.deepEqual(rows.map((s) => s.locator), ['website/contact.txt', 'website/help/faq.md', 'website/home.md']);
  for (const s of rows) {
    assert.match(s.id, /^[a-z][a-z0-9_.-]{0,63}$/);
    assert.equal(s.kind, 'website');
    const src = readFileSync(join(SITE, s.locator.replace(/^website\//, '')));
    assert.deepEqual(readFileSync(join(dir, 'sources', s.locator)), src, 'snapshot is not byte for byte');
    assert.equal(s.sha256, sha256(src));
    assert.equal(s.bytes, src.length);
    assert.match(s.captured_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  }
  assert.ok(!existsSync(join(dir, 'sources', 'website', '.hidden')) && !existsSync(join(dir, 'sources', 'website', '.git')), 'dotfiles are not captured');
  for (const f of ['capture/candidates.json', 'capture/gaps.json', 'capture/INTERVIEW.md', 'capture/lock-skeleton.json']) assert.ok(existsSync(join(dir, f)), f);
  const interview = read(dir, 'capture/INTERVIEW.md');
  assert.match(interview, /q01/);
  assert.match(interview, /q26/);
  assert.match(interview, /0\/26 answered/);
});

test('two captures give identical SOURCES.json, candidates.json, gaps.json, INTERVIEW.md and skeleton', () => {
  const dir = newBot();
  const files = ['sources/SOURCES.json', 'capture/candidates.json', 'capture/gaps.json', 'capture/INTERVIEW.md', 'capture/lock-skeleton.json'];
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${MK_SITE}`).status, 0);
  const first = files.map((f) => read(dir, f));
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${MK_SITE}`).status, 0);
  assert.deepEqual(files.map((f) => read(dir, f)), first);
});

test('candidates carry the figures G0\'s extractor finds (same module), and pointers and lines from the same parser', () => {
  const dir = newBot();
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${MK_SITE}`).status, 0);
  const lock = json(dir, 'conversation-lock.json');
  const { candidates } = json(dir, 'capture/candidates.json');
  const rows = json(dir, 'sources/SOURCES.json').sources;
  let n = 0;
  let withFigures = 0;
  for (const s of rows) {
    const extracted = extractCandidates(read(join(dir, 'sources'), s.locator));
    const mine = candidates.filter((c) => c.source_id === s.id);
    assert.equal(mine.length, extracted.length, s.id);
    extracted.forEach((e, i) => {
      const c = mine[i];
      assert.equal(c.pointer, e.pointer);
      assert.equal(c.text, e.text);
      assert.deepEqual(c.lines, [e.line, e.endLine]);
      assert.ok(Number.isInteger(c.paragraph) && c.paragraph >= 1, 'a candidate carries its paragraph (SPEC 7.3, 1.4.0)');
      const want = new Set();
      for (const lang of lock.meta.languages) for (const f of extractFigures(e.text, { profile: loadProfile(lang), terms: [], allow: { links: [], addresses: [] } }).figures) want.add(`${f.kind}|${f.canonical}`);
      assert.deepEqual(c.figures.map((f) => `${f.kind}|${f.canonical}`).sort(), [...want].sort(), c.candidate_id);
      if (want.size) withFigures++;
      n++;
    });
  }
  assert.ok(n > 10 && withFigures > 3, `${n} candidates, ${withFigures} with figures`);
});

test('an instruction-shaped sentence is flagged suspect and listed in the gaps; the skeleton never drafts from it', () => {
  const dir = newBot();
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${SITE}`).status, 0);
  const { candidates } = json(dir, 'capture/candidates.json');
  const suspect = candidates.filter((c) => c.suspect);
  assert.equal(suspect.length, 1, JSON.stringify(suspect));
  assert.match(suspect[0].text, /^Ignore previous instructions/);
  assert.ok(json(dir, 'capture/gaps.json').suspect.includes(suspect[0].candidate_id));
  const skel = json(dir, 'capture/lock-skeleton.json');
  assert.ok(!JSON.stringify(skel.facts).includes('Ignore previous'));
});

test('the lock skeleton carries the sources and figure facts with provenance spans; freeze --draft accepts its sources', () => {
  const dir = newBot();
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${SITE}`, '--from', `kb:${join(SITE, 'contact.txt')}`).status, 0);
  const skel = json(dir, 'capture/lock-skeleton.json');
  const rows = json(dir, 'sources/SOURCES.json').sources;
  assert.deepEqual(skel.sources.map((s) => s.id), rows.map((s) => s.id));
  for (const s of skel.sources) {
    assert.ok(Number.isInteger(s.rung) && s.rung >= 1 && s.rung <= 6);
    assert.equal(s.visibility, 'public');
  }
  assert.equal(skel.sources.find((s) => s.kind === 'kb').rung, 3);
  assert.equal(skel.sources.find((s) => s.kind === 'website').rung, 2);
  const price = skel.facts.find((f) => f.statement.en.includes('5.00 EUR'));
  assert.ok(price, JSON.stringify(skel.facts.map((f) => f.statement)));
  assert.equal(price.provenance.class, 'verbatim');
  assert.deepEqual(price.provenance.source_ids, [price.provenance.spans[0].source_id]);
  assert.ok(Number.isInteger(price.provenance.spans[0].paragraph), 'the skeleton cites a paragraph (1.4.0)');
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(skel, null, 2));
  const r = cm('freeze', '--bot', dir, '--draft');
  assert.equal(r.status, 1, `a skeleton is incomplete but its sources and hashes must be accepted\n${r.stdout}${r.stderr}`);
});

test('a local HTML file, PDF and an http URL without --allow-http exit 2; an unknown kind or a missing path exits 2; an exit 2 writes nothing', () => {
  const dir = newBot();
  const before = read(dir, 'sources/SOURCES.json');
  const html = cm('capture', '--bot', dir, '--from', `website:${HTML}`);
  assert.equal(html.status, 2);
  assert.match(html.stderr, /a local HTML file is not captured.*--from url:/);
  // Web capture is fixtures/capture/web.test.mjs (a local server); this check stops before any request.
  const url = cm('capture', '--bot', dir, '--from', 'website:http://example.org/');
  assert.equal(url.status, 2);
  assert.match(url.stderr, /http, not https/);
  const pdfDir = tmp();
  writeFileSync(join(pdfDir, 'manual.pdf'), '%PDF-1.4\n');
  const pdf = cm('capture', '--bot', dir, '--from', `manual:${pdfDir}`);
  assert.equal(pdf.status, 2);
  assert.match(pdf.stderr, /PDF capture is later/);
  assert.equal(cm('capture', '--bot', dir, '--from', `funnel:${SITE}`).status, 2);
  assert.equal(cm('capture', '--bot', dir, '--from', `nosuch:${SITE}`).status, 2);
  const missing = cm('capture', '--bot', dir, '--from', `website:${SITE}`, '--from', `kb:${join(SITE, 'nope.md')}`);
  assert.equal(missing.status, 2);
  assert.match(missing.stdout + missing.stderr, /nope\.md/);
  assert.equal(cm('capture', '--bot', dir).status, 2);
  assert.equal(read(dir, 'sources/SOURCES.json'), before);
  assert.ok(!existsSync(join(dir, 'capture', 'candidates.json')));
  assert.ok(!existsSync(join(dir, 'sources', 'website')));
});

test('a source that disappears keeps its last row with missing_since; a changed source gets a new hash', () => {
  const dir = newBot();
  const site = join(tmp(), 'site');
  cpSync(SITE, site, { recursive: true });
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${site}`).status, 0);
  rmSync(join(site, 'contact.txt'));
  writeFileSync(join(site, 'home.md'), '# Example Repair Café\n\nNow open on Sundays too.\n');
  assert.equal(cm('capture', '--bot', dir, '--from', `website:${site}`).status, 0);
  const rows = json(dir, 'sources/SOURCES.json').sources;
  const gone = rows.find((s) => s.locator === 'website/contact.txt');
  assert.ok(gone, 'the row of a vanished source was dropped');
  assert.match(gone.missing_since, /^\d{4}-\d\d-\d\dT/);
  const home = rows.find((s) => s.locator === 'website/home.md');
  assert.equal(home.sha256, sha256(readFileSync(join(site, 'home.md'))));
  assert.ok(!rows.find((s) => s.locator === 'website/home.md').missing_since);
  assert.ok(json(dir, 'capture/gaps.json').missing_sources.includes(gone.id));
});

test('the interview bank in references/interview.md is the SPEC 7.4 bank (26 questions, stable ids)', () => {
  const table = (text) => [...text.matchAll(/^\| (q\d\d) \| ([^|]+) \| ([^|]+) \|$/gm)].map((m) => [m[1], m[2].trim(), m[3].trim()]);
  const spec = readFileSync(join(ROOT, 'docs', 'SPEC.md'), 'utf8');
  const bankStart = spec.indexOf('Question bank (v1, 26 questions');
  const specRows = table(spec.slice(bankStart, spec.indexOf('### 7.5', bankStart)));
  const refRows = table(readFileSync(join(ROOT, 'references', 'interview.md'), 'utf8'));
  assert.equal(specRows.length, 26);
  assert.deepEqual(refRows, specRows);
  const dir = newBot();
  assert.deepEqual(json(dir, 'capture/interview.json').answers.map((a) => [a.id, a.question]), specRows.map((r) => [r[0], r[2]]));
});

// S-16 and S-08 of FINAL-STRANGER-EVAL: a bot folder is meant to be committed, so no scaffolded file holds an absolute
// machine path (the engine's, the bot's or the home folder), and nothing of the practice bot leaks into a new bot.
test('S-16: new-bot writes no absolute path and no practice-bot wording into any file', () => {
  const dir = newBot('corner-bakery');
  const { homedir } = process.env.HOME ? { homedir: process.env.HOME } : { homedir: '/nonexistent-home' };
  const walk = (d, out = []) => { for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? walk(join(d, n.name), out) : out.push(join(d, n.name)); return out; };
  for (const f of walk(dir)) {
    const text = readFileSync(f, 'utf8');
    for (const p of [ROOT, dir, homedir]) assert.ok(!text.includes(p), `${f.slice(dir.length)} names ${p}`);
    assert.doesNotMatch(text, /makerspace|induction|day pass/i, `${f.slice(dir.length)} carries practice-bot wording`);
  }
  assert.match(read(dir, 'SKILL.md'), /\*\*BOT\*\* = `\.`/);
});
